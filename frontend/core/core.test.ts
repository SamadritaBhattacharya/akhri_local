import { describe, expect, it } from "vitest";
import { SAMPLE_STAND as S, SPECS, buildShape, isMatch, matchPose, measure, mix, pickPlayer, shapeToBody, smooth, standingStraight, toBody, visible, type Body, type Spec } from "./body";
import { LEVELS, POSES, RIDE, type Level, type MoveId, type PoseId } from "./config";
import { LEGS, buy, makeTask, newGame, pointsOf, resolveStory, startScene, step, swap, type Game, type GameEvent, payVoice, tune } from "./engine";
import { facts } from "../game/facts";
import { pdfFromJpeg } from "../game/pdf";
import { Fitter } from "./fit";
import { count, newCounter } from "./moves";
import { FIX_LINES, Posture } from "./posture";
import { lineText, setWords, t } from "./i18n";
import { VAD, VAD_OPEN, Vad } from "./vad";
import { PROGRESS, afterRide, challengeDone, challengeOf, rankOf, streakNow } from "./save";
import { moveSpec, sampleBody } from "./sample";
import { ENGLISH, LANGS, borrowedVoice } from "./i18n";
import { tidy } from "../game/devices";

const at = (spec: Spec) => shapeToBody(buildShape(spec, S));
const PERIODS: Record<MoveId, [number, number]> = { march: [1100, 2], reach: [2200, 1], squat: [2600, 1], lunge: [4400, 2], punch: [1900, 2] };

function reps(move: MoveId, cycles: number, level: Level, jitter = 0, scale = 1) {
  const c = newCounter(); let ok = 0, bad = 0, seed = 7; let prev: Body | null = null;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * jitter;
  for (let t = 0; t < PERIODS[move][0] * cycles + 700; t += 33) {
    const raw = at(t < PERIODS[move][0] * cycles ? mix(moveSpec(move, 0), moveSpec(move, t), scale) : moveSpec(move, 0));
    for (const j of Object.values(raw)) { j.x += rnd(); j.y += rnd(); }
    prev = smooth(prev, raw);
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
    const g = newGame("normal"); let t = 0;
    for (let ms = 0; g.phase !== "won" && g.phase !== "lost" && ms < 1_800_000; ms += 40) {
      const move = ms % 20000 < 20000 * pace; if (move) t += 40;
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
    p.badRep("squat"); expect(see(g, p, () => at(SPECS.stand), 1000)).toEqual(["fix_low_1"]);
    p.badRep("squat"); expect(see(g, p, () => at(SPECS.stand), 1000)).toEqual([]);
    p.goodRep(); expect(see(g, p, () => at(SPECS.stand), 1000)).toEqual(["fix_done"]);
    const q = new Posture(); q.badRep("squat"); expect(see(g, q, () => at(SPECS.stand), 1000, true)).toEqual(["fix_low_g"]);
  });
  it.each(Object.keys(PERIODS) as MoveId[])("says nothing about a clean %s", (move) => {
    const g = newGame("normal"); g.phase = "ride"; g.task = { kind: "reps", move, target: 10, done: 0 };
    expect(see(g, new Posture(), (t) => at(moveSpec(move, t)), 12000)).toEqual([]);
  });
  it("has a line for everything she can say", () => { expect(FIX_LINES).toHaveLength(34); });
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
    expect(g.adjust).toBe(before - 2); expect(g.inspectCoolMs).toBeGreaterThan(60000); expect(g.phase).toBe("ride");
  });
  it("stops the fare while he watches, so nobody is thrown off during the check", () => {
    const g = riding(); g.wallet = 3; g.inspect = { leftMs: 20000, got: 0 }; for (let i = 0; i < 150; i++) step(g, 100, at(SPECS.stand), S); expect(g.wallet).toBe(3); expect(g.phase).toBe("ride");
  });
  it("never comes for clean squats or in gentle mode", () => {
    expect(squats(riding(), 12, 1)).not.toContain("inspect");
    const g = riding(); g.inspectCoolMs = Infinity; expect(squats(g, 14, 0.5)).not.toContain("inspect");
  });
});

describe("the player's own workout", () => {
  const plan = { name: "Mine", items: [{ asked: "burpees", use: "march" as const, reps: 24 }, { asked: "chair sit", use: "squat" as const, reps: 9 }, { asked: "tree pose", use: "patli" as const, reps: 1 }] };
  it("is followed in order, over and over, with the player's own names", () => {
    const g = newGame("normal", [], 6, plan), seen = [];
    for (g.planNo = 0; g.planNo < 4; g.planNo++) seen.push(makeTask(g));
    expect(seen[0]).toMatchObject({ kind: "reps", move: "march", target: 24, asked: "burpees" }); expect(seen[1]).toMatchObject({ move: "squat", target: 9 });
    expect(seen[2]).toMatchObject({ kind: "pose", pose: "patli" }); expect(seen[3]).toMatchObject({ asked: "burpees" });
  });
  it("still swaps moves for sore knees", () => { const g = newGame("normal", ["knees"], 0, plan); g.planNo = 1; expect(makeTask(g)).toMatchObject({ move: "punch" }); });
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
