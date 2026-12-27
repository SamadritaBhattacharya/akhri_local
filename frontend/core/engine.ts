// The ride rules: money, speed, tasks, stations. Plain data and functions, no camera, no 3D, no network.
import { LEVELS, MOVES, POINTS, POSES, RIDE, STATIONS, type HoldId, type Level, type MoveId, type PoseId } from "./config";
import { SPECS, isMatch, matchPose, type Body, type Stand } from "./body";
import type { Deg } from "./angles";
import { depth, holdFault, judge, newWatch, type Fault, type Watch } from "./form";
import { SQUAT_BAR, hipDrop, newCounter, type Counter } from "./moves";

export type Sore = "knees" | "back" | "shoulders";
export type Task =
  | { kind: "reps"; move: MoveId; target: number; done: number; asked?: string; own?: boolean; needMs?: number; heldMs?: number; stillMs?: number } // own: a step of the player's plan. needMs: done by the clock, not by reps
  | { kind: "pose"; pose: PoseId; asked?: string; own?: boolean; heldMs: number; needMs: number; leftMs: number; rush: boolean }
  | { kind: "hold"; hold: HoldId; asked?: string; own?: boolean; heldMs: number; needMs: number };
export type Phase = "warmup" | "countdown" | "ride" | "rest" | "chai" | "station" | "argue" | "question" | "cooldown" | "won" | "lost";

export type GameEvent =
  | { type: "rep"; good: boolean; pay: number; why?: Fault; deg?: number | null } | { type: "task_done" } | { type: "pose_ok"; rush: boolean } | { type: "pose_missed"; rush: boolean }
  | { type: "streak" } | { type: "slowing"; n: number } | { type: "broke" } | { type: "saved" } | { type: "lost" } | { type: "won" }
  | { type: "station"; index: number } | { type: "leg"; index: number } | { type: "argue" } | { type: "question" }
  | { type: "bought"; item: Item } | { type: "too_poor"; item: Item } | { type: "chai_over" } | { type: "rush" } | { type: "cooldown" }
  | { type: "inspect" } | { type: "inspect_ok" } | { type: "inspect_fail" } | { type: "voice" }
  | { type: "rest"; ms: number; fresh: boolean } | { type: "next" } | { type: "set"; last: boolean } | { type: "held"; pay: number } | { type: "half" };
export type Item = "express" | "chai" | "water";
/** The player's own workout. `asked` is their name for it, `use` is the move the camera can count. */
export type Use = MoveId | PoseId | HoldId;
export type PlanItem = { asked: string; use: Use; reps: number; seconds?: number; sets?: number; rest?: number };
export type Plan = { name: string; items: PlanItem[]; rounds?: number; coach?: { minutes: number; gear: string } };
/** One line of the plan, laid out in the order it is done. */
export type Step = PlanItem & { set: number; of: number; round: number; rounds: number };
/** Short lists repeat, so the train still passes every station. The player can change this. */
export const roundsOf = (p: Plan) => p.rounds ?? (p.coach ? 1 : Math.min(4, Math.max(1, Math.ceil(8 / p.items.reduce((n, i) => n + (i.sets ?? 1), 0)))));
export function stepsOf(p: Plan): Step[] {
  const rounds = roundsOf(p);
  return Array.from({ length: rounds }, (_, r) => p.items.flatMap((i) => Array.from({ length: i.sets ?? 1 }, (_, s) => ({ ...i, set: s + 1, of: i.sets ?? 1, round: r + 1, rounds })))).flat();
}

export type Game = {
  level: Level; adjust: number; sore: Sore[]; phase: Phase; phaseMs: number; leg: number; distance: number; push: number; expressMs: number;
  wallet: number; brokeMs: number | null; combo: number; bestCombo: number; task: Task; taskNo: number; counter: Counter; watch: Watch; depth: number; fault: Fault | null; idleMs: number; idleN: number; // depth: how full this rep is, 0 to 1. fault: what stops the hold from counting. idleN: nudges since the last rep
  rushInMs: number;
  treat: "chai" | "water"; watered: boolean; voiced: boolean; plan: Plan | null; steps: Step[]; stepNo: number; from: { progress: number; step: number }; restMs: number;
  form: boolean[]; inspect: { leftMs: number; got: number } | null; inspectCoolMs: number; // inspectCoolMs is Infinity when the checker must not come
  match: number; ok: Record<string, boolean>; inFrame: boolean; lostMs: number; extra: number; storyDone: boolean; rushes: number;
  stats: { cleanReps: number; badReps: number; earned: number; spent: number; argumentsWon: number; poses: number; voiceWins: number; inspections: number; skipped: number; rideMs: number; bestExcuse: string; did: Partial<Record<Use, number>>; deg: Partial<Record<MoveId, { n: number; sum: number; best: number }>>; slips: Partial<Record<Fault, number>> }; // did: reps of each move, seconds of each hold
};

export const LEGS = STATIONS.length - 1;

/** Sore areas swap the move. Drafts: these need a trainer's review. */
export function swap(move: MoveId, sore: Sore[]): MoveId {
  let m = move;
  if (m === "jump" && (sore.includes("knees") || sore.includes("back"))) m = "march";
  if (sore.includes("knees") && (m === "squat" || m === "lunge")) m = "punch";
  if (sore.includes("shoulders") && (m === "reach" || m === "punch")) m = "march";
  return m;
}

const DECK: (MoveId | PoseId)[][] = [
  ["march", "reach", "handles", "march", "door", "reach"],
  ["squat", "march", "namaste", "squat", "pakad", "march"],
  ["lunge", "patli", "march", "lunge", "handles", "march"],
  ["march", "squat", "door", "reach", "lunge", "pakad"],
];

export function makeTask(g: Pick<Game, "leg" | "taskNo" | "level" | "sore" | "adjust"> & Partial<Pick<Game, "steps" | "stepNo">>): Task {
  if (g.steps?.length) return { ...stepTask(g.steps[Math.min(g.stepNo ?? 0, g.steps.length - 1)], g), own: true };
  const deck = DECK[Math.min(g.leg, DECK.length - 1)];
  return toTask(deck[g.taskNo % deck.length], g);
}
/** What a step really becomes when something is sore, so the list can say so before the ride. */
export function gentler(use: Use, sore: Sore[]): Use {
  const t = stepTask({ asked: "", use, reps: 1, seconds: 10, set: 1, of: 1, round: 1, rounds: 1 }, { level: "normal", sore, adjust: 0 });
  return t.kind === "reps" ? t.move : t.kind === "hold" ? t.hold : t.pose;
}
/** Exactly what the player asked for, unless a sore area needs a gentler move. */
function stepTask(s: Step, g: Pick<Game, "level" | "sore" | "adjust">): Task {
  const asked = s.asked, few = (n: number) => Math.max(1, n + g.adjust), secs = Math.max(1, s.seconds ?? 10), long = Math.max(Math.min(5, secs), secs + g.adjust * 2);
  if (s.use in MOVES && s.seconds && !s.reps) return { kind: "reps", move: swap(s.use as MoveId, g.sore), target: 0, done: 0, asked, needMs: long * 1000, heldMs: 0, stillMs: RIDE.timedStillS * 1000 }; // the clock starts with the first rep
  if (s.use in MOVES) return { kind: "reps", move: swap(s.use as MoveId, g.sore), target: few(s.reps), done: 0, asked };
  if (s.use in POSES) { const t = toTask(s.use as PoseId, g); return t.kind === "pose" ? { ...t, asked, needMs: (s.seconds ?? RIDE.poseHoldS) * 1000, leftMs: ((s.seconds ?? 0) + RIDE.poseLimitS) * 1000 } : { ...t, asked }; }
  const hold = s.use as HoldId, move = hold === "sit" ? swap("squat", g.sore) : g.sore.includes("back") || g.sore.includes("shoulders") ? "march" : null;
  if (move && move !== "squat") return { kind: "reps", move, target: Math.min(40, Math.max(4, long)), done: 0, asked }; // about one a second
  return { kind: "hold", hold, heldMs: 0, needMs: long * 1000, asked };
}
function toTask(next: MoveId | PoseId, g: Pick<Game, "level" | "sore" | "adjust">): Task {
  if (next in MOVES) return reps(next as MoveId, g);
  const pose = next as PoseId;
  if (g.sore.includes("shoulders") || (pose === "namaste" && (g.sore.includes("knees") || g.sore.includes("back")))) return reps("march", g);
  return { kind: "pose", pose, heldMs: 0, needMs: RIDE.poseHoldS * 1000, leftMs: RIDE.poseLimitS * 1000, rush: false };
}
function reps(move: MoveId, g: Pick<Game, "level" | "sore" | "adjust">): Task {
  const m = swap(move, g.sore);
  return { kind: "reps", move: m, target: Math.max(4, LEVELS[g.level].reps[m] + g.adjust), done: 0 };
}

export function newGame(level: Level, sore: Sore[] = [], adjust = 0, plan: Plan | null = null): Game {
  const g = {
    level, adjust: plan ? 0 : adjust, sore, plan, steps: plan ? stepsOf(plan) : [], stepNo: 0, from: { progress: 0, step: 0 }, restMs: 0, treat: "chai", watered: false, voiced: false, form: [], inspect: null, inspectCoolMs: 0, phase: "warmup", phaseMs: 0, leg: 0, distance: 0, push: 0.2, expressMs: 0, wallet: RIDE.startWallet, brokeMs: null, combo: 0, bestCombo: 0,
    taskNo: 0, counter: newCounter(), watch: newWatch(), depth: 0, fault: null, idleMs: 0, idleN: 0, rushInMs: RIDE.rush.everyS * 1000, match: 0, ok: {}, inFrame: true, lostMs: 0, extra: 0, storyDone: false, rushes: 0,
    stats: { cleanReps: 0, badReps: 0, earned: 0, spent: 0, argumentsWon: 0, poses: 0, voiceWins: 0, inspections: 0, skipped: 0, rideMs: 0, bestExcuse: "", did: {}, deg: {}, slips: {} },
  } as unknown as Game;
  g.task = { kind: "reps", move: "march", target: 12, done: 0 };
  return g;
}

export const speedOf = (g: Game) => (g.phase === "station" || g.phase === "warmup" || g.phase === "countdown" ? 0 : RIDE.minSpeed + g.push + (g.expressMs > 0 ? RIDE.express.speed : 0));
export const progressOf = (g: Game) => (g.leg + g.distance / RIDE.legDistance) / LEGS;

function setTask(g: Game, t: Task) { g.task = t; g.counter = newCounter(); g.watch = newWatch(); g.depth = 0; g.fault = null; g.match = 0; g.ok = {}; g.idleMs = 0; g.idleN = 0; }
export const pointsOf = (g: Game) => { const s = g.stats; return s.cleanReps * POINTS.rep + s.argumentsWon * POINTS.argument + s.poses * POINTS.pose + s.voiceWins * POINTS.voice + s.inspections * POINTS.inspection; };
export const exerciseOf = (t: Task): Use => (t.kind === "reps" ? t.move : t.kind === "pose" ? t.pose : t.hold);
function nextTask(g: Game, out: GameEvent[]) { g.taskNo++; introduce(g, makeTask(g), RIDE.introSeconds, out); }
/** A short break that shows and says what comes next, so an exercise never starts by surprise. `fresh` is a different exercise from the last one. */
function introduce(g: Game, t: Task, seconds: number, out: GameEvent[]) {
  const fresh = exerciseOf(t) !== exerciseOf(g.task);
  setTask(g, t); g.phase = "rest"; g.phaseMs = 0; g.restMs = seconds * 1000; out.push({ type: "rest", ms: g.restMs, fresh });
}

/** How much of the plan is behind the player, 0 to 1 over the whole ride. The train moves with it. */
function planProgress(g: Game): number {
  const t = g.task, part = !t.own ? 0 : t.kind !== "reps" ? t.heldMs / t.needMs : t.needMs ? (t.heldMs ?? 0) / t.needMs : t.done / t.target;
  return g.from.progress + (1 - g.from.progress) * Math.min(1, (g.stepNo - g.from.step + Math.min(0.99, part)) / Math.max(1, g.steps.length - g.from.step));
}
/** After a finished exercise, an argument or a penalty: the next thing on the list, a station, or home. */
function moveOn(g: Game, out: GameEvent[], rest = 0) {
  if (!g.steps.length) return nextTask(g, out);
  g.task = { ...g.task, own: false }; // it is done, so it must not count twice
  const done = g.stepNo >= g.steps.length, leg = done ? LEGS : Math.floor(planProgress(g) * LEGS + 1e-6);
  if (leg > g.leg) { g.leg = Math.min(LEGS, leg) - 1; return arrive(g, out); }
  introduce(g, makeTask(g), Math.max(RIDE.introSeconds, rest), out);
}
/** One exercise is complete. */
function finished(g: Game, out: GameEvent[]) {
  const t = g.task;
  if (!g.steps.length) {
    if (storyDue(g) && (g.taskNo >= 1 || (t.kind === "reps" && (t.move === "squat" || t.move === "lunge")))) startStory(g, out); else nextTask(g, out);
    return;
  }
  const rest = t.own ? g.steps[g.stepNo]?.rest ?? RIDE.planRestS : 0;
  if (t.own) { g.stepNo++; g.taskNo++; g.task = { ...t, own: false }; }
  if (storyDue(g)) startStory(g, out); else moveOn(g, out, rest);
}
/** A new or changed list, also in the middle of a ride. Exercises already done at the top of the list are not asked again. */
export function changePlan(g: Game, plan: Plan) {
  const steps = stepsOf(plan), past = g.steps.slice(g.from.step, g.stepNo), old = g.task;
  let k = 0; while (k < past.length && k < steps.length - 1 && past[k].use === steps[k].use) k++;
  g.from = { progress: Math.min(0.98, progressOf(g)), step: k }; g.plan = plan; g.steps = steps; g.stepNo = k; g.adjust = 0; g.inspect = null;
  if (g.phase === "warmup" || g.phase === "argue" || g.phase === "question" || g.phase === "cooldown") return;
  const now = makeTask(g);
  if (old.own && old.kind === "reps" && now.kind === "reps" && old.move === now.move) { if (now.needMs) now.heldMs = Math.min(old.heldMs ?? 0, now.needMs - 1000); else if (!old.needMs) now.done = Math.min(old.done, now.target - 1); }
  if (old.own && old.kind === "hold" && now.kind === "hold" && old.hold === now.hold) now.heldMs = Math.min(old.heldMs, now.needMs - 1000);
  if (g.phase === "ride") { g.phase = "rest"; g.phaseMs = 0; g.restMs = 5000; }
  setTask(g, now);
}
const did = (g: Game, use: Use, n: number) => { g.stats.did[use] = (g.stats.did[use] ?? 0) + n; };

export function earn(g: Game, amount: number, out: GameEvent[]) {
  g.wallet += amount; g.stats.earned += amount;
  if (g.brokeMs !== null && g.wallet >= RIDE.escapeWallet) { g.brokeMs = null; out.push({ type: "saved" }); }
}

export function buy(g: Game, item: Item): GameEvent[] {
  if (g.phase !== "ride" && g.phase !== "station") return [];
  if (item === "water") { if (g.watered) return []; g.watered = true; }
  const price = RIDE[item].price;
  if (g.wallet < price || (item === "express" && g.expressMs > 0)) return [{ type: "too_poor", item }];
  g.wallet -= price; g.stats.spent += price;
  if (item === "express") g.expressMs = RIDE.express.seconds * 1000;
  else if (g.phase === "station") { g.treat = item; g.phaseMs -= RIDE[item].seconds * 1000; } // a longer halt
  else { g.treat = item; g.phase = "chai"; g.phaseMs = 0; }
  return [{ type: "bought", item }];
}

export function skipPhase(g: Game): GameEvent[] {
  if (g.phase === "warmup") { g.phase = "countdown"; g.phaseMs = 0; setTask(g, makeTask(g)); return [{ type: "next" }]; }
  if (g.phase === "cooldown") { g.phase = "won"; return [{ type: "won" }]; }
  if (g.phase === "station") { g.phase = "countdown"; g.phaseMs = 0; return [{ type: "next" }]; }
  if (g.phase === "chai") { g.phase = "ride"; return [{ type: "chai_over" }]; }
  if (g.phase === "rest") return startSet(g);
  return [];
}

/** "Not this one today." The exercise is dropped with no pay and no fine, and the next one comes. */
export function canSkip(g: Game): boolean { return (g.phase === "ride" || g.phase === "rest") && !g.inspect && !(g.task.kind === "pose" && g.task.rush); }
export function skipTask(g: Game): GameEvent[] {
  const out: GameEvent[] = []; if (!canSkip(g)) return out;
  g.phase = "ride"; g.combo = 0; g.stats.skipped++; finished(g, out);
  return out;
}
/** Skip the warm-up: begin at the first platform, with the story and a moment to get ready. */
export function boardNow(g: Game, seconds = 8) { g.phase = "station"; g.phaseMs = (RIDE.stationSeconds - seconds) * 1000; setTask(g, makeTask(g)); }
/** Sweets still whole in the box. Only reps in bad form crush them, and one always arrives. */
export const ladoosOf = (g: Game) => Math.max(1, RIDE.ladoos - Math.floor(g.stats.badReps / RIDE.ladooPerBad));

function startSet(g: Game): GameEvent[] {
  g.phase = "ride"; g.phaseMs = 0;
  const s = g.steps[g.stepNo];
  return [{ type: "set", last: !!s && s.of > 1 && s.set === s.of }];
}

/** Money for using your voice well. */
export function payVoice(g: Game, amount: number): GameEvent[] {
  const out: GameEvent[] = [];
  g.stats.voiceWins++; earn(g, amount, out);
  return out;
}
/** "Easy karo" or "aur tez": change this ride's reps, starting with the task on screen. */
export function tune(g: Game, by: number) {
  const next = Math.max(-6, Math.min(8, g.adjust + by));
  const k = g.task;
  if ((k.kind === "hold" || k.kind === "reps") && k.own && k.needMs) k.needMs = Math.max(Math.min(5000, k.needMs), (k.heldMs ?? 0) + 1000, k.needMs + (next - g.adjust) * 2000);
  else if (g.task.kind === "reps" && g.phase !== "warmup") g.task.target = Math.max(g.task.own ? 1 : 4, g.task.done + 1, g.task.target + next - g.adjust);
  g.adjust = next;
}

/** An argument or questioning ended. `extra` reps are capped per leg so a character can never pile them on. */
export function resolveStory(g: Game, r: { won: boolean; extra: number; move: MoveId; excuse?: string }): GameEvent[] {
  const out: GameEvent[] = [];
  if (r.won) { g.stats.argumentsWon++; earn(g, RIDE.argueBonus, out); }
  if (r.excuse && r.excuse.length > g.stats.bestExcuse.length) g.stats.bestExcuse = r.excuse.slice(0, 140);
  g.phase = "ride"; g.storyDone = true;
  const add = Math.max(0, Math.min(r.extra, RIDE.extraRepCap - g.extra));
  if (add) { g.extra += add; introduce(g, { kind: "reps", move: swap(r.move, g.sore), target: add, done: 0 }, RIDE.introSeconds, out); } else moveOn(g, out);
  return out;
}

/** Keep the deepest angle of a rep for the scorecard. */
export function noteAngle(g: Game, move: MoveId, deg: number, deep: "low" | "high") {
  const d = (g.stats.deg[move] ??= { n: 0, sum: 0, best: deg });
  d.n++; d.sum += deg; d.best = deep === "low" ? Math.min(d.best, deg) : Math.max(d.best, deg);
}

/** Advance the ride. `body` is null when nobody is in the picture. The caller stops calling this while paused. */
export function step(g: Game, dtMs: number, body: Body | null, stand: Stand | null, deg: Deg = {}): GameEvent[] {
  const out: GameEvent[] = [];
  if (g.phase === "won" || g.phase === "lost") return out;
  g.lostMs = body ? 0 : g.lostMs + dtMs;
  g.inFrame = g.lostMs < RIDE.outOfFrameMs;
  if (!g.inFrame) return out; // the clock waits for the player
  g.phaseMs += dtMs;

  if (g.phase === "warmup") {
    if (body && stand) { idle(g, dtMs, out); doReps(g, dtMs, body, stand, deg, out, true); }
    if (g.phaseMs >= RIDE.warmupSeconds * 1000) out.push(...skipPhase(g));
    return out;
  }
  if (g.phase === "countdown") {
    if (g.phaseMs >= RIDE.countdownSeconds * 1000) { g.phase = "ride"; g.phaseMs = 0; out.push({ type: "leg", index: g.leg }); }
    return out;
  }
  if (g.phase === "station") {
    if (g.phaseMs >= RIDE.stationSeconds * 1000) out.push(...skipPhase(g));
    return out;
  }
  if (g.phase === "cooldown") {
    if (g.phaseMs >= RIDE.cooldownSeconds * 1000) { g.phase = "won"; out.push({ type: "won" }); }
    return out;
  }
  if (g.phase === "argue" || g.phase === "question") {
    // The hold only fills while the player is really down. Standing up is always allowed.
    if (g.phase === "argue" && g.task.kind === "hold" && body && stand && hipDrop(body, stand) > SQUAT_BAR.easy) g.task.heldMs = Math.min(g.task.needMs, g.task.heldMs + dtMs);
    return out;
  }

  const dt = dtMs / 1000;
  g.stats.rideMs += dtMs;
  g.expressMs = Math.max(0, g.expressMs - dtMs);
  if (g.phase === "chai") {
    g.distance = Math.min(RIDE.legDistance - 0.1, g.distance + dt * RIDE.minSpeed);
    if (g.phaseMs >= RIDE[g.treat].seconds * 1000) { g.phase = "ride"; out.push({ type: "chai_over" }); }
    return out; // no fare and no task while the chai lasts
  }

  if (g.phase === "rest") {
    if (g.phaseMs >= g.restMs) out.push(...startSet(g));
    return out; // resting is part of the plan, so it is free
  }

  g.push = Math.max(0, g.push - RIDE.pushDecay * dt);
  if (!g.inspect && !(g.task.kind === "hold")) g.wallet = Math.max(0, g.wallet - LEVELS[g.level].fare * dt); // no fare while the ticket checker is watching
  if (g.wallet === 0 && g.brokeMs === null) { g.brokeMs = RIDE.brokeSeconds * 1000; out.push({ type: "broke" }); }
  if (g.brokeMs !== null && !g.inspect && g.task.kind !== "hold") { // nobody should hurry into a plank for money
    g.brokeMs -= dtMs;
    if (g.brokeMs <= 0) { g.phase = "lost"; out.push({ type: "lost" }); return out; }
  }

  if (g.steps.length) { // the player's plan decides how far the train is
    const goal = Math.min(0.99, planProgress(g) * LEGS - g.leg) * RIDE.legDistance;
    g.distance = Math.max(g.distance, g.distance + (goal - g.distance) * (1 - Math.exp(-dt / 1.2)));
  } else g.distance += speedOf(g) * dt;
  if (g.distance >= RIDE.legDistance) {
    // Each story must be played before its station arrives.
    if (storyDue(g)) { startStory(g, out); g.distance = RIDE.legDistance - 1; return out; }
    arrive(g, out);
    return out;
  }

  g.inspectCoolMs = Math.max(0, g.inspectCoolMs - dtMs);
  if (g.inspect) {
    g.inspect.leftMs -= dtMs;
    if (g.inspect.leftMs <= 0) { // a small fine, then fewer reps, so nobody is stuck on a move that is too hard today
      endInspection(g); g.wallet = Math.max(Math.min(g.wallet, RIDE.escapeWallet), g.wallet - RIDE.inspect.fine); tune(g, -2);
      out.push({ type: "inspect_fail" }); nextTask(g, out);
    }
  } else if (!g.steps.length && g.inspectCoolMs === 0 && g.task.kind === "reps" && !storyDue(g) && g.form.filter((x) => !x).length >= RIDE.inspect.bad) {
    g.inspect = { leftMs: RIDE.inspect.limitS * 1000, got: 0 };
    setTask(g, { ...g.task, target: RIDE.inspect.need, done: 0 });
    out.push({ type: "inspect" });
  }
  if (!g.voiced && !g.inspect && g.task.kind === "reps" && (g.leg === 0 || g.leg === LEGS - 1) && g.distance > RIDE.legDistance * 0.55) { g.voiced = true; out.push({ type: "voice" }); }

  if (body && stand) {
    if (g.task.kind === "reps") {
      if (idle(g, dtMs, out)) { g.combo = 0; mark(g, false); }
      const t = g.task; doReps(g, dtMs, body, stand, deg, out, false);
      if (t.needMs && g.task === t) { // "30 sec march": time counts while the player keeps moving
        t.stillMs = (t.stillMs ?? 0) + dtMs;
        if (t.stillMs < RIDE.timedStillS * 1000) t.heldMs = Math.min(t.needMs, (t.heldMs ?? 0) + dtMs);
        if ((t.heldMs ?? 0) >= t.needMs) { earn(g, RIDE.taskBonus, out); out.push({ type: "task_done" }); finished(g, out); }
      }
    } else if (g.task.kind === "pose") doPose(g, dtMs, body, stand, out);
    else doHold(g, dtMs, body, stand, deg, out);
  }

  g.rushInMs -= dtMs;
  if (g.rushInMs <= 0 && !g.steps.length && !g.inspect && g.task.kind === "reps" && !storyDue(g) && !g.sore.includes("shoulders")) {
    g.rushInMs = RIDE.rush.everyS * 1000;
    const list: PoseId[] = ["door", "handles", "pakad", "patli"];
    setTask(g, { kind: "pose", pose: list[g.rushes++ % list.length], heldMs: 0, needMs: 1200, leftMs: RIDE.rush.limitS * 1000, rush: true });
    out.push({ type: "rush" });
  }
  return out;
}

/** Nobody is moving. True when it is time to say so: soon at first, then less often. */
function idle(g: Game, dtMs: number, out: GameEvent[]): boolean {
  g.idleMs += dtMs;
  if (g.idleMs < (g.idleN ? RIDE.nudge.againS : RIDE.nudge.firstS) * 1000) return false;
  g.idleMs = 0; out.push({ type: "slowing", n: ++g.idleN });
  return true;
}
/** Remember how the last few reps went. */
function mark(g: Game, good: boolean) { g.form = [...g.form, good].slice(-RIDE.inspect.window); }
function endInspection(g: Game) { g.inspect = null; g.form = []; g.inspectCoolMs = RIDE.inspect.coolS * 1000; }
const storyDue = (g: Game) => !g.storyDone && (g.leg === 1 || g.leg === 2);
function startStory(g: Game, out: GameEvent[]) {
  if (g.leg === 1) {
    g.phase = "argue";
    setTask(g, { kind: "hold", hold: "sit", heldMs: 0, needMs: LEVELS[g.level].holdS * 1000 });
    out.push({ type: "argue" });
  } else { g.phase = "question"; out.push({ type: "question" }); }
  g.phaseMs = 0;
}

/** Jump straight into Seat Fight (1) or Jhooth Pakda (2), for people who want to try the talking part first. */
export function startScene(g: Game, leg: 1 | 2): GameEvent[] {
  const out: GameEvent[] = [];
  g.leg = leg; g.distance = RIDE.legDistance / 2; g.storyDone = false; g.extra = 0;
  startStory(g, out);
  return out;
}

function arrive(g: Game, out: GameEvent[]) {
  g.leg++; g.distance = 0; g.phaseMs = 0; g.storyDone = false; g.extra = 0; g.taskNo = 0; g.expressMs = 0; g.brokeMs = null; g.watered = false; g.voiced = false; g.inspect = null; g.form = [];
  g.wallet = Math.max(g.wallet, RIDE.escapeWallet * 2);
  out.push({ type: "station", index: g.leg });
  if (g.leg >= LEGS) { g.phase = "cooldown"; out.push({ type: "cooldown" }); return; }
  g.phase = "station";
  setTask(g, makeTask(g));
}

/** Remember a mistake, so the scorecard can say what to work on. */
export const slip = (g: Game, f: Fault) => { g.stats.slips[f] = (g.stats.slips[f] ?? 0) + 1; };

function doReps(g: Game, dtMs: number, body: Body, stand: Stand, deg: Deg, out: GameEvent[], free: boolean) {
  const t = g.task;
  if (t.kind !== "reps") return;
  const e = judge(t.move, g.counter, g.watch, body, stand, g.level, deg, dtMs);
  g.depth = depth(t.move, g.counter, deg, g.level);
  if (!e) return;
  g.idleMs = 0; g.idleN = 0;
  if (e.why) {
    if (!free) { g.combo = 0; g.stats.badReps++; slip(g, e.why); mark(g, false); }
    out.push({ type: "rep", good: false, pay: 0, why: e.why, deg: e.deg });
    return;
  }
  t.done++; t.stillMs = 0;
  if (free) { out.push({ type: "rep", good: true, pay: 0, deg: e.deg }); return; }
  mark(g, true); g.combo++; g.bestCombo = Math.max(g.bestCombo, g.combo); g.stats.cleanReps++; did(g, t.move, 1);
  const pay = MOVES[t.move].pay * (g.combo >= RIDE.comboForBoost ? RIDE.boostPay : 1);
  g.push = Math.min(RIDE.maxPush, g.push + MOVES[t.move].push);
  earn(g, pay, out);
  out.push({ type: "rep", good: true, pay, deg: e.deg });
  if (g.combo === RIDE.comboForBoost) out.push({ type: "streak" });
  if (g.inspect && ++g.inspect.got >= RIDE.inspect.need) {
    endInspection(g); g.stats.inspections++; earn(g, RIDE.inspect.pay, out); out.push({ type: "inspect_ok" }); nextTask(g, out);
    return;
  }
  if (!t.needMs && t.done >= t.target) {
    earn(g, RIDE.taskBonus, out);
    out.push({ type: "task_done" });
    finished(g, out);
  }
}

function doHold(g: Game, dtMs: number, body: Body, stand: Stand, deg: Deg, out: GameEvent[]) {
  const t = g.task;
  if (t.kind !== "hold") return;
  g.fault = holdFault(t.hold, body, stand, g.level, deg);
  if (g.fault) {
    g.idleMs += dtMs;
    if (g.idleMs > 9000) { g.idleMs = 0; out.push({ type: "slowing", n: ++g.idleN }); }
    return; // coming up for a moment pauses the clock, it does not start again
  }
  const was = t.heldMs; g.idleMs = 0; t.heldMs = Math.min(t.needMs, was + dtMs);
  if (Math.floor(t.heldMs / 1000) > Math.floor(was / 1000)) { did(g, t.hold, 1); g.push = Math.min(RIDE.maxPush, g.push + 0.1); earn(g, RIDE.holdPay, out); out.push({ type: "held", pay: RIDE.holdPay }); }
  if (t.needMs >= 10000 && was < t.needMs / 2 && t.heldMs >= t.needMs / 2) out.push({ type: "half" });
  if (t.heldMs >= t.needMs) { earn(g, RIDE.taskBonus, out); out.push({ type: "task_done" }); finished(g, out); }
}

function doPose(g: Game, dtMs: number, body: Body, stand: Stand, out: GameEvent[]) {
  const t = g.task;
  if (t.kind !== "pose") return;
  const m = matchPose(body, SPECS[t.pose], stand);
  g.match = m.score; g.ok = m.ok;
  t.leftMs -= dtMs;
  if (isMatch(m)) t.heldMs += dtMs; else t.heldMs = Math.max(0, t.heldMs - dtMs * 0.5);
  if (t.heldMs >= t.needMs) {
    const pay = t.rush ? RIDE.rush.pay : RIDE.posePay;
    g.stats.poses++; g.push = Math.min(RIDE.maxPush, g.push + 0.35);
    earn(g, pay, out);
    out.push({ type: "pose_ok", rush: t.rush });
    did(g, t.pose, Math.round(t.needMs / 1000));
    if (g.steps.length) finished(g, out); else nextTask(g, out);
  } else if (t.leftMs <= 0) {
    if (t.rush) g.wallet = Math.max(0, g.wallet - RIDE.rush.fine);
    g.combo = 0;
    out.push({ type: "pose_missed", rush: t.rush });
    if (g.steps.length) finished(g, out); else nextTask(g, out);
  }
}
