import { describe, expect, it } from "vitest";
import { SAMPLE_STAND as S, SPECS, buildShape, isMatch, matchPose, measure, mix, pickPlayer, shapeToBody, standingStraight, toBody, visible, type Body, type Spec } from "./body";
import { LEVELS, POSES, RIDE, type Level, type MoveId, type PoseId } from "./config";
import { LEGS, boardNow, buy, changePlan, ladoosOf, skipPhase, skipTask, progressOf, roundsOf, type Plan, type Sore, makeTask, newGame, pointsOf, resolveStory, startScene, step, swap, type Game, type GameEvent, payVoice, tune } from "./engine";
import { facts } from "../game/facts";
import { pdfFromJpeg } from "../game/pdf";
import { Fitter } from "./fit";
import { USES, beat, minutesOf, storyOf } from "./story";
import { count, hipDrop, newCounter, plank } from "./moves";
import { advice, holdFault, judge, newWatch, working, type Fault } from "./form";
import { SteadyBody } from "./steady";
import { LINES } from "./lines";
import { Angles, angleAt, lift, measureAngles, straighten, type P3 } from "./angles";
import { FIX_LINES, Posture, RISK } from "./posture";
import { TELL, markOf } from "./fix";
import { lineText, setWords, t } from "./i18n";
import { VAD, VAD_OPEN, Vad } from "./vad";
import { recordsOf, PROGRESS, afterRide, challengeDone, challengeOf, rankOf, streakNow } from "./save";
import { moveSpec, sampleBody, slipSpec } from "./sample";
import { ENGLISH, LANGS, borrowedVoice } from "./i18n";
import { tidy } from "../game/devices";

const at = (spec: Spec) => shapeToBody(buildShape(spec, S));
const PERIODS: Record<MoveId, [number, number]> = { march: [1100, 2], reach: [2200, 1], squat: [2600, 1], lunge: [4400, 2], punch: [1900, 2], jump: [1300, 1] };

function reps(move: MoveId, cycles: number, level: Level, jitter = 0, scale = 1) {
  const c = newCounter(); let ok = 0, bad = 0, seed = 7; const steady = new SteadyBody(); let prev: Body;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * jitter;
  for (let t = 0; t < PERIODS[move][0] * cycles + 700; t += 33) {
    const raw = at(t < PERIODS[move][0] * cycles ? mix(moveSpec(move, 0), moveSpec(move, t), scale) : moveSpec(move, 0));
    for (const j of Object.values(raw)) { j.x += rnd(); j.y += rnd(); }
    prev = steady.next(raw, 33);
    const e = count(move, c, prev, S, level);
    if (e === "rep_ok") ok++; if (e === "rep_bad") bad++;
  }
  return { ok, bad };
}

describe("rep counting", () => {
  it.each(Object.keys(PERIODS) as MoveId[])("counts every real %s, even with camera jitter", (m) => {
    expect(reps(m, 10, "normal", 0.012)).toEqual({ ok: 10 * PERIODS[m][1], bad: 0 });
  });
  it("10 half squats count as 0 on Normal and 10 on Easy", () => {
    expect(reps("squat", 10, "normal", 0, 0.5)).toEqual({ ok: 0, bad: 10 });
    expect(reps("squat", 10, "easy", 0, 0.5)).toEqual({ ok: 10, bad: 0 });
  });
  it("a lazy march with low knees does not count on Normal", () => {
    expect(reps("march", 10, "normal", 0, 0.42).ok).toBe(0);
  });
  it("standing still with jitter counts nothing", () => {
    const c = Object.fromEntries((Object.keys(PERIODS) as MoveId[]).map((m) => [m, newCounter()]));
    for (let i = 0; i < 600; i++) { const b = at(SPECS.stand); b.lHip.y += Math.sin(i * 1.7) * 0.012; b.rHip.y += Math.sin(i * 1.7) * 0.012; b.lKne.y -= Math.abs(Math.sin(i)) * 0.012; for (const m of Object.keys(PERIODS) as MoveId[]) expect(count(m, c[m], b, S, "easy")).toBeNull(); }
  });
  it("does not count hidden legs", () => {
    const b = at(SPECS.squatB); b.lKne.v = 0.1;
    const c = newCounter(); expect(count("squat", c, b, S, "normal")).toBeNull(); expect(c.phase).toBe("ready");
  });
});

describe("outline", () => {
  it.each(Object.keys(POSES) as PoseId[])("%s matches itself, not a plain stand, and tolerates standing off-centre", (p) => {
    expect(isMatch(matchPose(at(SPECS[p]), SPECS[p], S))).toBe(true);
    expect(isMatch(matchPose(at(SPECS.stand), SPECS[p], S))).toBe(false);
    const moved = at(SPECS[p]); for (const j of Object.values(moved)) j.x += 0.15;
    expect(isMatch(matchPose(moved, SPECS[p], S))).toBe(true);
  });
  it("reads a standing player", () => {
    const b = at(SPECS.stand); expect(standingStraight(b)).toBe(true); expect(standingStraight(at(SPECS.squatB))).toBe(false);
    expect(measure(b).leg).toBeCloseTo(S.leg, 1);
    expect(visible(b)).toBe(true);
  });
});

function ride(level: Level, sore: Parameters<typeof newGame>[1] = [], onStep?: (g: Game) => void, lazy = false) {
  const g = newGame(level, sore); const log: GameEvent[] = []; let t = 0;
  while (g.phase !== "won" && g.phase !== "lost" && t < 1_800_000) {
    log.push(...step(g, 33, lazy ? at(SPECS.stand) : sampleBody(g, t), S)); t += 33;
    if (g.phase === "argue") log.push(...resolveStory(g, { won: true, extra: 0, move: "squat" }));
    if (g.phase === "question") log.push(...resolveStory(g, { won: false, extra: 3, move: "lunge" }));
    onStep?.(g);
  }
  return { g, log, t };
}

describe("the ride", () => {
  it.each(Object.keys(LEVELS) as Level[])("a steady player gets home on %s, meeting both characters once", (level) => {
    const { g, log, t } = ride(level);
    expect(g.phase).toBe("won");
    expect(log.filter((e) => e.type === "argue")).toHaveLength(1);
    expect(log.filter((e) => e.type === "question")).toHaveLength(1);
    expect(log.filter((e) => e.type === "station")).toHaveLength(4);
    expect(t / 60000).toBeGreaterThan(3); expect(t / 60000).toBeLessThan(10);
  });
  it("standing still gets you thrown off after a warning", () => {
    const { g, log } = ride("normal", [], undefined, true);
    expect(g.phase).toBe("lost");
    expect(log.findIndex((e) => e.type === "broke")).toBeLessThan(log.findIndex((e) => e.type === "lost"));
  });
  it("sore knees never see squats or lunges", () => {
    ride("normal", ["knees"], (g) => { if (g.task.kind === "reps") expect(["squat", "lunge"]).not.toContain(g.task.move); if (g.task.kind === "pose") expect(g.task.pose).not.toBe("namaste"); });
    expect(swap("squat", ["knees", "shoulders"])).toBe("march");
  });
  it("money buys speed and rest, and only if you have it", () => {
    const g = newGame("normal"); g.phase = "ride"; g.task = makeTask(g);
    expect(buy(g, "express")[0].type).toBe("too_poor");
    g.wallet = 120;
    expect(buy(g, "express")[0].type).toBe("bought"); expect(buy(g, "express")[0].type).toBe("too_poor");
    buy(g, "chai"); expect(g.phase).toBe("chai");
    const w = g.wallet; step(g, 1000, at(SPECS.stand), S); expect(g.wallet).toBe(w);
  });
  it.each([[0.5, "won"], [0.3, "lost"]] as const)("moving %s of the time on Normal ends in: %s", (pace, end) => {
    const g = newGame("normal"); let t = 0, clock = 0;
    for (let ms = 0; g.phase !== "won" && g.phase !== "lost" && ms < 1_800_000; ms += 40) {
      if (g.phase === "ride") clock += 40; // the breaks before each exercise are free, so they are not part of the pace
      const move = clock % 20000 < 20000 * pace; if (move) t += 40;
      step(g, 40, move ? sampleBody(g, t) : at(SPECS.stand), S);
      if (g.phase === "argue") resolveStory(g, { won: false, extra: 2, move: "squat" });
      if (g.phase === "question") resolveStory(g, { won: false, extra: 3, move: "lunge" });
    }
    expect(g.phase).toBe(end);
  });
  it("freezes when the player leaves the picture", () => {
    const g = newGame("normal"); g.phase = "ride"; step(g, 2000, null, S);
    const before = { d: g.distance, w: g.wallet }; step(g, 5000, null, S);
    expect(g.inFrame).toBe(false); expect({ d: g.distance, w: g.wallet }).toEqual(before);
  });
  it("caps extra reps at five per leg", () => {
    const g = newGame("normal"); g.phase = "argue"; resolveStory(g, { won: false, extra: 50, move: "squat" });
    expect(g.task).toMatchObject({ kind: "reps", target: RIDE.extraRepCap });
  });
});

describe("progress", () => {
  const done = (phase: Game["phase"]) => { const g = newGame("normal"); g.phase = phase; g.stats.cleanReps = 50; g.stats.rideMs = 300000; return g; };
  it("keeps the streak over two rest days and adds reps only after a clean, pain-free ride", () => {
    const p = { ...PROGRESS, streak: 3, lastDay: "2026-12-25", adjust: 0 };
    expect(afterRide(p, done("won"), false, "2026-12-28")).toMatchObject({ streak: 4, adjust: 2, bestMs: 300000 });
    expect(afterRide(p, done("won"), false, "2026-12-30").streak).toBe(1);
    expect(afterRide(p, done("won"), true, "2026-12-26").adjust).toBe(-2);
    expect(afterRide(p, done("lost"), false, "2026-12-26")).toMatchObject({ adjust: -2, streak: 3 });
  });
});

describe("choosing the player", () => {
  const me = at(SPECS.stand), hip = { x: (me.lHip.x + me.rHip.x) / 2, y: (me.lHip.y + me.rHip.y) / 2 };
  const move = (b: Body, dx: number, legs = 1) => Object.fromEntries(Object.entries(b).map(([k, p]) => [k, { ...p, x: p.x + dx, v: /Kne|Ank/.test(k) ? legs : p.v }])) as Body;
  it("prefers the central person whose legs show over a bystander", () => {
    expect(pickPlayer([move(me, -0.4, 0.3), me], hip.x * 2, null)).toBe(1);
  });
  it("stays with the player and ignores a stranger when the player leaves", () => {
    expect(pickPlayer([move(me, 0.6), move(me, 0.05)], hip.x * 2, hip)).toBe(1);
    expect(pickPlayer([move(me, 0.6)], hip.x * 2, hip)).toBe(-1);
    expect(pickPlayer([], hip.x * 2, null)).toBe(-1);
  });
});

describe("fitting the outline to the player", () => {
  // The same player, further away (k < 1) and somewhere else in the picture.
  const place = (b: Body, k: number, dx: number, dy: number) => Object.fromEntries(Object.entries(b).map(([j, p]) => [j, { ...p, x: p.x * k + dx, y: p.y * k + dy }])) as Body;
  const stand = at(SPECS.stand), far = place(stand, 0.7, 0.5, 0.2);
  const run = (f: Fitter, b: (t: number) => Body, ms: number) => { let done = false; for (let t = 0; t < ms && !done; t += 16) done = f.first(b(t), 16, S).done; return done; };
  const near = (a: { cx: number; footY: number; hipY: number }, b: Body, tol = 0.012) => { const m = measure(b); for (const k of ["cx", "footY", "hipY"] as const) expect(Math.abs(a[k] - m[k])).toBeLessThan(tol); };
  it("takes the player's own size and place", () => {
    const f = new Fitter(); expect(run(f, () => far, 4000)).toBe(true); near(f.stand!, far);
  });
  it("does not measure somebody who is still walking back", () => {
    const f = new Fitter(), size = (t: number) => 1 - t / 5000; // about 20% smaller every second
    expect(run(f, (t) => place(stand, size(t), 0.667 * (1 - size(t)), 0.45 * (1 - size(t))), 2500)).toBe(false);
  });
  it("fits again when the player steps back and stands still", () => {
    const f = new Fitter(); run(f, () => stand, 4000);
    for (let t = 0; t < 4000; t += 16) f.follow(far, 16, true);
    near(f.stand!, far); near(f.follow(far, 16, true)!, far);
  });
  const noFeet = (b: Body) => Object.fromEntries(Object.entries(b).map(([j, p]) => [j, /Ank|Hee|Toe/.test(j) ? { ...p, y: 1.0 + (p.y % 0.05), v: 0.2 } : p])) as Body;
  it("asks for the feet first, then plays from the knees when the camera cuts them off", () => {
    const f = new Fitter(), cut = noFeet(stand);
    expect(run(f, () => cut, 1800)).toBe(false); expect(run(f, () => cut, 1500)).toBe(true);
    expect(f.stand!.leg).toBeCloseTo(S.leg, 1); near(f.stand!, stand, 0.03);
    for (const m of ["squat", "march"] as const) {
      const c = newCounter(); let ok = 0;
      for (let t = 0; t < PERIODS[m][0] * 10 + 400; t += 33) { const b = noFeet(at(t < PERIODS[m][0] * 10 ? moveSpec(m, t) : moveSpec(m, 0))); f.follow(b, 33, true); if (count(m, c, b, f.stand!, "normal") === "rep_ok") ok++; }
      expect(ok).toBe(10 * PERIODS[m][1]);
    }
  });
  it("does not mistake flickering ankles at the edge of the picture for movement", () => {
    const f = new Fitter(), cut = noFeet(stand); let i = 0;
    expect(run(f, () => (i++ % 5 < 2 ? stand : cut), 5000)).toBe(true); near(f.stand!, stand, 0.03);
  });
  it("always gives a head that can be drawn, even when the player bends towards the camera", () => {
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const bent = at(SPECS.stand); bent.nose.y = bent.lSho.y + 0.1;
    const odd = Array.from({ length: 400 }, () => Object.fromEntries(Object.keys(stand).map((j) => [j, { x: rnd() * 1.4, y: rnd() * 1.3 - 0.1, v: rnd() }])) as Body);
    const f = new Fitter();
    for (const b of [bent, ...odd]) {
      const shape = buildShape(SPECS.stand, f.first(b, 33, S).outline);
      expect(shape.lSho.y - shape.nose.y).toBeGreaterThan(0.01);
      expect(Object.values(shape).every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
    }
  });
  it("finds a hidden ankle from the heel and toe", () => {
    const pts = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }));
    pts[25] = { x: 0.4, y: 0.7, visibility: 1 }; pts[27] = { x: 0, y: 0, visibility: 0.2 }; pts[29] = { x: 0.4, y: 0.92, visibility: 0.9 }; pts[31] = { x: 0.4, y: 0.93, visibility: 0.1 };
    const a = toBody(pts, 1).lAnk; expect(a.v).toBe(0.9); expect(a.x).toBeCloseTo(0.6); expect(a.y).toBeCloseTo(0.89, 1);
  });
  it("keeps counting when the player moves away in the middle of a march", () => {
    const f = new Fitter(), c = newCounter(); let ok = 0; run(f, () => stand, 4000);
    for (let t = 0; t < 22000; t += 33) {
      const b = place(at(moveSpec("march", t)), t < 5000 ? 1 : 0.7, t < 5000 ? 0 : 0.5, t < 5000 ? 0 : 0.2);
      f.follow(b, 33, true); if (count("march", c, b, f.stand!, "normal") === "rep_ok" && t > 8800) ok++;
    }
    expect(ok).toBeGreaterThanOrEqual(23); // 24 steps in 13.2 s
    near(f.stand!, far, 0.03);
  });
  it("never takes a held squat or a march as the new standing size", () => {
    for (const spec of [SPECS.squatB, mix(SPECS.stand, SPECS.squatB, 0.4), SPECS.marchA]) {
      const f = new Fitter(); run(f, () => stand, 4000);
      for (let t = 0; t < 8000; t += 16) f.follow(at(spec), 16, true);
      expect(Math.abs(f.stand!.hipY - S.hipY)).toBeLessThan(0.005);
    }
  });
});

describe("Aunty corrects the posture", () => {
  const holding = (pose: PoseId) => { const g = newGame("normal"); g.phase = "ride"; g.task = { kind: "pose", pose, heldMs: 0, needMs: 2000, leftMs: 12000, rush: false }; return g; };
  const see = (g: Game, p: Posture, b: (t: number) => Body, ms: number, gentle = false) => { const said: string[] = []; for (let t = 0; t < ms; t += 33) { const body = b(t); g.ok = g.task.kind === "pose" ? matchPose(body, SPECS[g.task.pose], S).ok : {}; const l = p.watch(g, body, S, 33, true, gentle); if (l) said.push(l); } return said; };
  it.each([["handles", "stand", "up"], ["door", "stand", "side"], ["namaste", "stand", "low"], ["handles", "namaste", "tall"]] as const)("%s done as %s gets the right advice once", (pose, doing, fault) => {
    expect(see(holding(pose), new Posture(), () => at(SPECS[doing]), 6000)).toEqual([`fix_${fault}_1`]);
  });
  it("leaves a good pose and a player on the way into it alone", () => {
    expect(see(holding("door"), new Posture(), (t) => at(t < 1000 ? SPECS.stand : SPECS.door), 6000)).toEqual([]);
  });
  it("tells shaky arms to stay still, and admits it when the player fixes it", () => {
    const wobble = (t: number) => at(t < 3000 && Math.floor(t / 400) % 2 ? SPECS.stand : SPECS.door);
    expect(see(holding("door"), new Posture(), wobble, 6000)).toEqual(["fix_still_1", "fix_done"]);
  });
  it("explains bad reps, is kind in gentle mode, and does not nag", () => {
    const g = newGame("normal"), p = new Posture(); g.phase = "ride"; g.task = { kind: "reps", move: "squat", target: 10, done: 0 };
    p.badRep("low"); expect(see(g, p, () => at(SPECS.stand), 1000)).toEqual(["fix_low_1"]);
    p.badRep("low"); expect(see(g, p, () => at(SPECS.stand), 1000)).toEqual([]);
    p.goodRep(); expect(see(g, p, () => at(SPECS.stand), 1000)).toEqual(["fix_done"]);
    const q = new Posture(); q.badRep("low"); expect(see(g, q, () => at(SPECS.stand), 1000, true)).toEqual(["fix_low_g"]);
  });
  it.each(Object.keys(PERIODS) as MoveId[])("says nothing about a clean %s", (move) => {
    const g = newGame("normal"); g.phase = "ride"; g.task = { kind: "reps", move, target: 10, done: 0 };
    expect(see(g, new Posture(), (t) => at(moveSpec(move, t)), 12000)).toEqual([]);
  });
  it("has a line for everything she can say", () => { 
    const every = [...new Set(FIX_LINES.map((k) => k.split("_")[1]))].filter((k) => k !== "ease" && k !== "done"); expect(every.sort()).toEqual(Object.keys(TELL).sort());
    for (const f of every) for (const n of ["1", "2", "g"]) expect(LINES[`fix_${f}_${n}` as keyof typeof LINES]?.speech).toMatch(/[\u0900-\u097f]/);
  });
  it("can point at the place of every mistake", () => {
    for (const f of Object.keys(TELL) as Fault[]) { const m = markOf(f, at(SPECS.squatB), S, "l"); expect(m.bones.length).toBeGreaterThan(0); for (const a of m.arrows) expect(Math.hypot(a.to.x, a.to.y)).toBeCloseTo(1); }
    const knees = markOf("knees", at(SPECS.squatB), S).arrows; expect(knees.map((a) => a.to.x)).toEqual([-1, 1]); // apart, never together
    const crooked = at(SPECS.stand); crooked.lSho.x += 0.1; crooked.rSho.x += 0.1; expect(markOf("tilt", crooked, S).arrows[0].to.x).toBe(-1); // back over the hips
    expect(markOf("up", at(SPECS.pakad), S).arrows[0].at).toMatchObject({ x: at(SPECS.pakad).rWri.x }); // the arm that stayed low
  });
});

describe("listening", () => {
  /** Plays loudness over time, 40 ms a step, and says when and how it ended. */
  const hear = (level: (ms: number) => number) => { const v = new Vad(); for (let ms = 0; ; ms += 40) { const h = v.push(level(ms), 40); if (h === "done" || h === "silent") return { ms, h, send: v.worthSending }; } };
  const syllables = (ms: number, loud: number, room: number) => (ms % 280 < 120 ? loud : room); // short bursts with gaps, like real speech
  it("hears short syllables and waits through a breath in the middle", () => {
    const r = hear((ms) => (ms < 1000 || (ms > 2500 && ms < 3600) || ms > 5000 ? 0.002 : syllables(ms, 0.05, 0.003)));
    expect(r.h).toBe("done"); expect(r.ms).toBeGreaterThan(5000); expect(r.ms).toBeLessThan(5000 + VAD.pauseMs + 300);
  });
  it("hears someone who starts talking at once", () => { expect(hear((ms) => (ms < 2500 ? syllables(ms, 0.06, 0.004) : 0.003))).toMatchObject({ h: "done", send: true }); });
  it("hears a quiet laptop mic", () => { expect(hear((ms) => (ms > 800 && ms < 2600 ? syllables(ms, 0.011, 0.0015) : 0.0015))).toMatchObject({ h: "done", send: true }); });
  it("hears a voice over a noisy fan, and stops when only the fan is left", () => {
    const r = hear((ms) => (ms > 1000 && ms < 3000 ? syllables(ms, 0.07, 0.018) : 0.018 + 0.002 * Math.sin(ms)));
    expect(r).toMatchObject({ h: "done", send: true }); expect(r.ms).toBeLessThan(5000);
  });
  it("gives up on a silent room, and never records for ever", () => {
    expect(hear(() => 0.001)).toEqual({ ms: VAD.waitMs - 40, h: "silent", send: false });
    expect(hear((ms) => syllables(ms, 0.05, 0.003)).ms).toBeLessThanOrEqual(VAD.maxMs + 400);
  });
});

describe("languages and voice money", () => {
  it("fills in numbers and falls back to English and Hinglish", () => {
    expect(t("Pay up in {n}", { n: 9 })).toBe("Pay up in 9");
    setWords("mr-IN", { ui: { "Pay up in {n}": "{n} मध्ये पैसे भरा" }, lines: { shout_home: "घरी आलो!" } });
    expect([t("Pay up in {n}", { n: 9 }), t("New text"), lineText("shout_home"), lineText("tc_ok")]).toEqual(["9 मध्ये पैसे भरा", "New text", "घरी आलो!", "Hmm. Kahani match karti hai. Is baar."]);
    setWords("hinglish");
  });
  it("pays for voice tasks and changes reps by voice without undoing work", () => {
    const g = newGame("normal"); payVoice(g, 15); expect([g.wallet, g.stats.voiceWins]).toEqual([55, 1]);
    g.phase = "ride"; g.task = { kind: "reps", move: "squat", target: 10, done: 9 };
    tune(g, -2); expect(g.task).toMatchObject({ target: 10 }); expect(g.adjust).toBe(-2);
    tune(g, 4); expect(g.task).toMatchObject({ target: 14 }); for (let i = 0; i < 9; i++) tune(g, 4); expect(g.adjust).toBe(8);
  });
  it("wraps a picture in a PDF whose index points at the right bytes", () => {
    const s = new TextDecoder("latin1").decode(pdfFromJpeg(new Uint8Array([255, 216, 255, 217]), 10, 20));
    const start = Number(/startxref\n(\d+)/.exec(s)![1]); expect(s.slice(start, start + 4)).toBe("xref");
    [...s.matchAll(/^(\d{10}) 00000 n /gm)].forEach((m, i) => expect(s.slice(Number(m[1]))).toMatch(new RegExp(`^${i + 1} 0 obj`)));
  });
});

describe("the ticket checker looks at sloppy reps", () => {
  const riding = () => { const g = newGame("normal"); g.phase = "ride"; g.leg = 1; g.storyDone = true; g.wallet = 500; g.rushInMs = 1e9; g.task = { kind: "reps", move: "squat", target: 40, done: 0 }; return g; };
  /** Squats of one depth, on a train that never arrives. */
  const squats = (g: Game, n: number, depth: number, stop: (e: GameEvent) => boolean = () => false) => {
    const seen: string[] = [];
    for (let t = 0; t < n * 2600; t += 40) { g.distance = 5; g.wallet = Math.max(g.wallet, 100); for (const e of step(g, 40, at(mix(SPECS.stand, moveSpec("squat", t), depth)), S)) { seen.push(e.type); if (stop(e)) return seen; } }
    return seen;
  };
  it("comes after many half squats, and leaves after five clean ones", () => {
    const g = riding(); expect(squats(g, 12, 0.5, (e) => e.type === "inspect")).toContain("inspect");
    expect(g.task).toMatchObject({ kind: "reps", move: "squat", target: 5 });
    expect(squats(g, 7, 1)).toContain("inspect_ok"); expect(g.inspect).toBeNull(); expect(g.stats.inspections).toBe(1);
  });
  it("takes a small fine once, then makes it easier and stays away for a while", () => {
    const g = riding(); squats(g, 12, 0.5, (e) => e.type === "inspect"); const before = g.adjust;
    expect(squats(g, 20, 0.5, (e) => e.type === "inspect_fail")).toContain("inspect_fail");
    expect(g.adjust).toBe(before - 2); expect(g.inspectCoolMs).toBeGreaterThan(60000); expect(g.phase).toBe("rest");
  });
  it("stops the fare while he watches, so nobody is thrown off during the check", () => {
    const g = riding(); g.wallet = 3; g.inspect = { leftMs: 20000, got: 0 }; for (let i = 0; i < 150; i++) step(g, 100, at(SPECS.stand), S); expect(g.wallet).toBe(3); expect(g.phase).toBe("ride");
  });
  it("never comes for clean squats or in gentle mode", () => {
    expect(squats(riding(), 12, 1)).not.toContain("inspect");
    const g = riding(); g.inspectCoolMs = Infinity; expect(squats(g, 14, 0.5)).not.toContain("inspect");
  });
});

describe("the story of a workout", () => {
  const plan: Plan = { name: "Mine", rounds: 1, items: [{ asked: "plank", use: "plank", reps: 1, seconds: 20 }, { asked: "squats", use: "squat", reps: 10, sets: 3 }, { asked: "march", use: "march", reps: 0, seconds: 30 }, { asked: "squats", use: "squat", reps: 5 }] };
  it("tells the player's own numbers, from the first station to the last", () => {
    const s = storyOf(plan); expect(s.map((x) => x.from)).toEqual(["Churchgate", "Dadar", "Bandra", "Andheri"]); expect(s[3].to).toBe("Borivali");
    expect(s[0].text).toContain("20 seconds"); expect(s[1].text).toContain("10 reps"); expect(s[2].text).toContain("30 seconds"); expect(s[3].text).not.toBe(s[1].text.replace("10", "5"));
  });
  it("tells about the gentler move when something is sore, and never leaves a gap", () => {
    expect(storyOf(plan, ["knees"])[1].text).toMatch(/elbows|door/); for (const use of USES) for (const n of [0, 1]) expect(beat({ asked: "", use, reps: 10, seconds: 10 }, n)).not.toMatch(/[{}]/);
  });
  it("adds up the time", () => { expect(minutesOf(plan)).toBeGreaterThan(5); expect(minutesOf({ ...plan, rounds: 3 })).toBeGreaterThan(minutesOf(plan)); });
});

describe("the player's own workout", () => {
  // Word for word what a player asked for: 4 platform march, 20 sec seat squat, 10 sec plank, 3 free jumps and 4 squats.
  const mine: Plan = { name: "Mine", rounds: 1, items: [{ asked: "platform march", use: "march", reps: 4 }, { asked: "seat squat", use: "sit", reps: 1, seconds: 20 }, { asked: "plank", use: "plank", reps: 1, seconds: 10 }, { asked: "free jumps", use: "jump", reps: 3 }, { asked: "squat", use: "squat", reps: 4 }] };
  const planked = (): Body => { const b = at(SPECS.stand); const put = (j: "Sho" | "Hip" | "Kne" | "Ank", x: number, y: number) => { for (const k of ["l", "r"] as const) b[`${k}${j}`] = { x, y, v: 1 }; }; put("Sho", 0.4, 0.7); put("Hip", 0.65, 0.74); put("Kne", 0.85, 0.77); put("Ank", 1.05, 0.8); for (const k of ["l", "r"] as const) { b[`${k}Elb`] = { x: 0.4, y: 0.82, v: 1 }; b[`${k}Wri`] = { x: 0.4, y: 0.94, v: 1 }; } return b; };
  /** Somebody who does whatever the screen asks, and a note of every task they were given. */
  const follow = (g: Game, onStep: (g: Game) => void = () => {}) => {
    const asked: string[] = []; let last: unknown = null, t = 0;
    while (g.phase !== "won" && g.phase !== "lost" && t < 1_800_000) {
      if (g.phase === "ride" && g.task !== last) { last = g.task; const k = g.task; asked.push(`${k.kind === "reps" ? `${k.target} ${k.move}` : k.kind === "hold" ? `${k.needMs / 1000}s ${k.hold}` : k.pose}${k.own ? "" : " extra"}`); }
      step(g, 33, g.phase === "ride" && g.task.kind === "hold" && g.task.hold === "plank" ? planked() : sampleBody(g, t), S); t += 33;
      if (g.phase === "argue") resolveStory(g, { won: true, extra: 0, move: "squat" });
      if (g.phase === "question") resolveStory(g, { won: true, extra: 0, move: "lunge" });
      onStep(g);
    }
    return { asked, t };
  };
  it("asks for exactly that list, in that order, and nothing else", () => {
    const g = newGame("normal", [], 6, mine), { asked } = follow(g);
    expect(asked).toEqual(["4 march", "20s sit", "10s plank", "3 jump", "4 squat"]); expect(g.phase).toBe("won");
    expect(g.stats.did).toEqual({ march: 4, sit: 20, plank: 10, jump: 3, squat: 4 });
  });
  it("runs a timed move by the clock, and only while the player keeps moving", () => {
    const g = newGame("normal", [], 0, { name: "Mine", rounds: 1, items: [{ asked: "march", use: "march", reps: 0, seconds: 30 }, { asked: "plank", use: "plank", reps: 0, seconds: 20 }] });
    g.phase = "ride"; g.task = makeTask(g); expect(g.task).toMatchObject({ kind: "reps", move: "march", needMs: 30000, heldMs: 0 });
    for (let i = 0; i < 300; i++) step(g, 33, at(SPECS.stand), S); // ten seconds of standing still
    expect(g.task).toMatchObject({ heldMs: 0 });
    let t = 0; while (g.stepNo === 0 && t < 60000) { step(g, 33, sampleBody(g, t), S); t += 33; }
    expect(t).toBeGreaterThan(29000); expect(t).toBeLessThan(36000); expect(g.stats.did.march).toBeGreaterThan(10); expect(g.task).toMatchObject({ kind: "hold", hold: "plank", needMs: 20000 });
  });
  it("repeats a short list for a full ride, past every station and both arguments", () => {
    const g = newGame("normal", [], 0, { ...mine, rounds: undefined }), seen = new Set<string>(), legs = new Set<number>(); const { asked } = follow(g, (x) => { seen.add(x.phase); legs.add(x.leg); });
    expect(roundsOf({ ...mine, rounds: undefined })).toBe(2); expect(asked.slice(0, 5)).toEqual(asked.slice(5)); expect(asked).toHaveLength(10); expect(legs.size).toBe(5); expect(seen).toContain("rest");
  });
  it("changes in the middle of a ride, without asking again for what is done", () => {
    const g = newGame("normal", [], 0, mine); let changed = false;
    const { asked } = follow(g, (x) => { if (!changed && x.stepNo === 1) { changed = true; changePlan(x, { ...mine, items: [mine.items[0], { asked: "punches", use: "punch", reps: 6 }, mine.items[4]] }); } });
    expect(asked).toEqual(["4 march", "6 punch", "4 squat"]); expect(g.phase).toBe("won");
  });
  it("takes a list in the middle of a normal ride too", () => {
    const g = newGame("normal"); g.phase = "ride"; g.leg = 2; g.storyDone = true; g.distance = 30; g.task = makeTask(g); const was = progressOf(g);
    changePlan(g, mine); expect(g.task).toMatchObject({ own: true, move: "march", target: 4 }); expect(progressOf(g)).toBeCloseTo(was); follow(g); expect(g.phase).toBe("won"); expect(g.stats.did).toMatchObject({ plank: 10, jump: 3 });
  });
  it("still protects sore areas", () => {
    const tasks = (sore: Sore[]) => { const g = newGame("normal", sore, 0, mine); return g.steps.map((_, i) => { g.stepNo = i; const k = makeTask(g); return k.kind === "reps" ? k.move : k.kind === "hold" ? k.hold : k.pose; }); };
    expect(tasks(["knees"])).toEqual(["march", "punch", "plank", "march", "punch"]); expect(tasks(["back"])).toEqual(["march", "sit", "march", "march", "squat"]); expect(new Set(tasks(["knees", "back", "shoulders"]))).toEqual(new Set(["march"]));
  });
  it("lays a coach's sets out with their rests", () => {
    const g = newGame("normal", [], 0, { name: "Coach", coach: { minutes: 10, gear: "dumbbells" }, items: [{ asked: "dumbbell squat", use: "squat", reps: 5, sets: 3, rest: 20 }, { asked: "press", use: "reach", reps: 5, sets: 2, rest: 15 }] });
    expect(g.steps.map((s) => `${s.use} ${s.set}/${s.of}`)).toEqual(["squat 1/3", "squat 2/3", "squat 3/3", "reach 1/2", "reach 2/2"]);
    const rests: number[] = []; let was = ""; follow(g, (x) => { if (x.phase === "rest" && was !== "rest") rests.push(x.restMs); was = x.phase; }); expect(rests.length).toBeGreaterThan(0); expect(rests.every((r) => r === 20000 || r === 15000)).toBe(true); expect(g.phase).toBe("won");
  });
  it("counts a plank only when it is flat and straight", () => {
    expect(holdFault("plank", planked(), S, "normal", {})).toBeNull(); expect(holdFault("plank", at(SPECS.stand), S, "normal", {})).toBe("shape");
    const b = planked(); b.lHip.y = b.rHip.y = 0.86; expect(holdFault("plank", b, S, "normal", {})).toBe("sag"); expect(plank(b)!.sag).toBe(true);
    const high = planked(); high.lHip.y = high.rHip.y = 0.58; expect(holdFault("plank", high, S, "normal", {})).toBe("pike"); expect(advice("plank", planked(), S, {})).toBeNull(); expect(advice("plank", planked(), S, { lKne: 120, rKne: 120 })).toBe("legs");
    const far = planked(); for (const k of ["l", "r"] as const) { far[`${k}Wri`].x = 0.25; far[`${k}Elb`].x = 0.32; } expect(advice("plank", far, S, {})).toBe("hands");
    const elbows = planked(); for (const k of ["l", "r"] as const) { elbows[`${k}Elb`] = { x: 0.4, y: 0.92, v: 1 }; elbows[`${k}Wri`] = { x: 0.24, y: 0.94, v: 1 }; } expect(advice("plank", elbows, S, {})).toBeNull(); // on the elbows, the hands lie in front
    const flat = planked(); for (const k of ["l", "r"] as const) flat[`${k}Wri`] = flat[`${k}Elb`] = { x: 0.35, y: 0.72, v: 1 };
    expect(holdFault("plank", flat, S, "normal", {})).toBe("shape"); // lying on the floor
  });
});

describe("few frames a second", () => {
  const run = (drops: number[]) => { const c = newCounter(); return drops.map((d) => count("squat", c, at(mix(SPECS.stand, SPECS.squatB, d)), S, "normal", true)).filter((e) => e === "rep_ok").length; };
  const deep = hipDrop(at(SPECS.squatB), S), to = (...d: number[]) => d.map((x) => x / deep);
  it("counts a squat when the frame of standing tall was missed", () => { expect(run(to(0, 0.2, 0.35, 0.2, 0.09, 0.25, 0.35, 0.2, 0.08, 0.3, 0.35, 0.1, 0))).toBe(3); });
  it("does not count little bounces at the bottom, or half squats", () => { expect(run(to(0, 0.35, 0.2, 0.35, 0.18, 0.35, 0.2, 0.35, 0))).toBe(1); expect(run(to(0, 0.18, 0.08, 0.18, 0.08, 0.18, 0))).toBe(0); });
});

describe("joint angles", () => {
  const p = (x: number, y: number, z = 0): P3 => ({ x, y, z, v: 1 });
  it("measures in three dimensions, so a knee bent towards the camera still reads right", () => {
    expect(angleAt(p(0, 0), p(0, 1), p(0, 2))).toBeCloseTo(180); expect(angleAt(p(0, 0), p(0, 1), p(1, 1))).toBeCloseTo(90);
    expect(angleAt(p(0, 1, 0), p(0, 1, -1), p(0, 2, -1))).toBeCloseTo(90); // thigh level, pointing at the camera: flat on the picture this looks straight
  });
  it("corrects straight legs fully and a deep bend not at all", () => { expect(straighten(165, 165)).toBe(180); expect(straighten(85, 165)).toBe(85); expect(straighten(120, 165)).toBeCloseTo(126); });
  it("gives no number for a joint it cannot see", () => { const w = lift(at(SPECS.stand), S); w.lAnk.v = 0.2; expect(measureAngles(w)).not.toHaveProperty("lKne"); expect(measureAngles(w).rKne).toBeGreaterThan(165); });
  it("reads each rep's deepest point, corrected for how the player stands", () => {
    const a = new Angles(), crooked = (b: Body) => { const w = lift(b, S); w.lKne.z -= 0.02; w.rKne.z -= 0.02; return w; };
    for (let i = 0; i < 90; i++) a.update(crooked(at(SPECS.stand)), 33, true);
    expect(a.now.lKne).toBeGreaterThan(178);
    const deepest = (scale: number) => { let low = 180; for (let t = 0; t < 2600; t += 33) { a.update(crooked(at(mix(SPECS.stand, moveSpec("squat", t), scale))), 33, false); low = Math.min(low, working("squat", a.now)!); } return low; };
    const deep = deepest(1); expect(deep).toBeGreaterThan(65); expect(deep).toBeLessThan(100); expect(deepest(0.5)).toBeGreaterThan(deep + 15);
  });
  it("keeps up with a quick march, and does not read the same picture twice", () => {
    const a = new Angles(); let low = 180, last = lift(at(SPECS.stand), S);
    for (let t = 0; t < 1200; t += 8) { if (t % 32 === 0) last = lift(at(moveSpec("march", t * 1.8)), S); a.update(last, 8, false); low = Math.min(low, working("march", a.now)!); }
    expect(low).toBeLessThan(115);
  });
});

/** A whole set through the same steps as the camera: steadied points, 3D angles, then the judge. `bend` can spoil the form. */
function judged(move: MoveId, level: Level, o: { cycles?: number; jitter?: number; frame?: number; speed?: number; scale?: number; spoil?: (b: Body) => void; deg?: (d: Angles["now"]) => Angles["now"] } = {}) {
  const { cycles = 6, jitter = 0, frame = 33, speed = 1, scale = 1 } = o, c = newCounter(), w = newWatch(), steady = new SteadyBody(), a = new Angles(), length = PERIODS[move][0] * cycles; let seed = 7, ok = 0; const why: Fault[] = [];
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * jitter;
  for (let i = 0; i < 40; i++) a.update(lift(at(SPECS.stand), S), 33, true);
  for (let t = 0; t < length + 1200; t += frame * speed) {
    const raw = at(t < length ? mix(moveSpec(move, 0), moveSpec(move, t), scale) : moveSpec(move, 0)); o.spoil?.(raw);
    for (const j of Object.values(raw)) { j.x += rnd(); j.y += rnd(); }
    const world = lift(raw, S), b = steady.next(raw, frame); a.update(world, frame, false);
    const v = judge(move, c, w, b, S, level, o.deg ? o.deg(a.now) : a.now, frame); if (v) { if (v.why) why.push(v.why); else ok++; }
  }
  return { ok, why };
}
describe("records", () => {
  it("names only the records this ride really beat, and none on a first ride", () => {
    const g = newGame("normal"); g.phase = "won"; g.bestCombo = 9; Object.assign(g.stats, { cleanReps: 30, rideMs: 400000 });
    expect(recordsOf(PROGRESS, g, 300)).toEqual([]);
    const log = [{ day: "2026-12-27", points: 200, reps: 25, ms: 500000, won: true }], old = { ...PROGRESS, bestPoints: 200, bestCombo: 8, bestMs: 500000, log };
    expect(recordsOf(old, g, 300)).toEqual(["points", "reps", "combo", "time"]); expect(recordsOf({ ...old, bestPoints: 300, bestCombo: 9, bestMs: 400000, log: [{ ...log[0], reps: 30 }] }, g, 300)).toEqual([]);
    g.phase = "lost"; expect(recordsOf(old, g, 300)).not.toContain("time");
  });
});
describe("only clean reps count", () => {
  const all = Object.keys(PERIODS) as MoveId[], levels = Object.keys(LEVELS) as Level[];
  it.each(all.flatMap((m) => levels.map((l) => [m, l] as const)))("counts every clean %s on %s", (m, l) => { expect(judged(m, l)).toEqual({ ok: 6 * PERIODS[m][1], why: [] }); });
  it.each(all)("still counts a clean %s with a shaky camera, and at 12 pictures a second", (m) => {
    expect(judged(m, "normal", { jitter: 0.008 })).toEqual({ ok: 6 * PERIODS[m][1], why: [] }); expect(judged(m, "normal", { frame: 83 })).toEqual({ ok: 6 * PERIODS[m][1], why: [] });
  });
  it.each([["squat", 0.55, "low"], ["march", 0.42, "march"], ["reach", 0.72, "up"], ["lunge", 0.45, "lunge"]] as const)("a small %s earns nothing and says what to fix", (m, scale, fault) => { const r = judged(m, "normal", { scale }); expect(r.ok).toBe(0); expect(new Set(r.why)).toEqual(new Set([fault])); });
  it("believes the angle when the picture alone looks deep enough", () => {
    const shallow = judged("squat", "normal", { deg: (d) => ({ ...d, lKne: Math.max(d.lKne ?? 180, 128), rKne: Math.max(d.rKne ?? 180, 128) }) }); expect(shallow).toEqual({ ok: 0, why: Array(6).fill("low") });
  });
  it("decides from the picture when the angle cannot be seen", () => { expect(judged("squat", "normal", { deg: () => ({}) }).ok).toBe(6); });
  it("rejects a folded back, knees falling in, bent arms and one lazy arm", () => {
    expect(judged("squat", "normal", { deg: (d) => ({ ...d, lean: 60 }) })).toEqual({ ok: 0, why: Array(6).fill("lean") });
    expect(judged("squat", "normal", { spoil: (b) => { const m = (b.lAnk.x + b.rAnk.x) / 2; b.lKne.x = m - 0.015; b.rKne.x = m + 0.015; } })).toEqual({ ok: 0, why: Array(6).fill("knees") });
    expect(judged("reach", "normal", { deg: (d) => ({ ...d, lElb: 95, rElb: 95 }) }).ok).toBe(0); expect(judged("reach", "normal", { deg: (d) => ({ ...d, lSho: 100 }) }).ok).toBe(0);
  });
  it("checks the form of a lunge, a march, a reach and a punch too", () => {
    expect(judged("lunge", "normal", { deg: (d) => ({ ...d, lean: 55 }) })).toEqual({ ok: 0, why: Array(12).fill("lean") }); expect(judged("lunge", "normal", { deg: (d) => ({ ...d, lean: 35 }) }).ok).toBe(12); // a lunge may lean a little
    expect(judged("lunge", "normal", { spoil: (b) => { b.lKne.x = Math.max(b.lKne.x, b.lAnk.x + S.leg * 0.2); b.rKne.x = Math.min(b.rKne.x, b.rAnk.x - S.leg * 0.2); }, deg: (d) => ({ ...d, lKne: 110, rKne: 110 }) })).toEqual({ ok: 0, why: Array(12).fill("knee") });
    expect(judged("march", "normal", { deg: (d) => ({ ...d, lean: -40 }) })).toEqual({ ok: 0, why: Array(12).fill("back") }); expect(judged("reach", "normal", { deg: (d) => ({ ...d, lean: -40 }) })).toEqual({ ok: 0, why: Array(6).fill("back") });
    expect(judged("reach", "normal", { deg: (d) => ({ ...d, lElb: 95, rElb: 95 }) }).why[0]).toBe("elbow");
    const crooked = (b: Body) => { for (const j of ["lSho", "rSho", "lElb", "rElb", "lWri", "rWri", "nose"] as const) b[j].x += S.torso * 0.4; }; expect(judged("punch", "normal", { spoil: crooked }).ok).toBe(0); expect(judged("reach", "normal", { spoil: crooked }).why[0]).toBe("tilt");
  });
  it("a press counts only when both elbows bend on the way down", () => {
    const press = (down: Spec, o: { hide?: boolean; frame?: number; level?: Level } = {}) => { // up from the shoulders, then down as told
      const c = newCounter(), w = newWatch(), steady = new SteadyBody(), a = new Angles(), top = SPECS.reachB, frame = o.frame ?? 33, why: (Fault | null)[] = [];
      for (let i = 0; i < 40; i++) a.update(lift(at(SPECS.stand), S), 33, true);
      for (let t = 0; t < 2400 * 4; t += frame) {
        const p = (t % 2400) / 2400, k = Math.min(1, p < 0.5 ? p * 2.6 : (1 - p) * 2.6), raw = at(mix(p < 0.5 ? SPECS.reachA : down, top, k)), world = lift(raw, S); a.update(world, frame, false);
        const v = judge("reach", c, w, steady.next(raw, frame), S, o.level ?? "normal", o.hide ? {} : a.now, frame); if (v) why.push(v.why);
      }
      return why;
    };
    const straight: Spec = { armL: [10, 10], armR: [10, 10] }, bent = SPECS.reachA, one: Spec = { armL: bent.armL, armR: straight.armR };
    for (const level of ["easy", "normal", "beast"] as Level[]) { expect(press(bent, { level })).toEqual([null, null, null, null].slice(0, press(bent, { level }).length)); expect(new Set(press(straight, { level }))).toEqual(new Set(["bend"])); }
    expect(press(bent).length).toBeGreaterThanOrEqual(3); expect(press(straight).length).toBeGreaterThanOrEqual(3);
    expect(new Set(press(one))).toEqual(new Set(["bend"])); // one lazy arm is enough to refuse it
    expect(new Set(press(straight, { hide: true }))).toEqual(new Set(["bend"])); expect(new Set(press(bent, { hide: true }))).toEqual(new Set([null])); // elbows hidden: the picture decides
    expect(new Set(press(straight, { frame: 83 }))).toEqual(new Set(["bend"])); expect(new Set(press(bent, { frame: 83 }))).toEqual(new Set([null]));
  });
  it("points out smaller mistakes without refusing the rep", () => {
    const low = () => at(SPECS.squatB), off = low(); for (const j of ["lHip", "rHip"] as const) off[j].x += S.leg * 0.2; expect(advice("squat", off, S, {})).toBe("shift");
    const close = low(); close.lAnk.x = S.cx - 0.02; close.rAnk.x = S.cx + 0.02; expect(advice("squat", close, S, {})).toBe("feet");
    const side = low(); for (const j of Object.keys(side) as (keyof Body)[]) side[j].x = S.cx + (j.startsWith("l") ? -0.01 : 0.01); expect(advice("squat", side, S, {})).toBeNull();
    for (const k of ["l", "r"] as const) side[`${k}Hee`].y -= S.leg * 0.06; expect(advice("squat", side, S, {})).toBe("heels");
    for (const k of ["l", "r"] as const) side[`${k}Hee`].y = side[`${k}Toe`].y; expect(advice("squat", side, S, {})).toBeNull();
    expect(advice("squat", low(), S, {})).toBeNull(); expect(advice("squat", at(SPECS.stand), S, {})).toBeNull();
    expect(advice("lunge", low(), S, { lKne: 110, rKne: 115 }, "l")).toBe("trail"); expect(advice("lunge", low(), S, { lKne: 110, rKne: 168 }, "l")).toBeNull();
  });
  it("never says stand up before the angle agrees, even with few pictures", () => {
    const c = newCounter(), w = newWatch(); judge("squat", c, w, at(SPECS.stand), S, "normal", { lKne: 178, rKne: 178 }, 230);
    for (const knee of [108, 107]) { judge("squat", c, w, at(SPECS.squatB), S, "normal", { lKne: knee, rKne: knee }, 230); expect(c.hit).toBe(false); }
    judge("squat", c, w, at(SPECS.squatB), S, "normal", { lKne: 100, rKne: 100 }, 230); expect(c.hit).toBe(true);
  });
  it("shows a mistake while it lasts, sooner than Aunty speaks, and takes the mark away after", () => {
    const g = newGame("normal"), p = new Posture(); g.phase = "ride"; g.task = { kind: "reps", move: "squat", target: 10, done: 0 }; const see = (lean: number, ms: number) => { for (let t = 0; t < ms; t += 33) p.watch(g, at(SPECS.squatB), S, 33, false, false, { lean }); return p.live; };
    expect(see(10, 1000)).toBeNull(); expect(see(62, 200)).toBeNull(); expect(see(62, 300)).toBe("lean"); expect(see(10, 200)).toBe("lean"); expect(see(10, 600)).toBeNull();
  });
  it("the sample player gets one march and one squat wrong, then does them well", () => {
    for (const [move, f] of [["march", "march"], ["squat", "low"]] as const) {
      const g = newGame("normal"); g.phase = "ride"; g.storyDone = true; g.rushInMs = 1e9; g.inspectCoolMs = Infinity; g.wallet = 500; g.task = { kind: "reps", move, target: 40, done: 0 };
      for (let t = 0; t < 12000; t += 33) { g.distance = 5; step(g, 33, sampleBody(g, t, slipSpec), S); } expect(g.stats.slips).toEqual({ [f]: 1 }); expect(g.stats.cleanReps).toBeGreaterThan(2);
    }
  });
  it("counts a squat filmed from the side, where the body leans forward and the hips go back", () => {
    const side = (b: Body) => { const x = 0.667, drop = Math.max(0, hipDrop(b, S)); for (const j of Object.keys(b) as (keyof Body)[]) b[j].x = x + (j.startsWith("l") ? -0.01 : 0.01); for (const k of ["l", "r"] as const) { b[`${k}Hip`].x += drop * 0.3; b[`${k}Sho`].x -= drop * 0.2; b[`${k}Kne`].x -= drop * 0.3; } };
    expect(judged("squat", "normal", { spoil: side, deg: (d) => ({ ...d, lean: 30 }) })).toEqual({ ok: 6, why: [] });
  });
  it("lets a deep knee angle win over the flat picture, but never without real movement", () => {
    const knee = (n: number) => (d: Angles["now"]) => ({ ...d, lKne: Math.min(d.lKne ?? 180, n), rKne: Math.min(d.rKne ?? 180, n) });
    expect(judged("squat", "normal", { scale: 0.55, deg: knee(100) }).ok).toBe(6); expect(judged("squat", "normal", { scale: 0.35, deg: knee(100) }).ok).toBe(0);
  });
  it("does not judge a move that was already under way when the exercise began", () => {
    const c = newCounter(), w = newWatch(); for (let t = PERIODS.reach[0] * 0.75; t < PERIODS.reach[0]; t += 33) expect(judge("reach", c, w, at(moveSpec("reach", t)), S, "normal", {}, 33)).toBeNull();
  });
  it("ends the squat when the knees are straight, even if the hips settle a little lower", () => {
    const low = at(mix(SPECS.stand, SPECS.squatB, 0.08 / hipDrop(at(SPECS.squatB), S))), c = newCounter(), w = newWatch(), f = (b: Body, n: number, knee: number) => { let v = null; for (let i = 0; i < n; i++) v = judge("squat", c, w, { ...b }, S, "normal", { lKne: knee, rKne: knee }, 33) ?? v; return v; };
    f(at(SPECS.stand), 5, 178); f(at(SPECS.squatB), 25, 90); expect(f(low, 5, 176)).toMatchObject({ why: null }); expect(f(low, 60, 176)).toBeNull();
  });
  it("forgives one shaky moment", () => { let n = 0; expect(judged("squat", "normal", { deg: (d) => ({ ...d, lean: n++ % 40 < 3 ? 60 : 10 }) }).ok).toBe(6); });
  it("does not count dropping and bouncing", () => { const r = judged("squat", "normal", { speed: 6, frame: 16 }); expect(r.ok).toBe(0); });
  it("wants a full stand between two squats, unless the camera is too slow to see it", () => {
    const deep = hipDrop(at(SPECS.squatB), S), run = (ms: number, times: number) => { const c = newCounter(), w = newWatch(); let ok = 0; for (const d of [0, 0.2, 0.35, 0.2, 0.1, 0.25, 0.35, 0.2, 0.1, 0.3, 0.35, 0.1, 0, 0]) for (let i = 0; i < times; i++) { const v = judge("squat", c, w, at(mix(SPECS.stand, SPECS.squatB, d / deep)), S, "normal", {}, ms); if (v && !v.why) ok++; } return ok; };
    expect(run(33, 6)).toBe(1); expect(run(300, 1)).toBe(3);
  });
  it("only fills a squat hold while it is really low", () => {
    expect(holdFault("sit", at(SPECS.squatB), S, "normal", { lKne: 95, rKne: 95 })).toBeNull(); expect(holdFault("sit", at(SPECS.squatB), S, "normal", { lKne: 135, rKne: 135 })).toBe("low"); expect(holdFault("sit", at(SPECS.stand), S, "normal", {})).toBe("low"); expect(holdFault("sit", at(SPECS.squatB), S, "normal", { lKne: 95, rKne: 95, lean: 60 })).toBe("lean");
  });
  it("a bad rep pays nothing, ends the combo and crushes a ladoo now and then", () => {
    const g = newGame("normal"); g.phase = "ride"; g.storyDone = true; g.rushInMs = 1e9; g.inspectCoolMs = Infinity; g.task = { kind: "reps", move: "squat", target: 40, done: 0 }; const seen: GameEvent[] = [];
    for (let t = 0; t < 2600 * 6 + 300; t += 33) { g.distance = 5; seen.push(...step(g, 33, at(moveSpec("squat", t)), S, { lKne: 130, rKne: 130 })); }
    expect(seen.filter((e) => e.type === "rep")).toEqual(Array(6).fill({ type: "rep", good: false, pay: 0, why: "low", deg: 130 })); expect(g.task).toMatchObject({ done: 0 }); expect(g.stats).toMatchObject({ earned: 0, badReps: 6 }); expect(ladoosOf(g)).toBe(10);
  });
});

describe("the steady hand", () => {
  it("calms a shaky point at rest and stays close to a moving one", () => {
    const f = new SteadyBody(); let seed = 3, shake = 0, late = 0; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.01;
    for (let i = 0; i < 90; i++) { const b = at(SPECS.stand); b.nose.x += rnd(); const x = f.next(b, 33).nose.x; if (i > 30) shake = Math.max(shake, Math.abs(x - at(SPECS.stand).nose.x)); }
    for (let i = 0; i < 40; i++) { const b = at(SPECS.stand); b.lWri.y -= i * 0.015; late = Math.max(late, Math.abs(f.next(b, 33).lWri.y - b.lWri.y)); }
    expect(shake).toBeLessThan(0.0035); expect(late).toBeLessThan(0.03);
  });
});

describe("skips, nudges and introductions", () => {
  const riding = () => { const g = newGame("normal"); g.phase = "ride"; g.storyDone = true; g.wallet = 900; g.rushInMs = 1e9; g.task = makeTask(g); return g; };
  const still = (g: Game, ms: number) => { const out: GameEvent[] = []; for (let t = 0; t < ms; t += 50) out.push(...step(g, 50, at(SPECS.stand), S)); return out; };
  it("speaks up when nobody moves, in the warm-up too, and starts over after a rep", () => {
    const g = riding(), n = still(g, 30000).filter((e) => e.type === "slowing"); expect(n).toEqual([1, 2, 3, 4].map((k) => ({ type: "slowing", n: k })));
    for (let t = 0; t < 1200; t += 33) step(g, 33, at(moveSpec("march", t)), S); expect(g.idleN).toBe(0);
    expect(still(newGame("normal"), 7000).filter((e) => e.type === "slowing")).toHaveLength(1);
  });
  it("skips the warm-up, before or during it", () => {
    const g = newGame("normal"); expect(skipPhase(g)).toEqual([{ type: "next" }]); expect(g.phase).toBe("countdown");
    const h = newGame("normal"); boardNow(h); expect(h).toMatchObject({ phase: "station", leg: 0, task: { move: "march", target: 30 } }); still(h, 12000); expect(h.phase).toBe("ride");
  });
  it("skips one exercise without pay or fine, but not the inspection or a surprise pose", () => {
    const g = riding(), was = g.wallet; expect(skipTask(g)[0]).toMatchObject({ type: "rest", fresh: true }); expect(g).toMatchObject({ phase: "rest", wallet: was, task: { move: "reach" } }); expect(g.stats).toMatchObject({ skipped: 1, cleanReps: 0 });
    const h = riding(); h.inspect = { leftMs: 9000, got: 0 }; expect(skipTask(h)).toEqual([]);
  });
  it("skips through a whole list to home, and that is not a workout for the streak", () => {
    const g = newGame("normal", [], 0, { name: "Mine", rounds: 1, items: [{ asked: "squat", use: "squat", reps: 4 }, { asked: "march", use: "march", reps: 4 }] }); skipPhase(g);
    for (let i = 0; i < 4000 && g.phase !== "won"; i++) { step(g, 100, at(SPECS.stand), S); skipTask(g); if (g.phase === "argue" || g.phase === "question") resolveStory(g, { won: false, extra: 0, move: "squat" }); if (g.phase === "station" || g.phase === "cooldown") skipPhase(g); }
    expect(g.phase).toBe("won"); expect(afterRide(PROGRESS, g, false).streak).toBe(0);
  });
  it("introduces every new exercise, and the fare waits", () => {
    const { log } = ride("normal"), done = log.filter((e) => e.type === "task_done").length; expect(log.filter((e) => e.type === "rest").length).toBeGreaterThanOrEqual(done - LEGS * 2);
    const g = riding(); skipTask(g); const was = g.wallet; still(g, RIDE.introSeconds * 1000 - 100); expect(g).toMatchObject({ phase: "rest", wallet: was }); still(g, 200); expect(g.phase).toBe("ride");
  });
  it("has a spoken start for every exercise, and none of the new lines can cost credits", () => {
    for (const u of USES) expect(LINES).toHaveProperty(u === "plank" ? "plank_ready" : `start_${u}`);
    for (const [id, l] of Object.entries(LINES)) if (/^(start|idle|ch|end|warm)_/.test(id)) expect(l.device, id).toBe(true);
    for (const id of ["idle_g1", "idle_g2", "idle_help"] as const) expect(LINES[id].gentle).toBe(true);
  });
});

describe("form that can hurt", () => {
  const squatting = () => { const g = newGame("normal"); g.phase = "ride"; g.task = { kind: "reps", move: "squat", target: 30, done: 0 }; return g; };
  const watch = (g: Game, body: (t: number) => Body, ms: number, deg = {}, gentle = false) => { const q = new Posture(), out: string[] = []; for (let t = 0; t < ms; t += 33) { const l = q.watch(g, body(t), S, 33, true, gentle, deg); if (l) out.push(l); } return { out, q }; };
  it("warns at once about a back that folds forward, kindly in gentle mode", () => {
    expect(watch(squatting(), () => at(SPECS.squatB), 1000, { lean: 62 }).out).toEqual(["fix_lean_1"]); expect(watch(squatting(), () => at(SPECS.squatB), 1000, { lean: 62 }, true).out).toEqual(["fix_lean_g"]);
    expect(watch(squatting(), () => at(SPECS.squatB), 1000, { lean: 35 }).out).toEqual([]);
  });
  it("warns about knees that fall in while the squat is still low", () => {
    const b = at(SPECS.squatB), m = (b.lAnk.x + b.rAnk.x) / 2; b.lKne.x = m - 0.01; b.rKne.x = m + 0.01; const { out, q } = watch(squatting(), () => b, 600); expect(out).toEqual(["fix_knees_1"]); expect(RISK[q.risk!]).toContain("knees");
  });
  it("warns about dropping too fast, but only when it happens twice, and never for a slow squat", () => {
    const drop = (every: number, down: number) => (t: number) => at(mix(SPECS.stand, SPECS.squatB, Math.min(1, (t % every) / down) * (t % every < every / 2 ? 1 : 0)));
    expect(watch(squatting(), drop(2000, 120), 1500).out).toEqual([]); expect(watch(squatting(), drop(2000, 120), 3500).out).toEqual(["fix_fast_1"]); expect(watch(squatting(), drop(3000, 900), 12000).out).toEqual([]);
  });
  it("says nothing about speed when the camera is too slow to tell", () => {
    let seen: Body | null = null; const slow = (t: number) => (t % 264 < 33 || !seen ? (seen = at(mix(SPECS.stand, SPECS.squatB, (1 - Math.cos((t / 2600) * 2 * Math.PI)) / 2))) : seen);
    expect(watch(squatting(), slow, 20000).out).toEqual([]);
  });
  it("stops and makes the set easier after the third warning", () => {
    const { out } = watch(squatting(), () => at(SPECS.squatB), 45000, { lean: 62 }); expect(out.slice(0, 3)).toEqual(["fix_lean_1", "fix_lean_2", "fix_ease"]);
  });
});

describe("breaks, scenes and voice", () => {
  it("water is free, stops the fare and comes once per stop", () => {
    const g = newGame("normal"); g.phase = "ride"; g.wallet = 5;
    expect(buy(g, "water")).toEqual([{ type: "bought", item: "water" }]); expect(g).toMatchObject({ phase: "chai", treat: "water", wallet: 5 });
    let ms = 0; while ((g.phase as string) === "chai") { step(g, 100, at(SPECS.stand), S); ms += 100; } expect(ms).toBe(RIDE.water.seconds * 1000); expect(g.wallet).toBe(5);
    expect(buy(g, "water")).toEqual([]);
  });
  it("can jump straight into either argument", () => {
    const g = newGame("normal"); expect(startScene(g, 1)).toEqual([{ type: "argue" }]); expect(g.phase).toBe("argue");
    resolveStory(g, { won: false, extra: 2, move: "squat" }); expect(g.task).toMatchObject({ move: "squat", target: 2 });
    expect(startScene(g, 2)).toEqual([{ type: "question" }]); resolveStory(g, { won: false, extra: 3, move: "lunge" }); expect(g.task).toMatchObject({ move: "lunge", target: 3 });
  });
  it("asks for one voice act on the first and last leg", () => {
    for (const leg of [0, 1, LEGS - 1]) { const g = newGame("normal"); g.phase = "ride"; g.leg = leg; g.storyDone = true; g.distance = RIDE.legDistance * 0.5; g.wallet = 500; let n = 0; for (let i = 0; i < 200; i++) n += step(g, 100, at(SPECS.stand), S).filter((e) => e.type === "voice").length; expect(n).toBe(leg === 1 ? 0 : 1); }
  });
});

describe("points and records", () => {
  const ride = (day: string, clean = 90) => { const g = newGame("normal"); g.phase = "won"; g.stats = { ...g.stats, cleanReps: clean, argumentsWon: 2, voiceWins: 5, poses: 8, rideMs: 300000 }; g.bestCombo = 15; return { g, day }; };
  it("adds up points, records and today's dare, but pays the dare once a day", () => {
    const { g, day } = ride("2026-12-26"), one = afterRide(PROGRESS, g, false, day), two = afterRide(one, g, false, day);
    expect(challengeDone(g, day)).toBe(true); expect(one.points).toBe(pointsOf(g) + 100); expect(two.points - one.points).toBe(pointsOf(g));
    expect(two).toMatchObject({ rides: 2, streak: 1, bestCombo: 15, reps: 180, argumentsWon: 4 }); expect(two.log).toHaveLength(2);
  });
  it("remembers an unfinished try without counting it for the streak", () => {
    const { g, day } = ride("2026-12-26", 12); g.phase = "lost"; const p = afterRide(PROGRESS, g, false, day);
    expect(p.log[0]).toMatchObject({ won: false, reps: 12 }); expect(p.streak).toBe(0);
  });
  it("ends an old streak, gives titles and has a dare for every day", () => {
    const p = { ...PROGRESS, streak: 6, lastDay: "2026-12-20" }; expect(streakNow(p, "2026-12-23")).toBe(6); expect(streakNow(p, "2026-12-24")).toBe(0);
    expect(rankOf(0)).toMatchObject({ label: "Platform pe", left: 800 }); expect(rankOf(99999)).toMatchObject({ next: null, fill: 1 });
    expect(new Set(["2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29"].map((d) => challengeOf(d).id)).size).toBe(5);
  });
  it("tells Aunty real numbers and never the health answers", () => {
    const g = newGame("normal", ["knees"]); g.phase = "ride"; g.wallet = 27.6; g.leg = 1; const f = facts(g, PROGRESS);
    expect(f).toMatchObject({ money: 27, short_for_chai: 13, stations_left_to_go_home: 3 }); expect(JSON.stringify(f)).not.toMatch(/knee|sore/i); expect(Object.keys(f).length).toBeLessThanOrEqual(30);
  });
});

describe("listening while working out", () => {
  const hear = (level: (ms: number) => number) => { const v = new Vad(VAD_OPEN); for (let ms = 0; ; ms += 40) { const h = v.push(level(ms), 40); if (h === "done" || h === "silent") return { ms, h, send: v.began }; } };
  it("sends a sentence and drops footsteps, breathing and silence", () => {
    expect(hear((ms) => (ms > 1000 && ms < 2600 ? 0.06 : 0.004))).toMatchObject({ h: "done", send: true });
    expect(hear((ms) => (ms % 700 < 90 ? 0.09 : 0.004)).send).toBe(false);
    expect(hear(() => 0.008)).toMatchObject({ h: "silent", send: false });
  });
  it("does not restart in the middle of a first word", () => {
    expect(hear((ms) => (ms > VAD_OPEN.waitMs - 120 && ms < VAD_OPEN.waitMs + 1500 ? 0.06 : 0.004))).toMatchObject({ h: "done", send: true });
  });
});

describe("mic and speaker", () => {
  const d = (kind: "audioinput" | "audiooutput", deviceId: string, label: string) => ({ kind, deviceId, label });
  const all = [d("audioinput", "default", "Default - Microphone Array (Realtek)"), d("audioinput", "communications", "Communications - Microphone Array (Realtek)"), d("audioinput", "a", "Microphone Array (Realtek)"), d("audioinput", "b", "Headset (boAt Rockerz 255)"),
    d("audiooutput", "default", "Default - Headphones (AirPods)"), d("audiooutput", "c", "Speakers (Realtek) (10ec:0257)"), d("audiooutput", "e", "Headphones (AirPods)")];
  it("lists each device once, and knows headphones from a normal speaker", () => {
    expect(tidy(all, "audioinput").map((x) => [x.id, x.headphones])).toEqual([["", false], ["a", false], ["b", true]]);
    expect(tidy(all, "audiooutput").map((x) => [x.id, x.name, x.headphones])).toEqual([["", "Headphones (AirPods)", true], ["c", "Speakers (Realtek)", false], ["e", "Headphones (AirPods)", true]]);
  });
  it("hides nameless devices until the mic is allowed", () => expect(tidy([d("audioinput", "", "")], "audioinput")).toEqual([{ id: "", name: "", headphones: false }]));
  it("offers all 22 official languages with an English name", () => {
    expect(LANGS.length).toBe(24); expect(Object.keys(ENGLISH).length).toBe(22);
    expect(LANGS.filter(([l]) => borrowedVoice(l)).map(([l]) => l).sort()).toEqual(["as-IN", "brx-IN", "doi-IN", "kok-IN", "ks-IN", "mai-IN", "mni-IN", "ne-IN", "sa-IN", "sat-IN", "sd-IN", "ur-IN"]);
  });
});
