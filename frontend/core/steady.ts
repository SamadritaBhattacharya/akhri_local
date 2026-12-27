// Takes the shake out of tracked points without making them late. This is a "one euro" filter (Casiez, Roussel and Vogel, 2012):
// it smooths hard while a point is nearly still, and lets go as soon as it really moves.
import type { Body, Joint } from "./body";

const pull = (dt: number, hz: number) => 1 - Math.exp(-2 * Math.PI * hz * dt);
const GAP_MS = 600; // after a longer gap the old place means nothing

export class Steady {
  private x: number | null = null; private speed = 0;
  /** `still` is the smoothing at rest in Hz, lower is calmer. `follow` is how quickly it lets go when things move. */
  constructor(private still: number, private follow: number) {}
  next(v: number, ms: number, trust = 1): number {
    if (this.x === null || ms > GAP_MS) { this.x = v; this.speed = 0; return v; }
    const dt = Math.max(1, ms) / 1000, was = this.x;
    this.speed += ((v - was) / dt - this.speed) * pull(dt, 1.5);
    return (this.x = was + (v - was) * pull(dt, this.still + this.follow * Math.abs(this.speed)) * trust);
  }
}

/** Every joint of the player, steadied. A point the tracker is only guessing at moves slowly, so it cannot throw a rep off. */
export class SteadyBody {
  private pts: Partial<Record<Joint, [Steady, Steady]>> = {};
  next(b: Body, ms: number): Body {
    const out = {} as Body;
    for (const j of Object.keys(b) as Joint[]) {
      const [x, y] = (this.pts[j] ??= [new Steady(2.2, 14), new Steady(2.2, 14)]), p = b[j], trust = p.v < 0.3 ? 0.35 : 1;
      out[j] = { x: x.next(p.x, ms, trust), y: y.next(p.y, ms, trust), v: p.v };
    }
    return out;
  }
  reset() { this.pts = {}; }
}
