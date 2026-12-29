// Character voices and the microphone. One voice at a time, and never listen while someone is speaking.
import { lang, lineSpeech } from "@/core/i18n";
import { LINES, type LineId, type Who } from "@/core/lines";
import { VAD_OPEN, Vad } from "@/core/vad";
import { live } from "@/three/live";
import { onSound, route, sound } from "./devices";
import { FEEL, clipOf, type Hing } from "@/core/saga.hinglish";
import { duck, listening, sfx, stageVoice } from "./sound";

let current: HTMLAudioElement | null = null;
let token = 0;
const cache = new Map<string, Promise<string>>();
const loud = (a: HTMLAudioElement) => { a.volume = sound().volume; a.muted = sound().muted; };
onSound((s, changed) => { if (current) { loud(current); if ("speaker" in changed) void route(current, s.speaker); } });

/** The browser's own voices load late, so ask for them early. */
if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices();
/** A free voice from the browser. Without a Hindi one, an Indian English voice reads the Hinglish spelling. */
function deviceVoice(speech: string, roman?: string, l: string = lang()): { v: SpeechSynthesisVoice; text: string } | null {
  if (typeof speechSynthesis === "undefined") return null;
  const all = speechSynthesis.getVoices(), find = (x: string) => all.find((v) => v.lang.replace("_", "-").startsWith(x)), v = find(l === "hinglish" ? "hi" : l.split("-")[0]);
  if (v) return { v, text: speech };
  const en = l === "hinglish" && roman ? find("en-IN") : undefined;
  return en ? { v: en, text: roman! } : null;
}

function lineUrl(id: LineId): Promise<string> {
  const l = lang(), key = `${l}/${id}`; let p = cache.get(key);
  if (!p) {
    p = fetch(`/api/line/${id}?lang=${l}`).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return URL.createObjectURL(await r.blob()); });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}
export const preload = (ids: LineId[]) => { for (const id of ids) if (!LINES[id].device) void lineUrl(id).catch(() => {}); };
export const isSpeaking = () => live.speaking !== null;
export function hush() {
  token++; current?.pause(); current = null; live.speaking = null; duck(false);
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

/** Speak and resolve when the line ends. Falls back to a browser voice in the same language, then to silence with the text on screen. */
async function play(who: Who | null, src: Promise<string> | null, speech: string, roman?: string, l?: string, act?: Hing): Promise<void> {
  hush();
  const mine = ++token;
  live.speaking = who; duck(true);
  const readTime = () => new Promise<void>((r) => setTimeout(r, 900 + speech.length * 45));
  try {
    try {
      if (!src) throw new Error("no audio");
      const url = await Promise.race([src, new Promise<never>((_, no) => setTimeout(() => no(new Error("slow")), 3500))]);
      if (mine !== token) return;
      const a = new Audio(url); current = a; loud(a); if (!act || !stageVoice(a, act.who === "voice" ? "phone" : act.who === "text" || act.feel === "eerie" ? "far" : "near")) await route(a); if (mine !== token) return;
      await new Promise<void>((res, rej) => { a.onended = () => res(); a.onpause = () => res(); a.onerror = () => rej(new Error("audio")); a.play().catch(rej); });
    } catch {
      if (mine !== token) return;
      const d = deviceVoice(speech, roman, l);
      if (!d) { await readTime(); return; }
      const u = new SpeechSynthesisUtterance(d.text); u.voice = d.v; u.lang = d.v.lang; u.rate = 1.1; u.volume = sound().muted ? 0 : sound().volume; u.pitch = who === "aunty" ? 1.25 : 0.85; if (act) { u.rate = FEEL[act.feel].rate; u.pitch *= FEEL[act.feel].pitch; }
      await Promise.race([new Promise<void>((r) => { u.onend = () => r(); u.onerror = () => r(); speechSynthesis.speak(u); }), new Promise<void>((r) => setTimeout(r, act ? 14000 : 7000))]);
    }
  } finally { if (mine === token) { live.speaking = null; current = null; duck(false); } }
}
export const sayLine = (id: LineId) => play(LINES[id].who, LINES[id].device ? null : lineUrl(id), lineSpeech(id), LINES[id].text);
export const sayReply = (who: Who, r: { text: string; audio: string | null }) => play(who, r.audio ? Promise.resolve(`data:audio/mpeg;base64,${r.audio}`) : null, r.text);

/** Hinglish words read by the browser for free, whatever language the screen is in. */
export const sayAloud = (who: Who, text: string, speech: string) => play(who, null, speech, text, "hinglish");

const clips = new Map<string, Promise<string>>();
function clip(url: string): Promise<string> {
  let p = clips.get(url);
  if (!p) { p = fetch(url).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return URL.createObjectURL(await r.blob()); }); p.catch(() => clips.delete(url)); clips.set(url, p); }
  return p;
}
export const preloadClips = (urls: string[]) => { for (const u of urls) void clip(u).catch(() => {}); };
/** Story Mode in Hinglish: a saved recording, or the browser's voice when there is none. Never our server. The promise ends after the line's own silence. */
export async function perform(who: Who | null, l: Hing): Promise<void> {
  const url = clipOf(l); await play(who, url ? clip(url) : null, l.speech, l.text, "hinglish", l); await new Promise((r) => setTimeout(r, FEEL[l.feel].pause));
}

/** Story Mode's narrator in English: always the browser's own voice, never our server. Resolves when the line ends, or at once when there is no voice. `who` moves that character's lips. */
export async function narrate(who: Who | null, text: string, pitch = 1, rate = 1): Promise<void> {
  hush(); const mine = ++token; if (typeof speechSynthesis === "undefined" || sound().muted || !sound().volume) return;
  const all = speechSynthesis.getVoices(), find = (x: string) => all.find((v) => v.lang.replace("_", "-").startsWith(x)), v = find("en-IN") ?? find("en-GB") ?? find("en"); if (!v) return;
  live.speaking = who; duck(true);
  const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.pitch = pitch; u.rate = rate; u.volume = sound().volume;
  await Promise.race([new Promise<void>((r) => { u.onend = () => r(); u.onerror = () => r(); speechSynthesis.speak(u); }), new Promise<void>((r) => setTimeout(r, 1500 + text.length * 95))]);
  if (mine === token) { live.speaking = null; duck(false); }
}

export type Recording = { stop: () => void; cancel: () => void; talking: () => boolean; done: Promise<Blob | null> };
/** The mic is opened once and each clip ends by itself when the player stops talking. */
export class Mic {
  private stream: MediaStream | null = null; private ctx: AudioContext | null = null; private an: AnalyserNode | null = null;
  private src: MediaStreamAudioSourceNode | null = null; private rec: Recording | null = null; private off = false; private closed = false; private turn = 0;
  private unwatch = onSound((_, changed) => { if ("mic" in changed && this.stream) void this.swap(); });
  private plugged = () => { if (!sound().mic && this.stream) void this.swap(); }; // headphones went in or out, and we follow the computer
  async open() {
    if (this.stream) return;
    await this.connect(); this.ctx?.resume();
    navigator.mediaDevices.addEventListener?.("devicechange", this.plugged);
  }
  private async connect() {
    const mine = ++this.turn, want = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, id = sound().mic;
    // The chosen mic may be unplugged today. Then use the usual one.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: id ? { ...want, deviceId: { exact: id } } : want }).catch((e) => { if (id && (e as Error).name !== "NotAllowedError") return navigator.mediaDevices.getUserMedia({ audio: want }); throw e; });
    if (this.closed || mine !== this.turn) { stream.getTracks().forEach((t) => t.stop()); return; }
    const old = this.stream; this.rec?.cancel(); this.src?.disconnect(); this.stream = stream;
    if (!this.ctx) { this.ctx = new AudioContext(); this.an = this.ctx.createAnalyser(); this.an.fftSize = 1024; }
    this.src = this.ctx.createMediaStreamSource(stream); this.src.connect(this.an!); this.mute(this.off);
    for (const t of stream.getAudioTracks()) t.onended = () => { if (this.stream === stream) void this.swap(); }; // pulled out mid-ride
    old?.getTracks().forEach((t) => t.stop());
  }
  private swap() { return this.connect().catch((e) => console.warn(e)); }
  /** A muted mic hears nothing at all: the browser sends silence. */
  mute(off: boolean) { this.off = off; if (off) this.rec?.cancel(); this.stream?.getAudioTracks().forEach((t) => { t.enabled = !off; }); }
  get ready() { return !!this.stream; }
  level(): number { if (!this.an) return 0; const b = new Float32Array(this.an.fftSize); this.an.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.sqrt(s / b.length); }
  /** Up to 8 s to start talking, then until a 1.5 s pause. Resolves null only if the mic picked up nothing at all. */
  record(onLevel: (l: number) => void, open = false): Recording {
    if (!this.stream?.active) return { stop: () => {}, cancel: () => {}, talking: () => false, done: new Promise((r) => setTimeout(() => r(null), 500)) }; // unplugged, and no other mic yet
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
    return this.rec = { stop: () => { manual = true; end(); }, cancel: () => { cancelled = true; end(); }, talking: () => vad.began && rec.state !== "inactive", done };
  }
  close() { this.closed = true; this.unwatch(); navigator.mediaDevices.removeEventListener?.("devicechange", this.plugged); this.stream?.getTracks().forEach((t) => t.stop()); void this.ctx?.close(); this.stream = null; this.ctx = null; }
}
