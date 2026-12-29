"use client";
// The lobby. The live train fills the screen, the coach already moves on the right, and the form floats on glass on the left.
import { BookOpen, Camera, Check, ChevronDown, CircleHelp, Flame, Hand, Heart, Home, Languages, ListChecks, Mic, Ear as EarIcon, Play, Plus, SkipForward, Snail, Sparkles, TrainFront, Trophy, Users, Volume2, VolumeX, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { SPECS, mix } from "@/core/body";
import { soreList } from "@/core/sore";
import { LEVELS, MOVES, type Level, type MoveId } from "@/core/config";
import { swap, type Plan, type Sore } from "@/core/engine";
import { ENGLISH, LANGS, borrowedVoice, browserLang, formal, t, translated } from "@/core/i18n";
import { homeSpec, moveSpec } from "@/core/sample";
import type { Duel } from "@/core/duo";
import { load, rankOf, soreOf, streakNow, type Prefs, type Progress } from "@/core/save";
import type { Mode } from "@/core/tour";
import { live } from "@/three/live";
import { AudioBar, useSound } from "./AudioBar";
import { readTicket, type Ticket } from "./api";
import { PlanBox } from "./PlanBox";
import { Records, Today } from "./Records";
import { Radio, sfx } from "./sound";
import { setSound } from "./devices";

const TRAIN: Record<Level, LucideIcon> = { easy: Snail, normal: TrainFront, beast: Flame }, PACE: Record<Level, [number, number]> = { easy: [0.72, 0.72], normal: [1, 1], beast: [1.35, 1.1] }; // how fast and how deep the coach moves
const SORE: [Sore, string][] = [["knees", "My knees"], ["back", "My back"], ["shoulders", "My shoulders"]];

/** The coach shows the exercise this player will really get, at the chosen speed. */
function useCoach(move: MoveId, level: Level) {
  const now = useRef({ move, level }); useEffect(() => { now.current = { move, level }; }, [move, level]);
  useEffect(() => {
    let raf = 0, last = performance.now(), t = 0, shown = SPECS.stand; live.speed = 0.9; live.broke = false; live.mood = 0.2; live.look = 0;
    const frame = (at: number) => {
      raf = requestAnimationFrame(frame); const dt = Math.min(100, at - last), { move, level } = now.current, [fast, deep] = PACE[level]; last = at; t += dt * fast;
      shown = mix(shown, live.reduced ? homeSpec(move) : mix(homeSpec(move), moveSpec(move, t), deep), 1 - Math.exp(-dt / 70)); live.coach = shown;
    };
    raf = requestAnimationFrame(frame);
    const look = (e: PointerEvent) => { if (e.pointerType === "mouse") live.look = (e.clientX / innerWidth) * 2 - 1; };
    addEventListener("pointermove", look, { passive: true });
    return () => { cancelAnimationFrame(raf); removeEventListener("pointermove", look); live.look = 0; live.coach = SPECS.stand; };
  }, []);
}

/** Music in the lobby. Browsers allow it only after the first tap. The button mutes everything, so what it shows is always true. */
function useMusic(): [boolean, () => void] {
  const s = useSound(), on = !s.muted && s.volume > 0;
  useEffect(() => {
    if (!on) return;
    const radio = new Radio(0.2), play = () => { if (!document.hidden) void radio.start(); }, hide = () => { if (document.hidden) radio.stop(); else if (navigator.userActivation?.hasBeenActive) play(); };
    if (navigator.userActivation?.hasBeenActive) play(); else { addEventListener("pointerup", play, { once: true }); addEventListener("keydown", play, { once: true }); }
    document.addEventListener("visibilitychange", hide);
    return () => { radio.stop(); removeEventListener("pointerup", play); removeEventListener("keydown", play); document.removeEventListener("visibilitychange", hide); };
  }, [on]);
  return [on, () => setSound(on ? { muted: true } : { muted: false, volume: s.volume || 1 })];
}

export function Setup({ onDuo, onStory, onTour, offline, prefs, set, progress, onStart, error, ticket, onTicket, plan, onPlan }: { onDuo: (code: string | null) => void; onStory: (sample: boolean) => void; onTour: (mode: Mode, code: string | null) => void; offline: boolean; prefs: Prefs; set: (p: Partial<Prefs>) => void; progress: Progress; onStart: (sample: boolean, scenes?: boolean) => void; plan: Plan; onPlan: (p: Plan | null) => void; error: string; ticket: Ticket | null; onTicket: (t: Ticket | null) => void }) {
  const first = plan.items.find((i) => i.use in MOVES)?.use as MoveId | undefined, move = swap(first ?? "squat", soreOf(prefs));
  useCoach(move, prefs.level); const [soundOn, flipSound] = useMusic();
  const [kind, setKind] = useState<"ride" | "story" | "duo">("ride"), [code, setCode] = useState<string | null>(null), story = kind === "story", duo = kind === "duo"; // code: a friend sent this link
  useEffect(() => { const q = new URLSearchParams(location.search), ride = q.get("ride"), room = q.get("duo")?.toUpperCase() ?? ""; if (ride === "story" || ride === "duo" || room) void Promise.resolve().then(() => { setKind(ride === "story" ? "story" : "duo"); if (/^[A-Z2-9]{6}$/.test(room)) setCode(room); }); }, []); // the landing page can open the lobby on Story Mode, and an invite opens it on the friend's train
  const [scan, setScan] = useState<"" | "busy" | "fail">("");
  const scanTicket = async (f: File | undefined) => {
    if (!f) return;
    setScan("busy"); onTicket(null);
    try { const r = await readTicket(f); onTicket(r.from ? r : null); setScan(r.from ? "" : "fail"); } catch { setScan("fail"); }
  };
  const [other, setOther] = useState(false), typed = soreList(prefs.soreOther), showOther = other || !!prefs.soreOther;
  const doctor = prefs.cleared === "no" || typed.doctor; // some things need a professional's yes, not a gentler move
  const locked = prefs.cleared === "" || (doctor && !prefs.doctorOk);
  const health = useRef<HTMLFieldSetElement>(null);
  const board = () => { if (!locked) return duo ? onDuo(code) : story ? onStory(false) : onStart(false); if (!live.reduced) health.current?.animate({ transform: ["none", "translateX(-6px)", "translateX(6px)", "translateX(-4px)", "none"] }, 380); health.current?.scrollIntoView({ behavior: live.reduced ? "auto" : "smooth", block: "center" }); health.current?.querySelector<HTMLElement>("button, input")?.focus({ preventScroll: true }); };
  const tick = (e: MouseEvent) => { if ((e.target as Element).closest("a, button, summary, input:is([type=radio], [type=checkbox], [type=file])")) sfx.press(); };
  const chip = (on: boolean) => `chip ${on ? "on" : ""}`;
  const flip = (s: Sore) => set({ sore: prefs.sore.includes(s) ? prefs.sore.filter((x) => x !== s) : [...prefs.sore, s] });
  const lang = prefs.auto ? t("Auto") : LANGS.find(([l]) => l === prefs.lang)?.[1] ?? "";
  return (
    <div className="lobby absolute inset-0 z-10 text-cream" onClickCapture={tick}>
      <header className="lobby-top">
        <Link href="/" className="pill"><Home aria-hidden className="size-4" />{t("Home")}</Link>
        <Logo className="text-lg max-[420px]:hidden" />
        <div className="ml-auto flex items-center gap-2">
          {progress.points > 0 && <p className="pill max-[560px]:!hidden"><Flame aria-hidden className="size-4 text-signal" /><b className="tabular-nums">{streakNow(progress)}</b><span className="sr-only">{t("day streak")}</span><Trophy aria-hidden className="ml-1 size-4 text-signal" /><b className="tabular-nums">{progress.points}</b><span className="opacity-75">{t("points")}</span></p>}
          <button type="button" className="pill" aria-pressed={soundOn} aria-label={soundOn ? t("Turn the sound off") : t("Turn the sound on")} title={soundOn ? t("Turn the sound off") : t("Turn the sound on")} onClick={flipSound}>{soundOn ? <Volume2 aria-hidden className="size-4 text-signal" /> : <VolumeX aria-hidden className="size-4" />}<span className="max-[420px]:sr-only">{soundOn ? t("Sound on") : t("Sound off")}</span></button>
        </div>
      </header>
      <form className="lobby-panel" onSubmit={(e) => { e.preventDefault(); board(); }}>
        <div className="lobby-scroll">
          <h1 className="khand text-3xl font-bold max-md:text-2xl">{t("Get your ticket")}</h1>
          <p className="mt-1 text-sm text-cream/75">{t("Your daily commute is your workout.")}</p>
          <fieldset className="part modes"><legend>{t("Which ride?")}</legend>
            <div className="grid grid-cols-3 gap-2">
              {([["ride", TrainFront, "Daily commute", "Earn your fare with clean reps."], ["story", BookOpen, "Story Mode", "The 00:58 local. Your reps decide who gets home."], ["duo", Users, "With a friend", "Race live on video. Aunty roasts you both."]] as const).map(([on, Icon, name, blurb]) => (
                <label key={name} className={`tile ${kind === on ? "on" : ""}`}>
                  <input type="radio" name="ride" className="sr-only" checked={kind === on} onChange={() => setKind(on)} />
                  <Icon aria-hidden className="size-6 text-signal" /><span className="khand mt-2 block text-lg leading-tight font-bold max-md:text-base">{t(name)}</span><span className="mt-1 block text-xs leading-snug text-cream/75">{t(blurb)}</span>
                </label>))}
            </div>
            {duo && <Duels />}
            {duo && <p className="hint">{code ? t("Your friend is waiting on the train. Answer the health check, then join.") : t("You get a link to send. Two players, three rounds, about five minutes. There is no warm-up, so march on the spot first if you feel stiff.")}</p>}
            {story && <p className="hint">{t("Five short chapters and four endings. There is no warm-up, so march on the spot first if you feel stiff. The story is in Hinglish with English subtitles, and the mic stays off.")}</p>}
          </fieldset>
          <fieldset className="part"><legend>{t("How fast is your train?")}</legend>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(LEVELS) as Level[]).map((l) => { const Icon = TRAIN[l]; return (
                <label key={l} className={`tile ${prefs.level === l ? "on" : ""}`}>
                  <input type="radio" name="level" className="sr-only" checked={prefs.level === l} onChange={() => set({ level: l })} />
                  <Icon aria-hidden className="size-5 text-signal" /><span className="khand mt-2 block text-base font-bold">{t(LEVELS[l].label)}</span>
                  <span className="mt-1 block text-xs leading-snug text-cream/75">{t(LEVELS[l].blurb)}</span>
                </label>); })}
            </div>
          </fieldset>
          <fieldset className="part"><legend>{t("Anything sore today?")}</legend>
            <div className="flex flex-wrap gap-2">{SORE.map(([s, n]) => <button type="button" key={s} aria-pressed={prefs.sore.includes(s)} className={chip(prefs.sore.includes(s))} onClick={() => flip(s)}>{formal(n)}</button>)}<button type="button" aria-pressed={showOther} aria-expanded={showOther} aria-controls="sore-other" className={chip(showOther)} onClick={() => { setOther(!showOther); if (showOther) set({ soreOther: "" }); }}><Plus aria-hidden className="mr-1 inline size-4" />{formal("Something else")}</button></div>
              {showOther && <div className="mt-4"><label htmlFor="sore-other" className="mb-1 block font-bold">{formal("What is sore?")}</label><input id="sore-other" autoFocus={other} maxLength={80} autoComplete="off" value={prefs.soreOther} onChange={(e) => set({ soreOther: e.target.value })} placeholder={formal("For example: neck, wrist, ankle")} className="field" />
                <p role="status" className="mt-2 font-bold">{typed.doctor ? formal("Please ask a doctor before you exercise. Tick the box in the health check once they say yes.") : prefs.soreOther.trim() && (typed.known ? <>{formal("We will be gentle on:")} {typed.areas.map((a) => formal(SORE.find(([s]) => s === a)![1])).join(", ")}</> : formal("We don't know that one, so you get the gentlest workout: marching only."))}{typed.doctor && translated() && <span lang="en" className="mt-1 block text-sm font-normal">Please ask a doctor before you exercise. Tick the box in the health check once they say yes.</span>}</p></div>}
              <p className="hint">{formal("We swap in gentler moves for those areas.")} {showOther && t("This answer stays in this browser.")}</p>
          </fieldset>
          <div className="mt-5">
            {kind === "ride" && <Fold icon={ListChecks} title={t("Want your own workout?")} now={plan.items.length ? plan.name : ""}><PlanBox plan={plan} onPlan={onPlan} quiet={prefs.quiet} level={prefs.level} sore={soreOf(prefs)} /></Fold>}
            <Fold icon={Languages} title={t("Which language?")} now={lang}>
              <div className="flex flex-wrap gap-2"><button type="button" aria-pressed={prefs.auto} className={`${chip(prefs.auto)} leading-tight`} onClick={() => set(prefs.auto ? { auto: false } : { auto: true, lang: browserLang() })}><Sparkles aria-hidden className="mr-1.5 inline size-4" />{t("Auto")}<span className="block text-xs font-normal opacity-75">{t("Follow my voice")}</span></button>{LANGS.map(([l, n]) => <button type="button" key={l} lang={l === "hinglish" ? "hi-Latn" : l} aria-pressed={!prefs.auto && prefs.lang === l} className={`${chip(!prefs.auto && prefs.lang === l)} leading-tight`} onClick={() => set({ lang: l, auto: false })}>{n}{ENGLISH[l] && <span lang="en" className="block text-xs font-normal opacity-75">{ENGLISH[l]}</span>}</button>)}</div>
              <p className="hint flex gap-2"><Languages aria-hidden className="mt-0.5 size-4 shrink-0" /><span>{prefs.auto ? t("The screen starts in your browser's language. Speak another one twice in a row and it changes to that.") : t("This sets the screen. You can speak any of these at any time: Aunty works out the language and answers in it.")}{borrowedVoice(prefs.lang) && <span className="mt-1 block font-bold">{t("Sarvam has no voice for this language yet, so the closest one reads it. It may sound a little off.")}</span>}</span></p>
            </Fold>
            <Fold icon={Mic} title={t("How will you argue?")} now={prefs.quiet ? t("Quietly, by tapping") : t("Out loud")}>
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={!prefs.quiet} className={chip(!prefs.quiet)} onClick={() => set({ quiet: false })}><Mic aria-hidden className="mr-1.5 inline size-4" />{t("Out loud")}</button>
                <button type="button" aria-pressed={prefs.quiet} className={chip(prefs.quiet)} onClick={() => set({ quiet: true })}><Hand aria-hidden className="mr-1.5 inline size-4" />{t("Quietly, by tapping")}</button>
                <button type="button" aria-pressed={prefs.gentle} className={chip(prefs.gentle)} onClick={() => set({ gentle: !prefs.gentle })}><Heart aria-hidden className="mr-1.5 inline size-4" />{t("Gentle Aunty, only kind words")}</button>
                {!prefs.quiet && <button type="button" aria-pressed={prefs.handsfree} className={chip(prefs.handsfree)} onClick={() => set({ handsfree: !prefs.handsfree })}><EarIcon aria-hidden className="mr-1.5 inline size-4" />{t("Hear me during the whole ride")}</button>}
              </div>
              <p className="hint">{!prefs.quiet && prefs.handsfree ? t("While the mic light is on, whatever you say is sent to Sarvam through our server and is not stored by us. Turn this off to talk only when a character asks or you press Talk.") : t("Voice clips go to Sarvam through our server and are not stored by us. The mic listens only while its light is on.")}</p>
              <p className="khand mb-2 mt-4 text-base font-bold">{t("Mic and speaker")}</p>
              <AudioBar micOn={!prefs.quiet} onMic={(on) => set({ quiet: !on })} />
              <p className="hint">{t("Tap to mute. Open the arrow to pick headphones or a normal speaker, and to test them.")}</p>
            </Fold>
            {kind === "ride" && <Fold icon={Heart} title={t("Warm-up")} now={prefs.skipWarmup ? t("Skip it, start the ride") : t("Warm up first, 45 seconds")}>
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={!prefs.skipWarmup} className={chip(!prefs.skipWarmup)} onClick={() => set({ skipWarmup: false })}><Heart aria-hidden className="mr-1.5 inline size-4" />{t("Warm up first, 45 seconds")}</button>
                <button type="button" aria-pressed={prefs.skipWarmup} className={chip(prefs.skipWarmup)} onClick={() => set({ skipWarmup: true })}><SkipForward aria-hidden className="mr-1.5 inline size-4" />{t("Skip it, start the ride")}</button>
              </div>
              <p className="hint">{t("Skip only if you are already warm. You can also skip it, or any exercise, during the ride.")}</p>
            </Fold>}
            <Fold icon={Camera} title={t("Do you have a real train ticket?")} now={ticket ? `${ticket.from}${ticket.to ? ` → ${ticket.to}` : ""}` : ""}>
              <label className={`${chip(!!ticket)} inline-flex cursor-pointer items-center has-focus-visible:outline-4 has-focus-visible:outline-signal`}><input type="file" accept="image/*" className="sr-only" disabled={scan === "busy"} onChange={(e) => { void scanTicket(e.target.files?.[0]); e.target.value = ""; }} /><Camera aria-hidden className="mr-1.5 size-4" />{scan === "busy" ? t("Reading your ticket") : ticket ? `${ticket.from}${ticket.to ? ` → ${ticket.to}` : ""}` : t("Add a photo of it")}</label>
              <p role="status" className="hint">{scan === "fail" ? t("I couldn't read a station on that. Try a clearer photo, or skip it.") : t("Optional. The ticket checker will remember where you really got on. The photo goes to Sarvam to be read and is not stored by us.")}</p>
            </Fold>
            {(progress.rides > 0 || progress.log.length > 0) && <Fold icon={Trophy} title={t("Your progress")} now={t(rankOf(progress.points).label)}><Today p={progress} /><Records p={progress} /></Fold>}
          </div>
          <div className="lobby-more"><button type="button" className="chip" onClick={() => onTour(kind, code)}><CircleHelp aria-hidden className="mr-1.5 inline size-4" />{t("How to play")}</button><button type="button" className="chip" onClick={() => (story ? onStory(true) : onStart(true))}><Play aria-hidden className="mr-1.5 inline size-3.5" fill="currentColor" strokeWidth={0} />{story ? t("Watch a sample story") : t("Watch a sample ride")}</button><button type="button" className="chip" onClick={() => onStart(true, true)}><Mic aria-hidden className="mr-1.5 inline size-4" />{t("No camera? Argue with Aunty")}</button></div>
          <fieldset ref={health} className={`part need ${locked ? "" : "done"}`}>
            <legend>{formal("Health check")}{!locked && <Check aria-hidden className="ml-1.5 inline size-4 text-[#7df0c0]" strokeWidth={3} />}</legend>
            <p className="leading-relaxed">{formal("First, fill in the official health form.")} <a className="font-bold text-signal underline underline-offset-4" href="https://eparmedx.com/" target="_blank" rel="noreferrer">PAR-Q+</a> {formal("Did it clear you to exercise?")}</p>
              {translated() && <p lang="en" className="mt-2 text-sm opacity-80">First, fill in the official health form. Did it clear you to exercise?</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" aria-pressed={prefs.cleared === "yes"} className={chip(prefs.cleared === "yes")} onClick={() => set({ cleared: "yes" })}>{formal("Yes, exercise is allowed")}</button>
                <button type="button" aria-pressed={prefs.cleared === "no"} className={chip(prefs.cleared === "no")} onClick={() => set({ cleared: "no", doctorOk: false })}>{formal("No, or not sure")}</button>
              </div>
              {doctor && <label className="mt-4 flex cursor-pointer gap-3 leading-snug"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-signal" checked={prefs.doctorOk} onChange={(e) => set({ doctorOk: e.target.checked })} /><span>{formal("A doctor or qualified exercise professional has said this workout is safe for me.")}{translated() && <span lang="en" className="mt-1 block text-sm">A doctor or qualified exercise professional has said this workout is safe for me.</span>}</span></label>}
            <p className="hint">{t("This answer stays in this browser.")}</p>
          </fieldset>
        </div>
        <div className="lobby-go">
          {offline && !locked && <p role="status" className="mb-2 text-center text-xs text-signal">{t("Aunty's AI is offline. Your reps still count.")}</p>}
          {error && <p role="alert" className="mb-2.5 rounded-lg bg-stop px-3 py-2 text-sm font-bold text-white">{error}</p>}
          <button type="submit" aria-disabled={locked} aria-describedby="why" className={`btn btn-go w-full ${locked ? "wait" : ""}`}>{duo ? (code ? t("Join your friend") : t("Invite a friend")) : story ? t("Start the story") : t("Board the train")}</button>
          <p id="why" className={locked ? "mt-2 text-center text-xs text-cream/75" : "sr-only"}>{locked && t("Answer the health check to board.")}</p>
        </div>
      </form>
    </div>
  );
}

/** The friends raced from this device, latest first. */
function Duels() {
  const [all] = useState(() => load<{ all: Duel[] }>("duels", { all: [] }).all.slice(0, 5)); if (!all.length) return null;
  return <div className="duels"><p className="khand flex items-center gap-1.5 text-base font-bold"><Trophy aria-hidden className="size-4 text-signal" />{t("Your races")}</p><ol>{all.map((d) => <li key={`${d.me}|${d.them}`}><span className="truncate">{d.me}</span><b className="khand tabular-nums">{d.won} : {d.lost}</b><span className="truncate text-right">{d.them}</span></li>)}</ol></div>;
}

/** One extra choice, folded away with its current answer in sight, so nobody has to scroll past what they do not need. Opening one closes the others. */
function Fold({ icon: Icon, title, now, children }: { icon: LucideIcon; title: string; now: string; children: ReactNode }) {
  return (
    <details name="setup" className="row">
      <summary><Icon aria-hidden className="size-4 shrink-0 text-signal" /><span className="font-semibold">{title}</span><span className="ml-auto min-w-0 truncate text-right text-xs text-cream/75">{now}</span><ChevronDown aria-hidden className="turn size-4 shrink-0" /></summary>
      <div className="pb-4 pt-1">{children}</div>
    </details>
  );
}
