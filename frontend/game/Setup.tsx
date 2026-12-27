"use client";
import { Camera, ChevronDown, SkipForward, Hand, Heart, Languages, ListChecks, Mic, Ear as EarIcon, Play, Plus, Sparkles, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { soreList } from "@/core/sore";
import { LEVELS, type Level } from "@/core/config";
import type { Plan, Sore } from "@/core/engine";
import { ENGLISH, LANGS, borrowedVoice, browserLang, formal, t, translated } from "@/core/i18n";
import { soreOf, type Prefs, type Progress } from "@/core/save";
import { AudioBar } from "./AudioBar";
import { readTicket, type Ticket } from "./api";
import { PlanBox } from "./PlanBox";
import { Records, Today } from "./Records";

const SORE: [Sore, string][] = [["knees", "My knees"], ["back", "My back"], ["shoulders", "My shoulders"]];

export function Setup({ offline, prefs, set, progress, onStart, error, ticket, onTicket, plan, onPlan }: { offline: boolean; prefs: Prefs; set: (p: Partial<Prefs>) => void; progress: Progress; onStart: (sample: boolean, scenes?: boolean) => void; plan: Plan; onPlan: (p: Plan | null) => void; error: string; ticket: Ticket | null; onTicket: (t: Ticket | null) => void }) {
  // The coach is on its way while the player reads, so boarding is quick.
  useEffect(() => { const t = setTimeout(() => { void import("@/three/RideScene").then((m) => m.preloadRide()).catch(() => {}); }, 600); return () => clearTimeout(t); }, []);
  const [scan, setScan] = useState<"" | "busy" | "fail">("");
  const scanTicket = async (f: File | undefined) => {
    if (!f) return;
    setScan("busy"); onTicket(null);
    try { const r = await readTicket(f); onTicket(r.from ? r : null); setScan(r.from ? "" : "fail"); } catch { setScan("fail"); }
  };
  const [other, setOther] = useState(false), typed = soreList(prefs.soreOther), showOther = other || !!prefs.soreOther;
  const doctor = prefs.cleared === "no" || typed.doctor; // some things need a professional's yes, not a gentler move
  const locked = prefs.cleared === "" || (doctor && !prefs.doctorOk);
  const chip = (on: boolean) => `chip ${on ? "on" : ""}`;
  const flip = (s: Sore) => set({ sore: prefs.sore.includes(s) ? prefs.sore.filter((x) => x !== s) : [...prefs.sore, s] });
  const lang = prefs.auto ? t("Auto") : LANGS.find(([l]) => l === prefs.lang)?.[1] ?? "";
  return (
    <main className="play setup min-h-[100svh] px-4 py-5 text-cream md:px-8 md:py-7">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="khand rounded-xl bg-signal px-4 py-2.5 text-xl font-bold text-ink max-md:text-base">आख़री लोकल</Link>
          <div className="hud flex flex-wrap gap-2 max-md:w-full max-md:[&_.btn]:flex-1 max-md:[&_.btn]:!px-3 max-md:[&_.btn]:!text-sm"><button type="button" className="btn btn-paper" onClick={() => onStart(true, true)}><Mic aria-hidden className="size-5" />{t("No camera? Argue with Aunty")}</button><button type="button" className="btn btn-paper" onClick={() => onStart(true)}><Play aria-hidden className="size-4" fill="currentColor" strokeWidth={0} />{t("Watch a sample ride")}</button></div>
        </div>
        <h1 className="khand mt-10 text-7xl font-bold max-md:mt-7 max-md:text-4xl">{t("Get your ticket")}</h1>
        <p className="mt-2 max-w-xl text-xl text-cream/85 max-md:text-base">{t("Your daily commute is your workout.")}</p>
        <form className="mt-8 grid items-start gap-6 max-lg:gap-3 max-md:mt-5 lg:grid-cols-[1.45fr_1fr]" onSubmit={(e) => { e.preventDefault(); if (!locked) onStart(false); }}>
          <div className="grid min-w-0 gap-4 max-lg:contents">
            <fieldset className="card"><legend className="sr-only">{t("How fast is your train?")}</legend><h2 aria-hidden className="khand mb-3 text-2xl font-bold max-md:text-xl">{t("How fast is your train?")}</h2>
              <div className="grid gap-3 max-md:gap-2 sm:grid-cols-3">
                {(Object.keys(LEVELS) as Level[]).map((l) => (
                  <label key={l} className={`cursor-pointer rounded-2xl border p-4 transition-colors has-focus-visible:outline-4 has-focus-visible:outline-mauve max-md:px-4 max-md:py-3 ${prefs.level === l ? "border-signal bg-signal" : "border-ink/15 bg-white hover:bg-signal/20"}`}>
                    <input type="radio" name="level" className="sr-only" checked={prefs.level === l} onChange={() => set({ level: l })} />
                    <span className="khand block text-2xl font-bold">{t(LEVELS[l].label)}</span>
                    <span className="mt-1 block leading-snug">{t(LEVELS[l].blurb)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="card"><legend className="sr-only">{t("Anything sore today?")}</legend><h2 aria-hidden className="khand mb-3 text-2xl font-bold max-md:text-xl">{t("Anything sore today?")}</h2>
              <div className="flex flex-wrap gap-3">{SORE.map(([s, n]) => <button type="button" key={s} aria-pressed={prefs.sore.includes(s)} className={chip(prefs.sore.includes(s))} onClick={() => flip(s)}>{formal(n)}</button>)}<button type="button" aria-pressed={showOther} aria-expanded={showOther} aria-controls="sore-other" className={chip(showOther)} onClick={() => { setOther(!showOther); if (showOther) set({ soreOther: "" }); }}><Plus aria-hidden className="mr-1 inline size-6" />{formal("Something else")}</button></div>
              {showOther && <div className="mt-4"><label htmlFor="sore-other" className="mb-1 block font-bold">{formal("What is sore?")}</label><input id="sore-other" autoFocus={other} maxLength={80} autoComplete="off" value={prefs.soreOther} onChange={(e) => set({ soreOther: e.target.value })} placeholder={formal("For example: neck, wrist, ankle")} className="w-full rounded-lg border border-ink/25 bg-white px-4 py-3 text-lg" />
                <p role="status" className="mt-2 font-bold">{typed.doctor ? formal("Please ask a doctor before you exercise. Tick the box in the health check once they say yes.") : prefs.soreOther.trim() && (typed.known ? <>{formal("We will be gentle on:")} {typed.areas.map((a) => formal(SORE.find(([s]) => s === a)![1])).join(", ")}</> : formal("We don't know that one, so you get the gentlest workout: marching only."))}{typed.doctor && translated() && <span lang="en" className="mt-1 block text-base font-normal">Please ask a doctor before you exercise. Tick the box in the health check once they say yes.</span>}</p></div>}
              <p className="mt-3 text-base text-ink/75">{formal("We swap in gentler moves for those areas.")} {showOther && t("This answer stays in this browser.")}</p>
            </fieldset>
            <Fold icon={ListChecks} title={t("Want your own workout?")} now={plan.items.length ? plan.name : ""}><PlanBox plan={plan} onPlan={onPlan} quiet={prefs.quiet} level={prefs.level} sore={soreOf(prefs)} /></Fold>
            <Fold icon={Languages} title={t("Which language?")} now={lang}>
              <div className="flex flex-wrap gap-2"><button type="button" aria-pressed={prefs.auto} className={`${chip(prefs.auto)} leading-tight`} onClick={() => set(prefs.auto ? { auto: false } : { auto: true, lang: browserLang() })}><Sparkles aria-hidden className="mr-2 inline size-5" />{t("Auto")}<span className="block text-sm font-semibold">{t("Follow my voice")}</span></button>{LANGS.map(([l, n]) => <button type="button" key={l} lang={l === "hinglish" ? "hi-Latn" : l} aria-pressed={!prefs.auto && prefs.lang === l} className={`${chip(!prefs.auto && prefs.lang === l)} leading-tight`} onClick={() => set({ lang: l, auto: false })}>{n}{ENGLISH[l] && <span lang="en" className="block text-sm font-semibold">{ENGLISH[l]}</span>}</button>)}</div>
              <p className="mt-3 flex gap-2"><Languages aria-hidden className="mt-0.5 size-6 shrink-0" /><span>{prefs.auto ? t("The screen starts in your browser's language. Speak another one twice in a row and it changes to that.") : t("This sets the screen. You can speak any of these at any time: Aunty works out the language and answers in it.")}{borrowedVoice(prefs.lang) && <span className="mt-1 block font-bold">{t("Sarvam has no voice for this language yet, so the closest one reads it. It may sound a little off.")}</span>}</span></p>
            </Fold>
            <Fold icon={Mic} title={t("How will you argue?")} now={prefs.quiet ? t("Quietly, by tapping") : t("Out loud")}>
              <div className="flex flex-wrap gap-3">
                <button type="button" aria-pressed={!prefs.quiet} className={chip(!prefs.quiet)} onClick={() => set({ quiet: false })}><Mic aria-hidden className="mr-2 inline size-6" />{t("Out loud")}</button>
                <button type="button" aria-pressed={prefs.quiet} className={chip(prefs.quiet)} onClick={() => set({ quiet: true })}><Hand aria-hidden className="mr-2 inline size-6" />{t("Quietly, by tapping")}</button>
                <button type="button" aria-pressed={prefs.gentle} className={chip(prefs.gentle)} onClick={() => set({ gentle: !prefs.gentle })}><Heart aria-hidden className="mr-2 inline size-6" />{t("Gentle Aunty, only kind words")}</button>
                {!prefs.quiet && <button type="button" aria-pressed={prefs.handsfree} className={chip(prefs.handsfree)} onClick={() => set({ handsfree: !prefs.handsfree })}><EarIcon aria-hidden className="mr-2 inline size-6" />{t("Hear me during the whole ride")}</button>}
              </div>
              <p className="mt-3 text-base text-ink/75">{!prefs.quiet && prefs.handsfree ? t("While the mic light is on, whatever you say is sent to Sarvam through our server and is not stored by us. Turn this off to talk only when a character asks or you press Talk.") : t("Voice clips go to Sarvam through our server and are not stored by us. The mic listens only while its light is on.")}</p>
              <p className="khand mb-3 mt-6 text-xl font-bold">{t("Mic and speaker")}</p>
              <AudioBar micOn={!prefs.quiet} onMic={(on) => set({ quiet: !on })} />
              <p className="mt-3 text-base text-ink/75">{t("Tap to mute. Open the arrow to pick headphones or a normal speaker, and to test them.")}</p>
            </Fold>
            <Fold icon={Heart} title={t("Warm-up")} now={prefs.skipWarmup ? t("Skip it, start the ride") : t("Warm up first, 45 seconds")}>
              <div className="flex flex-wrap gap-3">
                <button type="button" aria-pressed={!prefs.skipWarmup} className={chip(!prefs.skipWarmup)} onClick={() => set({ skipWarmup: false })}><Heart aria-hidden className="mr-2 inline size-6" />{t("Warm up first, 45 seconds")}</button>
                <button type="button" aria-pressed={prefs.skipWarmup} className={chip(prefs.skipWarmup)} onClick={() => set({ skipWarmup: true })}><SkipForward aria-hidden className="mr-2 inline size-6" />{t("Skip it, start the ride")}</button>
              </div>
              <p className="mt-3 text-base text-ink/75">{t("Skip only if you are already warm. You can also skip it, or any exercise, during the ride.")}</p>
            </Fold>
            <Fold icon={Camera} title={t("Do you have a real train ticket?")} now={ticket ? `${ticket.from}${ticket.to ? ` → ${ticket.to}` : ""}` : ""}>
              <label className={`${chip(!!ticket)} inline-flex cursor-pointer items-center has-focus-visible:outline-4 has-focus-visible:outline-mauve`}><input type="file" accept="image/*" className="sr-only" disabled={scan === "busy"} onChange={(e) => { void scanTicket(e.target.files?.[0]); e.target.value = ""; }} /><Camera aria-hidden className="mr-2 size-6" />{scan === "busy" ? t("Reading your ticket") : ticket ? `${ticket.from}${ticket.to ? ` → ${ticket.to}` : ""}` : t("Add a photo of it")}</label>
              <p role="status" className="mt-3">{scan === "fail" ? t("I couldn't read a station on that. Try a clearer photo, or skip it.") : t("Optional. The ticket checker will remember where you really got on. The photo goes to Sarvam to be read and is not stored by us.")}</p>
            </Fold>
          </div>
          <div className="ticket min-w-0 rounded-3xl p-7 max-lg:order-1 max-md:p-5 lg:sticky lg:top-6">
            <fieldset>
              <legend className="khand text-2xl font-bold">{formal("Health check")}</legend>
              <p className="mt-3 leading-relaxed">{formal("First, fill in the official health form.")} <a className="font-bold text-teal underline underline-offset-4" href="https://eparmedx.com/" target="_blank" rel="noreferrer">PAR-Q+</a> {formal("Did it clear you to exercise?")}</p>
              {translated() && <p lang="en" className="mt-2 text-base">First, fill in the official health form. Did it clear you to exercise?</p>}
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" aria-pressed={prefs.cleared === "yes"} className={chip(prefs.cleared === "yes")} onClick={() => set({ cleared: "yes" })}>{formal("Yes, exercise is allowed")}</button>
                <button type="button" aria-pressed={prefs.cleared === "no"} className={chip(prefs.cleared === "no")} onClick={() => set({ cleared: "no", doctorOk: false })}>{formal("No, or not sure")}</button>
              </div>
              {doctor && <label className="mt-4 flex cursor-pointer gap-3 leading-snug"><input type="checkbox" className="mt-1 size-6 shrink-0 accent-teal" checked={prefs.doctorOk} onChange={(e) => set({ doctorOk: e.target.checked })} /><span>{formal("A doctor or qualified exercise professional has said this workout is safe for me.")}{translated() && <span lang="en" className="mt-1 block text-base">A doctor or qualified exercise professional has said this workout is safe for me.</span>}</span></label>}
              <p className="mt-4 text-base">{t("This answer stays in this browser.")}</p>
            </fieldset>
            {offline && <p role="status" className="mt-4 rounded-xl bg-signal/30 p-4 text-base font-semibold">{prefs.gentle ? t("Aunty's AI is offline. Your reps still count.") : t("Aunty's AI is offline right now. Your reps still count, and each argument plays a recorded example instead.")}</p>}
            <button type="submit" disabled={locked} className="btn btn-go mt-6 w-full !min-h-16 !text-3xl max-md:!text-2xl">{t("Board the train")}</button>
            {locked && <p className="mt-3 text-base text-ink/75">{t("Answer the health check to board.")}</p>}
            {error && <p role="alert" className="mt-4 rounded-lg bg-stop p-4 font-bold text-white">{error}</p>}
          </div>
        </form>
        <Today p={progress} />
        {(progress.rides > 0 || progress.log.length > 0) && <Records p={progress} />}
      </div>
    </main>
  );
}

/** One extra choice, folded away with its current answer in sight, so nobody has to scroll past what they do not need. */
function Fold({ icon: Icon, title, now, children }: { icon: LucideIcon; title: string; now: string; children: ReactNode }) {
  return (
    <details className="card fold max-lg:order-2">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-4 max-md:gap-3"><span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-signal/25 max-md:size-9"><Icon className="size-5" /></span><span className="min-w-0 flex-1"><span className="khand block text-2xl font-bold max-md:text-lg">{title}</span>{now && <span className="block truncate text-base text-ink/70 max-md:text-sm">{now}</span>}</span><ChevronDown aria-hidden className="turn size-5 shrink-0 transition-transform" /></summary>
      <div className="pt-5">{children}</div>
    </details>
  );
}
