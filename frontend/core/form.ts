// The strict part: is this rep clean enough to count? moves.ts sees that the body went out and came back. This file looks at how:
// far enough in degrees, back up, knees out, arms straight, not dropped. A rep with a fault earns nothing, and the player is told what to fix.
import { GOAL, type AngleId, type Deg } from "./angles";
import { mid, feetSeen, type Body, type Stand } from "./body";
import { FORM, type HoldId, type Level, type MoveId } from "./config";
import { PLANK_LINE, SQUAT_BAR, count, hipDrop, plank, type Counter } from "./moves";

export type Fault = "up" | "side" | "shape" | "still" | "low" | "tall" | "tilt" | "knees" | "march" | "lunge" | "punch" | "lean" | "fast" | "sag";
/** Short enough to read from two metres away: why a rep did not count. */
export const WHY: Partial<Record<Fault, string>> = {
  low: "Go lower", march: "Lift the knee higher", up: "Both arms all the way up", lunge: "Step wider and bend the knee", punch: "Straighten the arm fully", side: "Arms out to the side",
  lean: "Keep your chest up", knees: "Push your knees out", tilt: "Stand up straight, don't lean sideways", fast: "Slower, don't drop",
};
/** A rep that did not go far enough. */
const SHORT: Record<MoveId, Fault> = { squat: "low", march: "march", reach: "up", lunge: "lunge", punch: "punch", jump: "low" };

/** What has been seen since this rep began. */
export type Watch = { on: boolean; ms: number; frames: number; peak: number | null; far: number; arms: number | null; workMs: number; bad: Partial<Record<Fault, number>>; body: Body | null; gap: number; since: number };
export const newWatch = (): Watch => ({ on: false, ms: 0, frames: 0, peak: null, far: 0, arms: null, workMs: 0, bad: {}, body: null, gap: 33, since: 0 });
const again = (w: Watch) => { w.on = true; w.ms = w.frames = w.workMs = w.far = 0; w.peak = w.arms = null; w.bad = {}; };

/** The angle that decides this rep. Both arms must reach, so the lazier one is read. A march or a punch is read on the working side. */
export function working(move: MoveId | HoldId, deg: Deg, side: "l" | "r" | null = null): number | null {
  const g = GOAL[move]; if (!g) return null;
  if (side && (move === "march" || move === "punch")) return deg[`${side}${move === "march" ? "Hip" : "Elb"}` as AngleId] ?? null;
  const v = g.joints.map((j) => deg[j]).filter((x) => x !== undefined); if (!v.length) return null;
  if (move === "squat" || move === "sit") return v.reduce((a, b) => a + b, 0) / v.length;
  if (move === "reach") return v.length < 2 ? null : Math.min(...v);
  return g.deep === "low" ? Math.min(...v) : Math.max(...v);
}
export const isFull = (move: MoveId | HoldId, v: number, level: Level) => { const g = GOAL[move]!; return g.deep === "low" ? Math.round(v) <= g.full[level] : Math.round(v) >= g.full[level]; };

/** From the side, a normal lean forward looks like a lean sideways, and one knee hides the other. So those two are only judged from the front. */
const facing = (b: Body, s: Stand) => Math.abs(b.rSho.x - b.lSho.x) > s.torso * 0.45;
/** Knees falling inwards. It only means something when the player faces the camera with both feet in view. */
export const kneesIn = (b: Body, s: Stand) => feetSeen(b) && hipDrop(b, s) > 0.15 && facing(b, s) && Math.abs(b.rKne.x - b.lKne.x) < Math.abs(b.rAnk.x - b.lAnk.x) * FORM.kneesIn;
export const sideways = (b: Body, s: Stand) => facing(b, s) && Math.abs(mid(b.lSho, b.rSho).x - mid(b.lHip, b.rHip).x) / s.torso > FORM.tilt;

function faults(move: MoveId, b: Body, s: Stand, deg: Deg): Fault[] {
  const out: Fault[] = [], lean = deg.lean ?? 0;
  if ((move === "squat" && lean > FORM.lean) || (move === "march" && Math.abs(lean) > FORM.marchLean)) out.push("lean");
  if (move === "squat" && kneesIn(b, s)) out.push("knees");
  if ((move === "squat" || move === "march" || move === "reach") && sideways(b, s)) out.push("tilt");
  return out;
}

export type Verdict = { why: Fault | null; deg: number | null };
/** Feed every moment of an exercise. Returns a verdict when a rep has just ended. Without `deg` (joints hidden) the picture alone decides. */
export function judge(move: MoveId, c: Counter, w: Watch, b: Body, s: Stand, level: Level, deg: Deg, dt: number): Verdict | null {
  const fresh = b !== w.body; w.since += dt; w.ms += dt;
  if (fresh) { w.gap += (Math.min(500, w.since) - w.gap) * 0.3; w.since = 0; w.body = b; }
  const knee = move === "squat" ? working(move, deg) : null, e = count(move, c, b, s, level, w.gap > FORM.slowCameraMs, knee !== null && knee >= FORM.straightKnee);
  let done: Verdict | null = null;
  if (e) { done = { why: e === "rep_bad" && !angleWins(move, w, level) ? SHORT[move] : decide(move, w, level), deg: w.peak === null ? null : Math.round(w.peak) }; w.on = false; }
  if (c.phase !== "out") return done;
  if (!w.on) again(w);
  if (fresh) w.frames++;
  const v = working(move, deg, c.side), low = GOAL[move]?.deep === "low";
  if (v !== null) w.peak = w.peak === null ? v : low ? Math.min(w.peak, v) : Math.max(w.peak, v);
  w.far = Math.max(w.far, c.at ?? 0); if (angleWins(move, w, level)) c.hit = true;
  if ((c.at ?? 0) > 0.5) { w.workMs += dt; for (const f of faults(move, b, s, deg)) w.bad[f] = (w.bad[f] ?? 0) + dt; }
  if (move === "reach" && deg.lElb !== undefined && deg.rElb !== undefined) w.arms = Math.max(w.arms ?? 0, Math.min(deg.lElb, deg.rElb));
  if (c.hit && w.peak !== null && w.frames >= FORM.sureFrames && !isFull(move, w.peak, level)) c.hit = false; // the outline keeps asking for more
  return done;
}
/** Seen from the side, hips travel back as much as down, so the picture asks for too much. When the knee angle is clearly deep enough, it wins, as long as the hips came most of the way. */
const angleWins = (move: MoveId, w: Watch, level: Level) => move === "squat" && w.far >= FORM.angleWins && w.frames >= FORM.sureFrames && w.peak !== null && isFull(move, w.peak, level);
function decide(move: MoveId, w: Watch, level: Level): Fault | null {
  const sure = w.frames >= FORM.sureFrames; // a slow camera may have missed the deepest moment
  if (sure && w.peak !== null && !isFull(move, w.peak, level)) return SHORT[move];
  if (sure && w.arms !== null && w.arms < FORM.armsStraight) return "up";
  for (const f of ["lean", "knees", "tilt"] as const) if ((w.bad[f] ?? 0) > Math.max(FORM.faultMs, w.workMs * FORM.faultShare)) return f; // one shaky moment is forgiven
  return w.ms < (FORM.minMs[move] ?? 0) ? "fast" : null;
}
/** How far into the rep the player is: 0 at rest, 1 when it is deep enough to count. The slower of the picture and the angle. */
export function depth(move: MoveId, c: Counter, deg: Deg, level: Level): number {
  const g = GOAL[move], v = working(move, deg, c.side), all = Math.max(0, c.at ?? 0); if (!g || v === null || all === 0) return Math.min(1, all);
  const at = Math.min(1, move === "squat" ? all / FORM.angleWins : all);
  const rest = g.deep === "low" ? 180 : move === "reach" ? 20 : 60;
  return Math.min(at, Math.max(0, Math.min(1, (v - rest) / (g.full[level] - rest))));
}

/** Only time in good form counts. Returns what to fix, or null while the hold is clean. */
export function holdFault(hold: HoldId, b: Body, s: Stand, level: Level, deg: Deg): Fault | null {
  if (hold === "plank") { const p = plank(b); return !p || !p.flat || !p.up ? "shape" : p.line < PLANK_LINE ? (p.sag ? "sag" : "shape") : null; }
  const v = working("sit", deg);
  if (hipDrop(b, s) <= SQUAT_BAR[level] * 0.85 || (v !== null && !isFull("sit", v, level))) return "low";
  return (deg.lean ?? 0) > FORM.lean ? "lean" : kneesIn(b, s) ? "knees" : null;
}
