// Rep counters. One small state machine per move: landmarks in, events out. No camera needed to test them.
import { type Body, type Stand, mid, visible } from "./body";
import type { Level, MoveId } from "./config";

export type RepEvent = "rep_ok" | "rep_bad" | null;
export type Counter = { phase: "ready" | "out"; peak: number; hit: boolean; side: "l" | "r" | null };
export const newCounter = (): Counter => ({ phase: "ready", peak: 0, hit: false, side: null });

/** `amount` is how far into the move the player is: 0 at rest, 1 at a full rep. */
function cycle(c: Counter, amount: number, start: number, end: number, bar: number): RepEvent {
  if (c.phase === "ready") {
    if (amount > start) { c.phase = "out"; c.peak = amount; }
    return null;
  }
  c.peak = Math.max(c.peak, amount);
  c.hit = c.peak >= bar;
  if (amount >= end) return null;
  const good = c.peak >= bar;
  c.phase = "ready"; c.peak = 0; c.hit = false;
  return good ? "rep_ok" : "rep_bad";
}

export function hipDrop(b: Body, s: Stand): number {
  return (mid(b.lHip, b.rHip).y - s.hipY) / s.leg;
}

export const SQUAT_BAR: Record<Level, number> = { easy: 0.13, normal: 0.25, beast: 0.29 };

export function count(move: MoveId, c: Counter, b: Body, s: Stand, level: Level): RepEvent {
  switch (move) {
    case "squat": {
      if (!visible(b)) return null;
      return cycle(c, hipDrop(b, s), 0.1, 0.06, SQUAT_BAR[level]);
    }
    case "march": {
      if (!visible(b, ["lHip", "rHip", "lKne", "rKne"])) return null;
      // Knee height above its standing place: 0 at rest, 1 at the hip joint. On camera, a thigh held level reads about 0.65.
      const lift = (k: "lKne" | "rKne") => (s.kneeY - b[k].y) / Math.max(0.05, s.kneeY - s.hipY);
      const l = lift("lKne"), r = lift("rKne");
      if (c.phase === "ready") { if (Math.max(l, r) > 0.28) { c.phase = "out"; c.side = l > r ? "l" : "r"; c.peak = Math.max(l, r); } return null; }
      const now = c.side === "l" ? l : r;
      return cycle(c, now, 0.28, 0.18, level === "easy" ? 0.32 : 0.45);
    }
    case "reach": {
      if (!visible(b, ["lSho", "rSho"]) || b.lWri.v < 0.3 || b.rWri.v < 0.3) return null;
      // Both wrists: 0 at shoulder height, 1 at the top of the head.
      const head = Math.max(0.03, (s.shoY - s.noseY) * 1.5);
      const up = (Math.min(b.lSho.y, b.rSho.y) - Math.max(b.lWri.y, b.rWri.y)) / head;
      return cycle(c, up, 0.5, 0.35, 1);
    }
    case "lunge": {
      if (!visible(b)) return null;
      const spread = (Math.abs(b.rAnk.x - b.lAnk.x) - s.hipW) / s.leg;
      const hip = mid(b.lHip, b.rHip).x, feet = mid(b.lAnk, b.rAnk).x;
      const lean = Math.abs(hip - feet) / s.leg;
      if (c.phase === "out" && spread > 0.35) { if (lean > 0.12) c.side = hip < feet ? "l" : "r"; }
      // Needs a wide step AND a bend to one side; the rep ends when the hips are back in the centre.
      return cycle(c, spread > 0.35 ? lean / 0.18 : 0, 0.5, 0.35, level === "easy" ? 0.8 : 1);
    }
    case "punch": {
      if (!visible(b, ["lSho", "rSho"])) return null;
      const ext = (w: "lWri" | "rWri", sh: "lSho" | "rSho") => (Math.abs(b[w].y - b[sh].y) < s.torso * 0.4 && b[w].v > 0.3 ? Math.abs(b[w].x - b[sh].x) / s.arm : 0);
      const l = ext("lWri", "lSho"), r = ext("rWri", "rSho");
      if (l > 0.7 && r > 0.7) return null; // a T-pose is not a punch
      if (c.phase === "ready") { if (Math.max(l, r) > 0.72) c.side = l > r ? "l" : "r"; }
      return cycle(c, c.side ? (c.side === "l" ? l : r) : 0, 0.72, 0.64, 0.85);
    }
  }
}
