// Progress lives in this browser only. Health answers never leave it.
import { CHALLENGES, POINTS, RANKS, type Level } from "./config";
import type { Lang } from "./i18n";
import { pointsOf, type Game, type Sore, type Use } from "./engine";
import { soreList } from "./sore";

export type Prefs = { level: Level; sore: Sore[]; quiet: boolean; gentle: boolean; cleared: "" | "yes" | "no"; doctorOk: boolean; handsfree: boolean; lang: Lang; auto: boolean; soreOther: string; skipWarmup: boolean }; // auto: the screen follows the language that is spoken
export type Progress = { rides: number; streak: number; lastDay: string; bestMs: number | null; adjust: number; points: number; bestPoints: number; bestCombo: number; reps: number; argumentsWon: number; challengeDay: string; log: Ride[] };
export type Ride = { day: string; points: number; reps: number; ms: number; won: boolean; did?: Partial<Record<Use, number>> };
export const PREFS: Prefs = { level: "normal", sore: [], quiet: false, gentle: false, cleared: "", doctorOk: false, handsfree: true, lang: "hinglish", auto: false, soreOther: "", skipWarmup: false };
export const PROGRESS: Progress = { rides: 0, streak: 0, lastDay: "", bestMs: null, adjust: 0, points: 0, bestPoints: 0, bestCombo: 0, reps: 0, argumentsWon: 0, challengeDay: "", log: [] };

export function load<T extends object>(key: string, base: T): T {
  try { return { ...base, ...JSON.parse(localStorage.getItem(`akhri.${key}`) ?? "{}") }; } catch { return base; }
}
export function save(key: string, value: object) {
  try { localStorage.setItem(`akhri.${key}`, JSON.stringify(value)); } catch { /* private mode: the ride still works */ }
}
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Everything done today: how many workouts, how long, and how many of each exercise. */
export function todayOf(p: Progress, day = today()) {
  const rides = p.log.filter((r) => r.day === day), did: Partial<Record<Use, number>> = {};
  for (const r of rides) for (const [k, n] of Object.entries(r.did ?? {})) did[k as Use] = (did[k as Use] ?? 0) + n;
  return { rides: rides.length, ms: rides.reduce((a, r) => a + r.ms, 0), reps: rides.reduce((a, r) => a + r.reps, 0), did };
}

/** Today's dare: the same for everybody, a new one each day. */
export const challengeOf = (day = today()) => CHALLENGES[Math.floor(Date.parse(day) / 86_400_000) % CHALLENGES.length];
export function challengeDone(g: Game, day = today()): boolean {
  const c = challengeOf(day), s = g.stats;
  return { reps: s.cleanReps, argue: s.argumentsWon, combo: g.bestCombo, voice: s.voiceWins, poses: s.poses }[c.id] >= c.need;
}
export const rankOf = (points: number) => {
  const i = RANKS.findLastIndex((r) => points >= r.at), next = RANKS[i + 1];
  return { label: RANKS[i].label, next: next?.label ?? null, left: next ? next.at - points : 0, fill: next ? (points - RANKS[i].at) / (next.at - RANKS[i].at) : 1 };
};
/** The sore areas to protect: the ticked ones, plus whatever the player typed. */
export const soreOf = (p: Prefs): Sore[] => [...new Set([...p.sore, ...soreList(p.soreOther).areas])];

/** The streak as it stands today: it ends once more than three days have passed. */
export const streakNow = (p: Progress, day = today()) => (p.lastDay && gapDays(p.lastDay, day) <= 3 ? p.streak : 0);
const gapDays = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export type Best = "points" | "reps" | "combo" | "time";
/** Which of the player's own records this ride beat. The first ride has nothing to beat. */
export function recordsOf(before: Progress, g: Game, points: number): Best[] {
  const s = g.stats, reps = Math.max(0, ...before.log.map((r) => r.reps)), out: Best[] = [];
  if (before.bestPoints > 0 && points > before.bestPoints) out.push("points");
  if (reps > 0 && s.cleanReps > reps) out.push("reps");
  if (before.bestCombo > 0 && g.bestCombo > before.bestCombo) out.push("combo");
  if (g.phase === "won" && before.bestMs !== null && s.cleanReps > 0 && s.rideMs < before.bestMs) out.push("time");
  return out;
}

/** One or two rest days keep the streak alive. Reps go up after a clean ride, down after a struggle, and never up after pain. */
export function afterRide(p: Progress, g: Game, pain: boolean, day = today()): Progress {
  const won = g.phase === "won" && (g.stats.cleanReps > 0 || Object.keys(g.stats.did).length > 0); // skipping everything is not a workout
  const total = g.stats.cleanReps + g.stats.badReps, clean = total > 0 && g.stats.cleanReps / total >= 0.85;
  const adjust = g.plan ? p.adjust : pain || !won ? p.adjust - 2 : clean ? p.adjust + 2 : p.adjust;
  const dare = challengeDone(g, day) && p.challengeDay !== day, points = pointsOf(g) + (dare ? POINTS.challenge : 0);
  const next: Progress = { ...p, adjust: Math.max(-4, Math.min(6, adjust)) };
  if (g.stats.cleanReps > 0 || Object.keys(g.stats.did).length) Object.assign(next, {
    points: p.points + points, bestPoints: Math.max(p.bestPoints, points), bestCombo: Math.max(p.bestCombo, g.bestCombo), reps: p.reps + g.stats.cleanReps,
    argumentsWon: p.argumentsWon + g.stats.argumentsWon, challengeDay: dare ? day : p.challengeDay,
    log: [...p.log, { day, points, reps: g.stats.cleanReps, ms: g.stats.rideMs, won, did: g.stats.did }].slice(-60),
  });
  if (!won) return next;
  const gap = p.lastDay ? gapDays(p.lastDay, day) : 99;
  return { ...next, rides: p.rides + 1, lastDay: day, streak: gap === 0 ? Math.max(1, p.streak) : gap <= 3 ? p.streak + 1 : 1, bestMs: p.bestMs === null ? g.stats.rideMs : Math.min(p.bestMs, g.stats.rideMs) };
}
