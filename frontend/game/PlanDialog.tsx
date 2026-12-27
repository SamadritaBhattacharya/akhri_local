"use client";
// The popup between "this is what I understood" and the ride. Nothing is used before the player confirms it.
import { ArrowUp, Check, Minus, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { HOLDS, MOVES, POSES } from "@/core/config";
import { gentler, roundsOf, type Plan, type PlanItem, type Sore, type Use } from "@/core/engine";
import { formal, t, translated } from "@/core/i18n";
import { USES, limitOf, minutesOf, storyOf, timed } from "@/core/story";
import type { PlanNote } from "./api";
import { Modal } from "./Dialogs";

export const nameOf = (use: Use) => ({ ...MOVES, ...HOLDS, ...POSES })[use].name;

/** What we were not sure about, in plain words. */
export function noteText({ kind, said, n = 0 }: PlanNote): string {
  switch (kind) {
    case "unclear": return t("I didn't understand “{said}”. Say it another way, or add it below.", { said });
    case "how_many": return t("I wasn't sure how many for “{said}”, so I put {n}.", { said, n });
    case "how_long": return t("I wasn't sure how long for “{said}”, so I put {n} seconds.", { said, n });
    case "as_seconds": return t("“{said}” is held, so I took {n} as seconds.", { said, n });
    case "most": return t("{n} is the most I can set for “{said}”.", { said, n });
    case "longest": return t("{n} seconds is the longest I can set for “{said}”.", { said, n });
    case "sets": return t("{n} sets is the most I can set for “{said}”.", { said, n });
    case "rounds": return t("{n} rounds is the most I can set.", { n });
    case "two_numbers": return t("You gave two numbers for “{said}”. I took the smaller one, {n}.", { said, n });
    case "distance": return t("The camera can't measure distance or calories for “{said}”, so I put {n} steps or reps.", { said, n });
    case "reps_not_time": return t("For “{said}” I count {n} reps, without a time limit.", { said, n });
    case "unsure": return t("I'm not sure you asked for “{said}”. Remove it if not.", { said });
    case "too_long": return t("That's a long list. I kept the first {n} exercises.", { n });
    case "gear": return t("I can't plan with “{said}” yet, so I left it out.", { said });
    case "video": return t("This comes from the video “{said}”. AI can miss things, so check the numbers.", { said });
    case "not_workout": return t("“{said}” doesn't look like a workout video to me.", { said });
    case "style": return t("You didn't name exercises in “{said}”, so this is my idea. Change what doesn't fit.", { said });
    case "swap": return t("The camera can't count “{said}”, so I chose the closest one it can.", { said });
    case "title": return t("I only read the title, “{said}”. The exercises are my guess, so change what doesn't fit.", { said });
  }
}

const box = "min-h-11 rounded-lg border border-ink/25 bg-white px-2 text-lg font-bold", small = "grid size-11 shrink-0 place-items-center rounded-lg border border-ink/25 hover:bg-signal disabled:opacity-35";

/** A number that can be typed or tapped. While typing it may be empty; leaving the field puts it right. */
function Count({ label, value, max, step = 1, onChange }: { label: string; value: number; max: number; step?: number; onChange: (n: number) => void }) {
  const [typing, setTyping] = useState<string | null>(null), fit = (n: number) => Math.max(1, Math.min(max, Math.round(n) || 1));
  return (
    <span className="flex items-center gap-1" role="group" aria-label={label}>
      <button type="button" className={small} aria-label={`${label}: ${t("less")}`} disabled={value <= 1} onClick={() => onChange(fit(value - step))}><Minus aria-hidden className="size-5" strokeWidth={3} /></button>
      <input aria-label={label} type="number" inputMode="numeric" min={1} max={max} value={typing ?? value} onChange={(e) => { setTyping(e.target.value); if (Number(e.target.value) >= 1) onChange(fit(Number(e.target.value))); }} onFocus={(e) => e.target.select()} onBlur={() => setTyping(null)} className={`${box} w-16 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none text-center tabular-nums`} />
      <button type="button" className={small} aria-label={`${label}: ${t("more")}`} disabled={value >= max} onClick={() => onChange(fit(value + step))}><Plus aria-hidden className="size-5" strokeWidth={3} /></button>
    </span>
  );
}

export function PlanDialog({ plan, notes, sore, onConfirm, onClose }: { plan: Plan; notes: PlanNote[]; sore: Sore[]; onConfirm: (p: Plan) => void; onClose: () => void }) {
  // Each row keeps a key of its own, so fields do not mix when rows move.
  const [rows, setRows] = useState(() => plan.items.map((item, key) => ({ key, item }))), [rounds, setRounds] = useState(() => roundsOf(plan));
  const items = rows.map((r) => r.item), draft: Plan = { ...plan, items, rounds }, story = storyOf(draft, sore);
  const put = (key: number, change: Partial<PlanItem>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, item: { ...r.item, ...change } } : r)));
  const setAmount = (key: number, i: PlanItem, n: number) => put(key, timed(i) ? { seconds: n } : { reps: n });
  const setUse = (key: number, i: PlanItem, use: Use) => { // a new exercise starts from an amount that suits it
    const next: PlanItem = use in MOVES ? { ...i, use, asked: "", reps: i.reps || 10, seconds: undefined } : { ...i, use, asked: "", reps: 1, seconds: i.seconds ?? 15 };
    const most = limitOf(next); put(key, timed(next) ? { ...next, seconds: Math.min(most, next.seconds!) } : { ...next, reps: Math.min(most, next.reps) });
  };
  const setTimed = (key: number, i: PlanItem, clock: boolean) => put(key, clock ? { reps: 0, seconds: 30 } : { reps: 10, seconds: undefined });
  return createPortal(
    <Modal title={t("Is this your workout?")} wide onClose={onClose}>
      <p className="mt-2 text-xl">{items.length ? t("Check it, change anything, then confirm. About {n} minutes with the warm-up and cool-down.", { n: minutesOf(draft) }) : t("I couldn't find an exercise in that. Add one here, or go back and say it another way.")}</p>
      {notes.length > 0 && <div role="status" className="mt-4 rounded-lg border border-ink/25 bg-signal px-4 py-3 text-lg"><p className="font-bold">{t("Please check this")}</p><ul className="mt-1 list-disc pl-6">{notes.map((n, i) => <li key={i}>{noteText(n)}</li>)}</ul></div>}
      <ol className="mt-4 grid gap-3">{rows.map(({ key, item: i }, n) => { const label = i.asked || t(nameOf(i.use)), safe = gentler(i.use, sore); return (
        <li key={key} className="rounded-xl border border-ink/25 bg-white/50 p-3">
          {(n === 0 || story[n].from !== story[n - 1].from) && <p className="khand mb-2 w-fit rounded bg-signal px-3 pb-1 pt-1.5 text-xl font-bold">{story[n].from} → {story[n].to}</p>}
          <div className="flex items-start gap-2"><p className="min-w-0 flex-1 text-xl font-bold leading-tight">{n + 1}. {label}{safe !== i.use && <span className="block text-base text-teal">{t("Gentler today: {name}", { name: t(nameOf(safe)) })}</span>}</p>
            <button type="button" className={small} aria-label={`${label}: ${t("move up")}`} disabled={n === 0} onClick={() => setRows((all) => { const next = [...all]; [next[n - 1], next[n]] = [next[n], next[n - 1]]; return next; })}><ArrowUp aria-hidden className="size-5" strokeWidth={3} /></button>
            <button type="button" className={small} aria-label={`${t("Remove")} ${label}`} onClick={() => setRows((all) => all.filter((r) => r.key !== key))}><Trash2 aria-hidden className="size-5" /></button></div>
          <p className="mt-1 text-base leading-snug">{story[n].text}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <select aria-label={`${label}: ${t("counted as")}`} value={i.use} onChange={(e) => setUse(key, i, e.target.value as Use)} className={box}>{USES.map((u) => <option key={u} value={u}>{t(nameOf(u))}</option>)}</select>
            <Count label={`${label}: ${timed(i) ? t("seconds") : t("reps")}`} value={timed(i) ? i.seconds ?? 2 : i.reps} max={limitOf(i)} step={timed(i) ? 5 : 1} onChange={(v) => setAmount(key, i, v)} />
            {i.use in MOVES ? <select aria-label={`${label}: ${t("reps or seconds")}`} value={timed(i) ? "s" : "r"} onChange={(e) => setTimed(key, i, e.target.value === "s")} className={box}><option value="r">{t("reps")}</option><option value="s">{t("seconds")}</option></select> : <span className="text-lg font-bold">{t("seconds")}</span>}
            <span className="flex items-center gap-2 text-lg font-bold"><Count label={`${label}: ${t("sets")}`} value={i.sets ?? 1} max={6} onChange={(v) => put(key, { sets: v })} />{t("sets")}</span>
          </div>
        </li>); })}</ol>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button type="button" className="btn btn-paper !min-h-12 !text-xl" disabled={rows.length >= 12} onClick={() => setRows((all) => [...all, { key: Math.max(-1, ...all.map((r) => r.key)) + 1, item: { asked: "", use: "squat", reps: 10 } }])}><Plus aria-hidden className="size-5" strokeWidth={3} />{t("Add an exercise")}</button>
        <span className="flex items-center gap-2 text-lg font-bold">{t("Rounds")}<Count label={t("Rounds")} value={rounds} max={8} onChange={setRounds} /></span>
      </div>
      <p className="mt-4 text-base">{formal("If something hurts now, rest today.")}{translated() && formal("If something hurts now, rest today.") !== "If something hurts now, rest today." && <span lang="en" className="block">If something hurts now, rest today.</span>}</p>
      <div className="sticky -bottom-7 -mx-7 -mb-7 mt-3 flex gap-3 border-t border-ink/15 bg-paper px-7 pb-6 pt-4 md:-bottom-9 md:-mx-9 md:-mb-9 md:px-9">
        <button type="button" className="btn btn-go flex-1 whitespace-nowrap max-md:!px-3 max-md:!text-xl" disabled={!items.length} onClick={() => onConfirm(draft)}><Check aria-hidden className="size-6" strokeWidth={3} />{t("Yes, use this")}</button>
        <button type="button" className="btn btn-paper whitespace-nowrap max-md:!px-3 max-md:!text-xl" onClick={onClose}>{t("Go back")}</button>
      </div>
    </Modal>, document.body);
}
