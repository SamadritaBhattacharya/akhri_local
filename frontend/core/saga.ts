// Story Mode's rules: five chapters, one choice and one exercise in each, and four endings. Plain data and functions: no camera, no 3D, no network.
// It borrows the normal game's exercise and rep counters as they are. The lines are in saga.lines.ts, the design in docs/STORY_MODE.md.
import type { Deg } from "./angles";
import { SPECS, isMatch, matchPose, type Body, type Stand } from "./body";
import { HOLDS, LEVELS, MOVES, POSES, RIDE, type HoldId, type Level, type MoveId, type PoseId } from "./config";
import { exerciseOf, gentler, newGame, slip, swap, type Game, type Sore, type Task, type Use } from "./engine";
import { depth, holdFault, judge, newWatch, type Fault } from "./form";
import { SQUAT_BAR, hipDrop, newCounter } from "./moves";
import { SAGA, type EndingId, type Flag, type Say } from "./saga.lines";

/** Every number of the story. Amounts are for Fast local: reps, or seconds for a hold. */
export const TALE = {
  jobs: [
    [{ use: "squat", n: 10 }, { use: "march", n: 24 }],
    [{ use: "punch", n: 16 }, { use: "sit", n: 15 }],
    [{ use: "namaste", n: 12 }, { use: "reach", n: 8 }],
    [{ use: "handles", n: 15 }, { use: "march", n: 30 }],
    [{ use: "door", n: 20 }, { use: "lunge", n: 8 }],
  ] as [Job, Job][],
  easier: { cat: 5, ran: 10, respect: 8 }, heavier: { hid: 5 }, // what an early choice does to a later exercise
  maxHoldS: 30, minReps: 4, minHoldS: 6,
  titleMs: 3600, readyMs: 4500, choiceMs: 25000,
  offMs: 4000, // this long in a wrong position during a hold counts as one bad rep
  passenger: 3, secretLadoos: 9, homeLadoos: { awake: 3, asleep: 8 },
};
export type Job = { use: Use; n: number };
export type Hand = 0 | 1; // left hand, right hand
export const FLAGS: [Flag, Flag][] = [["cat", "ran"], ["boxSafe", "respect"], ["truth", "hid"], ["woke", "alone"], ["door", "crossed"]];

/** title: the chapter's name. ready: the exercise is shown. over: the last line has been read. */
export type Beat = "title" | "scene" | "choice" | "ready" | "work" | "after" | "hook" | "ending" | "over";
export type SagaEvent =
  | { type: "beat"; beat: Beat } | { type: "say"; say: Say } | { type: "cheer"; text: string } // cheer: somebody calls out during the exercise
  | { type: "rep"; good: boolean; why?: Fault; deg?: number | null } | { type: "second" } | { type: "ladoo"; by: 1 | -1; form: boolean } | { type: "idle"; n: number } | { type: "done" } | { type: "ending"; id: EndingId };
export type Saga = {
  g: Game; chapter: number; beat: Beat; ms: number; line: number; lineMs: number; pick: Hand | null; flags: Partial<Record<Flag, true>>;
  skipped: number; lost: number; offMs: number; third: number; ending: EndingId | null;
};

export function newSaga(level: Level, sore: Sore[] = []): Saga {
  const g = newGame(level, sore);
  g.phase = "station"; g.plan = { name: "Story Mode", items: [] }; // a plan of its own, so the story never changes how many reps the next normal ride asks for
  return { g, chapter: 0, beat: "title", ms: 0, line: 0, lineMs: 0, pick: null, flags: {}, skipped: 0, lost: 0, offMs: 0, third: 0, ending: null };
}
const crushed = (s: Saga) => Math.floor(s.g.stats.badReps / RIDE.ladooPerBad);
/** Sweets still whole. One always arrives. */
export const ladoosLeft = (s: Saga) => Math.min(RIDE.ladoos, Math.max(1, RIDE.ladoos - crushed(s) - s.lost));

/** The exercise behind a choice, for this player: their level, what they did earlier, and what is sore. */
export function jobOf(s: Who, pick: Hand): Job {
  const { use, n } = TALE.jobs[s.chapter][pick], f = s.flags, { level, sore } = s.g;
  const base = n - (s.chapter === 3 ? (pick === 0 ? (f.cat ? TALE.easier.cat : 0) : f.ran ? TALE.easier.ran : 0) : 0) + (s.chapter === 4 && pick === 0 ? (f.hid ? TALE.heavier.hid : 0) - (f.respect ? TALE.easier.respect : 0) : 0);
  const move = use in MOVES ? (use as MoveId) : null, k = move ? LEVELS[level].reps[move] / LEVELS.normal.reps[move] : LEVELS[level].holdS / LEVELS.normal.holdS;
  const amount = Math.round(base * k), real = gentler(use, sore);
  return { use: real, n: move || real in MOVES ? Math.max(TALE.minReps, amount) : Math.min(TALE.maxHoldS, Math.max(TALE.minHoldS, amount)) }; // a hold that turned into steps: about one a second
}
type Who = { chapter: number; flags: Saga["flags"]; g: { level: Level; sore: Sore[] } };
export const nameOf = (use: Use) => (({ ...MOVES, ...HOLDS, ...POSES }) as Record<Use, { name: string; hint: string }>)[use];
export const timedUse = (use: Use) => !(use in MOVES);

function taskOf(s: Saga, pick: Hand): Task {
  const { use, n } = jobOf(s, pick);
  if (use in MOVES) return { kind: "reps", move: swap(use as MoveId, s.g.sore), target: n, done: 0 };
  if (use in POSES) return { kind: "pose", pose: use as PoseId, heldMs: 0, needMs: n * 1000, leftMs: Infinity, rush: false }; // the story never runs out of time
  return { kind: "hold", hold: use as HoldId, heldMs: 0, needMs: n * 1000 };
}
export const partOf = (t: Task) => (t.kind === "reps" ? t.done / t.target : t.heldMs / t.needMs);
/** How far this chapter's exercise is, 0 to 1. During a rep it moves with the body. The whole scene hangs on this number. */
export function workOf(s: Saga): number {
  if (s.beat === "after" || s.beat === "hook" || s.beat === "ending" || s.beat === "over") return 1;
  if (s.beat !== "work") return 0;
  const t = s.g.task; return Math.min(1, t.kind === "reps" ? (t.done + (s.g.counter.hit ? 1 : s.g.depth) * 0.85) / t.target : partOf(t));
}
/** How far the train is, 0 at Churchgate, 1 at Borivali. */
export const roadOf = (s: Saga) => (s.ending ? 1 : Math.min(1, (s.chapter + (s.beat === "hook" ? 0.9 : s.beat === "after" ? 0.7 : workOf(s) * 0.6)) / (SAGA.chapters.length - 1)));

/** How fast the train runs, 1 is normal. In the tunnel it runs on the player's legs. */
export function trainSpeed(s: Saga): number {
  const w = workOf(s), done = s.beat === "after" || s.beat === "hook";
  if (s.beat === "title") return s.chapter ? 0.5 : 0;
  if (s.chapter === 0) return done ? 1 : s.beat === "work" ? 0.05 + w * 0.3 : 0;
  if (s.chapter === 1) return s.beat === "scene" ? 0 : done ? 1.2 : 0.7;
  if (s.chapter === 2) return s.beat === "hook" ? 0.6 : 0.95;
  if (s.chapter === 3) return s.beat === "hook" ? 0 : done ? 1.7 : s.beat === "work" ? 0.16 + w * 1.4 : 0.22;
  return 0;
}

const open = (s: Saga, list: Say[]) => list.filter((x) => (!x.if || s.flags[x.if]) && (!x.unless || !s.flags[x.unless]));
export function linesOf(s: Saga): Say[] {
  const c = SAGA.chapters[s.chapter];
  if (s.beat === "scene") return open(s, c.scene);
  if (s.beat === "after") return open(s, s.pick === null ? c.skipped : (s.pick ? c.right : c.left).after);
  if (s.beat === "hook") return c.hook;
  return s.beat === "ending" && s.ending ? open(s, SAGA.endings[s.ending].lines) : [];
}
/** Long enough to read twice from two metres away. */
export const readMs = (text: string) => 1300 + text.length * 52;

export function endingOf(s: Trip): EndingId {
  const f = s.flags, n = ladoosLeft(s as Saga);
  if (s.skipped >= TALE.passenger) return "passenger";
  if (f.cat && f.truth && f.woke && f.door && s.skipped === 0 && n >= TALE.secretLadoos) return "secret";
  return f.door && n >= (f.woke ? TALE.homeLadoos.awake : TALE.homeLadoos.asleep) ? "home" : "alone";
}
type Trip = Pick<Saga, "flags" | "skipped" | "lost"> & { g: { stats: { badReps: number } } };

function lose(s: Saga, out: SagaEvent[]) { if (ladoosLeft(s) > 1) { s.lost++; out.push({ type: "ladoo", by: -1, form: false }); } }
function enter(s: Saga, beat: Beat, out: SagaEvent[]) {
  s.beat = beat; s.ms = 0; s.line = 0; s.lineMs = 0;
  s.g.phase = beat === "work" ? "ride" : beat === "ready" ? "rest" : beat === "over" ? "won" : "station"; s.g.phaseMs = 0;
  out.push({ type: "beat", beat });
  if (beat === "title") { s.g.leg = Math.min(s.chapter, 3); s.pick = null; }
  if (beat === "work") { s.third = 0; s.offMs = 0; }
  const l = linesOf(s); if (l.length) speak(s, l[0], out);
}
/** Some lines are also something that happens. */
function speak(s: Saga, say: Say, out: SagaEvent[]) {
  out.push({ type: "say", say });
  if (s.chapter === 2 && s.beat === "scene" && say.if === "ran") lose(s, out); // the angry cat
  if (s.chapter === 4 && s.beat === "scene" && say.if === "truth" && s.lost > 0) { s.lost--; out.push({ type: "ladoo", by: 1, form: false }); } // the evidence comes back
}
/** The next line, or whatever comes after the last one. Also what a tap does. */
export function nextLine(s: Saga): SagaEvent[] {
  const out: SagaEvent[] = [], l = linesOf(s);
  if (!l.length) { if (s.beat === "title") enter(s, "scene", out); else if (s.beat === "ready") enter(s, "work", out); return out; }
  s.line++; s.lineMs = 0;
  if (s.line < l.length) { speak(s, l[s.line], out); return out; }
  if (s.beat === "scene") enter(s, "choice", out);
  else if (s.beat === "after") enter(s, "hook", out);
  else if (s.beat === "ending") enter(s, "over", out);
  else if (s.chapter + 1 < SAGA.chapters.length) { s.chapter++; enter(s, "title", out); }
  else { s.ending = endingOf(s); out.push({ type: "ending", id: s.ending }); enter(s, "ending", out); }
  return out;
}
export function choose(s: Saga, pick: Hand): SagaEvent[] {
  const out: SagaEvent[] = []; if (s.beat !== "choice") return out;
  const g = s.g; s.pick = pick; g.task = taskOf(s, pick);
  g.counter = newCounter(); g.watch = newWatch(); g.depth = 0; g.fault = null; g.match = 0; g.ok = {}; g.idleMs = 0; g.idleN = 0; g.restMs = TALE.readyMs;
  enter(s, "ready", out);
  return out;
}
export const canSkipJob = (s: Saga) => s.beat === "ready" || s.beat === "work";
/** "Not this one." The story goes on and nobody is scolded, but the choice leaves no mark. */
export function skipJob(s: Saga): SagaEvent[] {
  const out: SagaEvent[] = []; if (!canSkipJob(s)) return out;
  s.skipped++; s.g.stats.skipped++; s.g.combo = 0; s.pick = null; enter(s, "after", out);
  return out;
}
function finish(s: Saga, out: SagaEvent[]) {
  const pick = s.pick!; s.flags[FLAGS[s.chapter][pick]] = true; out.push({ type: "done" });
  if ((s.chapter === 1 && pick === 1) || (s.chapter === 2 && pick === 0)) lose(s, out); // squashed by the crowd, or kept as evidence
  enter(s, "after", out);
}

/** Advance the story. `talking` is true while a voice is still reading the line. The caller stops calling this while paused. */
export function tell(s: Saga, dt: number, body: Body | null, stand: Stand | null, deg: Deg = {}, talking = false): SagaEvent[] {
  const out: SagaEvent[] = [], g = s.g;
  if (s.beat === "over") return out;
  g.lostMs = body ? 0 : g.lostMs + dt; g.inFrame = g.lostMs < RIDE.outOfFrameMs;
  s.ms += dt; g.phaseMs += dt;
  if (s.beat === "title") return s.ms >= TALE.titleMs ? nextLine(s) : out;
  if (s.beat === "ready") return s.ms >= TALE.readyMs && g.inFrame ? nextLine(s) : out;
  if (s.beat === "choice") return out; // the caller asks, because it knows about hands, taps and pauses
  if (s.beat === "work") { if (g.inFrame && body && stand) work(s, dt, body, stand, deg, out); return out; }
  s.lineMs += dt; const l = linesOf(s)[s.line];
  if (!l || (!talking && s.lineMs >= readMs(l.text))) out.push(...nextLine(s));
  return out;
}

function work(s: Saga, dt: number, body: Body, stand: Stand, deg: Deg, out: SagaEvent[]) {
  const g = s.g, t = g.task, before = crushed(s); g.stats.rideMs += dt; g.idleMs += dt;
  const bad = (why: Fault, d: number | null = null) => { g.combo = 0; g.stats.badReps++; slip(g, why); out.push({ type: "rep", good: false, why, deg: d }); };
  if (t.kind === "reps") {
    const e = judge(t.move, g.counter, g.watch, body, stand, g.level, deg, dt); g.depth = depth(t.move, g.counter, deg, g.level);
    if (e) {
      g.idleMs = 0; g.idleN = 0;
      if (e.why) bad(e.why, e.deg); else { t.done++; good(g, t.move, 1); g.stats.cleanReps++; g.combo++; g.bestCombo = Math.max(g.bestCombo, g.combo); out.push({ type: "rep", good: true, deg: e.deg }); }
    }
  } else {
    let on: boolean, near: boolean;
    if (t.kind === "pose") { const m = matchPose(body, SPECS[t.pose], stand); g.match = m.score; g.ok = m.ok; on = isMatch(m); near = m.score > 0.6; g.fault = on ? null : "shape"; }
    else { g.fault = holdFault(t.hold, body, stand, g.level, deg); on = !g.fault; near = hipDrop(body, stand) > SQUAT_BAR.easy * 0.6; }
    if (on) {
      const was = Math.floor(t.heldMs / 1000); t.heldMs = Math.min(t.needMs, t.heldMs + dt); g.idleMs = 0; g.idleN = 0; s.offMs = 0;
      if (Math.floor(t.heldMs / 1000) > was) { good(g, exerciseOf(t), 1); out.push({ type: "second" }); }
    } else if (near && t.heldMs > 0) { // trying, but wrong. Standing up to rest is free
      if ((s.offMs += dt) >= TALE.offMs) { s.offMs = 0; bad(g.fault && g.fault !== "shape" ? g.fault : "shape"); }
    } else s.offMs = 0;
  }
  if (crushed(s) > before) out.push({ type: "ladoo", by: -1, form: true });
  if (g.idleMs >= (g.idleN ? RIDE.nudge.againS : RIDE.nudge.firstS) * 1000) { g.idleMs = 0; out.push({ type: "idle", n: ++g.idleN }); }
  const c = SAGA.chapters[s.chapter], side = s.pick ? c.right : c.left, part = partOf(t);
  if (part >= 1) { if (t.kind === "pose") g.stats.poses++; return finish(s, out); }
  if (s.third < 3 && part >= [0, 0.4, 0.75][s.third]) out.push({ type: "cheer", text: side.doing[s.third++] });
}
const good = (g: Game, use: Use, n: number) => { g.stats.did[use] = (g.stats.did[use] ?? 0) + n; };
