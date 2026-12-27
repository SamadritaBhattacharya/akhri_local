// Fits the outline to the player: their size, their distance, their place. It keeps fitting during the ride.
import { dist, feetSeen, measure, mid, standingStraight, visible, type Body, type Stand, type XY } from "./body";

const FIT_MS = 1200; // how long to stand still at the start
const FEET_MS = 2000; // how long to ask for the feet before playing without them
const ease = (dt: number, ms: number) => 1 - Math.exp(-dt / ms);
function blend(a: Stand, b: Stand, t: number): Stand {
  const out = {} as Stand;
  for (const k of Object.keys(b) as (keyof Stand)[]) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

/** A measurement that still makes sense when the legs are out of the picture: guess them from the upper body. */
export function roughStand(b: Body, feet: boolean): Stand {
  const s = measure(b, feet);
  if (visible(b)) return s;
  const leg = s.torso * 1.6;
  return { ...s, leg, footY: s.hipY + leg, kneeY: s.hipY + leg / 2, stance: s.hipW / 2 };
}

export class Fitter {
  /** The player's measurements, once known. */
  stand: Stand | null = null;
  still = 0; calm = false;
  /** How long the legs have been clear while the feet were out of the picture. */
  footless = 0;
  feetIn = false; private sure = 0;
  private live: Stand | null = null; private slow: XY[] | null = null; private feet: XY | null = null; private shape = 1; private calmMs = 0;
  private size: { torso: number; shoW: number } | null = null; private resizing = false;

  /** Ankles at the edge of the picture flicker in and out, so decide slowly whether the feet are there. */
  private see(b: Body, dt: number) {
    this.sure += ((feetSeen(b) ? 1 : 0) - this.sure) * ease(dt, 300);
    this.feetIn = this.sure > 0.8 || (this.feetIn && this.sure > 0.3);
  }

  /** Calm means the shoulders, hips and knees are close to where they were a moment ago. Walking and reps are not calm. */
  private watch(b: Body, dt: number) {
    const now = [mid(b.lSho, b.rSho), mid(b.lHip, b.rHip), b.lKne, b.rKne];
    const slow = (this.slow ??= now.map((p) => ({ x: p.x, y: p.y }))), t = ease(dt, 300);
    slow.forEach((p, i) => { p.x += (now[i].x - p.x) * t; p.y += (now[i].y - p.y) * t; });
    this.calm = Math.max(...now.map((p, i) => dist(p, slow[i]))) < measure(b).torso * 0.06;
    this.calmMs = this.calm ? this.calmMs + dt : 0;
  }

  /** Before the ride: the outline slides onto the player, then fills while they stand still. True when measured. */
  first(b: Body | null, dt: number, guide: Stand): { outline: Stand; ok: boolean; done: boolean } {
    if (b) { this.watch(b, dt); this.see(b, dt); } else { this.slow = null; this.calm = false; }
    this.live = blend(this.live ?? guide, b ? roughStand(b, this.feetIn) : guide, ease(dt, b ? 140 : 700));
    const feet = !!b && this.feetIn;
    this.footless = !feet && b && visible(b) ? this.footless + dt : Math.max(0, this.footless - dt * 0.5); // one lucky frame does not mean the feet are in view
    const ok = !!b && this.calm && standingStraight(b, this.feetIn);
    this.still = ok ? this.still + dt : Math.max(0, this.still - dt * 2); // one shaky frame does not start it all again
    if (this.still < FIT_MS || !ok || !(feet || this.noFeet)) return { outline: this.live, ok, done: false };
    this.stand = this.live; this.shape = this.live.leg / this.live.torso; this.feet = { x: this.live.cx, y: this.live.footY }; this.calmMs = 0;
    return { outline: this.live, ok, done: true };
  }

  /** During the ride: follow the feet, and measure again whenever the player stands tall and still. */
  follow(b: Body | null, dt: number, mayMeasure: boolean): Stand | null {
    const s = this.stand; if (!s || !b) return s && this.placed();
    this.watch(b, dt); this.see(b, dt);
    if (this.feetIn && feetSeen(b)) {
      const f = (this.feet ??= { x: s.cx, y: s.footY }), t = ease(dt, 160);
      f.x += ((b.lAnk.x + b.rAnk.x) / 2 - f.x) * t; f.y += (Math.max(b.lAnk.y, b.rAnk.y) - f.y) * t; // the lower foot is the one on the floor
    } else if (this.feet && visible(b)) this.feet.x += ((b.lKne.x + b.rKne.x) / 2 - this.feet.x) * ease(dt, 220);
    if (standingStraight(b, this.feetIn)) this.resize(b, dt); // bent over, the shoulders look wider than they are, and the outline must not grow for that
    if (mayMeasure && this.calmMs > 350 && standingStraight(b, this.feetIn)) {
      const s = this.stand!, m = measure(b, this.feetIn), sameFloor = Math.abs(m.footY - s.footY) < s.leg * 0.04;
      // A shallow squat held still must never become the new "standing".
      const tall = m.leg / m.torso > this.shape * 0.94 && (!sameFloor || (m.hipY - s.hipY) / s.leg < 0.06);
      if (tall) this.stand = blend(s, m, ease(dt, 350));
    }
    return this.placed();
  }
  /** Moving closer or further away changes the whole body's size, even in the middle of a set. */
  private resize(b: Body, dt: number) {
    const m = measure(b), z = (this.size ??= { torso: m.torso, shoW: m.shoW }), t = ease(dt, 350), s = this.stand!;
    z.torso += (m.torso - z.torso) * t; z.shoW += (m.shoW - z.shoW) * t;
    // Leaning shortens the back and turning narrows the shoulders. Only distance changes both, so trust the larger one.
    const by = Math.max(z.torso / s.torso, z.shoW / s.shoW) - 1;
    if (Math.abs(by) > 0.15) this.resizing = true; else if (Math.abs(by) < 0.03) this.resizing = false;
    if (!this.resizing || !this.feet) return;
    const k = 1 + by * ease(dt, 200), f = this.feet, up = (y: number) => f.y + (y - s.footY) * k;
    this.stand = { cx: f.x, footY: f.y, kneeY: up(s.kneeY), hipY: up(s.hipY), shoY: up(s.shoY), noseY: up(s.noseY), hipW: s.hipW * k, shoW: s.shoW * k, leg: s.leg * k, torso: s.torso * k, arm: s.arm * k, stance: s.stance * k };
  }
  /** The measurements, moved to where the player's feet are now. */
  private placed(): Stand {
    const s = this.stand!, f = this.feet ?? { x: s.cx, y: s.footY }, dy = f.y - s.footY;
    return { ...s, cx: f.x, footY: f.y, kneeY: s.kneeY + dy, hipY: s.hipY + dy, shoY: s.shoY + dy, noseY: s.noseY + dy };
  }
  /** We asked for the feet and they are still out of the picture, so play from the knees. */
  get noFeet() { return this.footless > FEET_MS; }
  get filled() { return Math.min(1, this.still / FIT_MS); }
}
