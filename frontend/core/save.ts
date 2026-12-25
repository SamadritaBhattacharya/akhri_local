// Progress lives in this browser only. Health answers never leave it.
import type { Level } from "./config";
import type { Lang } from "./i18n";
import type { Game, Sore } from "./engine";

export type Prefs = { level: Level; sore: Sore[]; quiet: boolean; gentle: boolean; cleared: "" | "yes" | "no"; doctorOk: boolean; lang: Lang };
export type Progress = { rides: number; streak: number; lastDay: string; bestMs: number | null; adjust: number };
export const PREFS: Prefs = { level: "normal", sore: [], quiet: false, gentle: false, cleared: "", doctorOk: false, lang: "hinglish" };
export const PROGRESS: Progress = { rides: 0, streak: 0, lastDay: "", bestMs: null, adjust: 0 };

export function load<T extends object>(key: string, base: T): T {
  try { return { ...base, ...JSON.parse(localStorage.getItem(`akhri.${key}`) ?? "{}") }; } catch { return base; }
}
export function save(key: string, value: object) {
  try { localStorage.setItem(`akhri.${key}`, JSON.stringify(value)); } catch { /* private mode: the ride still works */ }
}
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** One or two rest days keep the streak alive. Reps go up after a clean ride, down after a struggle, and never up after pain. */
export function afterRide(p: Progress, g: Game, pain: boolean, day = today()): Progress {
  const won = g.phase === "won";
  const total = g.stats.cleanReps + g.stats.badReps, clean = total > 0 && g.stats.cleanReps / total >= 0.85;
  const adjust = pain || !won ? p.adjust - 2 : clean ? p.adjust + 2 : p.adjust;
  const next = { ...p, adjust: Math.max(-4, Math.min(6, adjust)) };
  if (!won) return next;
  const gap = p.lastDay ? Math.round((Date.parse(day) - Date.parse(p.lastDay)) / 86_400_000) : 99;
  return { ...next, rides: p.rides + 1, lastDay: day, streak: gap === 0 ? Math.max(1, p.streak) : gap <= 3 ? p.streak + 1 : 1, bestMs: p.bestMs === null ? g.stats.rideMs : Math.min(p.bestMs, g.stats.rideMs) };
}
