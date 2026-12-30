from __future__ import annotations
import os, uuid, shutil, subprocess, json
from pathlib import Path
from typing import Optional
import numpy as np
import soundfile as sf
import librosa
import pretty_midi
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware

ROOT = Path(os.getenv('DATA_DIR', '/tmp/melodymate-data'))
ROOT.mkdir(parents=True, exist_ok=True)
JOBS = {}

def valid_job_id(job_id: str) -> bool:
    try:
        uuid.UUID(job_id)
        return True
    except (ValueError, TypeError, AttributeError):
        return False

def read_saved_job(job_id: str):
    if not valid_job_id(job_id):
        raise HTTPException(status_code=404, detail='Job not found')
    if job_id in JOBS:
        return JOBS[job_id]
    metadata = ROOT / job_id / 'job.json'
    if not metadata.is_file():
        raise HTTPException(status_code=404, detail='Job not found')
    try:
        with metadata.open('r', encoding='utf-8') as handle:
            job = json.load(handle)
        JOBS[job_id] = job
        return job
    except (OSError, json.JSONDecodeError):
        raise HTTPException(status_code=404, detail='Job not found')

app = FastAPI(title='MelodyMate Music API', version='1.0.0')
app.add_middleware(CORSMiddleware, allow_origins=['*'], allow_methods=['*'], allow_headers=['*'])

NOTES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
CHORD_TEMPLATES = {
 'maj': np.array([1,0,0,0,1,0,0,1,0,0,0,0], dtype=float),
 'min': np.array([1,0,0,1,0,0,0,1,0,0,0,0], dtype=float),
}

def estimate_key(y, sr):
    chroma_frames = librosa.feature.chroma_stft(y=y, sr=sr)
    chroma = chroma_frames.mean(axis=1)
    best = (-1, 'C', 'major')
    for root in range(12):
        for mode, template in CHORD_TEMPLATES.items():
            score = float(np.corrcoef(chroma, np.roll(template, root))[0,1])
            if np.isfinite(score) and score > best[0]: best = (score, NOTES[root], 'minor' if mode == 'min' else 'major')
    return f'{best[1]} {best[2]}', chroma_frames

def estimate_chords(chroma):
    # A transparent triad-template estimate; suggestions are approximate, not ground truth.
    names=[]
    for frame in range(chroma.shape[1]):
        v=chroma[:,frame]
        if np.max(v) <= 1e-8: continue
        best=(-1,'C')
        for root in range(12):
            for mode, template in CHORD_TEMPLATES.items():
                score=float(np.dot(v, np.roll(template,root))/(np.linalg.norm(v)*np.linalg.norm(template)+1e-9))
                if score>best[0]: best=(score, NOTES[root] + ('m' if mode=='min' else ''))
        names.append(best[1])
    # Compress adjacent repeats and cap the visible progression.
    compact=[]
    for n in names:
        if not compact or compact[-1] != n: compact.append(n)
    return compact[:8] or ['Am','F','C','G']

def chord_notes(name):
    root_name=name.replace('m','')
    root=NOTES.index(root_name) if root_name in NOTES else 9
    return [root, (root+(3 if name.endswith('m') else 4))%12, (root+7)%12]

def render_backing(chords, bpm, duration, instrument):
    """Render a lightweight synthesized backing demo.

    `band` layers chord pad + bass + simple electronic drum hits. These are
    synthesized guide sounds, not sampled/live instrument recordings.
    """
    sr = 22050
    n = max(1, int(duration * sr))
    out = np.zeros(n, dtype=np.float32)
    beat = 60.0 / max(50, min(180, bpm))
    bar = beat * 4
    progression = chords or ['Am', 'F', 'C', 'G']

    for bar_index, bar_start in enumerate(np.arange(0, duration, bar)):
        chord = progression[bar_index % len(progression)]
        start = int(bar_start * sr)
        end = min(n, int((bar_start + bar) * sr))
        if end <= start:
            continue
        t = np.arange(end - start, dtype=np.float32) / sr
        notes = chord_notes(chord)

        # Main chord layer: guitar-like pluck or piano-like soft pad.
        for semitone in notes:
            freq = 440.0 * 2 ** ((semitone - 9) / 12)
            if instrument == 'guitar':
                env = np.exp(-3.8 * t / max(beat * 2, 0.1))
                tone = np.sin(2 * np.pi * freq * t) + 0.25 * np.sin(4 * np.pi * freq * t)
            else:
                env = np.minimum(1, t * 12) * np.exp(-0.45 * t / max(bar, 0.1))
                tone = np.sin(2 * np.pi * freq * t) + 0.18 * np.sin(4 * np.pi * freq * t)
            out[start:end] += (tone * env * (0.025 if instrument == 'band' else 0.045)).astype(np.float32)

        if instrument == 'band':
            # Bass root on beats 1 and 3 (one octave lower).
            root = notes[0]
            bass_freq = 440.0 * 2 ** ((root - 9 - 12) / 12)
            for beat_no in (0, 2):
                pos = int((bar_start + beat_no * beat) * sr)
                stop = min(n, int((bar_start + (beat_no + 1) * beat) * sr))
                if stop > pos:
                    bt = np.arange(stop - pos, dtype=np.float32) / sr
                    bass_env = np.minimum(1, bt * 35) * np.exp(-3.0 * bt / max(beat, 0.1))
                    out[pos:stop] += (np.sin(2 * np.pi * bass_freq * bt) * bass_env * 0.10).astype(np.float32)

            # Simple 4/4 electronic guide drums: kick on 1/3, snare on 2/4,
            # and quiet high-hat on eighth notes.
            for beat_no in range(4):
                pos = int((bar_start + beat_no * beat) * sr)
                if pos >= n:
                    continue
                hit_len = min(int(0.18 * sr), n - pos)
                ht = np.arange(hit_len, dtype=np.float32) / sr
                if beat_no in (0, 2):
                    kick = np.sin(2 * np.pi * (75 * np.exp(-ht * 12)) * ht) * np.exp(-ht * 18)
                    out[pos:pos + hit_len] += (kick * 0.20).astype(np.float32)
                else:
                    noise = np.random.default_rng(bar_index * 10 + beat_no).standard_normal(hit_len).astype(np.float32)
                    snare = noise * np.exp(-ht * 22)
                    out[pos:pos + hit_len] += (snare * 0.055).astype(np.float32)

            for eighth in range(8):
                pos = int((bar_start + eighth * beat / 2) * sr)
                if pos >= n:
                    continue
                hit_len = min(int(0.035 * sr), n - pos)
                ht = np.arange(hit_len, dtype=np.float32) / sr
                noise = np.random.default_rng(bar_index * 100 + eighth).standard_normal(hit_len).astype(np.float32)
                hat = noise * np.exp(-ht * 90)
                out[pos:pos + hit_len] += (hat * 0.018).astype(np.float32)

    peak = float(np.max(np.abs(out))) if out.size else 0.0
    if peak > 1e-8:
        out = out / peak * 0.22
    return out.astype(np.float32), sr

def save_midi(chords, bpm, duration, path, instrument='piano'):
    snare_pitch = 38
    midi = pretty_midi.PrettyMIDI(initial_tempo=float(bpm))
    bar = 240.0 / max(50, min(180, bpm))
    chord_program = 24 if instrument == 'guitar' else 0
    chord_track = pretty_midi.Instrument(program=chord_program, name='Chord accompaniment')
    bass_track = pretty_midi.Instrument(program=33, name='Bass')
    drums_track = pretty_midi.Instrument(program=0, is_drum=True, name='Guide drums')

    for i, start in enumerate(np.arange(0, duration, bar)):
        chord = chords[i % len(chords)]
        notes = chord_notes(chord)
        for note in notes:
            chord_track.notes.append(pretty_midi.Note(
                velocity=65, pitch=48 + note, start=float(start),
                end=float(min(duration, start + bar * 0.92))))
        if instrument == 'band':
            root = notes[0]
            for beat_no in (0, 2):
                bass_start = float(start + beat_no * bar / 4)
                if bass_start >= duration:
                    continue
                bass_end = float(min(duration, bass_start + bar / 4 * 0.85))
                bass_track.notes.append(pretty_midi.Note(
                    velocity=78, pitch=36 + root, start=bass_start, end=bass_end))
            for beat_no in range(4):
                drum_start = float(start + beat_no * bar / 4)
                if drum_start >= duration:
                    continue
                drum_pitch = 36 if beat_no in (0, 2) else  snare_pitch
                drums_track.notes.append(pretty_midi.Note(
                    velocity=85 if beat_no in (0, 2) else 65,
                    pitch=drum_pitch, start=drum_start,
                    end=min(duration, drum_start + 0.08)))

    midi.instruments.append(chord_track)
    if instrument == 'band':
        midi.instruments.extend([bass_track, drums_track])
    midi.write(str(path))

def render_soundfont(midi_path, output_path, duration, sr=22050):
    """Render MIDI through a General MIDI SoundFont when FluidSynth is installed."""
    fluidsynth = shutil.which('fluidsynth')
    soundfont = Path('/usr/share/sounds/sf2/FluidR3_GM.sf2')
    if not fluidsynth or not soundfont.is_file():
        return False
    subprocess.run(
        [fluidsynth, '-ni', '-F', str(output_path), '-r', str(sr),
         str(soundfont), str(midi_path)],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
        timeout=max(90, int(duration * 2.5))
    )
    audio, audio_sr = sf.read(str(output_path), dtype='float32', always_2d=False)
    if audio.ndim == 2:
        audio = np.mean(audio, axis=1)
    if audio_sr != sr:
        audio = librosa.resample(audio, orig_sr=audio_sr, target_sr=sr)
    target = max(1, int(duration * sr))
    if len(audio) < target:
        audio = np.pad(audio, (0, target - len(audio)))
    else:
        audio = audio[:target]
    peak = float(np.max(np.abs(audio))) if len(audio) else 0.0
    if peak > 1e-8:
        audio = audio / peak * 0.22
    sf.write(str(output_path), audio.astype(np.float32), sr)
    return True

@app.get('/')
def health(): return {'ok':True,'service':'MelodyMate API','version':'1.0.0'}

@app.post('/v1/jobs')
async def create_job(audio: UploadFile=File(...), lyrics: str=Form(''), instrument: str=Form('piano'), key: str=Form(''), style: str=Form('')):
    job_id=str(uuid.uuid4()); folder=ROOT/job_id; folder.mkdir(parents=True)
    ext=Path(audio.filename or 'vocal.wav').suffix.lower() or '.audio'
    source=folder/f'vocal{ext}'
    with source.open('wb') as f: shutil.copyfileobj(audio.file,f)
    try:
        source_duration = librosa.get_duration(path=str(source))
        if source_duration > 420:
            raise ValueError('အသံဖိုင်သည် ၇ မိနစ်ထက်ရှည်နေပါသည်။')
        y,sr=librosa.load(str(source),sr=22050,mono=True,duration=420)
        if len(y)<sr: raise ValueError('အသံဖိုင်သည် အလွန်တိုနေပါသည်။')
        duration=len(y)/sr
        tempo=librosa.feature.tempo(y=y,sr=sr)
        bpm=float(np.median(tempo)) if len(tempo) else 80.0
        detected_key,chroma=estimate_key(y,sr)
        chords=estimate_chords(chroma)
        selected_instrument = instrument if instrument in {'piano', 'guitar', 'band'} else 'piano'
        midi_path=folder/'backing.mid'
        backing_path=folder/'backing.wav'
        save_midi(chords,bpm,duration,midi_path,selected_instrument)
        # Prefer real General MIDI instrument samples; retain the synth fallback if unavailable.
        soundfont_used=render_soundfont(midi_path,backing_path,duration,sr)
        if soundfont_used:
            backing,_=sf.read(str(backing_path),dtype='float32')
        else:
            backing,_=render_backing(chords,bpm,duration,selected_instrument)
            sf.write(backing_path,backing,sr)
        # Preserve the user's vocal as the lead and add a quieter accompaniment bed.
        mixed=y.astype(np.float32)*0.88 + backing.astype(np.float32)*0.42
        peak=float(np.max(np.abs(mixed))) if mixed.size else 0.0
        if peak > 0.98:
            mixed=mixed*(0.98/peak)
        sf.write(folder/'mix.wav',mixed,sr)
        mp3_ok=False
        ffmpeg_bin = shutil.which('ffmpeg')
        if not ffmpeg_bin:
            try:
                import imageio_ffmpeg
                ffmpeg_bin = imageio_ffmpeg.get_ffmpeg_exe()
            except Exception:
                ffmpeg_bin = None
        if ffmpeg_bin:
            subprocess.run([ffmpeg_bin,'-y','-loglevel','error','-i',str(folder/'mix.wav'),str(folder/'mix.mp3')],check=True)
            subprocess.run([ffmpeg_bin,'-y','-loglevel','error','-i',str(folder/'backing.wav'),str(folder/'backing.mp3')],check=True)
            mp3_ok=True
        JOBS[job_id]={'job_id':job_id,'state':'completed','progress':100,'message':'အသံခွဲခြမ်းပြီးပါပြီ။ Key/Chord သည် ခန့်မှန်းချက်ဖြစ်သည်။','analysis':{'key':detected_key,'bpm':bpm,'chords_from_lyrics':chords,'engine':'librosa chroma estimate','duration_seconds':duration,'instrument':selected_instrument,'soundfont_rendered':soundfont_used},'results':{'mp3':mp3_ok,'wav':True,'midi':True}}
        # Persist job metadata so status remains available after a worker restart.
        with (folder / 'job.json').open('w', encoding='utf-8') as handle:
            json.dump(JOBS[job_id], handle, ensure_ascii=False)
        return {'job_id':job_id}
    except Exception as e:
        shutil.rmtree(folder,ignore_errors=True)
        raise HTTPException(status_code=422,detail=f'အသံဖိုင်ကို ခွဲခြမ်းမရပါ: {e}')

@app.get('/v1/jobs/{job_id}')
def get_job(job_id:str):
    return read_saved_job(job_id)

@app.get('/v1/jobs/{job_id}/files/{kind}')
def get_file(job_id:str,kind:str):
    if not valid_job_id(job_id):
        raise HTTPException(status_code=404, detail='Job not found')
    folder=ROOT/job_id
    mapping={
        'mp3': ('mix.mp3', 'audio/mpeg'),
        'wav': ('mix.wav', 'audio/wav'),
        'midi': ('backing.mid', 'audio/midi'),
        'backing-mp3': ('backing.mp3', 'audio/mpeg'),
        'backing-wav': ('backing.wav', 'audio/wav'),
    }
    if kind not in mapping: raise HTTPException(status_code=404,detail='Unknown file type')
    filename, media_type = mapping[kind]
    path=folder/filename
    if not path.exists(): raise HTTPException(status_code=404,detail='File is not available on this server')
    from fastapi.responses import FileResponse
    return FileResponse(path,media_type=media_type,filename=f'melodymate-{kind}')
