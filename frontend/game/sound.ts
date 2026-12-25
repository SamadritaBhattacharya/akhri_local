// All sound effects are made with Web Audio, so there are no files to load.
let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = false;

export function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = muted ? 0 : 0.6;
    const comp = ctx.createDynamicsCompressor(); out.connect(comp); comp.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}
export function setMuted(m: boolean) { muted = m; if (out) out.gain.value = m ? 0 : 0.6; }
/** Turn effects down while someone is talking or the mic is open. */
export function duck(on: boolean) { if (ctx && out && !muted) out.gain.setTargetAtTime(on ? 0.12 : 0.6, ctx.currentTime, 0.08); }

function tone(f: number, at: number, len: number, vol: number, type: OscillatorType = "sine", to = f) {
  const c = audio(); if (!c || !out) return;
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02);
}
function hiss(at: number, len: number, vol: number, freq: number, q = 1) {
  const c = audio(); if (!c || !out || !noise) return;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
  s.buffer = noise; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5, len + 0.05);
}
export const sfx = {
  coin: (combo = 0) => { const f = 880 * 2 ** (Math.min(combo, 12) / 12); tone(f, 0, 0.09, 0.22, "triangle"); tone(f * 1.5, 0.06, 0.2, 0.2, "triangle"); },
  bad: () => tone(170, 0, 0.22, 0.25, "sawtooth", 90),
  beep: (hi = false) => tone(hi ? 1320 : 880, 0, 0.11, 0.2, "square"),
  horn: () => { for (const f of [311, 370, 466]) { tone(f, 0, 0.5, 0.13, "sawtooth", f * 0.995); tone(f, 0.62, 0.95, 0.13, "sawtooth", f * 0.985); } },
  brake: () => { hiss(0, 1.3, 0.22, 3200, 5); tone(2100, 0, 1.1, 0.03, "sine", 900); },
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.4, 0.2, "triangle")),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.2, 0.4, 0.2, "sawtooth")),
  whoosh: () => hiss(0, 0.45, 0.3, 900, 0.7),
};

/** Track rhythm and dhol. Gets faster with the train and fuller with the combo. */
export class Beat {
  private timer: ReturnType<typeof setInterval> | null = null;
  private next = 0; private i = 0;
  speed = 1; combo = 0; on = true;
  start() {
    const c = audio(); if (!c || this.timer) return;
    this.next = c.currentTime + 0.1;
    this.timer = setInterval(() => {
      if (!this.on || this.speed <= 0) { this.next = c.currentTime + 0.1; return; }
      while (this.next < c.currentTime + 0.15) {
        const at = Math.max(0, this.next - c.currentTime), k = this.i % 8;
        const dhum = () => { tone(118, at, 0.26, 0.42, "sine", 46); hiss(at, 0.04, 0.1, 300); }, tak = (v: number) => { hiss(at, 0.06, v, 2300, 2.5); tone(420, at, 0.05, v * 0.5, "triangle", 300); };
        if (k === 0 || k === 1) hiss(at, 0.05, 0.16, 620, 3); // clack-clack over the rail joint
        if (k === 0 || k === 3 || (this.combo >= 5 && k === 6)) dhum();
        if (k === 4 || k === 7) tak(0.14);
        if (this.combo >= 5 && k % 2 === 1) tak(0.07);
        this.i++; this.next += 60 / (92 + Math.min(2.5, this.speed) * 26) / 2;
      }
    }, 40);
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
}
