"use client";
// "My own workout": type it, say it, paste a video, or give your time and equipment. We propose, the player checks it in a popup and confirms.
import { ListChecks, Mic as MicIcon, Pencil, Square, Timer } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Level } from "@/core/config";
import { roundsOf, type Plan, type Sore } from "@/core/engine";
import { formal, t, translated } from "@/core/i18n";
import { amountOf, minutesOf } from "@/core/story";
import { coachMe, makePlan, type PlanNote } from "./api";
import { canDictate, dictate } from "./dictate";
import { PlanDialog, nameOf } from "./PlanDialog";

const MINUTES = [5, 10, 15, 20, 30], GEAR = ["Dumbbells", "Resistance band", "Water bottles", "Backpack"];
const HURT = "If something hurts now, rest today. If your knees, back or shoulders are often sore, choose them above and you will get gentler exercises.";

export function PlanBox({ plan, onPlan, quiet, level, sore }: { plan: Plan; onPlan: (p: Plan | null) => void; quiet: boolean; level: Level; sore: Sore[] }) {
  const [text, setText] = useState(""), [url, setUrl] = useState(""), [state, setState] = useState<"" | "mic" | "busy" | "fail" | "link" | "pain" | "unheard">("");
  const [coach, setCoach] = useState(false), [mins, setMins] = useState(10), [gear, setGear] = useState<string[]>([]), [more, setMore] = useState("");
  const [draft, setDraft] = useState<{ plan: Plan; notes: PlanNote[] } | null>(null), [speech, setSpeech] = useState(false);
  const ear = useRef<ReturnType<typeof dictate> | null>(null), alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows
    setSpeech(canDictate());
    return () => { alive.current = false; ear.current?.stop(); };
  }, []);

  const make = async (words: string, link = url) => {
    setState("busy");
    try {
      const r = await (coach ? coachMe(words, mins, [...gear, more.trim()].filter(Boolean).join(", "), level) : makePlan(words, link.trim(), level)); if (!alive.current) return;
      if (r.pain !== "none") return setState("pain");
      if (r.coach) setMins(r.coach.minutes);
      setDraft({ plan: { name: r.name || t("My own workout"), items: r.items, rounds: r.rounds ?? 1, coach: r.coach }, notes: r.notes ?? [] }); setState("");
    } catch (e) { if (alive.current) setState(String(e).includes("422") ? "link" : "fail"); }
  };
  const speak = async () => {
    if (state === "mic") return ear.current?.stop();
    setState("mic"); ear.current = dictate();
    const words = await ear.current.done; if (!alive.current) return;
    if (!words) return setState("unheard");
    if (!coach) setText(words);
    await make(words);
  };
  const busy = state === "busy", ready = coach || !!text.trim() || !!url.trim(), chip = (on: boolean) => `chip ${on ? "on" : ""}`, field = "w-full rounded-xl border border-ink/25 bg-white px-4 py-3 text-lg";
  const enter = (e: KeyboardEvent) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (ready && !busy && state !== "mic") void make(coach ? "" : text); } }; // Enter makes the plan, it does not start the ride
  return (
    <fieldset>
      <legend className="sr-only">{t("Want your own workout?")}</legend>
      <div className="mb-4 flex flex-wrap gap-3">
        <button type="button" aria-pressed={!coach} className={chip(!coach)} onClick={() => { setCoach(false); setState(""); }}><ListChecks aria-hidden className="mr-2 inline size-6" />{t("I have my own list")}</button>
        <button type="button" aria-pressed={coach} className={chip(coach)} onClick={() => { setCoach(true); setState(""); }}><Timer aria-hidden className="mr-2 inline size-6" />{t("Coach me, set by set")}</button>
      </div>
      <div className="grid gap-3">
        {coach ? <>
          <div role="group" aria-labelledby="mins"><p id="mins" className="mb-1 font-bold">{t("How many minutes do you have?")}</p><div className="flex flex-wrap gap-2">{MINUTES.map((m) => <button type="button" key={m} aria-pressed={mins === m} className={`${chip(mins === m)} min-w-16 tabular-nums`} onClick={() => setMins(m)}>{m}</button>)}</div></div>
          <div role="group" aria-labelledby="gear"><p id="gear" className="mb-1 font-bold">{t("What equipment do you have? Nothing is fine too.")}</p><div className="flex flex-wrap gap-2">{GEAR.map((x) => <button type="button" key={x} aria-pressed={gear.includes(x)} className={chip(gear.includes(x))} onClick={() => setGear(gear.includes(x) ? gear.filter((y) => y !== x) : [...gear, x])}>{t(x)}</button>)}</div>
            <label htmlFor="more" className="mb-1 mt-3 block font-bold">{t("Something else")}</label><input id="more" maxLength={80} autoComplete="off" value={more} onChange={(e) => setMore(e.target.value)} onKeyDown={enter} className={field} /></div>
        </> : <>
          <div><label htmlFor="plan" className="mb-1 block font-bold">{t("Your exercises")}</label><textarea id="plan" rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={enter} placeholder="20 sec plank, 3 sets of 10 squats, 30 sec march…" className={field} /></div>
          <div><label htmlFor="yt" className="mb-1 block font-bold">{t("Or a YouTube workout link")}</label><input id="yt" type="text" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={300} value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={enter} onPaste={(e) => { const link = e.clipboardData.getData("text").trim(); if (/^\S*youtu\S+$/i.test(link) && !url && !busy && state !== "mic") { e.preventDefault(); setUrl(link); void make(text, link); } }} placeholder="https://youtu.be/…" className={field} /></div>
        </>}
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-go" disabled={busy || state === "mic" || !ready} onClick={() => void make(coach ? "" : text)}>{busy ? t("Making your plan") : t("Make my plan")}</button>
          {!quiet && speech && <button type="button" className={`btn ${state === "mic" ? "btn-stop" : "btn-paper"}`} disabled={busy} onClick={() => void speak()}>{state === "mic" ? <Square aria-hidden className="size-5" fill="currentColor" /> : <MicIcon aria-hidden className="size-6" />}{state === "mic" ? t("Listening. Tap when done") : t("Say it instead")}</button>}
        </div>
      </div>
      <p role="status" className={state && state !== "busy" && state !== "mic" ? "mt-3 rounded-lg bg-signal px-4 py-2 font-bold" : "mt-3"}>
        {state === "pain" ? <>{formal(HURT)}{translated() && <span lang="en" className="mt-1 block text-base font-normal">{HURT}</span>}</>
          : state === "link" ? t("I couldn't read that video. Check that it is a YouTube link, or type the exercises.") : state === "unheard" ? t("I didn't hear anything. Try again, or type it.") : state === "fail" ? t("That didn't work. Try again in a minute, or type it.")
          : busy && url && !text.trim() ? t("Looking at the video. This can take up to a minute.") : t("You check and confirm everything first. If a list or a video is hard to read, Google Gemini may help. Spoken lists use your browser's own speech service.")}
      </p>
      {plan.items.length > 0 && <div className="mt-4 rounded-2xl border border-ink/15 bg-white p-5">
        <h2 className="khand text-3xl font-bold">{plan.name}</h2>
        <p className="mt-1 text-lg">{plan.items.map((i) => `${i.sets && i.sets > 1 ? `${i.sets} × ` : ""}${amountOf(i)} ${i.asked || t(nameOf(i.use))}`).join(", ")}</p>
        <p className="mt-1 text-lg font-bold">{t("Rounds")}: {roundsOf(plan)}. {t("About {n} minutes with the warm-up and cool-down", { n: minutesOf(plan) })}</p>
        <div className="mt-3 flex flex-wrap items-center gap-4"><button type="button" className="btn btn-paper" onClick={() => setDraft({ plan, notes: [] })}><Pencil aria-hidden className="size-5" />{t("Change it")}</button><button type="button" className="min-h-11 font-bold underline underline-offset-4" onClick={() => onPlan(null)}>{t("Use the normal ride")}</button></div>
      </div>}
      {draft && <PlanDialog plan={draft.plan} notes={draft.notes} sore={sore} onClose={() => setDraft(null)} onConfirm={(p) => { onPlan(p); setDraft(null); }} />}
    </fieldset>
  );
}
