"use client";
// Everything Story Mode writes on the screen: the film bars, the subtitles, the choice, the exercise and the ending.
import { Cat, Check, ChevronRight, Clock3, DoorOpen, FastForward, Hand, Home, Pause, RotateCcw, Share2, SkipForward } from "lucide-react";
import { useState, type ReactNode } from "react";
import { RIDE, TIPS } from "@/core/config";
import type { Use } from "@/core/engine";
import { formal, t } from "@/core/i18n";
import type { Beat } from "@/core/saga";
import { meaning, st } from "@/core/saga.hinglish";
import { SAGA, type EndingId, type Speaker } from "@/core/saga.lines";
import { Count, Cue, type Form, type Miss, type Raise, type Snap } from "./Hud";

export type Line = { who: Speaker; text: string } | null;
export type Offer = { label: string; why: string; job: string; use: Use };
/** A plain copy of the story for the screen, taken ten times a second. */
export type Tale = { chapter: number; beat: Beat; ladoos: number; road: number; line: Line; offers: [Offer, Offer] | null; next: { job: string; use: Use; hint: string; why: string; left: number } | null; helped: boolean; ending: EndingId | null; clock: string };

export const NAME: Record<Speaker, string> = { aunty: "Aunty", tc: "Ticket checker", conductor: "Conductor", chai: "Chai seller", voice: "The phone", you: "You", bunty: "Bunty", text: "" };
export const COLOUR: Record<Speaker, string> = { aunty: "#ff9ecf", tc: "#9fd2ff", conductor: "#ffc61a", chai: "#ffb27a", voice: "#7df0c0", you: "#fff", bunty: "#ffc61a", text: "#f6ead6" };
const STOPS = ["Churchgate", "Dadar", "Bandra", "Andheri", "Borivali"];
const ENDINGS: EndingId[] = ["secret", "home", "alone", "passenger"];
export const NOTE: Record<string, string> = { cat: "The cat will remember this", ran: "The cat will remember this", boxSafe: "The box can't slide any more", respect: "Aunty will remember this", truth: "The checker will remember this", hid: "The checker will remember this", woke: "Everyone is awake", alone: "They are still asleep", door: "The door stays open", crossed: "The door has closed" };

/** The box, seen from above: every sweet that is left, and a hole where one is gone. */
function Box({ n }: { n: number }) {
  return <div data-tour="box" className="glass flex items-center gap-4 px-4 py-2.5 max-md:gap-2.5 max-md:px-3 max-md:py-2" role="status" aria-label={t("{n} ladoos safe", { n })}>
    <div aria-hidden className="grid grid-cols-6 gap-1 max-md:gap-0.5">{Array.from({ length: RIDE.ladoos }, (_, i) => <i key={i} className={`ladoo ${i < n ? "" : "gone"}`} />)}</div>
    <p className="khand text-4xl font-bold leading-none tabular-nums text-signal max-md:text-2xl"><span key={n} className="pop inline-block">{n}</span><span className="block text-sm font-semibold text-cream/80 max-md:text-xs">{t("ladoos")}</span></p>
  </div>;
}
function Road({ s }: { s: Tale }) {
  return <div className="glass w-[min(34rem,40vw)] px-10 pb-2.5 pt-4 max-md:hidden" aria-hidden>
    <div className="relative h-1 rounded-full bg-cream/20"><div className="absolute inset-0 origin-left rounded-full bg-signal transition-transform duration-500" style={{ transform: `scaleX(${s.road})` }} />
      {STOPS.map((n, i) => <span key={n} className={`absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${i <= s.chapter ? "border-signal bg-signal" : "border-[#8fb0b0] bg-ink"}`} style={{ left: `${i * 25}%` }} />)}</div>
    <div className="relative mt-2.5 h-4">{STOPS.map((n, i) => <span key={n} className={`absolute -translate-x-1/2 text-sm font-semibold leading-none ${i === s.chapter ? "text-signal" : "text-cream/70"}`} style={{ left: `${i * 25}%` }}>{n}</span>)}</div>
  </div>;
}

export function StoryHud({ s, hud, form, miss, raise, note, sample, sound, onPick, onNext, onSkipScene, onSkipJob, onPause }: { s: Tale; hud: Snap; form: Form; miss: Miss; raise: Raise; note: { id: number; text: string } | null; sample: boolean; sound: ReactNode; onPick: (h: 0 | 1) => void; onNext: () => void; onSkipScene: () => void; onSkipJob: () => void; onPause: () => void }) {
  const c = SAGA.chapters[s.chapter], film = s.beat === "scene" || s.beat === "after" || s.beat === "hook" || s.beat === "ending", work = s.beat === "work", still = s.clock === "00:58";
  return (
    <div className={`hud tale absolute inset-0 z-20 text-cream ${film || s.beat === "title" ? "film" : ""}`}>
      <i aria-hidden className="bar top-0" /><i aria-hidden className="bar bottom-0" />
      {film && <button type="button" aria-label={t("Next line")} className="absolute inset-0 cursor-pointer" onClick={onNext} />}
      <div className="pointer-events-none absolute inset-x-5 top-4 z-10 flex items-start justify-between gap-3 max-md:inset-x-3 max-md:top-3">
        <div className="flex gap-2"><Box n={s.ladoos} /><p className="glass khand flex items-center gap-2 px-4 text-3xl font-bold tabular-nums max-md:px-3 max-md:text-lg" aria-label={`${t("Station clock")} ${s.clock}`}><Clock3 aria-hidden className="size-[.8em] text-signal" /><span key={s.clock} className={still ? "" : "pop text-[#7df0c0]"}>{s.clock}</span></p></div>
        <div className="flex flex-col items-center gap-2 md:absolute md:left-1/2 md:-translate-x-1/2"><Road s={s} />{sample && <p className="whitespace-nowrap rounded-full bg-mauve px-3.5 py-1 text-sm font-semibold text-white max-md:absolute max-md:top-[4.1rem] max-md:text-[11px]">{t("Sample story, no real workout")}</p>}</div>
        <div className="pointer-events-auto flex gap-2">{sound}<button data-tour="pause" className="btn btn-paper" aria-label={t("Pause")} onClick={onPause}><Pause aria-hidden className="size-5" fill="currentColor" strokeWidth={0} /><span className="max-md:hidden">{t("Pause")}</span></button></div>
      </div>

      {s.beat === "title" && <div key={s.chapter} className="tale-title pointer-events-none absolute left-[7vw] top-1/2 -translate-y-1/2"><p className="khand text-2xl font-bold text-signal max-md:text-lg">{t("Chapter {n}", { n: s.chapter + 1 })}</p><h1 className="khand font-bold">{st(c.title)}</h1><p className="khand mt-3 text-3xl font-semibold tabular-nums text-cream/90 max-md:text-xl">{st(c.place)}</p></div>}

      {film && s.line && <div className="pointer-events-none absolute inset-x-0 bottom-[max(3.4vh,1.2rem)] grid justify-items-center px-5"><p key={s.line.text} aria-live="polite" className={`sub ${s.line.who === "text" ? "aside" : ""}`}>{s.line.who !== "text" && <b className="khand" style={{ color: COLOUR[s.line.who] }}>{t(NAME[s.line.who])}</b>}<span>{st(s.line.text)}</span>{meaning(s.line.text) && <small lang="en">{meaning(s.line.text)}</small>}</p></div>}
      {film && s.beat !== "ending" && <button type="button" className="btn btn-paper absolute bottom-5 right-5 max-md:bottom-3 max-md:right-3" onClick={onSkipScene}><FastForward aria-hidden className="size-5" />{t("Skip scene")}</button>}

      {s.beat === "choice" && s.offers && <div className="absolute inset-x-5 bottom-5 grid grid-cols-[minmax(0,min(27rem,30vw))_1fr_minmax(0,min(27rem,30vw))] items-end gap-4 max-md:inset-x-3 max-md:bottom-3 max-md:grid-cols-2 max-md:gap-2">
        <p role="status" className="glass khand pop col-span-3 mx-auto w-fit max-w-full px-7 py-3 text-center text-4xl font-bold max-md:col-span-2 max-md:px-4 max-md:text-xl md:absolute md:inset-x-0 md:bottom-[52vh] md:top-auto md:hidden">{st(c.ask)}</p>
        {s.offers.map((o, i) => <button type="button" data-tour="choice" key={o.label} onClick={() => onPick(i as 0 | 1)} className={`reply pop !p-0 ${i ? "col-start-2 md:col-start-3" : "col-start-1"}`} style={{ animationDelay: `${i * 90}ms` }}>
          <span aria-hidden className="absolute inset-0 origin-left bg-[#7df0c0] transition-transform duration-100 ease-linear" style={{ transform: `scaleX(${raise?.side === i ? raise.fill : 0})` }} />
          <span className="relative flex h-full flex-col p-5 max-md:p-3"><span className="flex items-center gap-2 text-base font-bold text-mauve max-md:text-xs"><Hand aria-hidden className={`size-[1.3em] ${i ? "" : "-scale-x-100"}`} strokeWidth={2.4} />{i ? t("Raise your right hand") : t("Raise your left hand")}</span>
            <span className="khand mt-2 block text-[clamp(1.9rem,3vw,3.1rem)] font-bold leading-[.95] max-md:text-2xl">{st(o.label)}</span><span className="mt-1.5 block text-lg font-medium leading-snug max-md:text-[13px]">{st(o.why)}</span>
            <span className="khand mt-3 flex border-t border-ink/15 pt-2.5 text-2xl font-bold max-md:mt-auto max-md:text-base">{o.job}</span></span></button>)}
      </div>}
      {s.beat === "choice" && <h2 className="glass khand pop pointer-events-none absolute left-1/2 top-[8.2rem] w-max max-w-[92vw] -translate-x-1/2 px-7 py-3 text-center text-[clamp(1.7rem,3vw,3rem)] font-bold leading-none max-md:hidden">{st(c.ask)}</h2>}

      {s.beat === "ready" && s.next && <div data-tour="next" className="glass pop pointer-events-none absolute left-5 top-28 w-[min(24rem,28vw)] p-5 max-md:inset-x-3 max-md:bottom-[4.6rem] max-md:top-auto max-md:w-auto max-md:p-3" role="status">
        <p className="text-lg font-semibold text-cream/80 max-md:text-sm">{t("Starts in {n}", { n: s.next.left })}</p><p className="khand text-5xl font-bold leading-none text-signal max-md:text-3xl">{s.next.job}</p><p className="mt-2 text-xl font-semibold leading-snug max-md:text-sm">{st(s.next.why)}</p><p className="mt-2 border-t border-cream/15 pt-2 text-lg leading-snug max-md:text-[13px]">{t(s.next.hint)}. {formal(TIPS[s.next.use])}</p></div>}

      {work && <>
        <div className="pointer-events-none absolute bottom-6 left-6 max-md:bottom-[4.6rem] max-md:left-3" data-tour="count"><Count s={hud} form={form} /></div>
        <div className="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center max-md:bottom-[4.7rem] max-md:left-auto max-md:right-3 max-md:w-[42vw] max-md:justify-end"><div data-tour="cue"><Cue s={hud.task.hint.startsWith("Stay low for bonus") ? { ...hud, task: { ...hud.task, hint: "Stay low. Stand up any time." } } : hud} form={form} miss={miss} /></div></div>
        {s.line && <div aria-live="polite" className="pointer-events-none absolute left-5 top-[24%] w-[min(22rem,25vw)] max-md:inset-x-3 max-md:top-[7.4rem] max-md:w-auto"><div key={s.line.text} className="say say-r pop max-md:w-fit max-md:max-w-[72%]"><p className="khand text-lg font-bold text-mauve max-md:text-sm">{t(NAME[s.line.who])}</p><p className="mt-1 text-[clamp(1.2rem,1.75vw,1.75rem)] font-bold leading-tight max-md:text-[15px]">{st(s.line.text)}</p>{meaning(s.line.text) && <p lang="en" className="mt-1 text-base font-medium leading-snug opacity-75 max-md:text-xs">{meaning(s.line.text)}</p>}</div></div>}
        {s.helped && <div className="glass khand pop absolute left-1/2 top-32 flex -translate-x-1/2 items-center gap-4 whitespace-nowrap px-4 py-2 text-xl font-bold max-md:top-[12rem] max-md:text-sm">{t("Tired? That's fine.")}<span className="font-semibold text-cream/80 max-md:hidden">{t("Far away? Hold both hands up to skip.")}</span></div>}
      </>}
      {(work || s.beat === "ready") && <button type="button" data-skip-job className="btn btn-paper absolute bottom-5 right-5 max-md:bottom-3 max-md:right-3" onClick={onSkipJob}><SkipForward aria-hidden className="size-5" />{t("Skip exercise")}</button>}
      {note && <p key={note.id} role="status" className="note khand pointer-events-none absolute right-5 top-24 flex items-center gap-2 px-5 py-2.5 text-2xl font-bold max-md:right-3 max-md:top-[6.6rem] max-md:text-base"><Check aria-hidden className="size-[1em] text-[#7df0c0]" strokeWidth={3} />{t(note.text)}</p>}
      {!hud.inFrame && !sample && (work || s.beat === "ready" || s.beat === "choice") && <div className="pointer-events-none absolute inset-0 grid place-items-center bg-ink/60 text-center"><p className="khand max-w-xl px-6 text-5xl font-bold max-md:text-2xl">{t("Step back so the camera can see you")}<span className="mt-3 block text-2xl font-semibold max-md:text-base">{t("The game will wait until we can see you")}</span></p></div>}
    </div>
  );
}

/** The last page. The other endings stay locked, so there is a reason to ride again. */
export function EndingCard({ id, ladoos, reps, message, found, sample, onAgain, onHome }: { id: EndingId; ladoos: number; reps: number; message: string; found: EndingId[]; sample: boolean; onAgain: () => void; onHome: () => void }) {
  const e = SAGA.endings[id], [copied, setCopied] = useState(false);
  const share = async () => { const text = `${st(e.share)} ${location.origin}`; try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); setCopied(true); } } catch { /* they changed their mind */ } };
  return (
    <div className="hud tale-end absolute inset-0 z-30 overflow-y-auto text-cream"><div className="ml-auto flex min-h-full w-[min(40rem,100%)] flex-col justify-center gap-5 p-[clamp(1.2rem,4vw,3.5rem)] max-md:justify-end max-md:gap-4">
      {sample && <p className="w-fit rounded-full bg-mauve px-3.5 py-1 text-sm font-semibold text-white">{t("Sample story, no real workout")}</p>}
      <div><p className="khand flex items-center gap-2 text-2xl font-bold tabular-nums text-signal"><Clock3 aria-hidden className="size-5" />{e.clock}</p><h1 className="khand text-[clamp(2.8rem,6vw,5.4rem)] font-bold leading-[.9]">{st(e.title)}</h1></div>
      <p className="border-l-4 border-signal pl-4 text-xl font-medium leading-snug max-md:text-base">“{st(message)}”</p>
      <dl className="khand grid grid-cols-2 gap-3 text-lg font-semibold [&_dd]:text-5xl [&_dd]:font-bold [&_dd]:tabular-nums [&_dd]:text-signal [&_div]:rounded-2xl [&_div]:bg-white/8 [&_div]:px-4 [&_div]:py-3"><div><dd>{ladoos}<span className="text-2xl text-cream/70"> / {RIDE.ladoos}</span></dd><dt>{t("ladoos delivered")}</dt></div><div><dd>{reps}</dd><dt>{t("clean reps")}</dt></div></dl>
      <div><h2 className="khand text-xl font-bold">{t("Endings found: {n} of 4", { n: found.length })}</h2><ul className="mt-2 grid grid-cols-2 gap-2">{ENDINGS.map((k) => { const on = found.includes(k), I = { secret: Clock3, home: DoorOpen, alone: Cat, passenger: ChevronRight }[k]; return <li key={k} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-base font-semibold leading-tight ${on ? "border-signal/70 bg-signal/12" : "border-cream/15 text-cream/60"}`}><I aria-hidden className="size-4 shrink-0" />{on ? st(SAGA.endings[k].title) : t("Not found yet")}</li>; })}</ul></div>
      <div className="flex flex-wrap gap-2.5"><button autoFocus className="btn btn-go" onClick={onAgain}><RotateCcw aria-hidden className="size-5" />{t("Ride again")}</button><button className="btn btn-paper" onClick={() => void share()}>{copied ? <Check aria-hidden className="size-5" /> : <Share2 aria-hidden className="size-5" />}{copied ? t("Copied") : t("Share")}</button><button className="btn btn-paper" onClick={onHome}><Home aria-hidden className="size-5" />{t("Back to start")}</button></div>
    </div></div>
  );
}
