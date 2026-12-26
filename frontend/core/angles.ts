// Joint angles in degrees, from the tracker's 3D points. A bent knee points at the camera, so a flat picture cannot show how far it bends.
// One camera only estimates depth, so these guide the player and fill the scorecard. They never decide whether a rep counts.
import type { Body, Joint, Stand } from "./body";
import type { HoldId, MoveId } from "./config";
import type { Task } from "./engine";
import { plank } from "./moves";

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

type Goal = { joints: AngleId[]; name: "Knee" | "Hip" | "Arm" | "Elbow"; deep: "low" | "high"; good: number };
/** The angle that tells a full rep from a half one. */
export const GOAL: Partial<Record<MoveId | HoldId, Goal>> = {
  squat: { joints: ["lKne", "rKne"], name: "Knee", deep: "low", good: 110 }, sit: { joints: ["lKne", "rKne"], name: "Knee", deep: "low", good: 115 },
  lunge: { joints: ["lKne", "rKne"], name: "Knee", deep: "low", good: 135 }, march: { joints: ["lHip", "rHip"], name: "Hip", deep: "low", good: 120 },
  reach: { joints: ["lSho", "rSho"], name: "Arm", deep: "high", good: 150 }, punch: { joints: ["lElb", "rElb"], name: "Elbow", deep: "high", good: 150 },
};
export const goalOf = (t: Task): Goal | null => (t.kind === "reps" ? GOAL[t.move] : t.kind === "hold" ? GOAL[t.hold] : null) ?? null;

/** Straight legs often read about 165. The tracker's error is largest there and small in a deep bend, so the correction fades out by 90.
 * Checked on film of a real squat from the side: within about 3 degrees between 70 and 130. */
export const straighten = (v: number, standing: number) => Math.min(180, v + (180 - standing) * Math.max(0, Math.min(1, (v - 90) / (standing - 90))));

/** Smooth angles, corrected for how this player looks when standing straight, and the deepest point of each rep. */
export class Angles {
  now: Deg = {};
  private raw: World | null = null; private base: Partial<Record<AngleId, number>> & { lean?: number } = {}; private peak: number | null = null; private task: Task | null = null;

  update(w: World | null, dt: number, task: Task, standing: boolean) {
    if (task !== this.task) { this.task = task; this.peak = null; }
    if (!w) { this.now = {}; return; }
    if (w !== this.raw) this.raw = w;
    const m = measureAngles(w), t = 1 - Math.exp(-dt / 90);
    if (standing) for (const k of ["lKne", "rKne", "lHip", "rHip", "lean"] as const) { // straight legs should read 180, and a tilted camera should not look like a bent back
      const v = m[k]; if (v === undefined || (k !== "lean" && v < 130) || (k === "lean" && Math.abs(v) > 25)) continue;
      this.base[k] = this.base[k] === undefined ? v : this.base[k]! + (v - this.base[k]!) * (1 - Math.exp(-dt / 600));
    }
    const next: Deg = {};
    for (const k of Object.keys(m) as (keyof Deg)[]) {
      const v = m[k]!, b = this.base[k as "lean"], fixed = b === undefined ? v : k === "lean" ? v - b : straighten(v, b), was = this.now[k];
      next[k] = was === undefined ? fixed : was + (fixed - was) * t;
    }
    this.now = next;
    const g = goalOf(task), v = g && this.key(g);
    if (g && v !== null && v !== undefined) this.peak = this.peak === null ? v : g.deep === "low" ? Math.min(this.peak, v) : Math.max(this.peak, v);
  }
  /** The angle that matters now: both knees together for a squat, the working side for the rest. */
  key(g: Goal): number | null {
    const v = g.joints.map((j) => this.now[j]).filter((x) => x !== undefined);
    if (!v.length) return null;
    const both = this.task?.kind === "hold" || (this.task?.kind === "reps" && this.task.move === "squat");
    return both ? v.reduce((a, b) => a + b, 0) / v.length : g.deep === "low" ? Math.min(...v) : Math.max(...v);
  }
  /** The deepest angle since the last rep, then start again. */
  rep(): number | null { const p = this.peak; this.peak = null; return p === null ? null : Math.round(p); }
}

/** Labels to draw beside the joints that matter for this exercise. */
export function labels(a: Angles, task: Task, b: Body): { joint: Joint; deg: number; ok: boolean }[] {
  if (task.kind === "hold" && task.hold === "plank") { const p = plank(b); return p && p.flat ? [{ joint: b.lHip.v >= b.rHip.v ? "lHip" : "rHip", deg: Math.round(p.line), ok: p.line >= 155 }] : []; }
  const g = goalOf(task), ids: AngleId[] = g ? g.joints : task.kind === "pose" ? ["lSho", "rSho"] : [];
  return ids.flatMap((j) => { const v = a.now[j]; return v === undefined ? [] : [{ joint: j, deg: Math.round(v), ok: g ? (g.deep === "low" ? v <= g.good : v >= g.good) : true }]; });
}
