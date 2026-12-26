from __future__ import annotations
import os, uuid, shutil, subprocess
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
    sr=22050
    n=max(1,int(duration*sr)); out=np.zeros(n,dtype=np.float32)
    beat=60.0/max(50,min(180,bpm)); bar=beat*4
    progression=chords or ['Am','F','C','G']
    for bar_start in np.arange(0,duration,bar):
        chord=progression[int(bar_start//bar)%len(progression)]
        start=int(bar_start*sr); end=min(n,int((bar_start+bar)*sr))
        if end<=start: continue
        t=np.arange(end-start)/sr
        for semitone in chord_notes(chord):
            freq=440.0*2**((semitone-9)/12) # octave around A4
            if instrument=='guitar':
                env=np.exp(-3.8*t/max(beat*2,0.1))
                tone=np.sin(2*np.pi*freq*t)+0.25*np.sin(4*np.pi*freq*t)
            else:
                env=np.minimum(1,t*12)*np.exp(-0.45*t/max(bar,0.1))
                tone=np.sin(2*np.pi*freq*t)+0.18*np.sin(4*np.pi*freq*t)
            out[start:end] += (tone*env*0.035).astype(np.float32)
    peak=np.max(np.abs(out)) or 1
    return (out/peak*0.22).astype(np.float32), sr

def save_midi(chords, bpm, duration, path):
    midi=pretty_midi.PrettyMIDI(initial_tempo=float(bpm))
    inst=pretty_midi.Instrument(program=0)
    bar=240.0/max(50,min(180,bpm))
    for i,start in enumerate(np.arange(0,duration,bar)):
        for note in chord_notes(chords[i%len(chords)]):
            inst.notes.append(pretty_midi.Note(velocity=70,pitch=48+note,start=float(start),end=float(min(duration,start+bar*0.92))))
    midi.instruments.append(inst); midi.write(str(path))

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
        backing,_=render_backing(chords,bpm,duration,'guitar' if instrument=='guitar' else 'piano')
        # Keep the uploaded vocal as the main track; backing is a separate, quieter layer.
        mixed=y.astype(np.float32)*0.88 + backing*0.32
        mixed=np.clip(mixed / max(1.0, float(np.max(np.abs(mixed)))), -1, 1)
        sf.write(folder/'backing.wav',backing,sr)
        sf.write(folder/'mix.wav',mixed,sr)
        save_midi(chords,bpm,duration,folder/'backing.mid')
        mp3_ok=False
        if shutil.which('ffmpeg'):
            subprocess.run(['ffmpeg','-y','-loglevel','error','-i',str(folder/'mix.wav'),str(folder/'mix.mp3')],check=True)
            subprocess.run(['ffmpeg','-y','-loglevel','error','-i',str(folder/'backing.wav'),str(folder/'backing.mp3')],check=True)
            mp3_ok=True
        JOBS[job_id]={'job_id':job_id,'state':'completed','progress':100,'message':'အသံခွဲခြမ်းပြီးပါပြီ။ Key/Chord သည် ခန့်မှန်းချက်ဖြစ်သည်။','analysis':{'key':detected_key,'bpm':bpm,'chords_from_lyrics':chords,'engine':'librosa chroma estimate','duration_seconds':duration},'results':{'mp3':mp3_ok,'wav':True,'midi':True}}
        return {'job_id':job_id}
    except Exception as e:
        shutil.rmtree(folder,ignore_errors=True)
        raise HTTPException(status_code=422,detail=f'အသံဖိုင်ကို ခွဲခြမ်းမရပါ: {e}')

@app.get('/v1/jobs/{job_id}')
def get_job(job_id:str):
    if job_id not in JOBS: raise HTTPException(status_code=404,detail='Job not found')
    return JOBS[job_id]

@app.get('/v1/jobs/{job_id}/files/{kind}')
def get_file(job_id:str,kind:str):
    folder=ROOT/job_id
    mapping={'mp3':'mix.mp3','wav':'mix.wav','midi':'backing.mid'}
    if kind not in mapping: raise HTTPException(status_code=404,detail='Unknown file type')
    path=folder/mapping[kind]
    if not path.exists(): raise HTTPException(status_code=404,detail='File is not available on this server')
    from fastapi.responses import FileResponse
    media={'mp3':'audio/mpeg','wav':'audio/wav','midi':'audio/midi'}[kind]
    return FileResponse(path,media_type=media,filename=f'melodymate-{kind}')
