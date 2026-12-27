"use client";
// The season pass: streak, points, title, today's dare and the last two weeks. All of it lives in this browser.
import { HOLDS, MOVES, POINTS, POSES } from "@/core/config";
import { lang, t } from "@/core/i18n";
import { challengeOf, rankOf, streakNow, today, todayOf, type Progress } from "@/core/save";

export const time = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

const names: Record<string, { name: string }> = { ...MOVES, ...HOLDS, ...POSES };
const didOf = (p: Progress) => Object.entries(todayOf(p).did).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
/** The same numbers in plain words, for the PDF. */
export const todayFacts = (p: Progress) => { const d = todayOf(p); return d.rides ? { label: t("Today so far"), facts: [[time(d.ms), t("minutes moving")], [`${d.rides}`, t("workouts")], [`${d.reps}`, t("clean reps")]] as [string, string][], did: didOf(p).map(([k, n]): [string, string] => [k in MOVES ? `${n}` : t("{n} s", { n }), t(names[k]?.name ?? k)]) } : null; };
/** What has been done since midnight, in one glance. */
export function Today({ p, small = false }: { p: Progress; small?: boolean }) {
  const d = todayOf(p), list = didOf(p);
  if (!d.rides) return null;
  if (small) return (
    <section aria-labelledby="today" className="res-card">
      <h2 id="today" className="res-h">{t("Today so far")}</h2>
      <dl className="res-stats !grid-cols-3"><div><dd>{time(d.ms)}</dd><dt>{t("minutes moving")}</dt></div><div><dd>{d.rides}</dd><dt>{t("workouts")}</dt></div><div><dd>{d.reps}</dd><dt>{t("clean reps")}</dt></div></dl>
      {list.length > 0 && <ul className="mt-3 flex flex-wrap gap-1.5 text-sm font-semibold">{list.map(([k, n]) => <li key={k} className="rounded-lg bg-cream/10 px-2.5 py-1"><b className="tabular-nums text-signal">{k in MOVES ? n : t("{n} s", { n })}</b> {t(names[k]?.name ?? k)}</li>)}</ul>}
    </section>
  );
  return (
    <section aria-labelledby="today" className="mt-6 rounded-3xl bg-signal p-5 text-ink md:p-6">
      <h2 id="today" className="khand text-3xl font-bold">{t("Today so far")}</h2>
      <dl className="khand mt-2 flex flex-wrap gap-x-10 gap-y-3 text-lg font-bold [&_dd]:text-5xl max-md:[&_dd]:text-3xl [&_dd]:tabular-nums"><div><dd>{time(d.ms)}</dd><dt>{t("minutes moving")}</dt></div><div><dd>{d.rides}</dd><dt>{t("workouts")}</dt></div><div><dd>{d.reps}</dd><dt>{t("clean reps")}</dt></div></dl>
      {list.length > 0 && <ul className="mt-4 flex flex-wrap gap-2 text-lg font-bold">{list.map(([k, n]) => <li key={k} className="rounded-md bg-paper px-3 py-1"><span className="tabular-nums">{k in MOVES ? n : t("{n} s", { n })}</span> {t(names[k]?.name ?? k)}</li>)}</ul>}
    </section>
  );
}

export function Records({ p }: { p: Progress }) {
  const rank = rankOf(p.points), dare = challengeOf(), done = p.challengeDay === today(), now = new Date();
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(now); d.setDate(now.getDate() - 13 + i); const day = today(d), rides = p.log.filter((r) => r.day === day); return { day, d, tried: rides.length > 0, won: rides.some((r) => r.won), points: rides.reduce((a, r) => a + r.points, 0) }; });
  const facts: [string, string][] = [[`${streakNow(p)}`, t("day streak")], [`${p.points}`, t("points")], [`${p.reps}`, t("clean reps")], [`${p.argumentsWon}`, t("arguments won")], [p.bestMs === null ? "–" : time(p.bestMs), t("best time")], [`${p.bestCombo}`, t("best combo")]];
  return (
    <section aria-labelledby="pass" className="mt-3 grid gap-4 text-cream">
      <div>
        <h2 id="pass" className="khand text-xl font-bold text-signal">{t(rank.label)}</h2>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/35"><div className="h-full w-full origin-left bg-signal" style={{ transform: `scaleX(${rank.fill})` }} /></div>
        <p className="mt-1 text-sm">{rank.next ? t("{n} points to {name}", { n: rank.left, name: t(rank.next) }) : t("Top title. Aunty is almost impressed.")}</p>
        <dl className="khand mt-3 grid grid-cols-3 gap-x-3 gap-y-3 text-sm font-bold [&_dd]:text-xl [&_dd]:tabular-nums">{facts.map(([v, l]) => <div key={l}><dd>{v}</dd><dt>{l}</dt></div>)}</dl>
      </div>
      <div className="flex flex-col gap-4">
        <div className={`rounded-xl px-3.5 py-3 text-ink ${done ? "bg-[#8ecdc3]" : "bg-signal"}`}><p className="khand text-base font-bold">{done ? t("Today's dare is done") : t("Today's dare, +{n} points", { n: POINTS.challenge })}</p><p className="mt-1 font-bold leading-snug">{t(dare.label)}</p></div>
        <div><p className="khand mb-2 text-base font-bold">{t("Last 14 days")}</p>
          <ol className="grid grid-cols-7 gap-1.5">{days.map((x) => <li key={x.day} title={`${x.d.toLocaleDateString(lang() === "hinglish" ? "en-IN" : lang(), { day: "numeric", month: "short" })}: ${x.points}`} className={`khand grid h-8 place-items-center rounded-md border text-sm font-bold ${x.won ? "border-signal bg-signal text-ink" : x.tried ? "border-signal text-signal" : "border-cream/30 text-cream/70"}`}>{x.d.getDate()}<span className="sr-only">{x.won ? t("got home") : x.tried ? t("tried") : t("rest")}</span></li>)}</ol>
          <p className="hint">{t("Rest days are fine. The streak waits for up to two of them.")}</p></div>
      </div>
    </section>
  );
}
