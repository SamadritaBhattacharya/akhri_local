import { describe, expect, it } from "vitest";
import { SAMPLE_STAND, buildShape, shapeToBody } from "./body";
import type { MoveId } from "./config";
import { boardNow, newGame, step, type GameEvent } from "./engine";
import { SamplePlayer } from "./sample";
const play = (g: ReturnType<typeof newGame>, ms: number, seen: (e: GameEvent) => void) => {
  const p = new SamplePlayer(); for (let t = 0; t < ms && g.phase !== "won" && g.phase !== "lost"; t += 33) {
    if (g.phase === "argue" || g.phase === "question") { g.phase = "ride"; g.storyDone = true; g.task = { kind: "reps", move: "squat", target: 8, done: 0 }; }
    for (const e of step(g, 33, shapeToBody(buildShape(p.next(g, 33), SAMPLE_STAND)), SAMPLE_STAND)) seen(e);
  }
};
describe("the player of the sample ride", () => {
  for (const [move, why] of [["march", "march"], ["reach", "up"], ["squat", "low"], ["lunge", "lunge"], ["punch", null], ["jump", null]] as [MoveId, string | null][])
    it(`shows ${move}: two clean reps, ${why ? "one mistake, " : ""}then clean ones`, () => {
      const g = newGame("normal"); g.phase = "ride"; g.storyDone = true; g.rushInMs = 1e9; g.inspectCoolMs = Infinity; g.wallet = 900; g.task = { kind: "reps", move, target: 90, done: 0 };
      const out: (string | true)[] = []; let nudged = 0; play(g, 22000, (e) => { if (e.type === "rep") out.push(e.good || e.why!); if (e.type === "slowing") nudged++; });
      const at = move === "march" ? 10 : 2; expect(out.indexOf(why ?? "none")).toBe(why ? at : -1); expect(out.length).toBeGreaterThan(at + 2); expect(out.filter((x) => x !== true)).toHaveLength(why ? 1 : 0); expect(nudged).toBe(0);
    });
  for (const level of ["easy", "normal", "beast"] as const) it(`gets home on ${level}, never idle and never out of money`, () => {
    const g = newGame(level); g.inspectCoolMs = Infinity; boardNow(g, 9); const n: Record<string, number> = {}; play(g, 900000, (e) => { n[e.type] = (n[e.type] ?? 0) + 1; });
    expect(g.phase).toBe("won"); expect(n.slowing ?? 0).toBe(0); expect(n.broke ?? 0).toBe(0);
  });
});
