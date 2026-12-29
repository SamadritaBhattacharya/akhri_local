"use client";
import { Check, Coffee, FastForward, Flame, Gift, GlassWater, Hand, Languages, type LucideIcon, Mic, Pause, SkipForward, TicketCheck, TriangleAlert, WifiOff } from "lucide-react";
import { useState, type ReactNode } from "react";
import { HOLDS, MOVES, POSES, RIDE, type Level, type MoveId, STATIONS, TIPS } from "@/core/config";
import type { Game, Item, Step, Use } from "@/core/engine";
import { LEGS, canSkip, ladoosOf, exerciseOf, pointsOf, progressOf, speedOf } from "@/core/engine";
import { TELL } from "@/core/fix";
import type { Fault } from "@/core/form";
import { CHAPTERS, beat } from "@/core/story";
import { ENGLISH, formal, t, translated, type Lang } from "@/core/i18n";
import { WHO_NAME, type Who } from "@/core/lines";
import { SampleKey } from "./Legend";

export type Talk = { who: Who; text: string } | null;
export type Story = { stage: "speaking" | "listening" | "thinking"; heard: string; trust: number | null; options: string[]; mic: boolean; title?: string; say?: string; missed?: boolean; recorded?: boolean; mark?: string } | null;
/** The hand that is up while a question is open, and how long it has been held, 0 to 1. */
export type Raise = { side: 0 | 1; fill: number } | null;
/** A plain copy of what the screen needs, taken ten times a second. */
export type Snap = { phase: Game["phase"]; left: number; leg: number; progress: number; speed: number; wallet: number; broke: number | null; combo: number; express: number; beat: string; task: { title: string; hint: string; done: number; target: number; kind: string; left: number; rush: boolean; fill: number; asked: string; set: string; cue: string }; next: { text: string; use: Use } | null; depth: number | null; deep: boolean; move: MoveId | null; fault: Fault | null; canSkip: boolean; idle: number; ladoos: number; level: Level; inFrame: boolean; points: number; rideMs: number; treat: "chai" | "water"; watered: boolean; inspect: { left: number; need: number } | null };
/** The joint angle that matters now, and what the last rep reached. */
export type Form = { name: string; now: number | null; good: number; deep: "low" | "high"; risk: string; live: Fault | null } | null;
/** A rep that did not count, and why. Stays until the next one is judged. */
export type Miss = { id: number; why: Fault; detail: string } | null;
/** The mic during the workout. */
export type Ear = { state: "off" | "on" | "hearing" | "thinking"; heard: string; lang?: string };

export function snap(g: Game): Snap {
  const k = g.task;
  const asked = (k.own && k.asked) || "", step = k.own || g.phase === "rest" ? g.steps[g.stepNo] : undefined;
  const set = !step ? "" : step.of > 1 ? t("Set {n} of {of}", { n: step.set, of: step.of }) : step.rounds > 1 ? t("Round {n} of {of}", { n: step.round, of: step.rounds }) : "";
  const task = k.kind === "reps" && k.needMs ? { title: MOVES[k.move].name, hint: MOVES[k.move].hint, done: Math.floor((k.heldMs ?? 0) / 1000), target: k.needMs / 1000, kind: "hold", left: 0, rush: false, fill: 0 }
    : k.kind === "reps" ? { title: MOVES[k.move].name, hint: MOVES[k.move].hint, done: k.done, target: k.target, kind: "reps", left: 0, rush: false, fill: 0 }
    : k.kind === "pose" ? { title: POSES[k.pose].name, hint: POSES[k.pose].hint, done: 0, target: 1, kind: "pose", left: Math.ceil(k.leftMs / 1000), rush: k.rush, fill: k.heldMs / k.needMs }
    : { title: k.own ? HOLDS[k.hold].name : "Hold the squat", hint: k.own ? HOLDS[k.hold].hint : "Stay low for bonus money. Stand up any time.", done: Math.floor(k.heldMs / 1000), target: k.needMs / 1000, kind: "hold", left: 0, rush: false, fill: k.heldMs / k.needMs };
  const total = { warmup: RIDE.warmupSeconds, countdown: RIDE.countdownSeconds, station: RIDE.stationSeconds, chai: RIDE[g.treat].seconds, rest: g.restMs / 1000, cooldown: RIDE.cooldownSeconds }[g.phase as "warmup"] ?? 0;
  return { phase: g.phase, left: Math.max(0, Math.ceil(total - g.phaseMs / 1000)), leg: g.leg, progress: Math.min(1, progressOf(g)), speed: speedOf(g), wallet: Math.floor(g.wallet), broke: g.brokeMs === null ? null : Math.ceil(g.brokeMs / 1000), combo: g.combo, express: Math.ceil(g.expressMs / 1000), beat: g.steps[g.stepNo] ? beat(g.steps[g.stepNo], g.stepNo, g.sore) : "", task: { ...task, asked, set, cue: step && g.plan?.coach ? TIPS[step.use] : "" }, next: g.phase === "rest" || g.phase === "countdown" ? { text: step && k.own ? stepText(step) : task.kind === "pose" ? t(task.title) : task.kind === "hold" ? `${t("{n} seconds", { n: task.target })} ${t(task.title)}` : `${task.target} ${t(task.title)}`, use: exerciseOf(k) } : null,
    depth: k.kind === "reps" && (g.phase === "ride" || g.phase === "warmup") ? Math.round(g.depth * 100) / 100 : null, deep: g.counter.hit, move: k.kind === "reps" ? k.move : null, fault: k.kind === "hold" && g.phase === "ride" && g.fault ? g.fault : null, canSkip: canSkip(g), idle: g.idleN, ladoos: ladoosOf(g), level: g.level,
    inFrame: g.inFrame, points: pointsOf(g), rideMs: g.stats.rideMs, treat: g.treat, watered: g.watered, inspect: g.inspect && { left: Math.ceil(g.inspect.leftMs / 1000), need: RIDE.inspect.need - g.inspect.got } };
}

function Route({ s }: { s: Snap }) {
  return (
    <div data-tour="route" className="glass w-[min(45rem,48vw)] px-14 pb-3 pt-4 max-md:w-full max-md:px-6 max-md:pb-2 max-md:pt-3">
      <div className="relative h-1.5 rounded-full bg-cream/20">
        <div className="absolute inset-y-0 left-0 w-full origin-left rounded-full bg-signal transition-transform duration-200 ease-linear" style={{ transform: `scaleX(${s.progress})` }} />
        {STATIONS.map((st, i) => <span key={st.name} className={`absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 max-md:size-2.5 ${i <= s.leg ? "border-signal bg-signal" : "border-[#8fb0b0] bg-ink"}`} style={{ left: `${(i / LEGS) * 100}%` }} />)}
        <svg aria-hidden viewBox="0 0 44 26" className="absolute top-1/2 h-6 w-10 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-200 ease-linear max-md:h-5 max-md:w-8" style={{ left: `${s.progress * 100}%` }}><rect x="1" y="1" width="42" height="24" rx="8" fill="#fbf4e6" /><path d="M7 7h7v8H7zM17 7h7v8h-7zM27 7h5q4 0 5 8H27z" fill="#10262b" /></svg>
      </div>
      <div className="relative mt-3 h-5 max-md:mt-2 max-md:h-4">{STATIONS.map((st, i) => <span key={st.name} className={`absolute -translate-x-1/2 whitespace-nowrap text-base font-semibold leading-none max-md:text-xs ${i ? "" : "max-md:-translate-x-3"} ${i === LEGS ? "max-md:-translate-x-[85%]" : ""} ${i === s.leg + 1 ? "text-signal" : "text-cream/75"} ${i === s.leg || i === s.leg + 1 ? "" : "max-md:hidden"}`} style={{ left: `${(i / LEGS) * 100}%` }}>{st.name}</span>)}</div>
    </div>
  );
}

/** What the next exercise is, in the player's own words. */
export const stepText = (s: Step) => `${s.use in HOLDS || (s.seconds && !(s.use in MOVES && s.reps)) ? t("{n} seconds", { n: s.seconds ?? 10 }) : s.use in POSES ? "" : s.reps} ${s.asked || t(({ ...MOVES, ...HOLDS, ...POSES } as Record<string, { name: string }>)[s.use].name)}`.trim();

/** What to do now, in as few words as possible: on the way in, and once the rep is deep enough. */
const CUE: Record<MoveId, [string, string]> = { squat: ["Go lower", "Now stand up"], march: ["Knee higher", "Foot down"], reach: ["Reach higher", "Bend your elbows"], lunge: ["Step wide and bend", "Back to the middle"], punch: ["Arm straight out", "Pull it in"], jump: ["Hop", "Land softly"] };
/** One line of coaching, always in the same place under the player. It fills as the rep gets deeper, and only a full pill counts. */
export function Cue({ s, form, miss }: { s: Snap; form: Form; miss: Miss }) {
  const riding = s.phase === "ride";
  if (form?.risk && riding) return <div role="alert" className="cue pop bg-stop text-white"><p className="khand">{formal(form.risk)}</p>{translated() && formal(form.risk) !== form.risk && <span lang="en" className="mt-1 block text-lg leading-tight max-md:text-sm">{form.risk}</span>}</div>;
  const no = miss && (riding || s.phase === "warmup") ? miss.why : s.fault, live = form?.live;
  if (no) return <div key={miss?.id ?? "hold"} role="status" className="cue pop bg-coral text-ink"><p className="khand"><span className="opacity-75">{miss ? t("Not counted") : t("The clock is waiting:")}</span> {t(no === "shape" && s.task.kind === "hold" ? "Get into the pose" : TELL[no].fix)}</p>{!(no === "shape" && s.task.kind === "hold") && <p className="mt-1 text-xl font-bold leading-tight tabular-nums max-md:text-xs">{miss?.detail || t(TELL[no].wrong)}</p>}</div>;
  // Seen while it happens, so there is still time to put this rep right.
  if (live && (riding || s.phase === "warmup")) return <div key={live} role="status" className="cue pop bg-signal text-ink"><p className="khand flex items-center justify-center gap-2"><TriangleAlert aria-hidden className="size-[1em] shrink-0" strokeWidth={2.8} />{t(TELL[live].fix)}</p><p className="mt-1 text-xl font-bold leading-tight max-md:text-xs">{t(TELL[live].wrong)}</p></div>;
  if (s.depth !== null && s.move) return <div className={`cue relative overflow-hidden ${s.deep ? "bg-[#7df0c0]" : "bg-ink/85"}`}>
    <span aria-hidden className="absolute inset-0 origin-left bg-signal transition-transform duration-75 ease-linear" style={{ transform: `scaleX(${s.deep ? 0 : s.depth})` }} />
    <p className={`khand relative flex items-center justify-center gap-2 ${s.deep ? "text-ink" : "text-cream"}`}>{s.deep && <Check aria-hidden className="size-[1em]" strokeWidth={3.5} />}{t(CUE[s.move][s.deep ? 1 : 0])}</p>
    {!s.deep && <span aria-hidden className="cue-ink text-ink transition-[clip-path] duration-75 ease-linear" style={{ clipPath: `inset(0 ${100 - s.depth * 100}% 0 0)` }}><span className="khand">{t(CUE[s.move][0])}</span></span>}</div>;
  return <div className="cue bg-signal text-ink"><p className="khand">{t(s.task.hint)}</p></div>;
}

/** The big number, readable from across the room. */
export function Count({ s, form }: { s: Snap; form: Form }) {
  const pose = s.task.kind === "pose", n = pose ? s.task.left : s.task.done, part = pose ? s.task.fill : Math.min(1, s.task.done / Math.max(1, s.task.target));
  return (
    <div className="flex items-end gap-6 max-md:gap-3">
      <p key={n} className="khand count tick font-bold tabular-nums" aria-label={`${t(s.task.title)}: ${n}`}>{n}</p>
      <div className="w-[min(21rem,24vw)] pb-1 max-md:w-32 max-md:pb-0.5">
        {s.combo >= RIDE.comboForBoost && s.phase === "ride" && <p key={s.combo} className="khand pop mb-2 flex w-fit items-center gap-1.5 rounded-full bg-signal px-3 py-1 text-xl font-bold text-ink [text-shadow:none] max-md:mb-1 max-md:px-2 max-md:text-sm"><Flame aria-hidden className="size-[1em]" fill="currentColor" />{t("combo {n}", { n: s.combo })}</p>}
        <p className="khand text-2xl font-bold text-cream/80 max-md:text-sm">{pose ? t("seconds to fit in") : t(s.task.kind === "hold" ? "of {n} seconds" : "of {n}", { n: s.task.target })}{s.task.set && ` · ${s.task.set}`}</p>
        <h2 className="khand task text-5xl font-bold max-md:text-xl">{t(s.task.title)}</h2>
        {s.task.asked && !s.inspect && <p className="mt-0.5 text-base font-semibold text-signal max-md:hidden">{t("Your list: {name}", { name: s.task.asked })}</p>}
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-cream/25 max-md:mt-1.5 max-md:h-1.5"><div className="h-full w-full origin-left rounded-full bg-signal transition-transform duration-300 ease-out" style={{ transform: `scaleX(${part})` }} /></div>
        {form?.name ? <p className="mt-2 text-base font-semibold tabular-nums text-cream/85 max-md:hidden">{t(form.name)} <b className="text-signal">{form.now === null ? "–" : `${form.now}°`}</b> <span className="whitespace-nowrap">{t(form.deep === "low" ? "Full rep: {n}° or less" : "Full rep: {n}° or more", { n: form.good })}</span></p>
          : s.task.cue && <p className="mt-2 text-base font-semibold leading-tight max-md:hidden">{formal(s.task.cue)}</p>}
      </div>
    </div>
  );
}

/** Tap or talk. The bars move while somebody is speaking. */
const Wave = ({ on }: { on: boolean }) => <span aria-hidden className={`wave ${on ? "on" : ""}`}>{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ height: `${30 + ((i * 47) % 70)}%`, animationDelay: `${-((i * 0.137) % 0.9)}s` }} />)}</span>;
function Dock({ icon: Icon, label, small, onClick, disabled, go }: { icon: LucideIcon; label: string; small: string; onClick: () => void; disabled?: boolean; go?: boolean }) {
  return <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className={`dock ${go ? "text-signal" : "text-cream"}`}><Icon aria-hidden className="size-6 max-md:size-5" strokeWidth={2.2} /><span className="khand text-base font-bold leading-none max-md:text-xs">{small}</span></button>;
}

/** What to do in a break, beside the player, never on top of them. */
function Break({ s }: { s: Snap }) {
  const box = "glass pop p-5 max-md:p-3", big = "khand text-5xl font-bold text-signal max-md:text-2xl", text = "mt-2 text-lg font-medium leading-snug max-md:mt-1 max-md:text-[13px]";
  if (s.phase === "station") { const c = CHAPTERS[s.leg]; return <div className={box}><p className="khand text-3xl font-bold max-md:text-xl"><span className="text-signal">{STATIONS[s.leg].hi}</span> {STATIONS[s.leg].name}</p>{c && <><p className="khand mt-3 text-2xl font-bold max-md:mt-1 max-md:text-lg">{t(c.title)}</p><p className={text}>{t(c.text)}</p></>}<p className="mt-3 border-t border-cream/15 pt-3 text-base leading-snug text-cream/80 max-md:mt-2 max-md:pt-2 max-md:text-xs">{t("Breathe. Leaving in {n} seconds. To shop from there, hold up your left hand for chai, right hand for express, or both hands to talk.", { n: s.left })}</p></div>; }
  if (s.phase === "chai") return <div className={box}><p className={big}>{s.treat === "water" ? t("Water break, {n} seconds", { n: s.left }) : t("Tea break, {n} seconds", { n: s.left })}</p><p className={text}>{t("The fare has stopped. Relax your arms and legs.")}</p></div>;
  if (s.phase === "cooldown") return <div className={box}><p className={big}>बोरिवली Borivali</p><p className={text}>{t("You made it. Walk slowly and stretch, {n} seconds", { n: s.left })}</p></div>;
  if (s.phase === "warmup") return <div className={box}><p className="khand text-3xl font-bold text-signal max-md:text-xl">{t("Warm up, {n} seconds", { n: s.left })}</p><p className={`${text} max-md:hidden`}>{t("Far away? Hold both hands up to skip.")}</p></div>;
  if (s.phase === "rest" && s.next) return <div className={box} role="status"><p className="text-lg font-semibold text-cream/80 max-md:text-sm">{t("Next exercise in {n}", { n: s.left })}{s.task.set && ` · ${s.task.set}`}</p><p className={big}>{s.next.text}</p>{s.beat && <p className={`${text} max-md:hidden`}>{s.beat}</p>}<p className={text}>{t(s.task.hint)}. {formal(TIPS[s.next.use])}</p></div>;
  return null;
}

export function Hud({ offline, s, form, miss, onSkipTask, pays, onBuy, onTalk, onPause, onSkip, sample, talking, ear, sound }: { offline: boolean; sound: ReactNode; miss: Miss; onSkipTask: () => void; s: Snap; form: Form; pays: { id: number; text: string; good: boolean }[]; onBuy: (i: Item) => void; onTalk: () => void; onPause: () => void; onSkip: () => void; sample: boolean; talking: boolean; ear: Ear }) {
  const riding = s.phase === "ride", shop = riding || s.phase === "station", story = s.phase === "argue" || s.phase === "question", showTask = riding || s.phase === "warmup" || s.phase === "argue";
  const canTalk = shop || s.phase === "rest", next = s.phase === "cooldown" || s.phase === "station" || s.phase === "chai" || s.phase === "rest", chip = "glass khand flex w-fit items-center gap-2 px-4 py-2 text-xl font-bold max-md:px-3 max-md:py-1.5 max-md:text-sm";
  return (
    <div className="hud pointer-events-none absolute inset-0 z-20 text-cream">
      {s.broke !== null && <div aria-hidden className="broke absolute inset-0" />}
      <div className="absolute inset-x-5 top-5 flex items-start justify-between gap-3 max-md:inset-x-3 max-md:top-3 max-md:flex-wrap max-md:gap-2">
        <div data-tour="fare" className={`relative flex items-center gap-4 px-5 py-3 max-md:gap-3 max-md:px-3 max-md:py-2 ${s.broke !== null ? "rounded-2xl bg-stop text-white" : "glass"}`} role="status" aria-label={`Wallet ${s.wallet} rupees, ${s.points} points`}>
          <p key={pays.at(-1)?.id ?? 0} className={`khand text-5xl font-bold tabular-nums max-md:text-3xl ${pays.at(-1)?.good ? "bump" : ""} ${s.broke !== null ? "" : "text-signal"}`}>₹{s.wallet}</p>
          <div className="border-l border-current/20 pl-4 text-base font-semibold leading-snug max-md:pl-3 max-md:text-xs"><p>{s.broke !== null ? t("Pay up in {n} seconds", { n: s.broke }) : t("for your fare")}</p><p className="flex items-center gap-1.5 opacity-80"><Gift aria-hidden className="size-4 max-md:size-3.5" strokeWidth={2} />{t("{n} ladoos safe", { n: s.ladoos })}</p></div>
          {pays.slice(-1).map((p) => <span aria-hidden key={p.id} className={`khand paid absolute left-5 top-full mt-2 whitespace-nowrap text-4xl font-bold max-md:left-full max-md:top-3 max-md:ml-2 max-md:mt-0 max-md:text-xl ${p.good ? "text-signal" : "text-[#ffb3a5]"}`}>{p.text}</span>)}
        </div>
        <div className="flex flex-col items-center gap-2 md:absolute md:left-1/2 md:-translate-x-1/2 max-md:order-last max-md:w-full">
          <Route s={s} />
          <div className="flex flex-wrap items-center justify-center gap-2 max-md:gap-1.5">{sample && <p className="rounded-full bg-mauve px-3.5 py-1 text-sm font-semibold text-white max-md:px-2.5 max-md:text-[11px]">{t("Sample ride, no real workout")}</p>}{sample && !talking && s.phase !== "cooldown" && <SampleKey wrong={!!miss} />}
            {offline && !story && s.phase !== "cooldown" && <p role="status" className="flex w-fit items-center gap-2 rounded-full bg-ink/85 px-3.5 py-1 text-sm font-semibold max-md:px-2.5 max-md:text-[11px]"><WifiOff aria-hidden className="size-4 shrink-0 text-signal max-md:size-3" /><span>{t("Aunty's AI is offline. Your reps still count.")} {!sample && formal("If something hurts, press Pause.")}</span></p>}</div>
          {showTask && s.task.rush && <p className={`${chip} pop !bg-coral text-ink`}>{t("Dhakka! Hold for ₹{n}", { n: RIDE.rush.pay })}</p>}
          {s.inspect && riding && <p role="status" className={`${chip} pop !bg-paper text-stop`}><TicketCheck aria-hidden className="size-6 shrink-0" />{t("The ticket checker is watching: {n} clean reps, {s} seconds", { n: s.inspect.need, s: s.inspect.left })}</p>}
          {riding && s.idle >= RIDE.nudge.helpAfter && s.canSkip && <div className={`${chip} pop flex-wrap justify-center`}><span>{t("Tired? That's fine.")}</span><button className="btn btn-go pointer-events-auto" onClick={onSkipTask}>{t("Skip this exercise")}</button>{s.task.kind !== "pose" && s.move !== "reach" && <span className="w-full text-center text-base max-md:text-xs">{t("Far away? Hold both hands up to skip.")}</span>}</div>}
        </div>
        <div className="flex flex-col items-end gap-2"><div className="pointer-events-auto flex gap-2">{sound}<button data-tour="pause" className="btn btn-paper" aria-label={t("Pause")} onClick={onPause}><Pause aria-hidden className="size-5" fill="currentColor" strokeWidth={0} /><span className="max-md:hidden">{t("Pause")}</span></button></div></div>
      </div>

      {s.phase === "countdown" && <div className="absolute inset-x-0 bottom-5 flex justify-center max-md:bottom-4"><div className="glass flex items-center gap-6 px-8 py-3 max-md:gap-4 max-md:px-5 max-md:py-2"><p key={s.left} className="khand pop w-[.6em] text-center text-8xl font-bold tabular-nums text-signal max-md:text-6xl">{s.left}</p><p className="khand text-3xl font-bold max-md:text-lg"><span className="block text-xl text-cream/75 max-md:text-sm">{t("Get ready:")}</span>{s.next?.text}</p></div></div>}

      {!talking && <>
        <div className="absolute right-5 top-28 w-[min(23rem,26vw)] max-md:inset-x-3 max-md:bottom-[4.9rem] max-md:top-auto max-md:w-auto"><div data-tour="next"><Break s={s} /></div></div>
        {showTask && <div className="absolute bottom-6 left-6 max-md:bottom-[4.9rem] max-md:left-3" data-tour="count"><Count s={s} form={form} /></div>}
        {showTask && !(s.phase === "warmup" && s.depth === null) && <div className="absolute inset-x-0 bottom-5 flex justify-center max-md:bottom-[5rem] max-md:left-auto max-md:right-3 max-md:w-[42vw] max-md:justify-end"><div data-tour="cue"><Cue s={s} form={form} miss={miss} /></div></div>}
        <div data-tour="shop" className="pointer-events-auto absolute bottom-5 right-5 flex flex-col items-end gap-3 max-md:inset-x-3 max-md:bottom-3 max-md:flex-row max-md:justify-end max-md:gap-2">
          {(riding || s.phase === "chai" || s.phase === "rest") && <p className="khand text-3xl font-bold tabular-nums drop-shadow-lg max-md:mr-auto max-md:self-center max-md:text-lg" aria-label={`Train speed ${Math.round(s.speed * 40)} kilometres an hour`}>{Math.round(s.speed * 40)} <span className="text-lg text-cream/75 max-md:text-xs">km/h</span></p>}
          {(next || s.phase === "warmup") && <button className="btn btn-go" onClick={onSkip}><SkipForward aria-hidden className="size-5" fill="currentColor" />{s.phase === "cooldown" ? t("Finish") : s.phase === "warmup" ? t("Skip warm-up") : t("Go now")}</button>}
          {(shop || (s.canSkip && s.phase !== "warmup")) && <div className="glass flex overflow-hidden !rounded-2xl p-1">
            {shop && <>{!s.watered && <Dock icon={GlassWater} label={t("Free water")} small={t("Free water")} onClick={() => onBuy("water")} />}<Dock icon={Coffee} label={`${t("Chai")} ₹${RIDE.chai.price}`} small={`₹${RIDE.chai.price}`} disabled={s.wallet < RIDE.chai.price} onClick={() => onBuy("chai")} /><Dock go icon={FastForward} label={`${t("Express")} ₹${RIDE.express.price}`} small={s.express > 0 ? `${s.express} s` : `₹${RIDE.express.price}`} disabled={s.wallet < RIDE.express.price || s.express > 0} onClick={() => onBuy("express")} /></>}
            {s.canSkip && s.phase !== "warmup" && <Dock icon={SkipForward} label={t("Skip exercise")} small={t("Skip")} onClick={onSkipTask} />}
          </div>}
          {(canTalk || ear.state !== "off") && <button type="button" aria-label={t("Talk")} disabled={!canTalk} onClick={onTalk} className="glass flex max-w-sm items-center gap-4 py-2.5 pl-2.5 pr-5 text-left transition-colors hover:bg-deep max-md:max-w-[38vw] max-md:gap-2 max-md:p-1.5">
            <span aria-hidden className={`grid size-14 shrink-0 place-items-center rounded-full ring-4 ring-coral/25 max-md:size-9 max-md:ring-2 ${ear.state === "off" ? "bg-coral" : "bg-stop"} ${ear.state === "hearing" ? "hearing" : ""}`}><Mic className="size-6 max-md:size-4" color="#fff" strokeWidth={2.2} /></span>
            <span role="status" className={`min-w-0 ${ear.heard || ear.state === "hearing" ? "max-md:pr-2" : "max-md:sr-only"}`}><span className="khand block text-2xl font-bold max-md:text-sm">{ear.heard ? `“${ear.heard}”` : ear.state === "hearing" ? t("Listening to you") : ear.state === "thinking" ? t("Aunty heard you") : ear.state === "on" ? t("Mic is on. Just talk to Aunty.") : t("Talk")}</span>
              {ear.heard && ear.lang && ENGLISH[ear.lang as Lang] ? <span className="mt-1 flex items-center gap-1 text-sm text-signal"><Languages aria-hidden className="size-4" />{ENGLISH[ear.lang as Lang]}</span> : <Wave on={ear.state === "hearing"} />}</span>
          </button>}
        </div>
      </>}
      {!s.inFrame && !sample && <div className="absolute inset-0 grid place-items-center bg-ink/60 text-center"><p className="khand max-w-xl px-6 text-5xl font-bold max-md:text-2xl">{t("Step back so the camera can see you")}<span className="mt-3 block text-2xl font-semibold max-md:text-base">{t("The game will wait until we can see you")}</span></p></div>}
    </div>
  );
}

/** Fast-train streaks at the edges of the screen, away from the player. */
export function Express() {
  return <div aria-hidden className="express pointer-events-none absolute inset-0 z-10 overflow-hidden">{Array.from({ length: 16 }, (_, i) => <i key={i} style={{ top: `${(i * 37) % 100}%`, [i % 2 ? "left" : "right"]: `${(i * 13) % 16}%`, animationDelay: `${-(i * 0.173) % 0.6}s`, width: `${90 + (i * 53) % 160}px` }} />)}</div>;
}
export type Mark = { id: number; big: string; small: string; good: boolean } | null;
/** The verdict, hit onto the screen like a rubber stamp, so everyone sees that words changed the workout. */
export function Stamp({ mark }: { mark: Mark }) {
  if (!mark) return null;
  return <div role="status" className="pointer-events-none absolute inset-x-0 top-[17%] z-40 grid place-items-center px-4"><div key={mark.id} className={`stamp max-w-[92vw] rounded-2xl border-4 bg-paper px-8 py-4 text-center max-md:px-5 max-md:py-2.5 ${mark.good ? "border-teal text-deep" : "border-stop text-stop"}`}><p className="khand text-6xl font-bold max-md:text-3xl">{mark.big}</p><p className="khand mt-1 text-2xl font-bold max-md:text-base">{mark.small}</p></div></div>;
}

/** The tail points at whoever is talking: Aunty stands on the left, everybody else on the right. */
/** `low`: on a phone the sample ride has its colour key where the bubble normally is. */
export function Bubble({ talk, low = false }: { talk: Talk; low?: boolean }) {
  if (!talk) return null;
  const left = talk.who === "aunty";
  return (
    <div aria-live="polite" className={`pointer-events-none absolute z-20 max-md:inset-x-3 ${low ? "max-md:top-[12.2rem]" : "max-md:top-[8.6rem]"} md:top-[27%] md:w-[min(23rem,25vw)] ${left ? "md:left-5" : "md:right-5"}`}>
      <div key={talk.text} className={`say pop max-md:w-fit max-md:max-w-[72%] ${left ? "say-r" : "say-l max-md:ml-auto"}`}><p className="khand text-xl font-bold text-mauve max-md:text-sm">{t(WHO_NAME[talk.who])}</p><p className="mt-1 text-[clamp(1.25rem,1.9vw,1.9rem)] font-bold leading-tight max-md:text-[15px]">{talk.text}</p></div>
    </div>
  );
}

/** Talking happens from two metres away, so the cards stand on both sides of the player: the left one is picked with the left hand, the right one with the right hand. */
export function ArguePanel({ story, talk, raise, squat, who, level, onPick, onDone }: { story: NonNullable<Story>; talk: Talk; raise: Raise; squat: { done: number; target: number } | null; who: Who; level: number; onPick: (t: string) => void; onDone: () => void }) {
  // What they asked stays on the screen while the player answers.
  const [asked, setAsked] = useState<Talk>(null);
  if (story.stage === "speaking" && talk && talk.who !== "player" && talk.text !== asked?.text) setAsked(talk);
  const { stage, options } = story, open = stage === "listening", mic = open && story.mic, line = talk ?? (open || stage === "thinking" ? asked : null);
  const two = options.slice(0, 2), more = options.slice(2), left = !line || line.who === "aunty" || line.who === "player";
  const reply = (i: 0 | 1) => { const o = two.length < 2 ? (i ? two[0] : undefined) : two[i], up = raise && (raise.side === i || two.length < 2); if (!open || !o || (mic && story.say)) return null;
    return <button type="button" key={o} aria-label={o} onClick={() => onPick(o)} className={`reply pop ${i ? "col-start-2 md:col-start-3" : "col-start-1"}`}>
      <span aria-hidden className="absolute inset-0 origin-left bg-[#7df0c0] transition-transform duration-100 ease-linear" style={{ transform: `scaleX(${up ? raise.fill : 0})` }} />
      <span className="relative flex items-center gap-2 text-base font-bold text-mauve max-md:text-xs"><Hand aria-hidden className={`size-[1.3em] ${i ? "" : "-scale-x-100"}`} strokeWidth={2.4} />{two.length < 2 ? t("Raise any hand") : i ? t("Raise your right hand") : t("Raise your left hand")}</span>
      <span className="relative mt-1 block text-[clamp(1.2rem,1.75vw,1.75rem)] font-bold leading-tight max-md:text-sm">{o}</span>
    </button>; };
  return (
    <div className="hud pointer-events-none absolute inset-x-5 bottom-5 z-30 grid grid-cols-[minmax(0,min(27rem,29vw))_1fr_minmax(0,min(27rem,29vw))] items-end gap-4 text-cream max-md:inset-x-3 max-md:bottom-3 max-md:grid-cols-2 max-md:gap-2">
      <div className="col-start-1 flex flex-col gap-3 max-md:col-span-2 max-md:gap-2">
        {story.recorded && <p className="glass px-4 py-2 text-sm font-semibold leading-snug max-md:text-[11px]">{t("Aunty's AI is offline, so this is not live. These are Sarvam's real replies from our typed test on 26 December.")} {formal("If something hurts, press Pause.")}</p>}
        {open && story.say ? <div className="say pop"><p className="khand text-lg font-bold text-mauve max-md:text-sm">{t("Say it loud")}</p><p className="khand mt-1 text-[clamp(2rem,4.2vw,4.2rem)] font-bold leading-none">“{story.say}”</p></div>
          : line ? <div key={line.text} aria-live="polite" className={`say ${open ? "" : "pop"} ${left ? "say-r" : ""}`}><p className="khand text-lg font-bold text-mauve max-md:text-sm">{line.who === "player" ? t("Test player") : t(WHO_NAME[line.who])}</p><p className={`mt-1 font-bold leading-tight ${open ? "text-[clamp(1.15rem,1.6vw,1.6rem)] max-md:text-sm" : "text-[clamp(1.35rem,2.1vw,2.2rem)] max-md:text-base"}`}>{line.text}</p></div>
          : stage === "thinking" && <div className="say say-r"><p className="text-[clamp(1.2rem,1.7vw,1.7rem)] font-bold leading-tight max-md:text-sm">{t("{name} is thinking. Stand up and breathe.", { name: t(WHO_NAME[who]) })}</p></div>}
      </div>
      <div className="pointer-events-auto md:col-start-3 md:row-start-1 max-md:col-span-2">
        <div className="glass p-4 max-md:p-2.5">
          <div className="flex items-center gap-4 max-md:gap-2.5">
            <span aria-hidden className={`grid size-16 shrink-0 place-items-center rounded-full max-md:size-10 ${mic ? "hearing bg-stop" : open ? "bg-signal text-ink" : "bg-coral/80"}`}>{open && !mic ? <Hand className="size-7 max-md:size-5" strokeWidth={2.2} /> : <Mic className="size-7 max-md:size-5" strokeWidth={2.2} />}</span>
            <div className="min-w-0 flex-1"><p role="status" className="khand text-4xl font-bold max-md:text-xl">{mic ? t("Speak now") : open ? t("Raise a hand") : story.recorded ? t("Recorded example") : stage === "thinking" ? t("Stand up and breathe") : t("Listen")}</p>
              {mic ? <div aria-hidden className="mt-2 flex h-6 items-center gap-1 max-md:mt-1 max-md:h-4">{Array.from({ length: 22 }, (_, i) => <i key={i} className="flex-1 rounded-full bg-signal transition-[height] duration-75" style={{ height: `${Math.max(14, Math.min(100, level * 100 * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7)))))}%`, opacity: level * 22 > i ? 1 : 0.4 }} />)}</div>
                : story.title && !open && stage !== "thinking" && <p className="mt-1 text-base font-semibold leading-snug text-cream/85 max-md:text-xs">{story.title}</p>}</div>
            {mic && <button className="btn btn-paper" onClick={onDone}>{t("Done")}</button>}
            {story.recorded && <button className="btn btn-paper relative overflow-hidden" onClick={() => onPick("")}><span aria-hidden className="absolute inset-0 origin-left bg-teal" style={{ transform: `scaleX(${raise?.fill ?? 0})` }} /><Hand aria-hidden className="relative size-5" /><span className="relative">{t("Skip")}</span></button>}
          </div>
          {story.trust !== null && <div className="mt-3 max-md:mt-2"><p className="flex justify-between text-base font-semibold max-md:text-xs"><span>{t("Aunty Trust Meter")}</span><b className="tabular-nums text-signal">{Math.round(story.trust * 100)}%</b></p><div className="mt-1 h-2.5 overflow-hidden rounded-full bg-cream/20 max-md:h-1.5"><div className="h-full w-full origin-left rounded-full bg-gradient-to-r from-coral to-signal transition-transform duration-700 ease-out" style={{ transform: `scaleX(${story.trust})` }} /></div></div>}
          {squat && stage !== "thinking" && <p className="khand mt-3 flex justify-between border-t border-cream/15 pt-3 text-2xl font-bold tabular-nums max-md:mt-2 max-md:pt-2 max-md:text-base">{t("Hold the squat")} <span className={squat.done >= squat.target ? "text-[#7df0c0]" : "text-signal"}>{squat.done}/{squat.target}</span></p>}
          {story.mark && <p className="khand pop mt-2 text-2xl font-bold text-signal max-md:text-base">{t(story.mark)}</p>}
          {story.heard && !open && <p className="mt-3 text-lg font-semibold leading-snug max-md:mt-1.5 max-md:text-sm"><span className="text-cream/70">{t("You said:")}</span> “{story.heard}”</p>}
          {open && story.missed && <p role="alert" className="mt-3 text-lg font-bold leading-snug text-[#ffb3a5] max-md:text-sm">{mic ? t("I didn't catch that. Come closer and say it again.") : t("I can't hear you. Raise a hand to choose.")}</p>}
          {mic && <p className="mt-2 text-sm text-cream/75 max-md:text-[11px]">{t("Sent to Sarvam through our server, not stored by us.")}</p>}
          {open && !mic && <form className="mt-3 flex flex-wrap items-center gap-2 max-md:mt-2" onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get("reply"); if (typeof v === "string" && v.trim()) onPick(v.trim()); }}>
            {more.map((o) => <button type="button" key={o} className="min-h-11 rounded-xl border border-cream/25 px-3 text-left text-base font-semibold hover:bg-cream/15 max-md:text-xs" onClick={() => onPick(o)}>{o}</button>)}
            <label className="sr-only" htmlFor="reply">{t("Or type your own")}</label><input id="reply" name="reply" maxLength={200} autoComplete="off" placeholder={t("Or type your own")} className="min-h-11 min-w-0 flex-1 rounded-xl border border-cream/25 bg-white/10 px-3 text-base text-cream placeholder:text-cream/60" /><button className="btn btn-go">{t("Say it")}</button>
          </form>}
        </div>
      </div>
      {open && !(mic && story.say) && <div className="pointer-events-auto contents">{reply(0)}{reply(1)}</div>}
    </div>
  );
}
