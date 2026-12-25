// Character voices and the microphone. One voice at a time, and never listen while someone is speaking.
import { LINES, type LineId, type Who } from "@/core/lines";
import { live } from "@/three/live";
import { duck } from "./sound";

let current: HTMLAudioElement | null = null;
let token = 0;
const cache = new Map<string, Promise<string>>();
export const voice = { muted: false };

function lineUrl(id: LineId): Promise<string> {
  let p = cache.get(id);
  if (!p) {
    p = fetch(`/api/line/${id}`).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return URL.createObjectURL(await r.blob()); });
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
}
export const preload = (ids: LineId[]) => { for (const id of ids) void lineUrl(id).catch(() => {}); };
export const isSpeaking = () => live.speaking !== null;
export function hush() {
  token++; current?.pause(); current = null; live.speaking = null; duck(false);
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

/** Speak and resolve when the line ends. Falls back to the browser's Hindi voice, then to silence with the text on screen. */
async function play(who: Who, src: Promise<string> | null, speech: string): Promise<void> {
  hush();
  const mine = ++token;
  live.speaking = who; duck(true);
  const readTime = () => new Promise<void>((r) => setTimeout(r, 900 + speech.length * 45));
  try {
    if (voice.muted) { await readTime(); return; }
    try {
      if (!src) throw new Error("no audio");
      const url = await Promise.race([src, new Promise<never>((_, no) => setTimeout(() => no(new Error("slow")), 2500))]);
      if (mine !== token) return;
      const a = new Audio(url); current = a;
      await new Promise<void>((res, rej) => { a.onended = () => res(); a.onpause = () => res(); a.onerror = () => rej(new Error("audio")); a.play().catch(rej); });
    } catch {
      if (mine !== token) return;
      const v = typeof speechSynthesis === "undefined" ? undefined : speechSynthesis.getVoices().find((x) => x.lang.startsWith("hi"));
      if (!v) { await readTime(); return; }
      const u = new SpeechSynthesisUtterance(speech); u.voice = v; u.lang = v.lang; u.rate = 1.1; u.pitch = who === "aunty" ? 1.25 : 0.85;
      await Promise.race([new Promise<void>((r) => { u.onend = () => r(); u.onerror = () => r(); speechSynthesis.speak(u); }), new Promise<void>((r) => setTimeout(r, 7000))]);
    }
  } finally { if (mine === token) { live.speaking = null; current = null; duck(false); } }
}
export const sayLine = (id: LineId) => play(LINES[id].who, voice.muted ? null : lineUrl(id), LINES[id].speech);
export const sayReply = (who: Who, r: { text: string; audio: string | null }) => play(who, r.audio ? Promise.resolve(`data:audio/mpeg;base64,${r.audio}`) : null, r.text);

/** The mic is opened once and each clip ends by itself when the player stops talking. */
export class Mic {
  private stream: MediaStream | null = null; private ctx: AudioContext | null = null; private an: AnalyserNode | null = null;
  async open() {
    if (this.stream) return;
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    this.ctx = new AudioContext(); this.an = this.ctx.createAnalyser(); this.an.fftSize = 1024;
    this.ctx.createMediaStreamSource(this.stream).connect(this.an);
  }
  get ready() { return !!this.stream; }
  level(): number { if (!this.an) return 0; const b = new Float32Array(this.an.fftSize); this.an.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.sqrt(s / b.length); }
  /** Up to 8 s to start talking and 9 s of talking. Resolves null if nothing was said. */
  record(onLevel: (l: number) => void): { stop: () => void; cancel: () => void; done: Promise<Blob | null> } {
    if (!this.stream) return { stop: () => {}, cancel: () => {}, done: Promise.resolve(null) };
    void this.ctx?.resume();
    const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined);
    const chunks: Blob[] = []; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const t0 = performance.now(); let floor = 0.008, n = 0, loud = 0, began = 0, last = 0, cancelled = false, manual = false;
    const end = () => { clearInterval(timer); if (rec.state !== "inactive") rec.stop(); };
    const done = new Promise<Blob | null>((res) => { rec.onstop = () => { clearInterval(timer); onLevel(0); res(!cancelled && (began || manual) ? new Blob(chunks, { type: (rec.mimeType || "audio/webm").split(";")[0] }) : null); }; });
    const timer = setInterval(() => {
      const now = performance.now(), l = this.level(); onLevel(Math.min(1, l * 9));
      if (now - t0 < 300) { floor = (floor * n + l) / (n + 1); n++; return; }
      if (l > Math.max(0.016, Math.min(floor, 0.03) * 2.6)) { if (++loud > 3) { began ||= now; last = now; } } else loud = 0;
      if ((began && (now - last > 1100 || now - began > 9000)) || (!began && now - t0 > 8000)) end();
    }, 40);
    rec.start(200);
    return { stop: () => { manual = true; end(); }, cancel: () => { cancelled = true; end(); }, done };
  }
  close() { this.stream?.getTracks().forEach((t) => t.stop()); void this.ctx?.close(); this.stream = null; this.ctx = null; }
}
