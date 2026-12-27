"use client";
import { Coffee, FastForward, Gift, GlassWater, Hand, Languages, Mic, Pause, SkipForward, WifiOff } from "lucide-react";
import { useState, type ReactNode } from "react";
import { HOLDS, MOVES, POSES, RIDE, type Level, type MoveId, STATIONS, TIPS } from "@/core/config";
import type { Game, Item, Step, Use } from "@/core/engine";
import { LEGS, canSkip, ladoosOf, exerciseOf, pointsOf, progressOf, speedOf } from "@/core/engine";
import { WHY } from "@/core/form";
import { CHAPTERS, beat } from "@/core/story";
import { ENGLISH, formal, t, translated, type Lang } from "@/core/i18n";
import { WHO_NAME, type Who } from "@/core/lines";
import { SplitFlap } from "@/components/SplitFlap";

export type Talk = { who: Who; text: string } | null;
export type Story = { stage: "speaking" | "listening" | "thinking"; heard: string; trust: number | null; options: string[]; mic: boolean; title?: string; say?: string; missed?: boolean; recorded?: boolean; mark?: string } | null;
/** The hand that is up while a question is open, and how long it has been held, 0 to 1. */
export type Raise = { side: 0 | 1; fill: number } | null;
/** A plain copy of what the screen needs, taken ten times a second. */
export type Snap = { phase: Game["phase"]; left: number; leg: number; progress: number; speed: number; wallet: number; broke: number | null; combo: number; express: number; beat: string; task: { title: string; hint: string; done: number; target: number; kind: string; left: number; rush: boolean; fill: number; asked: string; set: string; cue: string }; next: { text: string; use: Use } | null; depth: number | null; deep: boolean; move: MoveId | null; fault: string; canSkip: boolean; idle: number; ladoos: number; level: Level; inFrame: boolean; points: number; rideMs: number; treat: "chai" | "water"; watered: boolean; inspect: { left: number; need: number } | null };
/** The joint angle that matters now, and what the last rep reached. */
export type Form = { name: string; now: number | null; good: number; deep: "low" | "high"; risk: string } | null;
/** A rep that did not count, and why. Stays until the next one is judged. */
export type Miss = { id: number; why: string; detail: string } | null;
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
    depth: k.kind === "reps" && (g.phase === "ride" || g.phase === "warmup") ? Math.round(g.depth * 100) / 100 : null, deep: g.counter.hit, move: k.kind === "reps" ? k.move : null, fault: k.kind === "hold" && g.phase === "ride" && g.fault ? (g.fault === "shape" ? "Get into the pose" : g.fault === "sag" ? "Lift your hips" : WHY[g.fault] ?? "") : "", canSkip: canSkip(g), idle: g.idleN, ladoos: ladoosOf(g), level: g.level,
    inFrame: g.inFrame, points: pointsOf(g), rideMs: g.stats.rideMs, treat: g.treat, watered: g.watered, inspect: g.inspect && { left: Math.ceil(g.inspect.leftMs / 1000), need: RIDE.inspect.need - g.inspect.got } };
}

const MAX = RIDE.minSpeed + RIDE.maxPush + RIDE.express.speed;
function Speedo({ speed }: { speed: number }) {
  const f = Math.min(1, speed / MAX), n = 31;
  return (
    <div className="relative h-28 w-52 max-md:h-20 max-md:w-36" role="img" aria-label={`Train speed ${Math.round(speed * 40)} kilometres an hour`}>
      <svg viewBox="0 0 208 112" className="absolute inset-0 size-full" aria-hidden>
        {Array.from({ length: n }, (_, i) => { const q = i / (n - 1), a = Math.PI * (1 - q), c = Math.cos(a), s = Math.sin(a), on = q <= f, r = on ? 72 : 78; return <line key={i} x1={104 + c * r} y1={104 - s * r} x2={104 + c * 96} y2={104 - s * 96} stroke={on ? (q > 0.6 ? "#ee6c4d" : "#ffc61a") : "#fbf4e6"} strokeOpacity={on ? 1 : 0.4} strokeWidth={on ? 5 : 3} strokeLinecap="round" />; })}
      </svg>
      <p className="khand absolute inset-x-0 bottom-0 text-center text-5xl font-bold tabular-nums max-md:text-3xl">{Math.round(speed * 40)}<span className="ml-1 text-xl">km/h</span></p>
    </div>
  );
}

function Route({ s }: { s: Snap }) {
  return (
    <div className="board relative w-full max-w-3xl px-9 pb-3 pt-3 max-md:px-6">
      <div className="relative mx-3 h-3 rounded-full bg-black/20">
        <div className="absolute inset-y-0 left-0 w-full origin-left rounded-full bg-mauve transition-transform duration-200 ease-linear" style={{ transform: `scaleX(${s.progress})` }} />
        {STATIONS.map((st, i) => <span key={st.name} className={`absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-[#111] ${i <= s.leg ? "bg-mauve" : "bg-white"}`} style={{ left: `${(i / LEGS) * 100}%` }} />)}
        <svg aria-hidden viewBox="0 0 40 28" className="absolute -top-2.5 h-8 w-11 -translate-x-1/2 transition-[left] duration-200 ease-linear" style={{ left: `${s.progress * 100}%` }}><rect x="1" y="2" width="38" height="22" rx="7" fill="#111" /><rect x="6" y="7" width="7" height="7" rx="1.500" fill="#ffc61a" /><rect x="16" y="7" width="7" height="7" rx="1.500" fill="#ffc61a" /><path d="M27 7h6q3 0 3 7h-9z" fill="#ffc61a" /></svg>
      </div>
      <div className="relative mt-3 h-5">{STATIONS.map((st, i) => <span key={st.name} className={`khand absolute -translate-x-1/2 text-lg font-bold max-md:text-sm ${i === s.leg || i === s.leg + 1 ? "" : "max-md:hidden"}`} style={{ left: `calc(${(i / LEGS) * 100}% + ${12 - (i / LEGS) * 24}px)` }}>{st.name}</span>)}</div>
    </div>
  );
}

/** What the next exercise is, in the player's own words. */
export const stepText = (s: Step) => `${s.use in HOLDS || (s.seconds && !(s.use in MOVES && s.reps)) ? t("{n} seconds", { n: s.seconds ?? 10 }) : s.use in POSES ? "" : s.reps} ${s.asked || t(({ ...MOVES, ...HOLDS, ...POSES } as Record<string, { name: string }>)[s.use].name)}`.trim();

/** What to do now, in as few words as possible: on the way in, and once the rep is deep enough. */
const CUE: Record<MoveId, [string, string]> = { squat: ["Go lower", "Now stand up"], march: ["Knee higher", "Foot down"], reach: ["Reach higher", "Arms down"], lunge: ["Step wide and bend", "Back to the middle"], punch: ["Arm straight out", "Pull it in"], jump: ["Hop", "Land softly"] };
/** Fills as the rep gets deeper. Only a full bar counts, so nobody has to guess. */
function Gauge({ s }: { s: Snap }) {
  if (s.depth === null || !s.move) return null;
  return (
    <div className="mt-3 w-full [text-shadow:none]">
      <div className="h-8 overflow-hidden rounded-full border-4 border-cream bg-ink/85 max-md:h-5" role="img" aria-label={`${Math.round(s.depth * 100)}%`}><div className={`h-full w-full origin-left transition-transform duration-75 ease-linear ${s.deep ? "bg-[#7df0c0]" : "bg-signal"}`} style={{ transform: `scaleX(${s.deep ? 1 : s.depth})` }} /></div>
      <p className={`khand mt-1 w-fit rounded-lg px-3 text-3xl font-bold max-md:text-lg ${s.deep ? "bg-[#7df0c0] text-ink" : "bg-ink/85 text-signal"}`}>{t(CUE[s.move][s.deep ? 1 : 0])}</p>
    </div>
  );
}

function FormReading({ f }: { f: NonNullable<Form> }) {
  const full = f.now !== null && (f.deep === "low" ? f.now <= f.good : f.now >= f.good);
  return (
    <p className="khand mt-1 w-fit rounded-lg bg-ink/85 px-3 py-0.5 text-xl font-bold tabular-nums [text-shadow:none] max-md:text-sm">
      {t(f.name)} <span className={full ? "text-[#7df0c0]" : "text-signal"}>{f.now === null ? "–" : `${f.now}°`}</span><span className="ml-3 font-semibold">{t(f.deep === "low" ? "Full rep: {n}° or less" : "Full rep: {n}° or more", { n: f.good })}</span>
    </p>
  );
}

export function Hud({ offline, s, form, miss, onSkipTask, today, pays, onBuy, onTalk, onPause, onSkip, sample, talking, aunty, ear, sound }: { offline: boolean; aunty: boolean; sound: ReactNode; miss: Miss; onSkipTask: () => void; s: Snap; form: Form; today: string; pays: { id: number; text: string; good: boolean }[]; onBuy: (i: Item) => void; onTalk: () => void; onPause: () => void; onSkip: () => void; sample: boolean; talking: boolean; ear: Ear }) {
  const riding = s.phase === "ride", shop = riding || s.phase === "station", story = s.phase === "argue" || s.phase === "question";
  const no = form?.risk ? "" : miss && (riding || s.phase === "warmup") ? miss.why : s.fault; // why a rep or a second did not count, next to the bar the player is watching
  const showTask = riding || s.phase === "warmup" || s.phase === "argue";
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 text-cream md:p-5 [text-shadow:0_2px_10px_rgba(8,28,32,.85)]">
      <div className="flex items-start justify-between gap-3 max-md:flex-wrap">
        <div className={`rounded-xl px-4 py-2 [text-shadow:none] ${s.broke !== null ? "bg-stop text-white" : "bg-paper text-ink"}`} role="status" aria-label={`Wallet ${s.wallet} rupees, ${s.points} points`}>
          <p className="khand text-6xl font-bold tabular-nums max-md:text-4xl">₹{s.wallet}</p>
          <p className="khand text-lg font-bold max-md:text-base">{s.broke !== null ? t("Pay up in {n} seconds", { n: s.broke }) : t("for your fare")}</p>
          <p className="khand mt-1 border-t-2 border-current/25 pt-1 text-xl font-bold tabular-nums">{t("{n} points", { n: s.points })}</p>
          <p className="khand flex items-center gap-1 text-lg font-bold tabular-nums max-md:text-base"><Gift aria-hidden className="size-5" strokeWidth={2.4} />{t("{n} ladoos safe", { n: s.ladoos })}</p>
          <p className="khand text-lg font-bold tabular-nums max-md:hidden [@media(max-height:760px)]:hidden">{t("Today {time}", { time: today })}</p>
        </div>
        <div data-top className="flex min-w-0 flex-1 justify-center [text-shadow:none] max-md:order-last max-md:basis-full"><Route s={s} /></div>
        <div className="pointer-events-auto flex max-w-[24rem] flex-wrap justify-end gap-2 [text-shadow:none]">{sound}<button className="btn btn-paper max-md:!px-3" aria-label={t("Pause")} onClick={onPause}><Pause aria-hidden className="size-6" fill="currentColor" /><span className="max-md:hidden">{t("Pause")}</span></button>{sample && <p className="khand w-full text-right"><span className="inline-block rounded-md bg-mauve px-3 py-1 text-lg font-bold text-white max-md:text-sm">{t("Sample ride, no real workout")}</span></p>}</div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-start pt-3 text-center">
        <div data-top className="flex flex-col items-center empty:hidden">
        {offline && !story && s.phase !== "cooldown" && <p role="status" className="khand mb-2 flex w-fit items-center gap-3 rounded-lg bg-ink/90 px-4 py-2 text-left text-xl font-bold [text-shadow:none] max-md:text-sm"><WifiOff aria-hidden className="size-6 shrink-0 text-signal" strokeWidth={2.6} /><span>{t("Aunty's AI is offline. Your reps still count.")} {!sample && formal("If something hurts, press Pause.")}</span></p>}
        {showTask && s.task.rush && <p className="khand pop w-fit rounded-md bg-coral px-6 py-3 text-4xl font-bold text-ink [text-shadow:none] max-md:text-2xl">{t("Dhakka! Hold for ₹{n}", { n: RIDE.rush.pay })}</p>}
        {s.inspect && riding && <p role="status" className="khand pop w-fit rounded-md border-3 border-ink bg-paper px-6 py-3 text-4xl font-bold text-stop [text-shadow:none] max-md:text-2xl">{t("The ticket checker is watching: {n} clean reps, {s} seconds", { n: s.inspect.need, s: s.inspect.left })}</p>}
        {form?.risk && riding && <p role="alert" className="khand pop w-fit max-w-2xl rounded-xl border-4 border-white bg-stop px-7 py-3 text-5xl font-bold text-white [text-shadow:none] max-md:text-2xl">{formal(form.risk)}{translated() && formal(form.risk) !== form.risk && <span lang="en" className="block text-2xl max-md:text-base">{form.risk}</span>}</p>}
        {riding && s.idle >= RIDE.nudge.helpAfter && s.canSkip && <div className="mt-3 flex flex-wrap items-center justify-center gap-3 rounded-xl bg-ink/85 px-6 py-3 [text-shadow:none]"><p className="khand text-3xl font-bold max-md:text-lg">{t("Tired? That's fine.")}</p><button className="btn btn-paper pointer-events-auto" onClick={onSkipTask}><SkipForward aria-hidden className="size-6" strokeWidth={2.4} />{t("Skip this exercise")}</button>{s.task.kind !== "pose" && s.move !== "reach" && <p className="w-full text-xl font-bold max-md:text-base">{t("Far away? Hold both hands up to skip.")}</p>}</div>}
        </div>
        {s.phase === "countdown" && <div className="-mt-1"><p className="khand mx-auto w-fit rounded-xl bg-ink/85 px-6 py-2 text-4xl font-bold [text-shadow:none] max-md:text-2xl">{t("Get ready:")} {s.next?.text}</p>{s.beat && <p className="mx-auto mt-3 w-fit max-w-2xl rounded-xl bg-ink/85 px-6 py-2 text-2xl font-bold max-md:text-lg">{s.beat}</p>}<p key={s.left} className="khand pop mt-[22vh] text-[14rem] font-bold !leading-none text-signal">{s.left}</p></div>}
        {s.phase === "station" && !talking && <div className="mt-[4vh] max-w-2xl">
          <p className="board khand mx-auto w-fit px-10 py-4 text-5xl font-bold [text-shadow:none]">{STATIONS[s.leg].hi} {STATIONS[s.leg].name}</p>
          <Chapter leg={s.leg} />
          <p className="mt-4 text-xl font-bold max-md:text-base">{t("Breathe. Leaving in {n} seconds. To shop from there, hold up your left hand for chai, right hand for express, or both hands to talk.", { n: s.left })}</p>
        </div>}
        {s.phase === "chai" && <div className="rounded-xl bg-ink/80 px-7 py-3 [text-shadow:none]"><p className="khand text-4xl font-bold text-signal max-md:text-2xl">{s.treat === "water" ? t("Water break, {n} seconds", { n: s.left }) : t("Tea break, {n} seconds", { n: s.left })}</p><p className="mt-1 text-xl font-semibold max-md:hidden">{t("The fare has stopped. Relax your arms and legs.")}</p></div>}
        {s.phase === "rest" && s.next && <div className="rounded-xl bg-ink/85 px-7 py-4 [text-shadow:none]" role="status">
          <p className="khand text-3xl font-bold max-md:text-xl">{t("Next exercise in {n}", { n: s.left })}</p>
          <p className="khand mt-1 text-7xl font-bold text-signal max-md:text-4xl">{s.next.text}</p>
          {s.task.set && <p className="khand mt-1 text-2xl font-bold max-md:text-lg">{s.task.set}</p>}
          {s.beat && <p className="mx-auto mt-2 max-w-xl text-2xl font-bold max-md:text-lg">{s.beat}</p>}
          <p className="mx-auto mt-1 max-w-xl text-xl font-semibold max-md:text-base">{t(s.task.hint)}. {formal(TIPS[s.next.use])}</p>
        </div>}
        {s.phase === "cooldown" && <div><p className="board khand mx-auto w-fit px-10 py-4 text-5xl font-bold [text-shadow:none]">बोरिवली Borivali</p><p className="mt-3 text-2xl font-bold">{t("You made it. Walk slowly and stretch, {n} seconds", { n: s.left })}</p></div>}
        <div aria-hidden className="relative h-0 w-full">{pays.map((p) => <span key={p.id} className={`khand floatpay absolute left-1/2 top-24 ml-[clamp(70px,13vw,210px)] text-6xl font-bold ${p.good ? "text-signal" : "text-[#ffb3a5]"}`}>{p.text}</span>)}</div>
      </div>

      <div className={`flex items-end justify-between gap-3 ${talking ? "invisible" : ""}`}>
        <div className={`min-w-0 max-w-[23rem] max-md:max-w-[11.5rem]`}>
          {showTask && <div key={s.task.title + s.task.rush} className="pop mb-3 rounded-xl bg-ink/80 px-4 py-3 [text-shadow:none] max-md:px-3 max-md:py-2">
            {s.task.asked && !s.inspect && <p className="khand mb-1 w-fit rounded bg-signal px-2 py-1 text-lg font-bold text-ink [text-shadow:none]">{t("Your list: {name}", { name: s.task.asked })}{s.task.set && `  ·  ${s.task.set}`}</p>}
            <h2 className="khand task text-6xl font-bold max-md:text-3xl">{t(s.task.title)}</h2>
            {!no && !aunty && <p className="mt-1 text-2xl font-semibold leading-tight max-md:hidden">{t(s.task.hint)}{s.task.cue && <span className="block text-xl text-signal max-md:text-sm">{formal(s.task.cue)}</span>}</p>}
            <Gauge s={s} />
            {no ? <div key={miss?.id ?? "hold"} role="status" className="pop mt-2 rounded-lg bg-coral px-3 py-2 text-ink"><p className="khand text-xl font-bold max-md:text-sm">{miss ? t("Not counted") : t("The clock is waiting:")}</p><p className="khand text-4xl font-bold max-md:text-xl">{t(no)}</p>{miss?.detail && <p className="khand mt-1 text-xl font-bold tabular-nums max-md:text-sm">{miss.detail}</p>}</div>
              : form?.name && <FormReading f={form} />}
          </div>}
          {showTask && s.task.kind !== "pose" && <><SplitFlap value={s.task.done} label={s.task.title} className="text-[7.5rem] max-md:text-5xl md:[@media(max-height:800px)]:text-[5.5rem]" /><p className="khand mt-1 text-3xl font-bold max-md:text-xl">{t(s.task.kind === "hold" ? "of {n} seconds" : "of {n}", { n: s.task.target })}{s.combo >= RIDE.comboForBoost && riding ? `, ${t("combo {n}", { n: s.combo })}` : ""}</p></>}
          {riding && s.task.kind === "pose" && <><SplitFlap value={s.task.left} label="Seconds left" className="text-[8.5rem] max-md:text-6xl" /><p className="khand mt-1 text-3xl font-bold max-md:text-xl">{t("seconds to fit in")}</p></>}
        </div>
        <div className="flex flex-col items-end gap-3">
          {s.phase === "warmup" && <div className="flex flex-col items-end gap-2 [text-shadow:none]"><p className="khand rounded-xl bg-ink/85 px-5 py-2 text-4xl font-bold tabular-nums max-md:text-xl">{t("Warm up, {n} seconds", { n: s.left })}</p><button className="btn btn-go pointer-events-auto !text-3xl max-md:!text-xl" onClick={onSkip}><SkipForward aria-hidden className="size-7" strokeWidth={2.6} />{t("Skip warm-up")}</button><p className="max-w-72 rounded-lg bg-ink/85 px-4 py-2 text-right text-lg font-bold leading-tight max-md:max-w-40 max-md:text-sm">{t("Far away? Hold both hands up to skip.")}</p></div>}
          {!story && (riding || s.phase === "chai" || s.phase === "rest") && <Speedo speed={s.speed} />}
          {ear.state !== "off" && <div role="status" className="flex max-w-sm items-center gap-3 rounded-xl bg-ink/85 px-4 py-2 text-left [text-shadow:none] max-md:max-w-[12rem]">
            <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full bg-stop ${ear.state === "hearing" ? "hearing" : ""}`}><Mic className="size-5" color="#fff" strokeWidth={2.4} /></span>
            <p className="text-lg font-bold leading-tight max-md:text-sm">{ear.heard ? <>“{ear.heard}”{ear.lang && ENGLISH[ear.lang as Lang] && <span className="mt-1 flex items-center gap-1 text-base text-signal max-md:text-sm"><Languages aria-hidden className="size-4" />{ENGLISH[ear.lang as Lang]}</span>}</> : ear.state === "hearing" ? t("Listening to you") : ear.state === "thinking" ? t("Aunty heard you") : t("Mic is on. Just talk to Aunty.")}</p>
          </div>}
          <div className="pointer-events-auto flex flex-wrap justify-end gap-3 md:max-w-[min(36rem,38vw)] [text-shadow:none]">
            {(s.phase === "cooldown" || s.phase === "station" || s.phase === "chai" || s.phase === "rest") && <button className="btn btn-paper" onClick={onSkip}>{s.phase === "cooldown" ? t("Finish") : t("Go now")}</button>}
            {s.canSkip && s.phase !== "warmup" && <button className="btn btn-paper max-md:!px-3 max-md:!text-lg" aria-label={t("Skip exercise")} onClick={onSkipTask}><SkipForward aria-hidden className="size-6" strokeWidth={2.4} /><span className={riding ? "max-md:hidden" : ""}>{t("Skip exercise")}</span></button>}
            {s.phase === "rest" && <button className="btn btn-paper max-md:!px-3 max-md:!text-lg" onClick={onTalk}><Mic aria-hidden className="size-6" strokeWidth={2.4} />{t("Talk")}</button>}
            {shop && <><button className="btn btn-paper max-md:!px-3 max-md:!text-lg" aria-label={t("Talk")} onClick={onTalk}><Mic aria-hidden className="size-6" strokeWidth={2.4} /><span className="max-md:hidden">{t("Talk")}</span></button>{!s.watered && <button className="btn btn-paper max-md:!px-3 max-md:!text-lg" aria-label={t("Free water")} onClick={() => onBuy("water")}><GlassWater aria-hidden className="size-6" strokeWidth={2.4} /><span className="max-md:hidden">{t("Free water")}</span></button>}<button className="btn btn-teal max-md:!px-3 max-md:!text-lg" disabled={s.wallet < RIDE.chai.price} onClick={() => onBuy("chai")}><Coffee aria-hidden className="size-6" strokeWidth={2.4} />₹{RIDE.chai.price} <span className="max-md:hidden">{t("Chai")}</span></button><button className="btn btn-go max-md:!px-3 max-md:!text-lg" disabled={s.wallet < RIDE.express.price || s.express > 0} onClick={() => onBuy("express")}><FastForward aria-hidden className="size-6" strokeWidth={2.4} />{s.express > 0 ? `${t("Express")} ${s.express}` : <>₹{RIDE.express.price} <span className="max-md:hidden">{t("Express")}</span></>}</button></>}
          </div>
        </div>
      </div>
      {!s.inFrame && !sample && <div className="absolute inset-0 grid place-items-center bg-ink/70 text-center"><p className="khand max-w-xl text-6xl font-bold">{t("Step back so the camera can see you")}<span className="mt-3 block text-3xl">{t("The game will wait until we can see you")}</span></p></div>}
    </div>
  );
}

/** The part of the story that starts at this stop. */
function Chapter({ leg }: { leg: number }) {
  const c = CHAPTERS[leg]; if (!c) return null;
  return <div className="mt-4 rounded-xl border-3 border-ink bg-paper px-7 py-4 text-ink [text-shadow:none]"><p className="khand text-xl font-bold text-mauve">{t("Chapter {n}", { n: leg + 1 })}</p><p className="khand text-5xl font-bold max-md:text-3xl">{t(c.title)}</p><p className="mt-1 text-2xl font-semibold leading-snug max-md:text-base">{t(c.text)}</p></div>;
}

/** Fast-train streaks at the edges of the screen, away from the player. */
export function Express() {
  return <div aria-hidden className="express pointer-events-none absolute inset-0 z-10 overflow-hidden">{Array.from({ length: 16 }, (_, i) => <i key={i} style={{ top: `${(i * 37) % 100}%`, [i % 2 ? "left" : "right"]: `${(i * 13) % 16}%`, animationDelay: `${-(i * 0.173) % 0.6}s`, width: `${90 + (i * 53) % 160}px` }} />)}</div>;
}
export type Mark = { id: number; big: string; small: string; good: boolean } | null;
/** The verdict, hit onto the screen like a rubber stamp, so everyone sees that words changed the workout. */
export function Stamp({ mark }: { mark: Mark }) {
  if (!mark) return null;
  return <div role="status" className="pointer-events-none absolute inset-x-0 top-[17%] z-40 grid place-items-center px-4"><div key={mark.id} className={`stamp max-w-[92vw] rounded-2xl border-[7px] bg-paper px-8 py-4 text-center ${mark.good ? "border-teal text-deep" : "border-stop text-stop"}`}><p className="khand text-7xl font-bold max-md:text-4xl">{mark.big}</p><p className="khand mt-1 text-3xl font-bold max-md:text-xl">{mark.small}</p></div></div>;
}

/** On a phone the bubble sits beside the wallet, the one free place that is not the player. */
export function Bubble({ talk }: { talk: Talk }) {
  if (!talk) return null;
  const left = talk.who === "aunty";
  return (
    <div aria-live="polite" className={`pointer-events-none absolute top-[25%] z-20 w-[min(25rem,72vw)] max-md:right-3 max-md:top-3 max-md:w-[58vw] ${left ? "md:left-5" : "md:right-5"}`}>
      <div key={talk.text} className="bubble pop p-4 max-md:px-3 max-md:py-2"><p className="khand text-xl font-bold text-mauve max-md:text-base">{t(WHO_NAME[talk.who])}</p><p className="mt-1 text-3xl font-bold leading-tight max-md:!text-base max-md:!leading-tight [@media(max-height:760px)]:text-2xl">{talk.text}</p></div>
    </div>
  );
}

/** Talking happens from two metres away, so this panel is a cinema caption: one big thing at a time, a colour for each state, and raised hands instead of taps. */
export function ArguePanel({ story, talk, raise, squat, who, level, onPick, onDone }: { story: NonNullable<Story>; talk: Talk; raise: Raise; squat: { done: number; target: number } | null; who: Who; level: number; onPick: (t: string) => void; onDone: () => void }) {
  // What they asked stays on the screen while the player answers.
  const [asked, setAsked] = useState<Talk>(null);
  if (story.stage === "speaking" && talk && talk.who !== "player" && talk.text !== asked?.text) setAsked(talk);
  const { stage, options } = story, open = stage === "listening", mic = open && story.mic, line = talk ?? (open || stage === "thinking" ? asked : null);
  const two = options.slice(0, 2), more = options.slice(2), look = mic ? "bg-signal text-ink" : open ? "bg-paper text-ink" : "bg-ink text-cream";
  return (
    <div data-panel className={`talk absolute inset-x-3 bottom-3 z-30 mx-auto max-w-[88rem] rounded-2xl border-4 border-ink p-5 transition-colors duration-200 max-md:p-3 ${look}`}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <p className={`khand flex items-center gap-3 rounded-lg px-4 py-1 far-tag font-bold ${mic ? "bg-stop text-white" : story.recorded ? "bg-mauve text-white" : open ? "bg-signal text-ink" : "bg-cream text-ink"}`} role="status">
          {mic && <Mic aria-hidden className="size-[1em]" strokeWidth={2.6} />}{mic ? t("Speak now") : open ? t("Raise a hand") : story.recorded ? t("Recorded example") : stage === "thinking" ? t("Stand up and breathe") : t("Listen")}
        </p>
        {mic && <div aria-hidden className="h-7 min-w-32 flex-1 overflow-hidden rounded-full border-4 border-ink bg-white max-md:h-5"><div className="h-full w-full origin-left bg-stop transition-transform duration-75" style={{ transform: `scaleX(${Math.max(0.03, level)})` }} /></div>}
        {story.trust !== null && !mic && <div className="flex min-w-52 flex-1 items-center gap-3"><span className="khand text-2xl font-bold max-md:text-base">{t("Aunty Trust Meter")}</span><div className="h-6 flex-1 overflow-hidden rounded-full border-3 border-ink bg-white"><div className="h-full w-full origin-left bg-coral transition-transform duration-500" style={{ transform: `scaleX(${story.trust})` }} /></div><span className="khand text-3xl font-bold tabular-nums max-md:text-lg">{Math.round(story.trust * 100)}%</span></div>}
        {story.mark && <p className="khand pop far-tag font-bold text-signal">{t(story.mark)}</p>}
        {story.recorded && <button className="btn btn-paper relative overflow-hidden" onClick={() => onPick("")}><span aria-hidden className="absolute inset-0 origin-left bg-[#7df0c0]" style={{ transform: `scaleX(${raise?.fill ?? 0})` }} /><Hand aria-hidden className="relative size-6" strokeWidth={2.4} /><span className="relative">{t("Skip")}</span></button>}
        {squat && stage !== "thinking" && <p className="khand rounded-lg bg-ink px-4 py-1 far-tag font-bold tabular-nums text-cream">{t("Hold the squat")} <span className={squat.done >= squat.target ? "text-[#7df0c0]" : "text-signal"}>{squat.done}/{squat.target}</span></p>}
        {mic && <button className="btn btn-paper" onClick={onDone}>{t("Done")}</button>}
      </div>
      {story.recorded && <p className="mt-2 text-xl font-bold text-signal max-md:text-sm">{t("Aunty's AI is offline, so this is not live. These are Sarvam's real replies from our typed test on 26 December.")} {formal("If something hurts, press Pause.")}</p>}
      {story.title && !open && stage !== "thinking" && <p className="khand mt-2 text-2xl font-bold text-signal max-md:text-base">{story.title}</p>}
      {open && story.missed && <p role="alert" className="khand mt-2 text-3xl font-bold text-stop max-md:text-lg">{mic ? t("I didn't catch that. Come closer and say it again.") : t("I can't hear you. Raise a hand to choose.")}</p>}
      {story.heard && !open && <p className="mt-2 text-2xl font-bold text-signal max-md:text-base">{t("You said:")} “{story.heard}”</p>}
      {open && story.say ? <p className="khand far-say mt-3 font-bold">“{story.say}”</p>
        : line ? <p aria-live="polite" key={line.text} className={`${open ? "far-ask" : "far-line pop"} mt-2 font-bold`}><span className={`khand mr-3 ${open ? "opacity-70" : "text-signal"}`}>{line.who === "player" ? t("Test player") : t(WHO_NAME[line.who])}:</span>{line.text}</p>
        : stage === "thinking" && <p className="far-line mt-2 font-bold">{t("{name} is thinking. Stand up and breathe.", { name: t(WHO_NAME[who]) })}</p>}
      {open && <>
        {!(mic && story.say) && <div className={`mt-3 grid gap-3 ${two.length > 1 ? "grid-cols-2" : ""}`}>{two.map((o, i) => {
          const side = i as 0 | 1, up = raise && (raise.side === side || two.length < 2);
          return <button type="button" key={o} aria-label={o} onClick={() => onPick(o)} className="relative overflow-hidden rounded-xl border-4 border-ink bg-white px-4 py-3 text-left text-ink max-md:px-2 max-md:py-2">
            <span aria-hidden className="absolute inset-0 origin-left bg-[#7df0c0] transition-transform duration-100 ease-linear" style={{ transform: `scaleX(${up ? raise.fill : 0})` }} />
            <span className="khand relative flex items-center gap-2 text-2xl font-bold text-mauve max-md:text-base"><Hand aria-hidden className={`size-[1.2em] ${i ? "" : "-scale-x-100"}`} strokeWidth={2.6} />{two.length < 2 ? t("Raise any hand") : i ? t("Raise your right hand") : t("Raise your left hand")}</span>
            {o !== story.say && <span className={`relative block font-bold leading-tight ${mic ? "text-2xl max-md:text-sm" : "text-3xl max-md:text-base"}`}>{o}</span>}
          </button>; })}</div>}
        {!mic && <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get("reply"); if (typeof v === "string" && v.trim()) onPick(v.trim()); }}>
          {more.map((o) => <button type="button" key={o} className="min-h-12 rounded-lg border-3 border-ink px-3 text-left text-lg font-bold hover:bg-signal max-md:text-sm" onClick={() => onPick(o)}>{o}</button>)}
          <label className="sr-only" htmlFor="reply">{t("Or type your own")}</label><input id="reply" name="reply" maxLength={200} autoComplete="off" placeholder={t("Or type your own")} className="min-h-12 min-w-40 flex-1 rounded-lg border-3 border-ink bg-white px-4 text-lg" /><button className="btn btn-go !min-h-12 !text-xl">{t("Say it")}</button>
        </form>}
        {mic && <p className="mt-2 text-lg font-semibold max-md:text-sm">{t("Sent to Sarvam through our server, not stored by us.")}</p>}
      </>}
    </div>
  );
}
