"use client";
// "My own workout": say it, type it or paste a favourite video. Or give your time and equipment, and get coached set by set.
import { ListChecks, Mic as MicIcon, Minus, Plus, Square, Timer, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { HOLDS, MOVES, POSES, TIPS, type Level } from "@/core/config";
import { gentler, roundsOf, type Plan, type PlanItem, type Sore, type Use } from "@/core/engine";
import { formal, t, translated } from "@/core/i18n";
import { coachMe, makePlan, type PlanNote, type Said } from "./api";
import { Mic, type Recording } from "./voice";

const nameOf = (use: Use) => ({ ...MOVES, ...HOLDS, ...POSES })[use].name;
const amount = (i: PlanItem) => (i.use in MOVES && !(i.seconds && !i.reps) ? `${i.sets && i.sets > 1 ? `${i.sets}×` : ""}${i.reps}` : `${i.sets && i.sets > 1 ? `${i.sets}×` : ""}${i.seconds ?? 2} s`);
const MINUTES = [5, 10, 15, 20, 30], GEAR = ["Dumbbells", "Resistance band", "Water bottles", "Backpack"];

/** What Aunty was not sure about, so nobody finds out in the middle of the ride. */
export function noteText({ kind, said, n = 0 }: PlanNote): string {
  switch (kind) {
    case "unclear": return t("I didn't understand “{said}”. Say it another way?", { said });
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
    case "no_ai": return t("Aunty's signal is weak, so I read your list without her. Please check it.");
  }
}

export function PlanBox({ plan, onPlan, quiet, level, sore }: { plan: Plan; onPlan: (p: Plan | null) => void; quiet: boolean; level: Level; sore: Sore[] }) {
  const [text, setText] = useState(""), [url, setUrl] = useState(""), [state, setState] = useState<"" | "mic" | "busy" | "fail" | "link" | "empty" | "pain">("");
  const [line, setLine] = useState(""), [notes, setNotes] = useState<PlanNote[]>([]), [coach, setCoach] = useState(false), [mins, setMins] = useState(10), [gear, setGear] = useState<string[]>([]), [more, setMore] = useState("");
  const mic = useRef<Mic | null>(null), rec = useRef<Recording | null>(null), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; rec.current?.cancel(); mic.current?.close(); }; }, []);

  const make = async (said: Said) => {
    setState("busy"); setLine(""); setNotes([]);
    try {
      const r = await (coach ? coachMe(said, mins, [...gear, more.trim()].filter(Boolean).join(", "), level) : makePlan(said, url.trim())); if (!alive.current) return;
      if (r.pain !== "none") return setState("pain");
      if (r.heard && !coach) setText(r.heard);
      if (r.coach) setMins(r.coach.minutes);
      setNotes(r.notes ?? []);
      if (!r.items.length) return setState("empty");
      onPlan({ name: r.name || t("My own workout"), items: r.items, rounds: r.rounds, coach: r.coach }); setLine(r.line ?? ""); setState("");
    } catch (e) { if (alive.current) setState(String(e).includes("422") ? "link" : "fail"); }
  };
  const speak = async () => {
    if (state === "mic") return rec.current?.stop();
    const m = new Mic(); mic.current = m;
    try { await m.open(); } catch { return setState("fail"); }
    if (!alive.current) return m.close();
    setState("mic"); rec.current = m.record(() => {});
    const clip = await rec.current.done; m.close();
    if (!alive.current) return;
    if (clip) await make(clip); else setState("empty");
  };
  const busy = state === "busy", chip = (on: boolean) => `min-h-12 rounded-lg border-3 border-ink px-4 py-2 text-lg font-bold transition-colors ${on ? "bg-ink text-signal" : "hover:bg-signal/60"}`, field = "w-full rounded-lg border-3 border-ink bg-white px-4 py-3 text-lg";
  return (
    <fieldset>
      <legend className="khand mb-3 text-3xl font-bold">{t("Want your own workout?")}</legend>
      <div className="mb-4 flex flex-wrap gap-3">
        <button type="button" aria-pressed={!coach} className={chip(!coach)} onClick={() => { setCoach(false); setState(""); }}><ListChecks aria-hidden className="mr-2 inline size-6" />{t("I have my own list")}</button>
        <button type="button" aria-pressed={coach} className={chip(coach)} onClick={() => { setCoach(true); setState(""); }}><Timer aria-hidden className="mr-2 inline size-6" />{t("Coach me, set by set")}</button>
      </div>
      <div className="grid gap-3">
        {coach ? <>
          <div role="group" aria-labelledby="mins"><p id="mins" className="mb-1 font-bold">{t("How many minutes do you have?")}</p><div className="flex flex-wrap gap-2">{MINUTES.map((m) => <button type="button" key={m} aria-pressed={mins === m} className={`${chip(mins === m)} min-w-16 tabular-nums`} onClick={() => setMins(m)}>{m}</button>)}</div></div>
          <div role="group" aria-labelledby="gear"><p id="gear" className="mb-1 font-bold">{t("What equipment do you have? Nothing is fine too.")}</p><div className="flex flex-wrap gap-2">{GEAR.map((x) => <button type="button" key={x} aria-pressed={gear.includes(x)} className={chip(gear.includes(x))} onClick={() => setGear(gear.includes(x) ? gear.filter((y) => y !== x) : [...gear, x])}>{t(x)}</button>)}</div>
            <label htmlFor="more" className="mb-1 mt-3 block font-bold">{t("Something else")}</label><input id="more" maxLength={80} autoComplete="off" value={more} onChange={(e) => setMore(e.target.value)} className={field} /></div>
        </> : <>
          <div><label htmlFor="plan" className="mb-1 block font-bold">{t("Your exercises, in any language")}</label><textarea id="plan" rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder="4 platform march, 20 sec seat squat, 10 sec plank, 3 free jumps…" className={field} /></div>
          <div><label htmlFor="yt" className="mb-1 block font-bold">{t("Favourite YouTube workout (optional)")}</label><input id="yt" type="url" inputMode="url" maxLength={300} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://youtu.be/…" className={field} /></div>
        </>}
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-go !min-h-12 !text-xl" disabled={busy || state === "mic" || (!coach && !text.trim() && !url.trim())} onClick={() => void make(coach ? "" : text)}>{busy ? t("Making your plan") : t("Make my plan")}</button>
          {!quiet && <button type="button" className={`btn !min-h-12 !text-xl ${state === "mic" ? "btn-stop" : "btn-paper"}`} disabled={busy} onClick={() => void speak()}>{state === "mic" ? <Square aria-hidden className="size-5" fill="currentColor" /> : <MicIcon aria-hidden className="size-6" />}{state === "mic" ? t("Listening. Tap when done") : t("Say it instead")}</button>}
        </div>
      </div>
      <p role="status" className={state && state !== "busy" && state !== "mic" ? "mt-3 rounded-lg bg-signal px-4 py-2 font-bold" : "mt-3"}>
        {state === "pain" ? <>{formal("If something hurts now, rest today. If your knees, back or shoulders are often sore, choose them above and you will get gentler exercises.")}{translated() && <span lang="en" className="mt-1 block text-base font-normal">If something hurts now, rest today. If your knees, back or shoulders are often sore, choose them above and you will get gentler exercises.</span>}</> : state === "link" ? t("I couldn't read that video. Check that it is a YouTube link, or type the exercises.") : state === "empty" ? t("I couldn't find an exercise in that. Try something like: 20 squats, 30 high knees.") : state === "fail" ? t("That didn't work. Try again in a minute, or type it.") : coach ? t("Say something like: 10 minutes, two dumbbells. Aunty then coaches every set and every rest.") : t("Your list replaces the normal exercises, with your numbers. What the camera cannot count becomes the closest move. We read a video's title, we don't watch it.")}
      </p>
      {notes.length > 0 && <div role="status" className="mt-3 rounded-lg border-3 border-ink bg-signal px-4 py-3 text-lg"><p className="font-bold">{t("Please check this")}</p><ul className="mt-1 list-disc pl-6">{notes.map((n, i) => <li key={i}>{noteText(n)}</li>)}</ul></div>}
      {plan.items.length > 0 && <div className="mt-4 rounded-xl border-3 border-ink bg-paper p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="khand text-3xl font-bold">{plan.name}</h2><button type="button" className="min-h-11 font-bold underline underline-offset-4" onClick={() => { onPlan(null); setLine(""); setNotes([]); }}>{t("Use the normal ride")}</button></div>
        {line && <p className="mt-1 text-lg">“{line}”</p>}
        {plan.coach ? <p className="mt-2 text-lg font-bold">{t("About {n} minutes with the warm-up and cool-down", { n: plan.coach.minutes })}</p> : <div className="mt-3 flex items-center gap-3 text-lg font-bold"><span>{t("Rounds")}</span><button type="button" aria-label={t("One round less")} disabled={roundsOf(plan) <= 1} className="grid size-11 place-items-center rounded-lg border-3 border-ink hover:bg-signal disabled:opacity-40" onClick={() => onPlan({ ...plan, rounds: roundsOf(plan) - 1 })}><Minus aria-hidden className="size-5" strokeWidth={3} /></button><output className="khand w-8 text-center text-3xl tabular-nums">{roundsOf(plan)}</output><button type="button" aria-label={t("One round more")} disabled={roundsOf(plan) >= 8} className="grid size-11 place-items-center rounded-lg border-3 border-ink hover:bg-signal disabled:opacity-40" onClick={() => onPlan({ ...plan, rounds: roundsOf(plan) + 1 })}><Plus aria-hidden className="size-5" strokeWidth={3} /></button></div>}
        <ol className="mt-3 grid gap-2">{plan.items.map((i, n) => (
          <li key={n} className="flex items-center gap-3 border-t-2 border-ink/15 pt-2 text-lg"><span className="khand w-20 shrink-0 text-3xl font-bold tabular-nums">{amount(i)}</span><span className="min-w-0 flex-1"><b>{i.asked || t(nameOf(i.use))}</b><span className="block text-base">{gentler(i.use, sore) === i.use ? t(nameOf(i.use)) : <b className="text-teal">{t("Gentler today: {name}", { name: t(nameOf(gentler(i.use, sore))) })}</b>}{i.rest ? `, ${t("rest {n} s", { n: i.rest })}` : ""}</span>{plan.coach && <span className="block text-base">{formal(TIPS[i.use])}</span>}</span>
            <button type="button" aria-label={`${t("Remove")} ${i.asked}`} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-signal" onClick={() => { const items = plan.items.filter((_, m) => m !== n); onPlan(items.length ? { ...plan, items } : null); }}><X aria-hidden className="size-6" strokeWidth={2.5} /></button></li>))}</ol>
        <p className="mt-3 text-base">{t("Change it any time in the ride. Just say: remove the plank, make it 10 squats.")}</p>
      </div>}
    </fieldset>
  );
}
