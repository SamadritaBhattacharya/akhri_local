// Is the AI reachable? When it is not, the game says so and plays a recorded argument, instead of asking for a voice nobody can hear.
const REFUSED = new Set([401, 402, 403]); // no credits, or a wrong key: trying again at once cannot help
export class Signal {
  private until = -Infinity; private misses = 0;
  static LONG = 120_000; static SHORT = 45_000;
  /** After a while this turns false by itself, so the next call tries the real thing again. */
  isDown(now = performance.now()): boolean { return now < this.until; }
  /** One slow answer happens. Two in a row, or a clear refusal, is an outage. */
  failed(status: number, now = performance.now()) {
    this.misses++;
    if (REFUSED.has(status)) this.until = now + Signal.LONG; else if (this.misses >= 2) this.until = now + Signal.SHORT;
  }
  ok() { this.misses = 0; this.until = -Infinity; }
}
export const signal = new Signal();
