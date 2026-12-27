// Where the camera picture sits on the screen. It never moves and never zooms: the player keeps one size for the whole ride.
import type { Body } from "./body";

/** The camera picture is drawn `z` screens tall, starting `y` screens from the top. */
export type View = { z: number; y: number };
/** Set by the shape of the screen only. A strip at the top stays free for the route, one at the bottom for the coaching line. */
export const viewFor = (w: number, h: number): View => (w < h * 0.9 ? { z: 0.8, y: 0.1 } : { z: 0.86, y: 0.075 });

/** Choosing with a raised hand, for a player who stands too far away to tap. Hands must come down first, so an old gesture never answers a new question. */
export class HandPick {
  private armed = false; private side: 0 | 1 | null = null; private ms = 0;
  static HOLD_MS = 1200;
  reset() { this.armed = false; this.side = null; this.ms = 0; }
  /** Returns the chosen side once: 0 is the hand on the left of the screen. */
  next(b: Body | null, dt: number): 0 | 1 | null {
    if (!b) { this.side = null; this.ms = 0; return null; }
    const up = (k: "l" | "r") => b[`${k}Wri`].v > 0.5 && b[`${k}Wri`].y < b.nose.y, l = up("l"), r = up("r");
    if (!l && !r) { this.armed = true; this.side = null; this.ms = 0; return null; }
    const side = l && r ? null : l ? 0 : 1;
    if (!this.armed || side === null) { this.side = null; this.ms = 0; return null; }
    if (side !== this.side) { this.side = side; this.ms = 0; }
    if ((this.ms += dt) < HandPick.HOLD_MS) return null;
    this.reset(); return side;
  }
  get now(): { side: 0 | 1; fill: number } | null { return this.side === null ? null : { side: this.side, fill: Math.min(1, this.ms / HandPick.HOLD_MS) }; }
}
