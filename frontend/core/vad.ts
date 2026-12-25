// Decides when the player has started and finished talking. Pure, so it can be tested without a mic.
export type Heard = "waiting" | "talking" | "done" | "silent";
export const VAD = { waitMs: 8000, maxMs: 14000, pauseMs: 1500, voicedMs: 120, minLevel: 0.005, gapMs: 600, restart: false };
/** For listening during the whole workout: stomping and breathing are not speech, so it asks for a clearer, longer sound. */
export const VAD_OPEN = { waitMs: 4000, maxMs: 10000, pauseMs: 900, voicedMs: 280, minLevel: 0.012, gapMs: 300, restart: true };

export class Vad {
  private levels: number[] = []; private voiced = 0; private quiet = 0; private t = 0; private talkT = 0; private peak = 0;
  began = false;
  constructor(private o: typeof VAD = VAD) {}

  /** The room's own noise: the quiet tenth of everything heard so far. Speech always has gaps, so it never counts as noise. */
  get floor(): number {
    const s = [...this.levels].sort((a, b) => a - b);
    return Math.min(0.03, s[Math.floor(s.length * 0.1)] ?? 0);
  }
  push(level: number, dt: number): Heard {
    this.t += dt; this.levels.push(level); this.peak = Math.max(this.peak, level);
    const start = Math.max(this.o.minLevel, this.floor * 2), loud = level > (this.began ? start * 0.7 : start);
    if (loud) { this.voiced += dt; this.quiet = 0; } else this.quiet += dt;
    if (!this.began) {
      if (this.quiet > this.o.gapMs) this.voiced = 0; // a door or a cough, not a sentence
      if (this.voiced >= this.o.voicedMs) this.began = true;
      else return this.t >= this.o.waitMs && !(this.o.restart && this.voiced > 0) ? "silent" : "waiting";
    }
    this.talkT += dt;
    return this.quiet >= this.o.pauseMs || this.talkT >= this.o.maxMs ? "done" : "talking";
  }
  /** Even when we never noticed a start, a clip with some sound in it is worth sending. */
  get worthSending(): boolean { return this.began || this.peak > Math.max(0.004, this.floor * 1.6); }
}
