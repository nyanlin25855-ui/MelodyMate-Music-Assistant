import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { fetch as expoFetch } from "expo/fetch";
import { useMemo, useState } from "react";
import Constants from "expo-constants";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { ScreenContainer } from "@/components/screen-container";

const API_BASE = String(Constants.expoConfig?.extra?.apiBaseUrl || "https://music-cloud-backend-2.onrender.com").replace(/\/$/, "");
type Instrument = "guitar";
type Phase = "idle" | "uploading" | "analyzing" | "completed" | "failed";

type PickedAudio = {
  uri: string;
  name: string;
  mimeType?: string;
  size?: number;
};

type JobStatus = {
  job_id: string;
  state: string;
  progress: number;
  message?: string;
  analysis?: Record<string, unknown> | null;
  results?: Record<string, unknown> | null;
  error?: string | null;
};

const starterLyrics = `[Verse 1]\nချစ်သူမရှိတော့ ရင်ခွင်တစ်ခုဟာ ဆွေးမြေ့လို့နေဆဲ\nစိတ်ဒဏ်ရာနဲ့ အိမ်မက်ဆိုးတွေ အမြဲတမ်းမှတ်နေဆဲ\n\n[Chorus]\nမငိုနဲ့တိတ်တော့ ချစ်ရယ် မငိုနဲ့တိတ်တော့\nငါတို့နှစ်ဦးအတွက် အချစ်စစ်မို့ ခက်ခဲရှိမယ်`;

function formatDuration(bytes?: number) {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) return "အသံဖိုင်ရွေးပြီးပါပြီ";
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function audioMimeType(name: string, supplied?: string | null) {
  if (supplied?.startsWith("audio/")) return supplied;
  const extension = name.split(".").pop()?.toLowerCase();
  const types: Record<string, string> = {
    mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", aac: "audio/aac",
  };
  return (extension && types[extension]) || "application/octet-stream";
}

function buildChordDraft(lyrics: string, chords: string[]) {
  const progression = chords.length ? chords : ["Am", "F", "C", "G"];
  let index = 0;
  return lyrics
    .split("\n")
    .map((line) => {
      if (!line.trim()) return "";
      if (/^\s*\[[^\]]+\]\s*$/.test(line)) return line;
      const chord = progression[index % progression.length];
      index += 1;
      return `[${chord}] ${line}`;
    })
    .join("\n");
}

function stringValue(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function numberValue(value: unknown, fallback?: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export default function HomeScreen() {
  const [audio, setAudio] = useState<PickedAudio | null>(null);
  const [lyrics, setLyrics] = useState("");
  const [instrument] = useState<Instrument>("guitar");
  const [style, setStyle] = useState("emotional Burmese pop ballad");
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState("");
  const [errorText, setErrorText] = useState("");
  const [job, setJob] = useState<JobStatus | null>(null);
  const [copied, setCopied] = useState("");

  const analysis = job?.analysis ?? {};
  const results = job?.results ?? {};
  const arrangement = (results.arrangement && typeof results.arrangement === "object")
    ? results.arrangement as Record<string, unknown>
    : {};
  const bpm = numberValue(arrangement.bpm, numberValue(analysis.bpm));
  const key = stringValue(analysis.key, "မသိရသေးပါ");
  // Prefer the exact chord sequence used to render the backing track.
  const renderedChords = Array.isArray(arrangement.chords)
    ? arrangement.chords.filter((item): item is string => typeof item === "string")
    : [];
  const detectedChords = renderedChords.length
    ? renderedChords
    : Array.isArray(analysis.chords_from_lyrics)
      ? analysis.chords_from_lyrics.filter((item): item is string => typeof item === "string")
      : [];
  const chordSummary = [...new Set(detectedChords)].slice(0, 8);
  const chordDraft = buildChordDraft(lyrics || starterLyrics, detectedChords);
  const stylePrompt = useMemo(() => {
    const instrumentLabel = "single acoustic guitar accompaniment only, no piano, no bass, no drums; automatically switch between gentle fingerpicking/arpeggios in softer sections and natural strumming in fuller chorus sections";
    const tempo = bpm ? `around ${Math.round(bpm)} BPM` : "slow to mid-slow tempo";
    const keyText = key !== "မသိရသေးပါ" ? `in ${key}` : "with a minor emotional color";
    return `${style}, ${instrumentLabel}, ${tempo}, ${keyText}, intimate vocal, clear verse and emotional chorus, natural live-room mix`;
  }, [bpm, instrument, key, style]);

  async function chooseAudio() {
    if (busy) return;
    setErrorText("");
    try {
      // Some Android file managers do not expose audio/* correctly through
      // the system picker. Open all files, then validate the selected file below.
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) {
        setStatusText("အသံဖိုင် မရွေးရသေးပါ။");
        return;
      }
      const picked = result.assets?.[0];
      if (!picked?.uri) throw new Error("ဖိုင်တည်နေရာ မရရှိပါ။ File Manager မှ ပြန်ရွေးပါ။");
      const name = picked.name || "vocal-audio";
      const ext = name.split(".").pop()?.toLowerCase();
      const mimeType = audioMimeType(name, picked.mimeType);
      const allowed = ["mp3", "wav", "m4a", "aac"];
      if (!allowed.includes(ext || "") && !mimeType.startsWith("audio/")) {
        throw new Error("MP3, WAV, M4A သို့မဟုတ် AAC ဖိုင်ကိုသာ ရွေးပါ။");
      }
      setAudio({ uri: picked.uri, name, mimeType, size: picked.size });
      setPhase("idle");
      setProgress(0);
      setJob(null);
      setStatusText("အသံဖိုင်ကို ရွေးပြီးပါပြီ။ စာသားထည့်ပြီး Analyze နှိပ်ပါ။");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setErrorText(`အသံဖိုင်ရွေးမရပါ။ ${message}`);
      setStatusText("ဖိုင်ရွေးချယ်မှု မအောင်မြင်ပါ။");
    }
  }

  async function pollJob(jobId: string) {
    for (let attempt = 0; attempt < 240; attempt += 1) {
      const response = await fetch(`${API_BASE}/v1/jobs/${jobId}`);
      if (!response.ok) throw new Error(`Job status ${response.status}`);
      const next = (await response.json()) as JobStatus;
      setJob(next);
      setProgress(next.progress ?? 0);
      setStatusText(next.message || "သီချင်းကို ခွဲခြမ်းနေသည်");
      if (next.state === "completed") {
        setPhase("completed");
        setStatusText("ပြီးပါပြီ။ Key, Chord နှင့် output ဖိုင်များကို ကြည့်နိုင်ပါပြီ။");
        return;
      }
      if (next.state === "failed") {
        throw new Error(next.error || "Backend job failed");
      }
      await new Promise((resolve) => setTimeout(resolve, 2500));
    }
    throw new Error("Job timeout after 10 minutes");
  }

  async function analyzeSong() {
    if (!audio) {
      setErrorText("အရင်ဆုံး အသံဖိုင်တစ်ခု ရွေးပါ။");
      return;
    }
    setPhase("uploading");
    setProgress(8);
    setErrorText("");
    setJob(null);
    setStatusText("အသံဖိုင်ကို server သို့ ပို့နေသည်…");
    try {
      // Use Expo fetch with its FileSystem File/Blob multipart implementation.
      // This avoids the global fetch/FormData mismatch that can throw
      // "Unsupported FormDataPart implementation" on native devices.
      const uploadFile = new File(audio.uri);
      const body = new FormData();
      body.append("audio", uploadFile, audio.name);
      body.append("lyrics", lyrics);
      body.append("instrument", instrument);
      body.append("key", "");
      body.append("style", style);
      const response = await expoFetch(`${API_BASE}/v1/jobs`, {
        method: "POST",
        body,
      });
            if (!response.ok) throw new Error(`Upload failed (${response.status})`);
      const created = (await response.json()) as { job_id: string };
      setPhase("analyzing");
      setProgress(15);
      setStatusText("အသံထဲက BPM, Key နှင့် chord အချက်အလက်တွေကို ရှာနေသည်…");
      await pollJob(created.job_id);
    } catch (error) {
      setPhase("failed");
      setProgress(0);
      setErrorText(error instanceof Error ? error.message : "မအောင်မြင်ပါ။ ထပ်စမ်းပါ။");
      setStatusText("စမ်းသပ်မှု မအောင်မြင်ပါ");
    }
  }

  async function copyText(label: string, value: string) {
    await Clipboard.setStringAsync(value);
    setCopied(label);
    setTimeout(() => setCopied(""), 1800);
  }

  function openResult(kind: "mp3" | "wav" | "midi" | "backing_wav") {
    if (!job?.job_id) return;
    Linking.openURL(`${API_BASE}/v1/jobs/${job.job_id}/files/${kind}`);
  }

  const busy = phase === "uploading" || phase === "analyzing";

  return (
    <ScreenContainer safeAreaClassName="bg-background">
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <View style={styles.brandMark}>
            <Text style={styles.brandNote}>♪</Text>
          </View>
          <View style={styles.headerCopy}>
            <Text style={styles.eyebrow}>MELODYMATE STUDIO</Text>
            <Text style={styles.title}>သင့်တေးသွားကို သီချင်းဖြစ်အောင်</Text>
            <Text style={styles.subtitle}>အသံနဲ့စာသားထည့်ပါ။ Key၊ Note၊ Chord နဲ့ accompaniment ကို တစ်နေရာတည်းမှာ ရှာပါ။</Text>
          </View>
        </View>

        <View style={styles.stepRail}>
          <Step number="1" label="အသံ" active={phase === "idle" && !audio} />
          <View style={styles.stepLine} />
          <Step number="2" label="စာသား" active={Boolean(lyrics)} />
          <View style={styles.stepLine} />
          <Step number="3" label="ရလဒ်" active={phase === "completed"} />
        </View>

        <Panel>
          <SectionHeader number="01" title="အသံဖိုင်ထည့်ပါ" hint="MP3 / WAV / M4A / AAC · ၇ မိနစ်အောက်" />
          <Pressable onPress={chooseAudio} style={({ pressed }) => [styles.audioDrop, pressed && styles.pressed]} accessibilityRole="button">
            <View style={styles.waveIcon}>
              <Text style={styles.waveText}>∿</Text>
            </View>
            <View style={styles.audioMeta}>
              <Text style={styles.audioTitle}>{audio ? audio.name : "အသံဖိုင်ရွေးရန် နှိပ်ပါ"}</Text>
              <Text style={styles.muted}>{audio ? formatDuration(audio.size) : "သင်ဆိုထားတဲ့ vocal / melody ဖိုင်"}</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
          <Text style={styles.helper}>သင့် melody ကို ပိုကောင်းကောင်းရှာနိုင်ဖို့ vocal အသံသီးသန့်ဖြစ်ရင် အကောင်းဆုံးပါ။</Text>
        </Panel>

        <Panel>
          <SectionHeader number="02" title="သီချင်းစာသားထည့်ပါ" hint="မြန်မာစာသားကို paste လုပ်နိုင်ပါတယ်" />
          <TextInput
            value={lyrics}
            onChangeText={setLyrics}
            multiline
            textAlignVertical="top"
            placeholder="ဥပမာ — Verse, Chorus နဲ့ သီချင်းစာသားကို ဒီနေရာမှာ ရေးပါ…"
            placeholderTextColor="#8B91A1"
            style={styles.lyricsInput}
          />
          <Pressable onPress={() => setLyrics(starterLyrics)} style={styles.sampleButton}>
            <Text style={styles.sampleButtonText}>ဥပမာစာသားထည့်ကြည့်မယ်</Text>
          </Pressable>
        </Panel>

        <Panel>
          <SectionHeader number="03" title="နောက်ခံတီးလုံး" hint="ဂစ်တာတစ်မျိုးတည်း · အလိုအလျောက်တီးပုံပြောင်းမည်" />
          <View style={styles.guitarOnlyCard}>
            <Text style={styles.guitarOnlyIcon}>♫</Text>
            <View style={styles.guitarOnlyCopy}>
              <Text style={styles.guitarOnlyTitle}>Acoustic Guitar သာ</Text>
              <Text style={styles.helper}>အေးဆေးတဲ့အပိုင်းမှာ ကြိုးတစ်ချောင်းချင်းတီးမယ်။ Chorus မှာ Chord တွေကို Strumming နဲ့ အားဖြည့်မယ်။ Piano၊ Bass၊ Drum မပါဝင်ပါ။</Text>
            </View>
          </View>
          <TextInput value={style} onChangeText={setStyle} style={styles.styleInput} placeholder="သီချင်းပုံစံ (ဥပမာ - အေးဆေး၊ ဝမ်းနည်း)" placeholderTextColor="#8B91A1" />
        </Panel>

        <Pressable onPress={analyzeSong} disabled={busy} style={({ pressed }) => [styles.analyzeButton, pressed && styles.pressed, busy && styles.disabled]}>
          {busy ? <ActivityIndicator color="#101522" /> : <Text style={styles.analyzeIcon}>→</Text>}
          <Text style={styles.analyzeText}>{busy ? "ခွဲခြမ်းနေသည်…" : "Melody ကို ခွဲခြမ်းမယ်"}</Text>
        </Pressable>

        {(busy || statusText || errorText) && (
          <View style={[styles.statusCard, phase === "failed" ? styles.errorCard : styles.progressCard]}>
            <View style={styles.statusTop}>
              <Text style={styles.statusTitle}>{phase === "failed" ? "ပြဿနာရှိနေပါတယ်" : "Studio status"}</Text>
              {busy && <Text style={styles.progressValue}>{progress}%</Text>}
            </View>
            <Text style={styles.statusText}>{errorText || statusText}</Text>
            {busy && <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.max(5, progress)}%` }]} /></View>}
          </View>
        )}

        {job && phase === "completed" && (
          <>
            <Panel>
              <SectionHeader number="04" title="ခွဲခြမ်းထားတဲ့ရလဒ်" hint="အသံမှ ခန့်မှန်းချက်သာဖြစ်ပြီး လိုသလိုပြင်နိုင်ပါတယ်" />
              <View style={styles.metricRow}>
                <Metric label="KEY" value={key} />
                <Metric label="BPM" value={bpm ? String(Math.round(bpm)) : "—"} />
                <Metric label="MODE" value={stringValue(analysis.engine, "audio analysis").includes("windowed") ? "Audio" : "Draft"} />
              </View>
              <View style={styles.chordStrip}>
                <Text style={styles.chordLabel}>အသံမှ ခန့်မှန်းထားသော Chord</Text>
                <Text style={styles.chordValue}>{chordSummary.length ? chordSummary.join("  ·  ") : "Am  ·  F  ·  C  ·  G (draft)"}</Text>
              </View>
            </Panel>

            <Panel>
              <View style={styles.resultHeader}>
                <View><Text style={styles.resultKicker}>COPYABLE DRAFT</Text><Text style={styles.resultTitle}>စာသား + Chord</Text></View>
                <CopyButton label="Chord စာသား copy" copied={copied === "chords"} onPress={() => copyText("chords", chordDraft)} />
              </View>
              <View style={styles.chordLyricsBox}><Text style={styles.chordLyrics}>{chordDraft}</Text></View>
              <Text style={styles.helper}>စာသားတစ်ကြောင်းစီပေါ် Chord ထည့်ထားခြင်းသည် အကြမ်းဖျဉ်း Draft သာဖြစ်ပြီး Melody နှင့် တစ်လုံးချင်းကိုက်ညီကြောင်း မဆိုလိုပါ။</Text>
            </Panel>

            <Panel>
              <View style={styles.resultHeader}>
                <View><Text style={styles.resultKicker}>SUNO READY</Text><Text style={styles.resultTitle}>Music style prompt</Text></View>
                <CopyButton label="Prompt copy" copied={copied === "prompt"} onPress={() => copyText("prompt", stylePrompt)} />
              </View>
              <Text style={styles.promptBox}>{stylePrompt}</Text>
            </Panel>

            <Panel>
              <SectionHeader number="05" title="Accompaniment ထုတ်ယူပါ" hint="Backend မှာ ဖိုင်အဆင်သင့်ဖြစ်လျှင် ဖွင့်/ဒေါင်းလုဒ်လုပ်နိုင်ပါတယ်" />
              <Text style={styles.helper}>မူရင်းအသံ + နောက်ခံတီးလုံး</Text>
              <View style={styles.exportRow}>
                <ExportButton label="MP3" onPress={() => openResult("mp3")} />
                <ExportButton label="WAV" onPress={() => openResult("wav")} />
              </View>
              <Text style={styles.helper}>နောက်ခံတီးလုံးသီးသန့်</Text>
              <View style={styles.exportRow}>
                <ExportButton label="Backing WAV" onPress={() => openResult("backing_wav")} />
                <ExportButton label="MIDI" onPress={() => openResult("midi")} />
              </View>
            </Panel>
          </>
        )}

        <Text style={styles.footer}>MelodyMate · သင့်သီချင်းစိတ်ကူးကို မပျောက်အောင် သိမ်းပေးမယ့် music desk</Text>
      </ScrollView>
    </ScreenContainer>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <View style={styles.panel}>{children}</View>;
}

function SectionHeader({ number, title, hint }: { number: string; title: string; hint: string }) {
  return <View style={styles.sectionHeader}><Text style={styles.sectionNumber}>{number}</Text><View style={styles.sectionCopy}><Text style={styles.sectionTitle}>{title}</Text><Text style={styles.sectionHint}>{hint}</Text></View></View>;
}

function Step({ number, label, active }: { number: string; label: string; active: boolean }) {
  return <View style={styles.step}><View style={[styles.stepDot, active && styles.stepDotActive]}><Text style={[styles.stepNumber, active && styles.stepNumberActive]}>{number}</Text></View><Text style={styles.stepLabel}>{label}</Text></View>;
}

function InstrumentButton({ icon, label, selected, onPress }: { icon: string; label: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={({ pressed }) => [styles.instrumentButton, selected && styles.instrumentSelected, pressed && styles.pressed]}><Text style={[styles.instrumentIcon, selected && styles.instrumentIconSelected]}>{icon}</Text><Text style={[styles.instrumentLabel, selected && styles.instrumentLabelSelected]}>{label}</Text>{selected && <Text style={styles.checkMark}>✓</Text>}</Pressable>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <View style={styles.metric}><Text style={styles.metricLabel}>{label}</Text><Text style={styles.metricValue}>{value}</Text></View>;
}

function CopyButton({ label, copied, onPress }: { label: string; copied: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={styles.copyButton}><Text style={styles.copyButtonText}>{copied ? "ကူးပြီးပါပြီ ✓" : "Copy"}</Text></Pressable>;
}

function ExportButton({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable onPress={onPress} style={styles.exportButton}><Text style={styles.exportIcon}>↓</Text><Text style={styles.exportLabel}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 44, gap: 16, maxWidth: 720, width: "100%", alignSelf: "center" },
  headerRow: { flexDirection: "row", gap: 14, alignItems: "flex-start", paddingTop: 8, paddingBottom: 8 },
  brandMark: { width: 54, height: 54, borderRadius: 18, backgroundColor: "#F7B955", alignItems: "center", justifyContent: "center", marginTop: 2 },
  brandNote: { fontSize: 34, color: "#101522", fontWeight: "800", lineHeight: 38 },
  headerCopy: { flex: 1, gap: 4 },
  eyebrow: { color: "#F7B955", fontSize: 11, letterSpacing: 2, fontWeight: "800" },
  title: { color: "#F4F6FB", fontSize: 27, lineHeight: 34, fontWeight: "800" },
  subtitle: { color: "#AAB1C1", fontSize: 14, lineHeight: 21 },
  stepRail: { flexDirection: "row", alignItems: "center", paddingVertical: 4 },
  step: { flexDirection: "row", alignItems: "center", gap: 7 },
  stepDot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: "#545D70", alignItems: "center", justifyContent: "center" },
  stepDotActive: { backgroundColor: "#F7B955", borderColor: "#F7B955" },
  stepNumber: { color: "#9CA4B5", fontSize: 12, fontWeight: "800" },
  stepNumberActive: { color: "#101522" },
  stepLabel: { color: "#B6BDCB", fontSize: 13, fontWeight: "700" },
  stepLine: { height: 1, flex: 1, backgroundColor: "#303747", marginHorizontal: 8 },
  panel: { backgroundColor: "#1A2030", borderColor: "#2B3448", borderWidth: 1, borderRadius: 22, padding: 17, gap: 14 },
  sectionHeader: { flexDirection: "row", gap: 11, alignItems: "flex-start" },
  sectionNumber: { color: "#F7B955", fontSize: 12, fontWeight: "900", letterSpacing: 1 },
  sectionCopy: { flex: 1, gap: 3 },
  sectionTitle: { color: "#F4F6FB", fontSize: 18, fontWeight: "800" },
  sectionHint: { color: "#8F98AA", fontSize: 12, lineHeight: 18 },
  audioDrop: { minHeight: 76, borderRadius: 17, borderWidth: 1, borderColor: "#566074", borderStyle: "dashed", padding: 13, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#20283A" },
  pressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  waveIcon: { width: 45, height: 45, borderRadius: 14, backgroundColor: "#2E394F", alignItems: "center", justifyContent: "center" },
  waveText: { color: "#F7B955", fontSize: 32, fontWeight: "700", marginTop: -5 },
  audioMeta: { flex: 1, gap: 4 },
  audioTitle: { color: "#F4F6FB", fontSize: 15, fontWeight: "700" },
  muted: { color: "#8F98AA", fontSize: 12 },
  chevron: { color: "#F7B955", fontSize: 30, fontWeight: "300" },
  helper: { color: "#8F98AA", fontSize: 12, lineHeight: 18 },
  lyricsInput: { minHeight: 155, borderRadius: 16, backgroundColor: "#111725", color: "#F4F6FB", padding: 14, fontSize: 15, lineHeight: 24, borderWidth: 1, borderColor: "#303A50" },
  sampleButton: { alignSelf: "flex-start", paddingVertical: 5 },
  sampleButtonText: { color: "#F7B955", fontSize: 13, fontWeight: "700" },
  guitarOnlyCard: { minHeight: 82, borderRadius: 16, borderWidth: 1, borderColor: "#F7B955", backgroundColor: "#20283A", padding: 14, flexDirection: "row", alignItems: "center", gap: 13 },
  guitarOnlyIcon: { color: "#F7B955", fontSize: 34 },
  guitarOnlyCopy: { flex: 1, gap: 5 },
  guitarOnlyTitle: { color: "#F4F6FB", fontSize: 16, fontWeight: "900" },
  instrumentButton: { flex: 1, minHeight: 76, borderRadius: 16, borderWidth: 1, borderColor: "#3C475C", backgroundColor: "#20283A", padding: 12, alignItems: "center", justifyContent: "center", gap: 2 },
  instrumentSelected: { backgroundColor: "#F7B955", borderColor: "#F7B955" },
  instrumentIcon: { color: "#D7DCE7", fontSize: 25 },
  instrumentIconSelected: { color: "#101522" },
  instrumentLabel: { color: "#D7DCE7", fontSize: 14, fontWeight: "800" },
  instrumentLabelSelected: { color: "#101522" },
  checkMark: { position: "absolute", right: 10, top: 8, color: "#101522", fontWeight: "900" },
  styleInput: { height: 46, borderRadius: 13, backgroundColor: "#111725", color: "#F4F6FB", paddingHorizontal: 13, borderWidth: 1, borderColor: "#303A50", fontSize: 14 },
  analyzeButton: { minHeight: 60, borderRadius: 18, backgroundColor: "#F7B955", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, shadowColor: "#F7B955", shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
  analyzeIcon: { color: "#101522", fontSize: 23, fontWeight: "900" },
  analyzeText: { color: "#101522", fontSize: 17, fontWeight: "900" },
  disabled: { opacity: 0.7 },
  statusCard: { borderRadius: 18, borderWidth: 1, padding: 15, gap: 9 },
  progressCard: { backgroundColor: "#20283A", borderColor: "#3B4962" },
  errorCard: { backgroundColor: "#321F2A", borderColor: "#87455B" },
  statusTop: { flexDirection: "row", justifyContent: "space-between" },
  statusTitle: { color: "#F4F6FB", fontWeight: "800", fontSize: 14 },
  progressValue: { color: "#F7B955", fontWeight: "900" },
  statusText: { color: "#B9C1D0", fontSize: 13, lineHeight: 19 },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: "#111725", overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 4, backgroundColor: "#F7B955" },
  metricRow: { flexDirection: "row", gap: 10 },
  metric: { flex: 1, backgroundColor: "#111725", borderRadius: 15, padding: 12, gap: 5 },
  metricLabel: { color: "#8290A8", fontSize: 10, fontWeight: "900", letterSpacing: 1 },
  metricValue: { color: "#F7B955", fontSize: 20, fontWeight: "900" },
  chordStrip: { backgroundColor: "#20283A", borderRadius: 15, padding: 13, gap: 6 },
  chordLabel: { color: "#8F98AA", fontSize: 12 },
  chordValue: { color: "#F4F6FB", fontSize: 15, fontWeight: "800" },
  resultHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  resultKicker: { color: "#F7B955", fontSize: 10, letterSpacing: 1.4, fontWeight: "900" },
  resultTitle: { color: "#F4F6FB", fontSize: 18, fontWeight: "800", marginTop: 3 },
  copyButton: { minHeight: 38, paddingHorizontal: 13, borderRadius: 11, backgroundColor: "#2D394F", justifyContent: "center" },
  copyButtonText: { color: "#F7B955", fontSize: 12, fontWeight: "900" },
  chordLyricsBox: { backgroundColor: "#111725", borderRadius: 15, padding: 15, borderLeftWidth: 3, borderLeftColor: "#F7B955" },
  chordLyrics: { color: "#EEF1F7", fontSize: 15, lineHeight: 26 },
  promptBox: { backgroundColor: "#111725", color: "#D8DEEA", borderRadius: 15, padding: 14, fontSize: 14, lineHeight: 22 },
  exportRow: { flexDirection: "row", gap: 9 },
  exportButton: { flex: 1, minHeight: 67, borderRadius: 15, borderWidth: 1, borderColor: "#3C475C", backgroundColor: "#20283A", alignItems: "center", justifyContent: "center", gap: 2 },
  exportIcon: { color: "#F7B955", fontSize: 20, fontWeight: "900" },
  exportLabel: { color: "#F4F6FB", fontSize: 13, fontWeight: "900" },
  footer: { textAlign: "center", color: "#687388", fontSize: 12, lineHeight: 18, paddingHorizontal: 22, paddingTop: 4 },
});
