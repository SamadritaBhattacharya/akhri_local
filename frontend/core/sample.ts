// The sample ride: a make-believe player whose landmarks go through the same rep counters as a real one.
import { SAMPLE_STAND, SPECS, buildShape, mix, shapeToBody, type Body, type Spec } from "./body";
import type { MoveId } from "./config";
import type { Game } from "./engine";

const PERIOD: Record<MoveId, number> = { march: 1100, reach: 2200, squat: 2600, lunge: 4400, punch: 1900 };

export function moveSpec(move: MoveId, t: number): Spec {
  const p = (t % PERIOD[move]) / PERIOD[move];
  const hump = (x: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, x))) ** 0.7;
  const A = SPECS[`${move}A`], B = SPECS[`${move}B`];
  if (move === "squat" || move === "reach") return mix(A, B, hump(p));
  const home: Spec = move === "lunge" ? { ...SPECS.stand, feet: [0.42, 0.42], armL: [30, -120], armR: [30, -120] } : move === "punch" ? { armL: [35, 150], armR: [35, 150] } : { armL: [20, 60], armR: [20, 60] };
  return p < 0.5 ? mix(home, A, hump(p * 2)) : mix(home, B, hump(p * 2 - 1));
}

export function sampleSpec(g: Game, t: number): Spec {
  if (g.phase === "warmup" || g.phase === "ride") {
    if (g.task.kind === "reps") return moveSpec(g.task.move, t);
    if (g.task.kind === "pose") return SPECS[g.task.pose];
  }
  if (g.phase === "argue") return SPECS.squatB;
  if (g.phase === "cooldown") return mix(SPECS.stand, SPECS.handles, 0.5 - 0.5 * Math.cos(t / 1600));
  return SPECS.stand;
}
export const sampleBody = (g: Game, t: number): Body => shapeToBody(buildShape(sampleSpec(g, t), SAMPLE_STAND));
