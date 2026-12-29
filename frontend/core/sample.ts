// The sample ride: a make-believe player whose landmarks go through the same rep counters as a real one.
import { SAMPLE_STAND, SPECS, buildShape, mix, shapeToBody, type Body, type Spec } from "./body";
import type { MoveId } from "./config";
import type { Game } from "./engine";

const PERIOD: Record<MoveId, number> = { march: 1100, reach: 2200, squat: 2600, lunge: 4400, punch: 1900, jump: 1300 };

/** Where a move starts and ends. */
export function homeSpec(move: MoveId): Spec {
  if (move === "lunge") return { ...SPECS.stand, feet: [0.42, 0.42], armL: [30, -120], armR: [30, -120] };
  if (move === "punch") return { armL: [35, 150], armR: [35, 150] };
  if (move === "march") return { armL: [20, 60], armR: [20, 60] };
  return SPECS[`${move}A`];
}

/** The outline to fill next: go into the move, then come back out of it. */
export function targetSpec(g: Game): Spec | null {
  if (g.phase === "argue") return SPECS.squatB;
  if (g.phase !== "warmup" && g.phase !== "ride" && g.phase !== "countdown") return null;
  if (g.task.kind === "pose") return SPECS[g.task.pose];
  if (g.task.kind === "hold") return g.task.hold === "sit" ? SPECS.squatB : null; // a plank is seen from the side, so there is no outline for it
  if (g.task.kind !== "reps") return null;
  const m = g.task.move;
  if (g.counter.hit) return homeSpec(m);
  if (g.counter.phase === "out" && g.counter.side) return SPECS[g.counter.side === "l" ? `${m}A` as const : `${m}B` as const];
  if (m === "squat" || m === "reach" || m === "jump") return SPECS[`${m}B`];
  return g.counter.side === "l" ? SPECS[`${m}B`] : SPECS[`${m}A`]; // alternate sides
}

export function moveSpec(move: MoveId, t: number): Spec {
  const p = (t % PERIOD[move]) / PERIOD[move];
  const hump = (x: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, x))) ** 0.7;
  const A = SPECS[`${move}A`], B = SPECS[`${move}B`];
  if (move === "squat" || move === "reach" || move === "jump") return mix(A, B, hump(p));
  const home = homeSpec(move);
  return p < 0.5 ? mix(home, A, hump(p * 2)) : mix(home, B, hump(p * 2 - 1));
}

export function sampleSpec(g: Game, t: number): Spec {
  if (g.phase === "warmup" || g.phase === "ride") {
    if (g.task.kind === "reps") return moveSpec(g.task.move, t);
    if (g.task.kind === "pose") return SPECS[g.task.pose];
    if (g.task.hold === "sit") return SPECS.squatB;
  }
  if (g.phase === "argue") return SPECS.squatB;
  if (g.phase === "cooldown") return mix(SPECS.stand, SPECS.handles, 0.5 - 0.5 * Math.cos(t / 1600));
  return SPECS.stand;
}
/** The sample player gets the first march and the first squat wrong on purpose, so a judge without a camera sees how a mistake is caught and fixed. */
export function slipSpec(g: Game, t: number): Spec {
  const m = g.phase === "ride" && !g.inspect && g.task.kind === "reps" ? g.task.move : null, s = sampleSpec(g, t);
  return (m === "march" && !g.stats.slips.march) || (m === "squat" && !g.stats.slips.low) ? mix(homeSpec(m), s, m === "march" ? 0.42 : 0.55) : s;
}
/** The player of the sample ride. Slower than moveSpec, never jumps from one pose to another, and shows each kind of mistake once:
 *  two clean reps, one that is not far enough, a moment standing still so the red mark can be read, then it is done right. */
export class SamplePlayer {
  private key = ""; private task: unknown = null; private from: Spec = SPECS.stand; private last: Spec = SPECS.stand; private blendMs = 0;
  private waitMs = 0; private ms = 0; private rep = 0; private done = 0; private wrong = false; private slipped = new Set<MoveId>();

  /** Beast asks a higher fare, so there the player is quicker. `still` is while the ride waits for somebody to talk. */
  next(g: Game, dt: number, still = false): Spec {
    const move = g.phase === "ride" && g.task.kind === "reps" ? g.task.move : null, key = `${g.phase}${still}`;
    if (this.task !== g.task || (move && !this.key.startsWith("ride"))) { this.ms = this.rep = this.done = 0; this.waitMs = SHOW.settleMs; this.wrong = false; }
    if (this.key !== key || this.task !== g.task) { this.from = this.last; this.blendMs = 0; this.key = key; this.task = g.task; }
    this.blendMs += dt;
    const to = !move ? sampleSpec(g, performance.now()) : still ? homeSpec(move) : this.act(move, this.blendMs < SHOW.blendMs ? 0 : g.level === "beast" ? dt * 1.25 : dt), x = Math.min(1, this.blendMs / SHOW.blendMs);
    return (this.last = x < 1 ? mix(this.from, to, x * x * (3 - 2 * x)) : to);
  }
  private act(move: MoveId, dt: number): Spec {
    const home = homeSpec(move);
    if (this.waitMs > 0) { this.waitMs -= dt; return home; }
    if (!this.ms) this.wrong = this.done === (move === "march" ? SHOW.marchSlipAt : 2) && !this.slipped.has(move) && !!SHOW.slip[move];
    this.ms += dt; const p = this.ms / SHOW.repMs[move];
    if (p >= 1) { // a wrong rep is done again with the same leg
      this.ms = 0; if (this.wrong) { this.slipped.add(move); this.waitMs = SHOW.readMs; this.done++; } else { this.rep++; this.done++; }
      return home;
    }
    const both = move === "squat" || move === "reach" || move === "jump", far = SPECS[`${move}${both || this.rep % 2 ? "B" : "A"}` as const];
    return mix(home, far, Math.sin(Math.PI * p) ** 0.7 * (this.wrong ? SHOW.slip[move]! : 1));
  }
}
/** marchSlipAt: the first march waits until the station announcement is over, so Aunty can speak. repMs: one rep. slip: how far the wrong rep goes. readMs stays short enough that Aunty does not think the player stopped. */
const SHOW: { blendMs: number; settleMs: number; marchSlipAt: number; readMs: number; repMs: Record<MoveId, number>; slip: Partial<Record<MoveId, number>> } = {
  blendMs: 500, settleMs: 500, marchSlipAt: 10, readMs: 1900, repMs: { march: 850, reach: 2400, squat: 2800, lunge: 2500, punch: 1200, jump: 1500 }, slip: { march: 0.42, reach: 0.45, squat: 0.55, lunge: 0.45 },
};

/** The figure beside the player also shows the next exercise during the break before it. */
export const coachSpec = (g: Game, t: number): Spec => (g.phase === "rest" || g.phase === "countdown" ? sampleSpec({ ...g, phase: "ride" }, t) : sampleSpec(g, t));
export const sampleBody = (g: Game, t: number, spec = sampleSpec): Body => shapeToBody(buildShape(spec(g, t), SAMPLE_STAND));
