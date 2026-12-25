// Character voices and the microphone. One voice at a time, and never listen while someone is speaking.
import { lang, lineSpeech } from "@/core/i18n";
import { LINES, type LineId, type Who } from "@/core/lines";
import { VAD_OPEN, Vad } from "@/core/vad";
import { live } from "@/three/live";
import { duck, listening, sfx } from "./sound";

let current: HTMLAudioElement | null = null;
let token = 0;
const cache = new Map<string, Promise<string>>();
export const voice = { muted: false };

function lineUrl(id: LineId): Promise<string> {
  const l = lang(), key = `${l}/${id}`; let p = cache.get(key);
  if (!p) {
    p = fetch(`/api/line/${id}?lang=${l}`).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return URL.createObjectURL(await r.blob()); });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}
export const preload = (ids: LineId[]) => { for (const id of ids) void lineUrl(id).catch(() => {}); };
export const isSpeaking = () => live.speaking !== null;
export function hush() {
  token++; current?.pause(); current = null; live.speaking = null; duck(false);
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

/** Speak and resolve when the line ends. Falls back to a browser voice in the same language, then to silence with the text on screen. */
async function play(who: Who, src: Promise<string> | null, speech: string): Promise<void> {
  hush();
  const mine = ++token;
  live.speaking = who; duck(true);
  const readTime = () => new Promise<void>((r) => setTimeout(r, 900 + speech.length * 45));
  try {
    if (voice.muted) { await readTime(); return; }
    try {
      if (!src) throw new Error("no audio");
      const url = await Promise.race([src, new Promise<never>((_, no) => setTimeout(() => no(new Error("slow")), 3500))]);
      if (mine !== token) return;
      const a = new Audio(url); current = a;
      await new Promise<void>((res, rej) => { a.onended = () => res(); a.onpause = () => res(); a.onerror = () => rej(new Error("audio")); a.play().catch(rej); });
    } catch {
      if (mine !== token) return;
      const want = lang() === "hinglish" ? "hi" : lang().slice(0, 2), v = typeof speechSynthesis === "undefined" ? undefined : speechSynthesis.getVoices().find((x) => x.lang.startsWith(want));
      if (!v) { await readTime(); return; }
      const u = new SpeechSynthesisUtterance(speech); u.voice = v; u.lang = v.lang; u.rate = 1.1; u.pitch = who === "aunty" ? 1.25 : 0.85;
      await Promise.race([new Promise<void>((r) => { u.onend = () => r(); u.onerror = () => r(); speechSynthesis.speak(u); }), new Promise<void>((r) => setTimeout(r, 7000))]);
    }
  } finally { if (mine === token) { live.speaking = null; current = null; duck(false); } }
}
export const sayLine = (id: LineId) => play(LINES[id].who, voice.muted ? null : lineUrl(id), lineSpeech(id));
export const sayReply = (who: Who, r: { text: string; audio: string | null }) => play(who, r.audio ? Promise.resolve(`data:audio/mpeg;base64,${r.audio}`) : null, r.text);

export type Recording = { stop: () => void; cancel: () => void; talking: () => boolean; done: Promise<Blob | null> };
/** The mic is opened once and each clip ends by itself when the player stops talking. */
export class Mic {
  private stream: MediaStream | null = null; private ctx: AudioContext | null = null; private an: AnalyserNode | null = null;
  async open() {
    if (this.stream) return;
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    this.ctx = new AudioContext(); this.an = this.ctx.createAnalyser(); this.an.fftSize = 1024;
    this.ctx.createMediaStreamSource(this.stream).connect(this.an);
  }
  get ready() { return !!this.stream; }
  level(): number { if (!this.an) return 0; const b = new Float32Array(this.an.fftSize); this.an.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.sqrt(s / b.length); }
  /** Up to 8 s to start talking, then until a 1.5 s pause. Resolves null only if the mic picked up nothing at all. */
  record(onLevel: (l: number) => void, open = false): Recording {
    if (!this.stream) return { stop: () => {}, cancel: () => {}, talking: () => false, done: Promise.resolve(null) };
    // `open` listens in the background of the workout: no beeps, the train keeps its sound, and a silent clip is dropped.
    void this.ctx?.resume(); if (!open) { sfx.mic(true); listening(true); } // the train goes quiet so it is never mistaken for the player
    const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(this.stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 64000 });
    const chunks: Blob[] = []; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const vad = new Vad(open ? VAD_OPEN : undefined), t0 = performance.now(); let last = t0, cancelled = false, manual = false;
    const end = () => { clearInterval(timer); if (rec.state !== "inactive") rec.stop(); };
    const done = new Promise<Blob | null>((res) => { rec.onstop = () => { clearInterval(timer); onLevel(0); if (open) { if (!isSpeaking()) duck(false); } else { listening(false); if (!cancelled) sfx.mic(false); } res(!cancelled && (open ? vad.began : vad.worthSending || manual) ? new Blob(chunks, { type: (rec.mimeType || "audio/webm").split(";")[0] }) : null); }; });
    const timer = setInterval(() => {
      const now = performance.now(), l = this.level(); onLevel(Math.min(1, l * 9));
      if (!open && now - t0 < 250) { last = now; return; } // our own "mic on" sound
      const was = vad.began, heard = vad.push(l, now - last); last = now;
      if (open && !was && vad.began) duck(true); // hear the player better
      if (heard === "done" || heard === "silent") end();
    }, 40);
    rec.start(200);
    return { stop: () => { manual = true; end(); }, cancel: () => { cancelled = true; end(); }, talking: () => vad.began && rec.state !== "inactive", done };
  }
  close() { this.stream?.getTracks().forEach((t) => t.stop()); void this.ctx?.close(); this.stream = null; this.ctx = null; }
}
