// Joint angles in degrees, from the tracker's 3D points. A bent knee points at the camera, so a flat picture cannot show how far it bends.
// One camera only estimates depth, so the limits in config.ts leave some room. form.ts uses them, with the flat picture, to decide whether a rep counts.
import type { Body, Joint, Stand } from "./body";
import { FULL, type HoldId, type Level, type MoveId } from "./config";
import type { Task } from "./engine";
import { PLANK_LINE, plank } from "./moves";
import { Steady } from "./steady";

export type P3 = { x: number; y: number; z: number; v: number };
export type World = Record<Joint, P3>;
export type AngleId = "lKne" | "rKne" | "lHip" | "rHip" | "lElb" | "rElb" | "lSho" | "rSho";
export type Deg = Partial<Record<AngleId, number>> & { lean?: number };
const D = 180 / Math.PI, SURE = 0.5;

/** The angle at `b`, between the lines to `a` and `c`. 180 is straight. */
export function angleAt(a: P3, b: P3, c: P3): number {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z], w = [c.x - b.x, c.y - b.y, c.z - b.z], len = Math.hypot(...u) * Math.hypot(...w);
  return len < 1e-6 ? 180 : Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / len))) * D;
}

/** Every angle whose three points are clearly in view. A guessed point gives a wrong angle, so then there is none. */
export function measureAngles(w: World): Deg {
  const out: Deg = {}, put = (id: AngleId, a: Joint, b: Joint, c: Joint) => { if (Math.min(w[a].v, w[b].v, w[c].v) >= SURE) out[id] = angleAt(w[a], w[b], w[c]); };
  for (const k of ["l", "r"] as const) {
    put(`${k}Kne`, `${k}Hip`, `${k}Kne`, `${k}Ank`); put(`${k}Hip`, `${k}Sho`, `${k}Hip`, `${k}Kne`);
    put(`${k}Elb`, `${k}Sho`, `${k}Elb`, `${k}Wri`); put(`${k}Sho`, `${k}Elb`, `${k}Sho`, `${k}Hip`);
  }
  if (Math.min(w.lSho.v, w.rSho.v, w.lHip.v, w.rHip.v) >= SURE) {
    const up = (w.lHip.y + w.rHip.y - w.lSho.y - w.rSho.y) / 2, fwd = (w.lHip.z + w.rHip.z - w.lSho.z - w.rSho.z) / 2;
    out.lean = Math.atan2(fwd, up) * D; // plus is towards the camera
  }
  return out;
}

/** Work out depth from a flat body: a bone that looks shorter than it is must point at the camera or away from it. For the sample player and the tests. */
export function lift(b: Body, s: Stand): World {
  const out = {} as World;
  for (const j of Object.keys(b) as Joint[]) out[j] = { ...b[j], z: 0 };
  const depth = (a: Joint, c: Joint, len: number) => Math.sqrt(Math.max(0, len * len - (b[a].x - b[c].x) ** 2 - (b[a].y - b[c].y) ** 2));
  for (const k of ["l", "r"] as const) { out[`${k}Kne`].z = -depth(`${k}Hip`, `${k}Kne`, s.leg / 2); out[`${k}Elb`].z = -depth(`${k}Sho`, `${k}Elb`, s.arm * 0.52); out[`${k}Wri`].z = out[`${k}Elb`].z - depth(`${k}Elb`, `${k}Wri`, s.arm * 0.48); }
  return out;
}

type Goal = { joints: AngleId[]; name: "Knee" | "Hip" | "Arm" | "Elbow"; deep: "low" | "high"; full: Record<Level, number> };
/** The angle that tells a full rep from a half one. */
export const GOAL: Partial<Record<MoveId | HoldId, Goal>> = {
  squat: { joints: ["lKne", "rKne"], name: "Knee", deep: "low", full: FULL.squat }, sit: { joints: ["lKne", "rKne"], name: "Knee", deep: "low", full: FULL.sit },
  lunge: { joints: ["lKne", "rKne"], name: "Knee", deep: "low", full: FULL.lunge }, march: { joints: ["lHip", "rHip"], name: "Hip", deep: "low", full: FULL.march },
  reach: { joints: ["lSho", "rSho"], name: "Arm", deep: "high", full: FULL.reach }, punch: { joints: ["lElb", "rElb"], name: "Elbow", deep: "high", full: FULL.punch },
};
export const goalOf = (t: Task): Goal | null => (t.kind === "reps" ? GOAL[t.move] : t.kind === "hold" ? GOAL[t.hold] : null) ?? null;

/** Straight legs often read about 165. The tracker's error is largest there and small in a deep bend, so the correction fades out by 90.
 * Checked on film of a real squat from the side: within about 3 degrees between 70 and 130. */
export const straighten = (v: number, standing: number) => Math.min(180, v + (180 - standing) * Math.max(0, Math.min(1, (v - 90) / (standing - 90))));

/** Steady angles, corrected for how this player looks when standing straight. */
export class Angles {
  now: Deg = {};
  private raw: World | null = null; private wait = 0; private base: Partial<Record<AngleId, number>> & { lean?: number } = {}; private steady: Partial<Record<keyof Deg, Steady>> = {};

  update(w: World | null, dt: number, standing: boolean) {
    this.wait += dt;
    if (!w) { this.now = {}; this.raw = null; return; }
    if (w === this.raw) return; // the same picture again: the screen is faster than the camera
    const ms = this.wait; this.wait = 0; this.raw = w;
    const m = measureAngles(w);
    if (standing) for (const k of ["lKne", "rKne", "lHip", "rHip", "lean"] as const) { // straight legs should read 180, and a tilted camera should not look like a bent back
      const v = m[k]; if (v === undefined || (k !== "lean" && v < 130) || (k === "lean" && Math.abs(v) > 25)) continue;
      this.base[k] = this.base[k] === undefined ? v : this.base[k]! + (v - this.base[k]!) * (1 - Math.exp(-ms / 600));
    }
    const next: Deg = {};
    for (const k of Object.keys(m) as (keyof Deg)[]) {
      const v = m[k]!, b = this.base[k as "lean"], fixed = b === undefined ? v : k === "lean" ? v - b : straighten(v, b);
      next[k] = (this.steady[k] ??= new Steady(2, 0.05)).next(fixed, ms);
    }
    this.now = next;
  }
}

/** Labels to draw beside the joints that matter for this exercise. */
export function labels(a: Angles, task: Task, b: Body, level: Level): { joint: Joint; deg: number; ok: boolean }[] {
  if (task.kind === "hold" && task.hold === "plank") { const p = plank(b); return p && p.flat ? [{ joint: b.lHip.v >= b.rHip.v ? "lHip" : "rHip", deg: Math.round(p.line), ok: p.line >= PLANK_LINE }] : []; }
  const g = goalOf(task), ids: AngleId[] = g ? g.joints : task.kind === "pose" ? ["lSho", "rSho"] : [];
  return ids.flatMap((j) => { const v = a.now[j]; return v === undefined ? [] : [{ joint: j, deg: Math.round(v), ok: !g || (g.deep === "low" ? Math.round(v) <= g.full[level] : Math.round(v) >= g.full[level]) }]; });
}
