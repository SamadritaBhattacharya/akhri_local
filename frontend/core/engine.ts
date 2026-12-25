// The ride rules: money, speed, tasks, stations. Plain data and functions, no camera, no 3D, no network.
import { LEVELS, MOVES, POINTS, RIDE, STATIONS, type Level, type MoveId, type PoseId } from "./config";
import { SPECS, isMatch, matchPose, type Body, type Stand } from "./body";
import { SQUAT_BAR, count, hipDrop, newCounter, type Counter } from "./moves";

export type Sore = "knees" | "back" | "shoulders";
export type Task =
  | { kind: "reps"; move: MoveId; target: number; done: number; asked?: string }
  | { kind: "pose"; pose: PoseId; asked?: string; heldMs: number; needMs: number; leftMs: number; rush: boolean }
  | { kind: "hold"; heldMs: number; needMs: number };
export type Phase = "warmup" | "countdown" | "ride" | "chai" | "station" | "argue" | "question" | "cooldown" | "won" | "lost";

export type GameEvent =
  | { type: "rep"; good: boolean; pay: number } | { type: "task_done" } | { type: "pose_ok"; rush: boolean } | { type: "pose_missed"; rush: boolean }
  | { type: "streak" } | { type: "slowing" } | { type: "broke" } | { type: "saved" } | { type: "lost" } | { type: "won" }
  | { type: "station"; index: number } | { type: "leg"; index: number } | { type: "argue" } | { type: "question" }
  | { type: "bought"; item: Item } | { type: "too_poor"; item: Item } | { type: "chai_over" } | { type: "rush" } | { type: "cooldown" }
  | { type: "inspect" } | { type: "inspect_ok" } | { type: "inspect_fail" } | { type: "voice" };
export type Item = "express" | "chai" | "water";
/** The player's own workout. `asked` is their name for it, `use` is the move the camera can count. */
export type PlanItem = { asked: string; use: MoveId | PoseId; reps: number };
export type Plan = { name: string; items: PlanItem[] };

export type Game = {
  level: Level; adjust: number; sore: Sore[]; phase: Phase; phaseMs: number; leg: number; distance: number; push: number; expressMs: number;
  wallet: number; brokeMs: number | null; combo: number; bestCombo: number; task: Task; taskNo: number; counter: Counter; idleMs: number; rushInMs: number;
  treat: "chai" | "water"; watered: boolean; voiced: boolean; plan: Plan | null; planNo: number;
  form: boolean[]; inspect: { leftMs: number; got: number } | null; inspectCoolMs: number; // inspectCoolMs is Infinity when the checker must not come
  match: number; ok: Record<string, boolean>; inFrame: boolean; lostMs: number; extra: number; storyDone: boolean; rushes: number;
  stats: { cleanReps: number; badReps: number; earned: number; spent: number; argumentsWon: number; poses: number; voiceWins: number; inspections: number; rideMs: number; bestExcuse: string };
};

export const LEGS = STATIONS.length - 1;

/** Sore areas swap the move. Drafts: these need a trainer's review. */
export function swap(move: MoveId, sore: Sore[]): MoveId {
  let m = move;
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

export function makeTask(g: Pick<Game, "leg" | "taskNo" | "level" | "sore" | "adjust"> & Partial<Pick<Game, "plan" | "planNo">>): Task {
  if (g.plan?.items.length) {
    const i = g.plan.items[(g.planNo ?? 0) % g.plan.items.length], t = toTask(i.use, g);
    if (t.kind === "reps") t.target = Math.max(4, i.reps + g.adjust);
    return t.kind === "hold" ? t : { ...t, asked: i.asked };
  }
  const deck = DECK[Math.min(g.leg, DECK.length - 1)];
  return toTask(deck[g.taskNo % deck.length], g);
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
    level, adjust: plan ? 0 : adjust, sore, plan, planNo: 0, treat: "chai", watered: false, voiced: false, form: [], inspect: null, inspectCoolMs: 0, phase: "warmup", phaseMs: 0, leg: 0, distance: 0, push: 0.2, expressMs: 0, wallet: RIDE.startWallet, brokeMs: null, combo: 0, bestCombo: 0,
    taskNo: 0, counter: newCounter(), idleMs: 0, rushInMs: RIDE.rush.everyS * 1000, match: 0, ok: {}, inFrame: true, lostMs: 0, extra: 0, storyDone: false, rushes: 0,
    stats: { cleanReps: 0, badReps: 0, earned: 0, spent: 0, argumentsWon: 0, poses: 0, voiceWins: 0, inspections: 0, rideMs: 0, bestExcuse: "" },
  } as unknown as Game;
  g.task = { kind: "reps", move: "march", target: 12, done: 0 };
  return g;
}

export const speedOf = (g: Game) => (g.phase === "station" || g.phase === "warmup" || g.phase === "countdown" ? 0 : RIDE.minSpeed + g.push + (g.expressMs > 0 ? RIDE.express.speed : 0));
export const progressOf = (g: Game) => (g.leg + g.distance / RIDE.legDistance) / LEGS;

function setTask(g: Game, t: Task) { g.task = t; g.counter = newCounter(); g.match = 0; g.ok = {}; g.idleMs = 0; }
export const pointsOf = (g: Game) => { const s = g.stats; return s.cleanReps * POINTS.rep + s.argumentsWon * POINTS.argument + s.poses * POINTS.pose + s.voiceWins * POINTS.voice + s.inspections * POINTS.inspection; };
function nextTask(g: Game) { g.taskNo++; g.planNo++; setTask(g, makeTask(g)); }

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
  if (g.phase === "warmup") { g.phase = "countdown"; g.phaseMs = 0; setTask(g, makeTask(g)); return []; }
  if (g.phase === "cooldown") { g.phase = "won"; return [{ type: "won" }]; }
  if (g.phase === "station") { g.phase = "countdown"; g.phaseMs = 0; return []; }
  if (g.phase === "chai") { g.phase = "ride"; return [{ type: "chai_over" }]; }
  return [];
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
  if (g.task.kind === "reps" && g.phase !== "warmup") g.task.target = Math.max(4, g.task.done + 1, g.task.target + next - g.adjust);
  g.adjust = next;
}

/** An argument or questioning ended. `extra` reps are capped per leg so a character can never pile them on. */
export function resolveStory(g: Game, r: { won: boolean; extra: number; move: MoveId; excuse?: string }): GameEvent[] {
  const out: GameEvent[] = [];
  if (r.won) { g.stats.argumentsWon++; earn(g, RIDE.argueBonus, out); }
  if (r.excuse && r.excuse.length > g.stats.bestExcuse.length) g.stats.bestExcuse = r.excuse.slice(0, 140);
  g.phase = "ride"; g.storyDone = true;
  const add = Math.max(0, Math.min(r.extra, RIDE.extraRepCap - g.extra));
  if (add) { g.extra += add; setTask(g, { kind: "reps", move: swap(r.move, g.sore), target: add, done: 0 }); } else nextTask(g);
  return out;
}

/** Advance the ride. `body` is null when nobody is in the picture. The caller stops calling this while paused. */
export function step(g: Game, dtMs: number, body: Body | null, stand: Stand | null): GameEvent[] {
  const out: GameEvent[] = [];
  if (g.phase === "won" || g.phase === "lost") return out;
  g.lostMs = body ? 0 : g.lostMs + dtMs;
  g.inFrame = g.lostMs < RIDE.outOfFrameMs;
  if (!g.inFrame) return out; // the clock waits for the player
  g.phaseMs += dtMs;

  if (g.phase === "warmup") {
    if (body && stand) doReps(g, body, stand, out, true);
    if (g.phaseMs >= RIDE.warmupSeconds * 1000) skipPhase(g);
    return out;
  }
  if (g.phase === "countdown") {
    if (g.phaseMs >= RIDE.countdownSeconds * 1000) { g.phase = "ride"; g.phaseMs = 0; out.push({ type: "leg", index: g.leg }); }
    return out;
  }
  if (g.phase === "station") {
    if (g.phaseMs >= RIDE.stationSeconds * 1000) { g.phase = "countdown"; g.phaseMs = 0; }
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

  g.push = Math.max(0, g.push - RIDE.pushDecay * dt);
  if (!g.inspect) g.wallet = Math.max(0, g.wallet - LEVELS[g.level].fare * dt); // no fare while the ticket checker is watching
  if (g.wallet === 0 && g.brokeMs === null) { g.brokeMs = RIDE.brokeSeconds * 1000; out.push({ type: "broke" }); }
  if (g.brokeMs !== null && !g.inspect) {
    g.brokeMs -= dtMs;
    if (g.brokeMs <= 0) { g.phase = "lost"; out.push({ type: "lost" }); return out; }
  }

  g.distance += speedOf(g) * dt;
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
      out.push({ type: "inspect_fail" }); nextTask(g);
    }
  } else if (g.inspectCoolMs === 0 && g.task.kind === "reps" && !storyDue(g) && g.form.filter((x) => !x).length >= RIDE.inspect.bad) {
    g.inspect = { leftMs: RIDE.inspect.limitS * 1000, got: 0 };
    setTask(g, { ...g.task, target: RIDE.inspect.need, done: 0 });
    out.push({ type: "inspect" });
  }
  if (!g.voiced && !g.inspect && g.task.kind === "reps" && (g.leg === 0 || g.leg === LEGS - 1) && g.distance > RIDE.legDistance * 0.55) { g.voiced = true; out.push({ type: "voice" }); }

  if (body && stand) {
    if (g.task.kind === "reps") {
      g.idleMs += dtMs;
      if (g.idleMs > 5000) { g.idleMs = 0; g.combo = 0; mark(g, false); out.push({ type: "slowing" }); }
      doReps(g, body, stand, out, false);
    } else if (g.task.kind === "pose") doPose(g, dtMs, body, stand, out);
  }

  g.rushInMs -= dtMs;
  if (g.rushInMs <= 0 && !g.inspect && g.task.kind === "reps" && !storyDue(g) && !g.sore.includes("shoulders")) {
    g.rushInMs = RIDE.rush.everyS * 1000;
    const list: PoseId[] = ["door", "handles", "pakad", "patli"];
    setTask(g, { kind: "pose", pose: list[g.rushes++ % list.length], heldMs: 0, needMs: 1200, leftMs: RIDE.rush.limitS * 1000, rush: true });
    out.push({ type: "rush" });
  }
  return out;
}

/** Remember how the last few reps went. */
function mark(g: Game, good: boolean) { g.form = [...g.form, good].slice(-RIDE.inspect.window); }
function endInspection(g: Game) { g.inspect = null; g.form = []; g.inspectCoolMs = RIDE.inspect.coolS * 1000; }
const storyDue = (g: Game) => !g.storyDone && (g.leg === 1 || g.leg === 2);
function startStory(g: Game, out: GameEvent[]) {
  if (g.leg === 1) {
    g.phase = "argue";
    setTask(g, { kind: "hold", heldMs: 0, needMs: LEVELS[g.level].holdS * 1000 });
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

function doReps(g: Game, body: Body, stand: Stand, out: GameEvent[], free: boolean) {
  const t = g.task;
  if (t.kind !== "reps") return;
  const e = count(t.move, g.counter, body, stand, g.level);
  if (!e) return;
  g.idleMs = 0;
  if (e === "rep_bad") {
    if (!free) { g.combo = 0; g.stats.badReps++; mark(g, false); }
    out.push({ type: "rep", good: false, pay: 0 });
    return;
  }
  t.done++;
  if (free) { out.push({ type: "rep", good: true, pay: 0 }); return; }
  mark(g, true); g.combo++; g.bestCombo = Math.max(g.bestCombo, g.combo); g.stats.cleanReps++;
  const pay = MOVES[t.move].pay * (g.combo >= RIDE.comboForBoost ? RIDE.boostPay : 1);
  g.push = Math.min(RIDE.maxPush, g.push + MOVES[t.move].push);
  earn(g, pay, out);
  out.push({ type: "rep", good: true, pay });
  if (g.combo === RIDE.comboForBoost) out.push({ type: "streak" });
  if (g.inspect && ++g.inspect.got >= RIDE.inspect.need) {
    endInspection(g); g.stats.inspections++; earn(g, RIDE.inspect.pay, out); out.push({ type: "inspect_ok" }); nextTask(g);
    return;
  }
  if (t.done >= t.target) {
    earn(g, RIDE.taskBonus, out);
    out.push({ type: "task_done" });
    if (storyDue(g) && (t.move === "squat" || t.move === "lunge" || g.taskNo >= 1)) startStory(g, out);
    else nextTask(g);
  }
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
    nextTask(g);
  } else if (t.leftMs <= 0) {
    if (t.rush) g.wallet = Math.max(0, g.wallet - RIDE.rush.fine);
    g.combo = 0;
    out.push({ type: "pose_missed", rush: t.rush });
    nextTask(g);
  }
}
