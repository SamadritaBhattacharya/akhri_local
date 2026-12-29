import { describe, expect, it } from "vitest";
import { SAMPLE_STAND, SPECS, buildShape, shapeToBody } from "./body";
import { sampleBody } from "./sample";
import { SAGA, type Say } from "./saga.lines";
import { hingOf, st } from "./saga.hinglish";
import hing from "./saga.hinglish.json";
import recorded from "./saga.recorded.json";
import { existsSync } from "node:fs";
import { FLAGS, TALE, choose, endingOf, jobOf, ladoosLeft, linesOf, newSaga, nextLine, readMs, roadOf, skipJob, tell, trainSpeed, workOf, type Hand, type Saga, type SagaEvent } from "./saga";

/** Plays the whole story with a make-believe player who does every exercise cleanly. */
function play(picks: (Hand | "skip")[], s: Saga = newSaga("normal"), minutes = 20) {
  const seen: SagaEvent[] = []; let ms = 0;
  for (; s.beat !== "over" && ms < minutes * 60000; ms += 33) {
    if (s.beat === "choice") { const p = picks[s.chapter]; seen.push(...choose(s, p === "skip" ? 0 : p)); if (p === "skip") seen.push(...skipJob(s)); continue; }
    seen.push(...tell(s, 33, sampleBody(s.g, ms), SAMPLE_STAND));
  }
  return { s, seen, ms };
}
const at = (chapter: number, flags: Saga["flags"] = {}, sore: Parameters<typeof newSaga>[1] = []) => Object.assign(newSaga("normal", sore), { chapter, flags });

describe("story mode", () => {
  it("can be played to the secret ending, in a sensible time", () => {
    const { s, seen, ms } = play([0, 0, 0, 0, 0]);
    expect(s.beat).toBe("over"); expect(s.ending).toBe("secret"); expect(s.g.phase).toBe("won");
    expect(ms / 60000).toBeGreaterThan(3); expect(ms / 60000).toBeLessThan(9);
    expect(ladoosLeft(s)).toBe(12); expect(seen.filter((e) => e.type === "ladoo")).toHaveLength(2); // the evidence, taken and returned
    expect(seen.filter((e) => e.type === "done")).toHaveLength(5); expect(s.g.stats.badReps).toBe(0);
  });
  it("reaches every ending", () => {
    expect(play([1, 1, 1, 1, 1]).s.ending).toBe("alone");
    expect(play([1, 1, 1, 0, 0]).s.ending).toBe("home");
    expect(play(["skip", "skip", "skip", 0, 0]).s.ending).toBe("passenger");
    expect(play([0, 0, 0, 0, "skip"]).s.ending).toBe("alone");
  });
  it("finishes every mix of choices", () => {
    for (let k = 0; k < 32; k++) { const { s } = play([0, 1, 2, 3, 4].map((i) => ((k >> i) & 1) as Hand)); expect(s.beat, `mix ${k}`).toBe("over"); expect(ladoosLeft(s)).toBeGreaterThan(8); }
  }, 60000);
  it("lets early choices change later exercises", () => {
    expect(jobOf(at(3), 0).n).toBe(15); expect(jobOf(at(3, { cat: true }), 0).n).toBe(10); expect(jobOf(at(3, { ran: true }), 1).n).toBe(20);
    expect(jobOf(at(4), 0).n).toBe(20); expect(jobOf(at(4, { respect: true }), 0).n).toBe(12); expect(jobOf(at(4, { hid: true }), 0).n).toBe(25);
  });
  it("swaps moves for sore areas, and the swap can still be finished", () => {
    expect(jobOf(at(0, {}, ["knees"]), 0).use).toBe("punch"); expect(jobOf(at(1, {}, ["knees"]), 1).use).toBe("punch"); expect(jobOf(at(2, {}, ["back"]), 0).use).toBe("march"); expect(jobOf(at(4, {}, ["shoulders"]), 0).use).toBe("march");
    expect(play([0, 0, 0, 0, 0], newSaga("normal", ["knees", "back", "shoulders"])).s.ending).toBe("secret");
  });
  it("crushes one ladoo for three bad reps and always leaves one", () => {
    const s = newSaga("normal"); s.g.stats.badReps = 2; expect(ladoosLeft(s)).toBe(12); s.g.stats.badReps = 3; expect(ladoosLeft(s)).toBe(11); s.g.stats.badReps = 300; expect(ladoosLeft(s)).toBe(1);
  });
  it("counts half squats as bad form and tells which one crushed a ladoo", () => {
    const s = newSaga("normal"); s.beat = "choice"; choose(s, 0); nextLine(s); const seen: SagaEvent[] = [];
    const half = (t: number) => shapeToBody(buildShape({ ...SPECS.squatB, drop: 0.17 * Math.max(0, Math.sin(t / 500)) }, SAMPLE_STAND));
    for (let ms = 0; ms < 30000; ms += 33) seen.push(...tell(s, 33, half(ms), SAMPLE_STAND));
    expect(s.g.stats.cleanReps).toBe(0); expect(s.g.stats.badReps).toBeGreaterThan(2); expect(seen.some((e) => e.type === "ladoo" && e.form)).toBe(true);
  });
  it("never punishes a rest", () => {
    for (const [chapter, hand] of [[0, 0], [1, 1], [3, 0], [4, 0]] as [number, Hand][]) {
      const s = at(chapter); s.beat = "choice"; choose(s, hand); nextLine(s); const seen: SagaEvent[] = [];
      for (let ms = 0; ms < 60000; ms += 33) seen.push(...tell(s, 33, sampleBody({ ...s.g, phase: "station" }, ms), SAMPLE_STAND)); // just standing there
      expect(s.g.stats.badReps).toBe(0); expect(ladoosLeft(s)).toBe(12); expect(seen.some((e) => e.type === "idle")).toBe(true); expect(s.beat).toBe("work");
    }
  });
  it("keeps the exercise waiting while nobody is in the picture", () => {
    const s = newSaga("normal"); s.beat = "choice"; choose(s, 0); for (let ms = 0; ms < 20000; ms += 33) tell(s, 33, null, SAMPLE_STAND);
    expect(s.beat).toBe("ready"); expect(s.g.inFrame).toBe(false);
  });
  it("waits for the voice before the next line", () => {
    const s = newSaga("normal"); nextLine(s); const first = linesOf(s)[0];
    for (let ms = 0; ms < 20000; ms += 33) tell(s, 33, null, null, {}, true); expect(s.line).toBe(0);
    for (let ms = 0; ms < readMs(first.text) && s.line === 0; ms += 33) tell(s, 33, null, null, {}, false); expect(s.line).toBe(1);
  });
  it("says the cut message whole only in the end, and keeps every line short", () => {
    expect(SAGA.message.whole.startsWith("Don't stop moving. Everyone who stopped is still on this train")).toBe(true);
    for (const c of SAGA.chapters) for (const l of [...c.scene, ...c.left.after, ...c.right.after, ...c.skipped, ...c.hook]) expect(l.text.split(/\s+/).length, l.text).toBeLessThanOrEqual(18);
  });
  it("moves the train and the scene with the player", () => {
    const s = at(3); s.beat = "choice"; choose(s, 1); nextLine(s); const slow = trainSpeed(s); if (s.g.task.kind === "reps") s.g.task.done = 20;
    expect(workOf(s)).toBeGreaterThan(0.6); expect(trainSpeed(s)).toBeGreaterThan(slow + 0.6); expect(roadOf(s)).toBeGreaterThan(0.75);
  });
  it("gives every choice its own flag", () => { expect(new Set(FLAGS.flat()).size).toBe(10); expect(TALE.jobs).toHaveLength(SAGA.chapters.length); expect(endingOf(newSaga("normal"))).toBe("alone"); });
  it("has Hinglish, a voice and a feeling for every line, and no line nobody says", () => {
    const say: Say[] = [...SAGA.intro, ...SAGA.chapters.flatMap((c) => [...c.scene, ...c.left.after, ...c.right.after, ...c.skipped, ...c.hook, ...[c.left, c.right].flatMap((x) => x.doing.map((text) => ({ who: x.by, text })))]), ...Object.values(SAGA.endings).flatMap((e) => e.lines), ...[...SAGA.crush, ...SAGA.rest].map((text) => ({ who: "aunty" as const, text })), ...SAGA.brake.map((text) => ({ who: "conductor" as const, text }))];
    for (const l of say) expect(hingOf(l.text)?.who, l.text).toBe(l.who);
    expect(Object.values(hing.lines).filter((h) => !say.some((l) => l.text === h.en)).map((h) => h.en)).toEqual([]);
    for (const h of Object.values(hing.lines)) { expect(h.speech, h.en).toMatch(/[\u0900-\u097f]/); expect(h.text.split(/\s+/).length, h.text).toBeLessThanOrEqual(18); }
    for (const c of SAGA.chapters) for (const x of [c.title, c.ask, c.left.label, c.left.why, c.right.label, c.right.why]) if (x !== "00:59") expect(st(x), x).not.toBe(x);
    for (const e of Object.values(SAGA.endings)) for (const x of [e.title, e.share]) expect(st(x), x).not.toBe(x);
    expect(st(SAGA.message.whole).startsWith(st(SAGA.message.half).replace("...", ""))).toBe(true);
    for (const id of recorded as string[]) expect(existsSync(`public/story/${id}.mp3`), id).toBe(true);
  });
});
