// The strict part: is this rep clean enough to count? moves.ts sees that the body went out and came back. This file looks at how:
// far enough in degrees, back up, knees out, arms straight, not dropped. A rep with a fault earns nothing, and the player is told what to fix.
import { GOAL, type AngleId, type Deg } from "./angles";
import { mid, feetSeen, type Body, type Stand } from "./body";
import { FORM, type HoldId, type Level, type MoveId } from "./config";
import { PLANK_LINE, SQUAT_BAR, count, hipDrop, plank, type Counter } from "./moves";

export type Fault = "up" | "side" | "shape" | "still" | "low" | "tall" | "tilt" | "knees" | "march" | "lunge" | "punch" | "lean" | "fast" | "sag"
  | "elbow" | "bend" | "knee" | "hop" | "back" | "pike" | "heels" | "shift" | "trail" | "hands" | "legs" | "feet";
/** A rep that did not go far enough. */
const SHORT: Record<MoveId, Fault> = { squat: "low", march: "march", reach: "up", lunge: "lunge", punch: "punch", jump: "hop" };

/** What has been seen since this rep began. */
export type Watch = { on: boolean; ms: number; frames: number; peak: number | null; far: number; arms: number | null; fold: number | null; workMs: number; bad: Partial<Record<Fault, number>>; body: Body | null; gap: number; since: number };
export const newWatch = (): Watch => ({ on: false, ms: 0, frames: 0, peak: null, far: 0, arms: null, fold: null, workMs: 0, bad: {}, body: null, gap: 33, since: 0 });
const again = (w: Watch) => { w.on = true; w.ms = w.frames = w.workMs = w.far = 0; w.peak = w.arms = w.fold = null; w.bad = {}; };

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
export const sideways = (b: Body, s: Stand, limit = FORM.tilt) => facing(b, s) && Math.abs(mid(b.lSho, b.rSho).x - mid(b.lHip, b.rHip).x) / s.torso > limit;
/** The bent knee of a side lunge has fallen towards the middle, inside its own foot. Judged only once the knee is really bent: a straight leg stepping out slants too. */
const kneeInside = (b: Body, s: Stand, deg: Deg, side: "l" | "r" | null) => side !== null && feetSeen(b) && facing(b, s) && (deg[`${side}Kne`] ?? 180) < FORM.lungeBent && (b[`${side}Kne`].x - b[`${side}Ank`].x) * (side === "l" ? 1 : -1) > s.leg * FORM.kneeInside;

/** Form that stops a rep from counting, worst first. */
export function faults(move: MoveId, b: Body, s: Stand, deg: Deg, side: "l" | "r" | null = null): Fault[] {
  const out: Fault[] = [], lean = deg.lean ?? 0;
  if ((move === "squat" && lean > FORM.lean) || (move === "march" && lean > FORM.marchLean) || (move === "lunge" && lean > FORM.lungeLean)) out.push("lean");
  if (move === "squat" && kneesIn(b, s)) out.push("knees");
  if (move === "lunge" && kneeInside(b, s, deg, side)) out.push("knee");
  if ((move === "march" || move === "reach") && lean < -FORM.back) out.push("back");
  if (move !== "jump" && sideways(b, s, move === "lunge" ? FORM.lungeTilt : FORM.tilt)) out.push("tilt");
  return out;
}
/** Smaller mistakes. One camera is not sure enough about these to refuse a rep, so Aunty only points them out. */
export function advice(move: MoveId | HoldId, b: Body, s: Stand, deg: Deg, side: "l" | "r" | null = null): Fault | null {
  if (move === "plank") {
    const p = plank(b); if (!p || !p.flat || !p.up) return null;
    const k = p.side, w = b[`${k}Wri`], e = b[`${k}Elb`], long = Math.abs(b[`${k}Hip`].x - b[`${k}Sho`].x), held = e.y > w.y - long * 0.15 ? e : w; // on the elbows, or on the hands
    if (Math.min(w.v, e.v) >= 0.5 && Math.abs(held.x - b[`${k}Sho`].x) > long * FORM.handsOff) return "hands";
    return (deg[`${k}Kne`] ?? 180) < FORM.legsBent ? "legs" : null;
  }
  if (move === "lunge") return side && (deg[`${side}Kne`] ?? 180) < FORM.lungeBent && (deg[`${side === "l" ? "r" : "l"}Kne`] ?? 180) < FORM.trailBent ? "trail" : null;
  if ((move !== "squat" && move !== "sit") || hipDrop(b, s) < 0.15 || !feetSeen(b)) return null;
  const front = facing(b, s);
  if (front && Math.abs(mid(b.lHip, b.rHip).x - mid(b.lAnk, b.rAnk).x) > s.leg * FORM.shift) return "shift";
  if (front && Math.abs(b.rAnk.x - b.lAnk.x) < s.shoW * FORM.feetClose) return "feet";
  // Only from the side: from the front the toes are nearer to the camera, so they always look lower than the heels.
  const lifted = (k: "l" | "r") => Math.min(b[`${k}Hee`].v, b[`${k}Toe`].v) >= 0.6 && b[`${k}Toe`].y - b[`${k}Hee`].y > s.leg * FORM.heelUp;
  return Math.abs(b.rSho.x - b.lSho.x) < s.torso * 0.25 && (lifted("l") || lifted("r")) ? "heels" : null;
}

export type Verdict = { why: Fault | null; deg: number | null };
/** The elbow angle of the straighter arm. When an elbow is hidden, the picture tells only straight (180) from folded (90). */
const straighter = (deg: Deg, b: Body, s: Stand) => Math.max(...(["l", "r"] as const).map((k) => deg[`${k}Elb`] ?? (Math.hypot(b[`${k}Wri`].x - b[`${k}Sho`].x, b[`${k}Wri`].y - b[`${k}Sho`].y) > s.arm * FORM.armsFold ? 180 : 90)));
/** Feed every moment of an exercise. Returns a verdict when a rep has just ended. Without `deg` (joints hidden) the picture alone decides. */
export function judge(move: MoveId, c: Counter, w: Watch, b: Body, s: Stand, level: Level, deg: Deg, dt: number): Verdict | null {
  const fresh = b !== w.body; w.since += dt; w.ms += dt;
  if (fresh) { w.gap += (Math.min(500, w.since) - w.gap) * 0.3; w.since = 0; w.body = b; }
  const knee = move === "squat" ? working(move, deg) : null, e = count(move, c, b, s, level, w.gap > FORM.slowCameraMs, knee !== null && knee >= FORM.straightKnee);
  if (move === "reach" && w.on) w.fold = (c.at ?? 0) >= w.far ? null : Math.min(w.fold ?? 180, straighter(deg, b, s)); // on the way down only: the elbows must fold, or it is just swinging straight arms
  let done: Verdict | null = null;
  if (e) { done = { why: e === "rep_bad" && !angleWins(move, w, level) ? SHORT[move] : decide(move, w, level), deg: w.peak === null ? null : Math.round(w.peak) }; w.on = false; }
  if (c.phase !== "out") return done;
  if (!w.on) again(w);
  if (fresh) w.frames++;
  const v = working(move, deg, c.side), low = GOAL[move]?.deep === "low";
  if (v !== null) w.peak = w.peak === null ? v : low ? Math.min(w.peak, v) : Math.max(w.peak, v);
  w.far = Math.max(w.far, c.at ?? 0); if (angleWins(move, w, level)) c.hit = true;
  if ((c.at ?? 0) > 0.5) { w.workMs += dt; for (const f of faults(move, b, s, deg, c.side)) w.bad[f] = (w.bad[f] ?? 0) + dt; }
  if (move === "reach" && deg.lElb !== undefined && deg.rElb !== undefined) w.arms = Math.max(w.arms ?? 0, Math.min(deg.lElb, deg.rElb));
  if (c.hit && w.peak !== null && !isFull(move, w.peak, level)) c.hit = false; // the screen never says "stand up" before the angle agrees
  return done;
}
/** Seen from the side, hips travel back as much as down, so the picture asks for too much. When the knee angle is clearly deep enough, it wins, as long as the hips came most of the way. */
const angleWins = (move: MoveId, w: Watch, level: Level) => move === "squat" && w.far >= FORM.angleWins && w.frames >= FORM.sureFrames && w.peak !== null && isFull(move, w.peak, level);
function decide(move: MoveId, w: Watch, level: Level): Fault | null {
  const sure = w.frames >= FORM.sureFrames; // a slow camera may have missed the deepest moment
  if (sure && w.peak !== null && !isFull(move, w.peak, level)) return SHORT[move];
  if (sure && w.arms !== null && w.arms < FORM.armsStraight) return "elbow";
  if (sure && w.fold !== null && w.fold > FORM.armsBent) return "bend";
  for (const f of ["lean", "knees", "knee", "back", "tilt"] as const) if ((w.bad[f] ?? 0) > Math.max(FORM.faultMs, w.workMs * FORM.faultShare)) return f; // one shaky moment is forgiven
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
  if (hold === "plank") { const p = plank(b); return !p || !p.flat || !p.up ? "shape" : p.line < PLANK_LINE ? (p.sag ? "sag" : "pike") : null; }
  const v = working("sit", deg);
  if (hipDrop(b, s) <= SQUAT_BAR[level] * 0.85 || (v !== null && !isFull("sit", v, level))) return "low";
  return (deg.lean ?? 0) > FORM.lean ? "lean" : kneesIn(b, s) ? "knees" : null;
}
