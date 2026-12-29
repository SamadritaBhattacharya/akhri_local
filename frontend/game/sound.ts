// All sound effects are made with Web Audio. Only the landing page's sound is a file.
import type { Feel } from "@/core/saga.hinglish";
import { onSound, route, sound } from "./devices";

let ctx: BaseAudioContext | null = null;
let out: GainNode | null = null; // everything
let room: GainNode | null = null; // the echo of a train coach
let noise: AudioBuffer | null = null;
let hall: GainNode | null = null; // Story Mode voices: their own echo, never turned down
let score: GainNode | null = null; // Story Mode music
let talking = false, mic = false;

const loud = () => (sound().muted ? 0 : sound().volume);
function build(c: BaseAudioContext) {
  ctx = c; out = c.createGain(); out.gain.value = 0.6 * loud();
  const comp = c.createDynamicsCompressor(); out.connect(comp); comp.connect(c.destination);
  noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = Math.floor(c.sampleRate * 1.1), ir = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const r = ir.getChannelData(ch); for (let i = 0; i < n; i++) r[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; }
  const echo = c.createConvolver(); echo.buffer = ir; room = c.createGain(); room.gain.value = 0.35; room.connect(echo); echo.connect(out);
  const far = c.createConvolver(); far.buffer = ir; hall = c.createGain(); hall.connect(far); far.connect(c.destination);
  score = c.createGain(); score.gain.value = 0.6 * loud(); score.connect(comp);
}
export function audio(): BaseAudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) { build(new AudioContext()); void route(ctx); }
  if (ctx instanceof AudioContext && ctx.state === "suspended") void ctx.resume();
  return ctx;
}
/** For checking the sounds without speakers: draw them into a buffer instead. */
export async function renderSfx(name: keyof typeof sfx, seconds = 3): Promise<Float32Array> {
  const keep = { ctx, out, room, noise, hall, score }, c = new OfflineAudioContext(1, 44100 * seconds, 44100);
  build(c); (sfx[name] as () => void)();
  ({ ctx, out, room, noise, hall, score } = keep);
  return (await c.startRendering()).getChannelData(0);
}

const level = () => { if (score && ctx) score.gain.setTargetAtTime((mic ? 0.0001 : talking ? 0.36 : 0.6) * loud(), ctx.currentTime, 0.25); return out && ctx && out.gain.setTargetAtTime((mic ? 0.0001 : talking ? 0.12 : 0.6) * loud(), ctx.currentTime, mic ? 0.03 : 0.08); };
onSound((s, changed) => { level(); if ("speaker" in changed) void route(ctx, s.speaker); });
/** Turn effects down while someone is talking. */
export function duck(on: boolean) { talking = on; level(); }
/** Go silent while the mic is open, so the speakers never drown out the player. */
export function listening(on: boolean) { if (on) setTimeout(() => { if (mic) level(); }, 180); mic = on; if (!on) level(); }

/** One note. `wet` sends some of it to the coach echo. */
function tone(f: number, at: number, len: number, vol: number, type: OscillatorType = "sine", to = f, wet = 0) {
  const c = audio(); if (!c || !out) return;
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(out); if (wet && room) { const w = c.createGain(); w.gain.value = wet; g.connect(w); w.connect(room); }
  o.start(t); o.stop(t + len + 0.02);
}
function hiss(at: number, len: number, vol: number, freq: number, q = 1, wet = 0, to = freq) {
  const c = audio(); if (!c || !out || !noise) return;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
  s.buffer = noise; s.loop = true; f.type = "bandpass"; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + len); f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f); f.connect(g); g.connect(out); if (wet && room) { const w = c.createGain(); w.gain.value = wet; g.connect(w); w.connect(room); }
  s.start(t, Math.random() * 1.5); s.stop(t + len + 0.05);
}
/** A struck bell: a few uneven overtones that fade at different speeds. */
const bell = (f: number, at: number, len: number, vol: number) => [[1, 1], [2.01, 0.45], [2.98, 0.22], [4.2, 0.1]].forEach(([k, v]) => tone(f * k, at, len / Math.sqrt(k), vol * v, "sine", f * k, 0.6));
const dhol = (at: number, vol = 0.45) => { tone(125, at, 0.28, vol, "sine", 48); hiss(at, 0.035, vol * 0.3, 350); };
const taali = (at: number, vol: number) => hiss(at, 0.07, vol, 1100 + Math.random() * 1100, 1.4, 0.5);
const crowd = (at: number, len: number, vol: number) => { for (let i = 0; i < len * 38; i++) taali(at + Math.random() * len, vol * (0.4 + Math.random() * 0.6)); };

export const sfx = {
  /** Two coins dropping. Climbs one note at a time with the combo. */
  coin: (combo = 0) => { const f = 1046 * 2 ** ((Math.min(combo, 12) % 13) / 12); bell(f, 0, 0.18, 0.26); bell(f * 1.335, 0.07, 0.45, 0.3); hiss(0, 0.02, 0.1, 6500, 2); },
  bad: () => { tone(196, 0, 0.16, 0.2, "triangle", 150); tone(147, 0.14, 0.3, 0.22, "triangle", 92); },
  beep: (hi = false) => { tone(hi ? 1320 : 880, 0, 0.12, 0.3, "square"); tone(hi ? 1320 : 880, 0, 0.14, 0.3); },
  /** The two-tone electric train horn, with a slight wobble between the pipes. */
  horn: () => { for (const [at, len] of [[0, 0.45], [0.58, 1.15]]) for (const f of [311, 313.2, 370, 466, 469]) tone(f, at, len, 0.075, "sawtooth", f * 0.988, 0.7); },
  brake: () => { hiss(0, 1.5, 0.16, 3400, 7, 0.5, 1900); tone(2350, 0, 1.2, 0.025, "sine", 1500, 0.8); hiss(1.35, 0.6, 0.26, 1600, 0.6, 0.4, 500); tone(70, 1.3, 0.3, 0.3, "sine", 40); },
  /** The station bell before an announcement. */
  chime: () => [659, 523, 587, 392].forEach((f, i) => bell(f, i * 0.32, 1.1, 0.2)),
  win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.35, 0.15, "triangle", f, 0.5)); [1047, 1319, 1568].forEach((f) => tone(f, 0.38, 0.7, 0.09, "triangle", f, 0.6)); [0, 0.18, 0.27, 0.38].forEach((t) => dhol(t)); },
  cheer: () => { crowd(0, 1.7, 0.16); hiss(0, 1.5, 0.12, 900, 1.2, 0.6, 1500); [0, 0.25, 0.375, 0.5, 0.75, 0.875, 1].forEach((t) => dhol(t, 0.38)); },
  lose: () => { [392, 370, 349, 294].forEach((f, i) => tone(f, i * 0.24, i === 3 ? 0.9 : 0.26, 0.16, "sawtooth", i === 3 ? f * 0.86 : f, 0.5)); dhol(0.72, 0.5); },
  whoosh: () => { hiss(0, 0.6, 1.1, 500, 0.8, 0.5, 2600); hiss(0.15, 0.5, 0.5, 700, 1.2, 0.6); },
  /** Cash register, for the shop. */
  till: () => { hiss(0, 0.05, 0.3, 2500, 1.5); hiss(0.09, 0.05, 0.3, 3200, 1.5); bell(2093, 0.17, 0.8, 0.2); bell(2637, 0.2, 0.7, 0.12); },
  /** Chai poured from high up into a glass. */
  chai: () => { hiss(0, 1.1, 0.5, 900, 3, 0.2, 2100); for (let i = 0; i < 14; i++) tone(500 + i * 45 + Math.random() * 120, i * 0.075, 0.06, 0.05, "sine", 800 + i * 50); bell(2900, 1.15, 0.3, 0.08); },
  whistle: () => { for (let i = 0; i < 9; i++) tone(i % 2 ? 2500 : 2750, i * 0.05, 0.055, 0.12, "sine", i % 2 ? 2750 : 2500, 0.5); tone(2650, 0.5, 0.4, 0.13, "sine", 2600, 0.5); },
  heart: () => { tone(62, 0, 0.14, 0.6, "sine", 42); tone(58, 0.17, 0.16, 0.45, "sine", 38); },
  doors: () => { hiss(0, 0.5, 0.2, 2400, 0.8, 0.3, 700); tone(95, 0.45, 0.16, 0.4, "sine", 50, 0.5); },
  /** A soft tick for menu buttons. */
  tap: () => { tone(1250, 0, 0.045, 0.07, "triangle", 900); hiss(0, 0.02, 0.05, 3800, 2); },
  /** A clear button click for the lobby, well above its quiet music. */
  press: () => { tone(1150, 0, 0.06, 0.34, "triangle", 720); tone(320, 0, 0.05, 0.2, "sine", 190); hiss(0, 0.02, 0.16, 3800, 2); },
  mic: (on = true) => (on ? [660, 990] : [880, 590]).forEach((f, i) => tone(f, i * 0.07, 0.1, 0.32, "sine")),
};

/** Track rhythm, dhol and the sound of the coach. Gets faster with the train and fuller with the combo. */
export class Beat {
  private timer: ReturnType<typeof setInterval> | null = null;
  private next = 0; private i = 0; private bed: { src: AudioBufferSourceNode; rumble: GainNode; wind: GainNode; hum: GainNode; pitch: BiquadFilterNode } | null = null;
  speed = 1; combo = 0; on = true;
  private startBed(c: BaseAudioContext) {
    if (!noise || !out) return;
    const src = c.createBufferSource(); src.buffer = noise; src.loop = true;
    const layer = (type: BiquadFilterType, f: number, q: number) => { const b = c.createBiquadFilter(), g = c.createGain(); b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; src.connect(b); b.connect(g); g.connect(out!); return [b, g] as const; };
    const [, rumble] = layer("lowpass", 95, 0.8), [pitch, wind] = layer("bandpass", 600, 0.7), [, hum] = layer("bandpass", 420, 1.6); // floor, air, passengers
    src.start(); this.bed = { src, rumble, wind, hum, pitch };
  }
  start() {
    const c = audio(); if (!c || this.timer) return;
    this.startBed(c); this.next = c.currentTime + 0.1;
    this.timer = setInterval(() => {
      const v = Math.min(2.5, Math.max(0, this.speed)), now = c.currentTime, b = this.bed;
      if (b) { b.rumble.gain.setTargetAtTime(v * 0.16, now, 0.4); b.wind.gain.setTargetAtTime(v * v * 0.012, now, 0.5); b.pitch.frequency.setTargetAtTime(450 + v * 420, now, 0.5); b.hum.gain.setTargetAtTime(0.012 + 0.008 * Math.sin(now * 1.7) + 0.006 * Math.sin(now * 4.3), now, 0.2); }
      if (!this.on || this.speed <= 0) { this.next = now + 0.1; return; }
      while (this.next < now + 0.15) {
        const at = Math.max(0, this.next - now), k = this.i % 8, bar = Math.floor(this.i / 8) % 4;
        const tak = (vol: number) => { hiss(at, 0.06, vol, 2300, 2.5); tone(420, at, 0.05, vol * 0.5, "triangle", 300); };
        if (k === 0 || k === 1) { hiss(at, 0.06, 0.17, 620, 3, 0.4); tone(88, at, 0.07, 0.16, "sine", 60); } // clack-clack over the rail joint
        if (k === 0 || k === 3 || (this.combo >= 5 && k === 6)) dhol(at, 0.4);
        if (k === 4 || k === 7) tak(0.14);
        if (this.combo >= 5) { if (k % 2 === 1) tak(0.07); if (k === 2 || k === 6) taali(at, 0.12); if (k % 2 === 0) tone([220, 262, 294, 262][bar] * (k === 4 ? 1.5 : 1), at, 0.22, 0.05, "sawtooth", undefined, 0.3); }
        this.i++; this.next += 60 / (92 + v * 26) / 2;
      }
    }, 40);
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; try { this.bed?.src.stop(); } catch { /* never started */ } this.bed = null; }
}

/** Puts a Story Mode voice in its place: through a phone, far away with an echo, or close. False when Web Audio is asleep, and then the file plays plainly. */
export function stageVoice(a: HTMLAudioElement, place: "phone" | "far" | "near"): boolean {
  const c = audio(); if (!(c instanceof AudioContext) || c.state !== "running" || !hall) return false;
  let n: AudioNode = c.createMediaElementSource(a);
  if (place === "phone") for (const [type, f] of [["highpass", 420], ["lowpass", 3000]] as const) { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; n.connect(b); n = b; if (type === "lowpass") { const g = c.createGain(); g.gain.value = 1.7; n.connect(g); n = g; } }
  const wet = c.createGain(); wet.gain.value = { phone: 0.4, far: 0.36, near: 0.1 }[place]; n.connect(wet); wet.connect(hall); n.connect(c.destination);
  return true;
}

const CHORDS: Record<Feel, number[][]> = { // two chords that take turns, in hertz
  warm: [[174.6, 220, 261.6, 329.6], [130.8, 196, 261.6, 293.7]], tender: [[146.8, 220, 261.6, 349.2], [116.5, 174.6, 233.1, 293.7]], sad: [[146.8, 220, 293.7, 349.2], [98, 196, 233.1, 293.7]], joy: [[130.8, 196, 329.6, 392], [174.6, 261.6, 349.2, 440]],
  comic: [[130.8, 196, 246.9, 329.6], [146.8, 220, 261.6, 349.2]], urgent: [[110, 164.8, 220, 233.1], [98, 146.8, 196, 220]], eerie: [[73.4, 110, 155.6, 220], [77.8, 116.5, 155.6, 233.1]], stern: [[73.4, 110, 146.8, 174.6], [69.3, 110, 146.8, 164.8]],
};
/** Aunty's lullaby: a few notes of one tune, heard only when it matters. */
const TUNE = [587.3, 523.3, 440, 392, 440, 349.2], SINGS: Feel[] = ["tender", "sad", "warm", "joy"], CHORD_S = 6.5;
/** A soft bed of music under the story. Every line sets its feeling. */
export class Score {
  private timer: ReturnType<typeof setInterval> | null = null; private feel: Feel = "eerie"; private turn = 0; private pads = new Set<GainNode>(); private all: GainNode | null = null;
  start() { const c = audio(); if (!c || !score || this.timer) return; this.all = c.createGain(); this.all.connect(score); this.chord(); this.timer = setInterval(() => this.chord(), CHORD_S * 1000); }
  set(feel: Feel) { if (feel === this.feel) return; this.feel = feel; this.turn = 0; if (this.timer) { clearInterval(this.timer); this.chord(); this.timer = setInterval(() => this.chord(), CHORD_S * 1000); } }
  /** 1 in the film, lower while the body works, 0 on pause. */
  volume(v: number) { if (this.all && ctx) this.all.gain.setTargetAtTime(v, ctx.currentTime, 0.4); }
  private chord() {
    const c = ctx, all = this.all; if (!c || !all) return; const now = c.currentTime, notes = CHORDS[this.feel][this.turn % 2], pad = c.createGain(), soft = c.createBiquadFilter();
    for (const p of this.pads) { p.gain.cancelScheduledValues(now); p.gain.setTargetAtTime(0, now, 0.7); } this.pads.clear(); this.pads.add(pad);
    soft.type = "lowpass"; soft.frequency.value = this.feel === "eerie" || this.feel === "stern" ? 520 : 950; soft.connect(pad); pad.connect(all); pad.gain.setValueAtTime(0, now); pad.gain.setTargetAtTime(0.055, now, 0.9);
    for (const f of notes) for (const off of [-3, 4]) { const o = c.createOscillator(); o.type = "triangle"; o.frequency.value = f; o.detune.value = off; o.connect(soft); o.start(now); o.stop(now + CHORD_S + 4); }
    if (SINGS.includes(this.feel)) for (let i = 0; i < 3; i++) this.pluck(TUNE[(this.turn * 3 + i) % TUNE.length], now + 0.8 + i * 1.05);
    this.turn++;
  }
  private pluck(f: number, at: number) {
    const c = ctx!; for (const [k, v] of [[1, 0.07], [2, 0.022], [3.01, 0.008]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * k; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + 2.2 / k); o.connect(g); g.connect(this.all!); o.start(at); o.stop(at + 2.3); }
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; this.volume(0); const a = this.all; this.all = null; this.pads.clear(); setTimeout(() => a?.disconnect(), 2500); }
}

/** The landing page's music: a stormy night ride. "The Complex" by Kevin MacLeod (CC BY 4.0), mixed with real rain, thunder, a train and a far horn.
    It is loaded only when somebody switches it on. */
export class Radio {
  static LOOP = (32 * 4 * 60) / 104; // 32 bars at 104 beats a minute; the file runs on a little, so the loop has no gap
  private static tape: Promise<AudioBuffer> | null = null;
  private src: AudioBufferSourceNode | null = null; private gain: GainNode | null = null; private wanted = false;

  /** `level` is how loud, 1 is the landing page's. */
  constructor(private level = 1) {}
  /** False when the file could not be loaded. */
  async start(): Promise<boolean> {
    const c = audio(); if (!c || !out) return false;
    if (this.wanted) return true;
    this.wanted = true;
    try {
      const tape = await (Radio.tape ??= fetch("/sounds/landing.mp3").then((r) => { if (!r.ok) throw new Error(`landing sound: ${r.status}`); return r.arrayBuffer(); }).then((b) => c.decodeAudioData(b)));
      if (!this.wanted || this.src) return true; // switched off, or off and on again, while it loaded
      const src = c.createBufferSource(), g = c.createGain(); src.buffer = tape; src.loop = true; src.loopStart = 0.1; src.loopEnd = 0.1 + Radio.LOOP;
      g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(this.level, c.currentTime + 0.25); src.connect(g); g.connect(out); src.start();
      this.src = src; this.gain = g; return true;
    } catch (e) { console.warn(e); Radio.tape = null; this.wanted = false; return false; }
  }
  stop() {
    this.wanted = false; const s = this.src, g = this.gain; this.src = this.gain = null; if (!s || !g || !ctx) return;
    g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12); s.stop(ctx.currentTime + 0.9);
  }
}
