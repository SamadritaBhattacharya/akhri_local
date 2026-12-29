"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { Angles, goalOf, labels, lift } from "@/core/angles";
import { markOf } from "@/core/fix";
import { isFull, working, type Fault } from "@/core/form";
import { SPECS, buildShape, mix, shapeToBody, visible, standingStraight, SAMPLE_STAND, type Body, type Stand } from "@/core/body";
import { Fitter } from "@/core/fit";
import { HandPick, viewFor } from "@/core/frame";
import { FIX_LINES, Posture, RISK } from "@/core/posture";
import { RIDE, STATIONS } from "@/core/config";
import { LEGS, boardNow, buy, changePlan as swapPlan, newGame, noteAngle, payVoice, ladoosOf, resolveStory, skipPhase, skipTask, canSkip, speedOf, startScene, step, tune, exerciseOf, type Game, type GameEvent, type Item, type Plan } from "@/core/engine";
import { SQUAT_BAR, hipDrop } from "@/core/moves";
import { LANGS, lang, lineText, loadLang, t as tr, type Lang } from "@/core/i18n";
import { LINES, type LineId, type Who } from "@/core/lines";
import { SamplePlayer, coachSpec, targetSpec } from "@/core/sample";
import { PREFS, PROGRESS, afterRide, load, save, soreOf, todayOf, type Prefs, type Progress } from "@/core/save";
import { EXAMPLES } from "@/core/example";
import { signal } from "@/core/signal";
import { live } from "@/three/live";
import type { Guest } from "@/three/RideScene";
import type { Treat } from "@/three/Treats";
import { AudioBar } from "./AudioBar";
import { argue, checkSignal, command, editPlan, heard, perform, question, roast, shout, talk as ask, type Act, type Claim, type Pain, type Said, type TalkResult, type Ticket, type Turn } from "./api";
import { PainDialog, PauseDialog, Scorecard, UnwellScreen } from "./Dialogs";
import { facts } from "./facts";
import type { Mode } from "@/core/tour";
import { ArguePanel, Bubble, Express, Hud, Stamp, snap, type Ear, type Form, type Mark, type Miss, type Raise, type Snap, type Story, type Talk } from "./Hud";
import { PoseTracker, cameraProblem } from "./pose";
import { time } from "./Records";
import { noteText } from "./PlanDialog";
import { Setup } from "./Setup";
import { Beat, audio, sfx } from "./sound";
import { BLUES, Stage } from "./stage";
import { Mic, hush, isSpeaking, preload, sayAloud, sayLine, sayReply, type Recording } from "./voice";

const RideScene = dynamic(() => import("@/three/RideScene"), { ssr: false });
/** The story and its physics, paths and effects are downloaded only when somebody starts it. */
const StoryRide = dynamic(() => import("./StoryRide"), { ssr: false, loading: () => <main className="play fixed inset-0 bg-ink" /> });
/** The guided tour, downloaded when it is needed. */
const getTour = () => import("./Tour");
const Tour = dynamic(getTour, { ssr: false });
/** Two friends in one train, downloaded only for them. */
const DuoRide = dynamic(() => import("./DuoRide"), { ssr: false });
type Screen = "setup" | "tour" | "loading" | "calibrate" | "ride" | "card" | "unwell" | "urgent";

const says = (...ids: LineId[]) => ids.map(lineText); // tap replies, in the player's language
const auntyOptions = () => says("opt_a1", "opt_a2", "opt_a3"), tcOptions = () => says("opt_t1", "opt_t2", "opt_t3");
const SLOW: LineId[] = ["aunty_slow", "aunty_slow3", "aunty_slow2", "aunty_slow4", "aunty_slow5"], STREAK: LineId[] = ["aunty_streak", "aunty_streak2", "aunty_streak3"];
const IDLE: LineId[] = ["idle_1", "idle_2", "aunty_slow5", "idle_3", "idle_help", "idle_4", ...SLOW], IDLE_KIND: LineId[] = ["idle_g1", "idle_g2", "idle_help"];
/** What Aunty says before each exercise. */
const startLine = (g: Game): LineId => { const u = exerciseOf(g.task); return u === "plank" ? "plank_ready" : `start_${u}`; };
/** Acting jobs: what the character asks, and two replies to tap. A new mix every ride. */
const ACTS: Record<Act, [LineId, LineId, LineId, string]> = {
  announce: ["ask_announce", "opt_n1", "opt_n2", "You are the announcer"], hawker: ["ask_hawker", "opt_h1", "opt_h2", "Sell samosas"], flatter: ["ask_flatter", "opt_f1", "opt_f2", "Praise Aunty"],
  excuse: ["ask_excuse", "opt_e1", "opt_e2", "Your best excuse"], dialogue: ["ask_dialogue", "opt_d1", "opt_d2", "Hero's entry"],
};
const POOL: Act[] = ["excuse", "hawker", "flatter", "dialogue"];
const NO_PLAN: Plan = { name: "", items: [] };
const TAP_WAIT_MS = 25000; // nobody answered: the ride goes on, because the player may be too far away to tap
const OPEN_MIC_PER_MIN = 8; // so an always-on mic never drains the credits
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export default function Play() {
  const [screen, setScreen] = useState<Screen>("setup");
  const [prefs, setPrefs] = useState<Prefs>(PREFS);
  const [legsLost, setLegsLost] = useState(false);
  const [progress, setProgress] = useState<Progress>(PROGRESS);
  const [error, setError] = useState(""); const [status, setStatus] = useState("");
  const [sample, setSample] = useState(false);
  const [hud, setHud] = useState<Snap | null>(null); const [form, setForm] = useState<Form>(null); const [miss, setMiss] = useState<Miss>(null);
  const [talk, setTalk] = useState<Talk>(null); const [guest, setGuest] = useState<Guest>("conductor");
  const [story, setStory] = useState<Story>(null); const [storyWho, setStoryWho] = useState<Who>("aunty");
  const [trying, setTrying] = useState(false); const [micLevel, setMicLevel] = useState(0); const [micOff, setMicOff] = useState(false);
  const [offline, setOffline] = useState(false);
  const [raise, setRaise] = useState<Raise>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null); const [, redraw] = useState(0); // redraw once the language has loaded
  const [paused, setPaused] = useState(false); const [pain, setPain] = useState("");
  const [pays, setPays] = useState<{ id: number; text: string; good: boolean }[]>([]);
  const [final, setFinal] = useState<Game | null>(null);
  const [plan, setPlan] = useState<Plan>(NO_PLAN); const [before, setBefore] = useState<Progress>(PROGRESS);
  const [tour, setTour] = useState<{ mode: Mode; before: boolean; knows: boolean; code: string | null } | null>(null); // before: the ride starts when it ends
  const [saga, setSaga] = useState<{ sample: boolean; no: number } | null>(null);
  const [duo, setDuo] = useState<{ code: string | null } | null>(null);
  const [treat, setTreat] = useState<Treat>(null); const [stamp, setStamp] = useState<Mark>(null); const [ear, setEar] = useState<Ear>({ state: "off", heard: "" });

  const canvas = useRef<HTMLCanvasElement>(null);
  const tracker = useRef<PoseTracker | null>(null), mic = useRef<Mic | null>(null), beat = useRef<Beat | null>(null);
  const game = useRef<Game | null>(null), stand = useRef<Stand | null>(null), fit = useRef(new Fitter()), posture = useRef(new Posture()), angles = useRef(new Angles()), warnUntil = useRef(0), missed = useRef<{ fault: Fault; side: "l" | "r" | null; until: number } | null>(null);
  const deaf = useRef(false); // the player muted the mic
  const hold = useRef({ paused: false, thinking: false, pain: false, voice: false });
  const run = useRef(0); // changes when a ride ends, so late replies are dropped
  const pick = useRef<((t: string | null) => void) | null>(null), rec = useRef<Recording | null>(null), openRec = useRef<Recording | null>(null);
  const hands = useRef(new HandPick()), options = useRef<string[]>([]), byTap = useRef(false), stage = useRef<Stage | null>(null);
  const chat = useRef<Turn[]>([]), told = useRef<Turn[]>([]), answered = useRef(false), squatting = useRef(false), sip = useRef(0), tryout = useRef(false), turns = useRef(0);
  const painAnswer = useRef<((real: boolean) => void) | null>(null);
  const emit = useRef<(e: GameEvent[]) => void>(() => {}); // the story scenes report back through this
  const shown = useRef(new Set<string>()), lastTalk = useRef(0), payId = useRef(0), shopHold = useRef({ item: null as Item | "talk" | null, ms: 0 });

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- saved answers only exist in the browser
    const saved = load("prefs", PREFS); setPrefs(saved); void loadLang(saved.lang).then(() => redraw((n) => n + 1)); setProgress(load("progress", PROGRESS)); setPlan(load("plan", NO_PLAN));
    live.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);
  // Known before the ride starts, and kept up to date during it. Costs no credits.
  useEffect(() => { const look = () => setOffline(signal.isDown()), t = setInterval(look, 500); void checkSignal().then(look); return () => clearInterval(t); }, []);
  const change = (p: Partial<Prefs>) => setPrefs((old) => { const n = { ...old, ...p }; save("prefs", n); if (p.lang) void loadLang(p.lang).then(() => redraw((x) => x + 1)); return n; });

  // "Auto": two answers in a row in another language turn the screen into it. One could be a mishearing.
  const other = useRef("");
  useEffect(() => {
    heard.language = (l) => {
      if (!prefs.auto || l === lang() || !LANGS.some(([x]) => x === l)) { other.current = ""; return; }
      if (other.current !== l) { other.current = l; return; }
      other.current = ""; change({ lang: l as Lang });
    };
    return () => { heard.language = null; };
  }, [prefs.auto]);

  const changePlan = (p: Plan | null) => { setPlan(p ?? NO_PLAN); save("plan", p ?? NO_PLAN); };

  const cleanup = useCallback(() => {
    run.current++; hush(); rec.current?.cancel(); openRec.current?.cancel(); pick.current?.(null); painAnswer.current?.(true);
    tracker.current?.close(); tracker.current = null; mic.current?.close(); mic.current = null; beat.current?.stop();
    setRaise(null); setTalk(null); setStory(null); setPain(""); setPaused(false); setTreat(null); setStamp(null); setEar({ state: "off", heard: "" }); hold.current = { paused: false, thinking: false, pain: false, voice: false };
  }, []);
  useEffect(() => cleanup, [cleanup]);

  /** Show and speak a ready-made line. One voice at a time; small talk waits its turn, big moments interrupt. */
  const say = useCallback(async (id: LineId, big = false) => {
    const l = LINES[id];
    if (prefs.gentle && !l.gentle) return;
    if (!big && (openRec.current?.talking() || isSpeaking() || performance.now() - lastTalk.current < 5000)) return;
    lastTalk.current = performance.now();
    const text = lineText(id);
    if (l.who === "conductor" || l.who === "tc") setGuest(l.who);
    setTalk({ who: l.who, text });
    await sayLine(id);
    lastTalk.current = performance.now();
    setTalk((t) => (t?.text === text ? null : t));
    if (l.who === "conductor") setGuest((g) => (g === "conductor" ? "coach" : g));
  }, [prefs.gentle]);

  const finish = useCallback((to: Screen, hurt = false) => {
    const g = game.current; cleanup();
    if (g) {
      setFinal(g); setBefore(progress);
      if (!sample) setProgress((p) => { const n = afterRide(p, g, hurt); save("progress", n); return n; });
    }
    setScreen(to);
  }, [cleanup, sample, progress]);

  /** Get one spoken or tapped reply. Null means nothing was said. */
  const listen = useCallback(async (replies: string[], tap = false): Promise<Said | null> => {
    const useMic = !tap && !signal.isDown() && !deaf.current && (!sample || tryout.current) && !!mic.current?.ready;
    options.current = replies; byTap.current = !useMic; hands.current.reset();
    setStory((s) => s && { ...s, stage: "listening", options: replies, mic: useMic });
    if (useMic) {
      // The tap replies stay on screen, so a noisy room never blocks the player.
      const r = (rec.current = mic.current!.record(setMicLevel)); let picked: string | null = null;
      pick.current = (v) => { picked = v; r.cancel(); };
      const b = await r.done; if (rec.current === r) rec.current = null; pick.current = null; return picked ?? b;
    }
    return new Promise((res) => {
      const t = sample ? setTimeout(() => done(replies[0]), tryout.current ? 45000 : hold.current.voice ? 3500 : 7000) : undefined; // the sample ride never gets stuck
      let waited = 0; const typing = () => { const e = document.querySelector<HTMLInputElement>("#reply"); return !!e && (e === document.activeElement || !!e.value); };
      const quiet = sample ? undefined : setInterval(() => { const h = hold.current; if (h.paused || h.pain || document.hidden || typing()) { waited = 0; return; } if ((waited += 500) >= TAP_WAIT_MS) done(null); }, 500);
      const done = (v: string | null) => { clearTimeout(t); clearInterval(quiet); pick.current = null; res(v); };
      pick.current = done;
    });
  }, [sample]);

  /** Returns true if the ride may go on. */
  const checkPain = useCallback(async (level: Pain, heard: string): Promise<boolean> => {
    if (level === "none") return true;
    hush(); setTalk(null);
    if (level === "urgent") { finish("urgent", true); return false; }
    hold.current.pain = true; setPain(heard);
    const real = await new Promise<boolean>((r) => { painAnswer.current = r; });
    painAnswer.current = null; hold.current.pain = false; setPain("");
    if (real) { finish("unwell", true); return false; }
    return true;
  }, [finish]);

  /** Speak a filler if the reply takes more than three seconds. */
  const think = useCallback(async <T,>(job: Promise<T>, filler: LineId): Promise<T> => {
    hold.current.thinking = true; setStory((s) => s && { ...s, stage: "thinking" });
    let settled = false; const id = run.current;
    const t = setTimeout(() => { if (!settled && id === run.current) void say(filler, true); }, 3000);
    try { return await job; } finally { settled = true; clearTimeout(t); hold.current.thinking = false; }
  }, [say]);

  /** Ask, listen, and ask again once. After that the replies are tapped, so nobody gets stuck. */
  const hear = useCallback(async <T extends { heard: string; pain: Pain }>(options: string[], ask: (said: Said) => Promise<T>, filler: LineId): Promise<T | null> => {
    const id = run.current;
    for (let tries = 0; tries < 3; tries++) {
      const said = await listen(options, tries > 1); if (id !== run.current) return null;
      if (!said && byTap.current) return null; // nobody tapped or raised a hand
      const r = said ? await think(ask(said), filler) : null; if (id !== run.current) return null;
      if (r?.heard) { if (!(await checkPain(r.pain, r.heard)) || id !== run.current) return null; if (r.pain === "none") return r; }
      setStory((s) => s && { ...s, heard: "", missed: true });
    }
    return null;
  }, [listen, think, checkPain]);

  /** A short voice job. The ride waits for it, so talking never costs fare. */
  const voiceTask = useCallback(async (title: string, who: Who, job: () => Promise<void>) => {
    if (hold.current.voice || hold.current.thinking) return;
    const id = run.current; hold.current.voice = true;
    setStoryWho(who); setStory({ stage: "speaking", heard: "", trust: null, options: [], mic: false, title });
    try { await job(); } catch (e) { console.warn(e); if (id === run.current) await say("order_none", true); }
    if (id !== run.current) return;
    hold.current.voice = false; setStory(null); setTalk(null);
  }, [say]);

  const pay = useCallback((amount: number) => {
    const g = game.current; if (!g) return;
    const id = ++payId.current; setPays((p) => [...p.slice(-4), { id, text: `+₹${amount}`, good: true }]); setTimeout(() => setPays((p) => p.filter((x) => x.id !== id)), 900);
    sfx.cheer(); emit.current(payVoice(g, amount));
  }, []);

  /** Say a set line out loud. One more try if it was too far off, then the ride goes on. */
  const shoutTask = useCallback((ask: LineId, line: LineId) => voiceTask(tr("Say it loud"), LINES[ask].who, async () => {
    const id = run.current; await say(ask, true);
    if (LINES[line].who !== "player" && id === run.current) await say(line, true);
    for (let tries = 0; tries < 2 && id === run.current; tries++) {
      setStory((s) => s && { ...s, say: lineText(line) });
      const r = await hear([lineText(line)], (said) => shout(said, line), "aunty_think"); if (!r || id !== run.current) return;
      setStory((s) => s && { ...s, stage: "speaking", heard: r.heard });
      if (r.ok) { pay(RIDE.shoutPay); await say("shout_ok", true); return; }
      if (tries === 0) await say("shout_try", true);
    }
  }), [voiceTask, say, hear, pay]);

  const actTask = useCallback((act: Act) => voiceTask(tr(ACTS[act][3]), LINES[ACTS[act][0]].who, async () => {
    const id = run.current, [line, best, plain] = ACTS[act], who = LINES[line].who; if (act === "announce") sfx.chime(); await say(line, true); if (id !== run.current) return;
    const r = await hear(says(best, plain), (said) => perform(said, act, STATIONS[3].name, prefs.gentle), "aunty_think"); if (!r?.reply || id !== run.current) return;
    setStory((s) => s && { ...s, stage: "speaking", heard: r.heard }); pay(RIDE.actPay[r.grade ?? "okay"]);
    if (act === "excuse" && game.current && r.heard.length > game.current.stats.bestExcuse.length) game.current.stats.bestExcuse = r.heard.slice(0, 140);
    setTalk({ who, text: r.reply.text }); await sayReply(who, r.reply);
  }), [voiceTask, say, hear, pay, prefs.gentle]);

  const hit = useCallback((big: string, small: string, good: boolean) => { const id = Date.now(); setStamp({ id, big, small, good }); setTimeout(() => setStamp((s) => (s?.id === id ? null : s)), 2400); if (good) sfx.cheer(); else sfx.bad(); }, []);

  /** Do what was asked, then answer out loud. */
  const respond = useCallback(async (r: TalkResult) => {
    const g = game.current, id = run.current; if (!g) return;
    if (r.action === "easier" || r.action === "harder") { tune(g, r.action === "easier" ? -2 : 2); setHud(snap(g)); await say(r.action === "easier" ? "cmd_easier" : "cmd_harder", true); return; }
    if (r.action === "change") { // the workout itself: the train keeps moving while the new list is written
      const p = await editPlan(r.heard, g.plan); if (id !== run.current) return;
      if (p.pain !== "none") { await checkPain(p.pain, r.heard); return; }
      if (!game.current) return;
      const doubts = (p.notes ?? []).map(noteText).join(" "), doubt = async () => { setTalk({ who: "aunty", text: doubts }); await wait(5000); setTalk((x) => (x?.text === doubts ? null : x)); };
      if (!p.items.length || p.changed === false) { await say("cmd_none", true); if (doubts && id === run.current) await doubt(); return; } // the workout stays as it was
      const next: Plan = { name: p.name || tr("My own workout"), items: p.items, rounds: p.rounds ?? g.plan?.rounds, coach: p.items.some((i) => i.rest) ? g.plan?.coach : undefined }; swapPlan(g, next); setPlan(next); save("plan", next); setHud(snap(g));
      sfx.chime(); setTimeout(() => setStamp((s) => (s?.id === -1 ? null : s)), 2400); setStamp({ id: -1, big: tr("New workout!"), small: next.items.map((i) => i.asked).join(", ").slice(0, 80), good: true });
      if (doubts && id === run.current) await doubt();
      return;
    }
    if (r.action === "pause" || r.action === "stop") { hush(); hold.current.paused = true; setPaused(true); return; }
    if (r.action === "water" && (g.phase === "warmup" || g.phase === "cooldown")) { sfx.chai(); sip.current = performance.now() + 8000; setTreat("water"); setTimeout(() => { if (performance.now() >= sip.current) setTreat((x) => (x === "water" && game.current?.phase !== "chai" ? null : x)); }, 8050); }
    if (r.action === "chai" || r.action === "water" || r.action === "express") { answered.current = !!r.reply; emit.current(buy(g, r.action)); answered.current = false; }
    if (!r.reply) return;
    chat.current = [...chat.current, { who: "player", said: r.heard }, { who: "aunty", said: r.reply.text }].slice(-6);
    const text = r.reply.text; live.mood = 0.4; setTalk({ who: "aunty", text }); await sayReply("aunty", r.reply); lastTalk.current = performance.now();
    if (id === run.current) setTalk((t) => (t?.text === text ? null : t));
  }, [say, checkPain]);

  /** "Ek chai do", "easy karo", "bas". Works at any time from the Talk button. */
  const commandTask = useCallback((vendor: boolean) => voiceTask(vendor ? tr("Order something") : tr("Ask or order anything, in any language"), vendor ? "conductor" : "aunty", async () => {
    const g = game.current!, id = run.current; if (vendor) await say("ask_order", true); if (id !== run.current) return;
    const talkNow = (said: Said) => ask(said, facts(g, progress), chat.current, false, prefs.gentle);
    let r: TalkResult | null = vendor ? await hear(says("opt_c1", "opt_c2", "opt_c7", "opt_c5"), command, "aunty_think") : await hear(signal.isDown() ? says("opt_c1", "opt_c7", "opt_c3") : says("opt_c6", "opt_c1", "opt_c7", "opt_c3"), signal.isDown() ? command : talkNow, "aunty_think"); if (!r || id !== run.current) return;
    if (vendor && r.action === "none" && r.heard !== lineText("opt_c5")) { r = await think(talkNow(r.heard), "aunty_think"); if (id !== run.current || !(await checkPain(r.pain, r.heard)) || id !== run.current) return; }
    setStory((s) => s && { ...s, stage: "speaking", heard: r.heard });
    if (r.action === "none" && !r.reply) await say(vendor ? "order_none" : "cmd_none", true); else await respond(r);
  }), [voiceTask, say, hear, respond, think, checkPain, progress, prefs.gentle]);

  /** The open mic: while the light is on, anything the player says during the workout reaches Aunty. The reps never stop for it. */
  useEffect(() => {
    if (screen !== "ride" || sample || micOff || !prefs.handsfree || !mic.current?.ready) return;
    let on = true; const sent: number[] = [], id = run.current;
    const free = () => { const h = hold.current, p = game.current?.phase; return on && id === run.current && !signal.isDown() && !document.hidden && !h.paused && !h.pain && !h.thinking && !h.voice && !isSpeaking() && p !== "argue" && p !== "question" && p !== "won" && p !== "lost"; };
    const loop = async () => {
      while (on && id === run.current && mic.current?.ready) {
        if (!free()) { setEar((e) => (e.state === "off" ? e : { state: "off", heard: "" })); await wait(150); continue; }
        setEar((e) => (e.state === "on" ? e : { state: "on", heard: "" }));
        const r = (openRec.current = mic.current.record(() => {}, true));
        const watch = setInterval(() => { if (!free()) r.cancel(); else if (r.talking()) setEar((e) => (e.state === "hearing" ? e : { state: "hearing", heard: "" })); }, 80);
        const clip = await r.done; clearInterval(watch); openRec.current = null;
        const now = performance.now(); while (sent.length && now - sent[0] > 60000) sent.shift();
        const g = game.current; if (!clip || !g || !free() || sent.length >= OPEN_MIC_PER_MIN) continue;
        sent.push(now); setEar({ state: "thinking", heard: "" });
        try {
          const a = await ask(clip, facts(g, progress), chat.current, true, prefs.gentle);
          if (!on || id !== run.current || !a.heard) continue;
          if (a.pain !== "none") { await checkPain(a.pain, a.heard); continue; } // pain is never dropped, whatever else is going on
          if (a.action === "ignore" || !free()) continue;
          setEar({ state: "thinking", heard: a.heard, lang: a.lang }); await respond(a);
        } catch (e) { console.warn(e); await wait(1500); }
      }
    };
    void loop();
    return () => { on = false; openRec.current?.cancel(); };
  }, [screen, sample, micOff, prefs.handsfree, prefs.gentle, progress, respond, checkPain]);

  /** The AI is offline: show one real argument from our typed tests, once in a ride and clearly labelled. The player can skip it with a hand or a tap. */
  const recorded = useCallback(async (kind: "seat" | "ticket") => {
    const id = run.current;
    if (prefs.gentle || shown.current.has(kind)) return say(kind === "seat" ? "aunty_lost" : "tc_lost", true); // the recording teases, so Gentle Aunty leaves it out
    shown.current.add(kind); let over = false; hands.current.reset(); options.current = [""];
    const skipped = new Promise<void>((r) => { pick.current = () => { over = true; r(); hush(); }; }), mine = pick.current, on = () => !over && id === run.current;
    setStory({ stage: "speaking", heard: "", trust: kind === "seat" ? 0.25 : null, options: [], mic: false, recorded: true });
    for (const b of EXAMPLES[kind]) {
      while (on() && (hold.current.paused || hold.current.pain)) await wait(200);
      if (!on()) break;
      if ("line" in b) { await Promise.race([say(b.line, true), skipped]); continue; }
      setTalk({ who: b.who, text: lang() === "hi-IN" ? b.speech : b.text });
      if (b.who === "player") { await Promise.race([wait(1400 + b.text.length * 35), skipped]); continue; } // nobody voices the player
      const { trust, verdict } = b; setStory((s) => s && { ...s, trust: trust ?? s.trust, mark: verdict }); if (verdict) live.mood = verdict === "Seat won!" ? 0.8 : -0.6;
      await Promise.race([sayAloud(b.who, b.text, b.speech), skipped]); await Promise.race([wait(500), skipped]);
    }
    if (pick.current === mine) pick.current = null;
  }, [say, prefs.gentle]);

  const seatFight = useCallback(async () => {
    const g = game.current!, id = run.current, alive = () => id === run.current;
    const past: { who: string; said: string }[] = [];
    let won = false, extra = 0, excuse = "";
    live.mood = -0.6; setStoryWho("aunty"); setStory({ stage: "speaking", heard: "", trust: 0.25, options: [], mic: false, title: tr("A good reason wins the seat. A bad one adds squats.") });
    let off = signal.isDown(); if (!off) await say("aunty_seat", true); if (!alive()) return;
    for (let round = 0; round < 2 && !off; ) {
      try {
        const r = await hear(auntyOptions(), (said) => argue(said, past, prefs.gentle, squatting.current), "aunty_think"); if (!alive()) return;
        if (!r?.reply) break;
        if (r.heard.length > excuse.length) excuse = r.heard;
        past.push({ who: "player", said: r.heard }, { who: "aunty", said: r.reply.text });
        live.mood = r.verdict === "convinced" ? 0.9 : r.verdict === "rejected" ? -1 : -0.3;
        setStory((s) => s && { ...s, stage: "speaking", heard: r.heard, trust: r.trust ?? s.trust });
        if (r.verdict === "convinced") hit(tr("Seat won!"), extra ? tr("Your squats are forgiven, and ₹{n} is yours", { n: RIDE.argueBonus }) : tr("Your words earned ₹{n}", { n: RIDE.argueBonus }), true); else if (r.verdict === "rejected") hit(tr("+2 squats"), tr("Aunty did not buy that excuse"), false);
        setTalk({ who: "aunty", text: r.reply.text }); await sayReply("aunty", r.reply); if (!alive()) return;
        round++;
        if (r.verdict === "convinced") { won = true; break; }
        if (r.verdict === "rejected") extra += 2;
      } catch { if (!alive()) return; extra = 0; off = signal.isDown(); if (!off) await say("aunty_lost", true); break; }
    }
    if (off) await recorded("seat");
    if (!alive()) return;
    if (g.task.kind === "hold" && g.task.heldMs >= g.task.needMs) g.wallet += RIDE.taskBonus * 2;
    live.mood = won ? 0.8 : 0.1; setTalk(null); setStory(null);
    emit.current(resolveStory(g, { won, extra: won ? 0 : extra, move: "squat", excuse }));
    if (won) sfx.win();
  }, [say, hear, hit, recorded, prefs.gentle]);

  const jhoothPakda = useCallback(async () => {
    const g = game.current!, id = run.current, alive = () => id === run.current;
    const claims: Claim[] = ticket?.from ? [{ topic: "boarding_station", claim: `The ticket shown says from ${ticket.from}${ticket.to ? ` to ${ticket.to}` : ""}` }] : [];
    let asked = lineText("tc_open"), caught = false, talked = false, excuse = "", ok = true;
    setGuest("tc"); setStoryWho("tc"); setStory({ stage: "speaking", heard: "", trust: null, options: [], mic: false, title: tryout.current ? tr("Try lying. Change your answer when he asks again.") : tr("He remembers every answer. A lie costs 3 lunges.") });
    await wait(500); let off = signal.isDown(); if (!off) await say("tc_open", true); if (!alive()) return;
    for (let round = 0; round < 3 && !off; ) {
      const o = tcOptions(), last = round === 2;
      try {
        const r = await hear(last ? [o[1], o[0], o[2]] : o, (said) => question(said, claims, asked, last), "tc_think"); if (!alive()) return;
        if (!r?.reply) break;
        if (r.claim) { claims.push(r.claim); talked = true; }
        if (r.heard.length > excuse.length) excuse = r.heard;
        setStory((s) => s && { ...s, stage: "speaking", heard: r.heard });
        if (r.result === "contradiction") { sfx.whistle(); hit(tr("Lie caught!"), tr("+3 lunges"), false); }
        asked = r.reply.text; setTalk({ who: "tc", text: r.reply.text }); await sayReply("tc", r.reply); if (!alive()) return;
        round++;
        if (r.result === "contradiction") { caught = true; break; }
      } catch { if (!alive()) return; ok = false; off = signal.isDown(); if (!off) await say("tc_lost", true); break; }
    }
    if (off) { ok = false; await recorded("ticket"); }
    if (!alive()) return;
    if (ok) await say(caught ? "tc_caught" : "tc_ok", true);
    if (!alive()) return;
    setTalk(null); setStory(null); setGuest("coach");
    emit.current(resolveStory(g, { won: ok && !caught && talked, extra: caught ? 3 : 0, move: "lunge", excuse }));
  }, [say, hear, hit, recorded, ticket]);

  const handle = useCallback((events: GameEvent[]) => {
    const g = game.current; if (!g) return;
    const float = (text: string, good: boolean) => { const id = ++payId.current; setPays((p) => [...p.slice(-4), { id, text, good }]); setTimeout(() => setPays((p) => p.filter((x) => x.id !== id)), 900); };
    for (const e of events) switch (e.type) {
      case "rep": if (e.good) { posture.current.goodRep(); sfx.coin(g.combo); missed.current = null; if (e.pay) float(`+₹${Math.round(e.pay * 10) / 10}`, true); setMiss(null); } else {
        sfx.bad(); const why = e.why ?? "low", goal = goalOf(g.task), angle = goal && g.task.kind === "reps" && e.deg !== null && e.deg !== undefined && !isFull(g.task.move, e.deg, g.level); // a number only when the number is the problem
        setMiss({ id: ++payId.current, why, detail: angle ? tr(goal.deep === "low" ? "You reached {a}°. It needs {b}° or less" : "You reached {a}°. It needs {b}° or more", { a: e.deg!, b: goal.full[g.level] }) : "" }); posture.current.badRep(why); missed.current = { fault: why, side: g.counter.side, until: performance.now() + 3500 };
        const id = payId.current; setTimeout(() => setMiss((m) => (m?.id === id ? null : m)), 3500);
      } break;
      case "task_done": sfx.win(); break;
      case "inspect": sfx.whistle(); live.mood = -0.4; void say("tc_form", true); break;
      case "inspect_ok": sfx.cheer(); float(`+₹${RIDE.inspect.pay}`, true); void say("tc_form_ok", true).then(() => setGuest("coach")); break;
      case "inspect_fail": sfx.bad(); float(`-₹${RIDE.inspect.fine}`, false); void say("tc_form_bad", true).then(() => setGuest("coach")); break;
      case "voice": if (!signal.isDown()) void actTask(POOL[(progress.rides + (g.leg ? 1 : 0)) % POOL.length]); break;
      case "chai_over": setTreat(null); setGuest("coach"); break;
      case "pose_ok": sfx.cheer(); float(`+₹${e.rush ? RIDE.rush.pay : RIDE.posePay}`, true); live.mood = 0.7; void say(g.stats.poses % 2 ? "aunty_pose_ok" : "aunty_pose_ok2"); break;
      case "pose_missed": sfx.bad(); if (e.rush) float(`-₹${RIDE.rush.fine}`, false); void say(turns.current++ % 2 ? "aunty_pose_bad2" : "aunty_pose_bad"); break;
      case "streak": sfx.cheer(); live.mood = 0.9; void say(STREAK[turns.current++ % STREAK.length]); break;
      case "rest": setMiss(null); sfx.chime(); if (e.fresh || !g.steps.length) void say(startLine(g), true); else void say(turns.current++ % 2 ? "coach_rest2" : "coach_rest"); break;
      case "next": setMiss(null); if (g.leg > 0) void say(startLine(g), true); break; // on the first leg the shout comes first
      case "set": { sfx.whistle(); const id = ++payId.current; setStamp({ id, big: tr("Go!"), small: "", good: true }); setTimeout(() => setStamp((s) => (s?.id === id ? null : s)), 800); if (e.last) void say("coach_last"); else if (g.steps[g.stepNo]?.of > 1) void say("coach_go"); break; }
      case "held": sfx.coin(0); float(`+₹${e.pay}`, true); break;
      case "half": void say("hold_half"); break;
      case "slowing": if (g.task.kind === "hold") { void say(g.task.hold === "plank" ? "plank_ready" : "fix_low_g", true); break; }
        live.mood = -0.5; if (!isSpeaking() && !openRec.current?.talking()) { const list = prefs.gentle ? IDLE_KIND : IDLE; void say(list[(e.n - 1) % list.length], true); } break;
      case "broke": sfx.whistle(); void say("con_broke", true); break;
      case "saved": void say("con_saved", true); break;
      case "lost": sfx.lose(); void sayLine("con_thrown"); setTimeout(() => { if (game.current === g) finish("card"); }, 2600); setTalk({ who: "conductor", text: lineText("con_thrown") }); break;
      case "won": finish("card"); break;
      case "station": {
        sfx.brake(); setTimeout(sfx.doors, 1500);
        const id = run.current, go = (job: () => void, ms = 1900) => { setTimeout(() => { if (id !== run.current) return; if (hold.current.paused) go(job, 500); else job(); }, ms); };
        setTreat(null); setGuest("coach");
        // A fresh line from the real numbers of this ride, fetched while the train brakes.
        const line = e.index < LEGS ? Promise.race([roast("station", facts(g, progress), told.current, prefs.gentle).then((r) => r.reply, () => null), wait(4500).then(() => null)]) : null;
        const chapter = async () => { if (e.index < LEGS) await say(`ch_${e.index + 1}` as LineId, true); };
        const recap = async () => { const r = await line; if (!r || id !== run.current) return; told.current = [...told.current, { who: "aunty", said: r.text }].slice(-6); setTalk({ who: "aunty", text: r.text }); await sayReply("aunty", r); setTalk((t) => (t?.text === r.text ? null : t)); };
        const task = () => (e.index === 1 ? commandTask(true) : e.index === 2 && !signal.isDown() ? actTask(progress.rides % 2 ? POOL[(progress.rides + 2) % POOL.length] : "announce") : shoutTask("ask_twister", "twister"));
        if (e.index >= LEGS) go(() => void say("aunty_finish", true).then(() => { if (id === run.current) return say(ladoosOf(g) === RIDE.ladoos ? "end_full" : "end_some", true); }).then(() => { if (id === run.current) return shoutTask("ask_home", "shout_home"); }).then(() => { if (id === run.current && sample) void say("sample_end", true); }));
        else go(() => void chapter().then(() => { if (id === run.current) return recap(); }).then(() => { if (id === run.current) void task(); }));
        break;
      }
      case "leg": {
        setTreat(null);
        const id = run.current, go = () => { if (id !== run.current) return; sfx.horn(); setTimeout(() => { if (id !== run.current) return; sfx.chime(); setTimeout(() => { if (id === run.current) void say(`ann_${Math.min(4, e.index + 1)}` as LineId, true).then(() => { if (id === run.current && e.index === 0 && g.phase === "ride" && g.task.kind === "reps" && !g.task.done) void say(startLine(g), true); }); }, 1300); }, 1500); };
        if (e.index === 0) void shoutTask("ask_train", "shout_train").then(go); else go();
        break;
      }
      case "rush": sfx.whoosh(); void say("con_rush", true); break;
      case "bought":
        if (e.item !== "water") sfx.till();
        if (e.item !== "express") { setTimeout(sfx.chai, 500); live.treatLeft = 1; setTreat(e.item); setGuest(e.item === "chai" ? "chai" : "coach"); }
        if (!answered.current) void say(e.item === "express" ? "con_express" : e.item === "water" ? "aunty_water" : "aunty_chai", true);
        break;
      case "too_poor": sfx.bad(); if (!answered.current) void say("con_nopaisa"); break;
      case "argue": void seatFight(); break;
      case "question": void jhoothPakda(); break;
    }
    setHud(snap(g));
  }, [say, finish, seatFight, jhoothPakda, shoutTask, actTask, commandTask, progress, prefs.gentle, sample]);

  useEffect(() => { emit.current = handle; }, [handle]);

  const talkNow = useCallback(() => {
    const g = game.current; if (!g || (g.phase !== "ride" && g.phase !== "station" && g.phase !== "rest") || hold.current.paused) return;
    void commandTask(false);
  }, [commandTask]);
  const purchase = useCallback((i: Item) => { if (game.current) handle(buy(game.current, i)); }, [handle]);
  const pause = useCallback((on: boolean) => { hold.current.paused = on; setPaused(on); if (on) hush(); }, []);

  const micRef = useCallback(() => mic.current, []);
  const muteMic = useCallback((off: boolean) => { deaf.current = off; setMicOff(off); mic.current?.mute(off); if (off) { rec.current?.cancel(); openRec.current?.cancel(); setEar({ state: "off", heard: "" }); } }, []);
  /** Also works for someone who began without a mic: the browser asks for it now. */
  const turnMic = async (on: boolean) => {
    if (on && !mic.current?.ready) { const m = new Mic(), id = run.current; try { await m.open(); } catch { return m.close(); } if (id !== run.current) return m.close(); mic.current = m; }
    muteMic(!on);
  };

  const start = async (isSample: boolean, scenes = false) => {
    tryout.current = scenes; setTrying(scenes); chat.current = []; told.current = []; shown.current.clear();
    setError(""); setSample(isSample); setStatus(scenes ? "Allow the mic to argue out loud, or block it to tap your replies" : "Opening the doors"); setScreen("loading"); audio();
    preload(["ask_train", "shout_ok", "shout_try", "ann_1", "aunty_welcome", "aunty_slow", "aunty_half", "aunty_streak", "aunty_seat", "tc_open"]);
    const id = run.current;
    try {
      muteMic(prefs.quiet);
      if (scenes && !prefs.quiet) { mic.current = new Mic(); await mic.current.open().catch(() => { mic.current = null; }); }
      if (!isSample) {
        if (!prefs.quiet) { mic.current = new Mic(); await mic.current.open().catch(() => { mic.current = null; }); } // no mic: tap replies appear instead
        const t = new PoseTracker(); tracker.current = t; await t.open(setStatus);
      }
      if (id !== run.current) return;
      if (!mic.current) muteMic(true);
      const g = newGame(prefs.level, soreOf(prefs), isSample ? 0 : progress.adjust, !isSample && plan.items.length ? plan : null);
      if (prefs.gentle || isSample) g.inspectCoolMs = Infinity; // Gentle Aunty keeps the ticket checker away too
      if (isSample) { g.leg = Math.min(LEGS - 1, Math.max(0, Number(new URLSearchParams(location.search).get("leg")) || 0)); boardNow(g, scenes ? 60 : 9); stand.current = SAMPLE_STAND; } else { stand.current = null; fit.current = new Fitter(); posture.current = new Posture(); angles.current = new Angles(); preload(FIX_LINES.filter((k) => prefs.gentle ? k.endsWith("_g") : !k.endsWith("_g"))); }
      warnUntil.current = 0; missed.current = null; setForm(null); setMiss(null);
      if (!isSample && prefs.skipWarmup) boardNow(g);
      game.current = g; live.broke = false; live.mood = 0; live.speed = 0;
      setGuest("coach"); setHud(snap(g)); setScreen(isSample ? "ride" : "calibrate");
      if (scenes) { g.phase = "station"; g.leg = 1; const mine = run.current; setTimeout(() => { if (mine === run.current) emit.current(startScene(g, 1)); }, 2200); }
      else if (isSample) { const mine = run.current; setTimeout(() => { if (mine === run.current) void say("sample_hi", true); }, 1200); }
    } catch (e) {
      console.warn(e); cleanup();
      setError(cameraProblem(e));
      setScreen("setup");
    }
  };

  // The one loop: read the body, move the game, draw the 2D layer.
  useEffect(() => {
    if (screen !== "calibrate" && screen !== "ride") return;
    const st = (stage.current = new Stage(canvas.current!)), actor = new SamplePlayer(), b = (beat.current ??= new Beat());
    if (screen === "ride") b.start();
    if (sample && !tryout.current) st.colours = BLUES; // "Argue with Aunty" keeps the colours of a real ride
    let acting = SPECS.stand, explained = false, raf = 0, last = performance.now(), hudAt = 0, beepAt = 0, shown = SPECS.stand, shoppedLeg = -1, legless = 0, sceneMs = 0, arms = "";
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(100, now - last); last = now;
      const g = game.current; if (!g || !canvas.current) return;
      const t = tracker.current; let body: Body | null = null;
      if (t) body = t.read(now); else if (sample) { const w = hold.current; acting = actor.next(g, w.paused ? 0 : dt, w.pain || w.thinking || w.voice); body = shapeToBody(buildShape(acting, SAMPLE_STAND)); }
      st.begin();
      const aspect = t ? t.aspect : canvas.current!.width / canvas.current!.height;
      if (!sample) st.view = viewFor(canvas.current!.clientWidth, canvas.current!.clientHeight);
      if (t) { if (screen === "ride" && body && stand.current && g.task.kind !== "hold") st.ground(stand.current, aspect); st.player(t, screen === "ride" && !!stand.current && stand.current.footY > 0.97); }

      if (screen === "calibrate") {
        const guide: Stand = { cx: aspect / 2, footY: 0.92, kneeY: 0.72, hipY: 0.52, shoY: 0.26, noseY: 0.15, hipW: 0.1, shoW: 0.17, leg: 0.4, torso: 0.26, arm: 0.28, stance: 0.05 };
        const f = fit.current, { outline, ok, done } = f.first(body, dt, guide);
        st.outline(buildShape(SPECS.stand, outline), aspect, { ok: ok ? { hips: true, armLu: true, armLf: true, armRu: true, armRf: true } : {}, fill: f.filled });
        if (body) st.points(body, aspect, false);
        if (t) angles.current.update(t.world, dt, ok);
        if (now - hudAt > 150) { hudAt = now; setStatus(!body ? "Step back until your whole body fits" : !visible(body) ? "I can't see your legs. Step back or tilt the camera down" : !f.feetIn && !f.noFeet ? "Tilt the camera down to show your feet" : ok ? (f.noFeet ? "No feet in view, but we can play. Hold still" : "Hold still") : standingStraight(body, f.feetIn) ? "Good spot. Now stand still" : "Stand tall and face the camera"); }
        if (done) { stand.current = f.stand; if (t) t.locked = true; sfx.win(); setScreen("ride"); // first hello, then the story, then what to do
          const id = run.current, first = g.phase; void (async () => { for (const l of ["aunty_welcome", "ch_1", "warm_up"] as const) if (id === run.current && g.phase === first && (l !== "warm_up" || first === "warmup")) await say(l, true); })();
        }
        return;
      }

      const h = hold.current, frozen = h.paused || h.pain || h.thinking || h.voice;
      // Keep the outline on the player, except while they are meant to be holding a squat.
      const planking = g.task.kind === "hold" && g.task.hold === "plank" && (g.phase === "ride" || g.phase === "rest"), jumping = g.task.kind === "reps" && g.task.move === "jump";
      if (t) t.loose = planking;
      const low = g.phase === "argue" || g.task.kind === "hold" || jumping || (g.task.kind === "pose" && !!SPECS[g.task.pose].drop), placed = sample ? live.sampleStand : fit.current.follow(planking ? null : body, jumping ? dt * 0.15 : dt, !low); // lying down is not a new size, and a jump is not a step
      angles.current.update(t ? t.world : body && lift(body, SAMPLE_STAND), dt, !sample && !!body && fit.current.calm && !low && standingStraight(body, fit.current.feetIn));
      const task = g.task;
      if (!sample) stand.current = fit.current.stand;
      // Too far away to tap: a raised hand picks one of the two replies on the screen.
      if (pick.current && !sample && !h.paused && !h.pain) {
        const side = hands.current.next(body, dt);
        if (side !== null) { sfx.till(); shopHold.current = { item: side ? "express" : "chai", ms: -99999 }; pick.current(options.current[side] ?? options.current[0]); } // the same raised hand must not buy anything afterwards
      } else hands.current.reset();
      const up = hands.current.now, mark = up ? `${up.side}${Math.round(up.fill * 12)}` : ""; if (mark !== arms) { arms = mark; setRaise(up); }
      if (!frozen) {
        const ev = step(g, dt, body, stand.current, angles.current.now);
        for (const e of ev) if (e.type === "rep") { const deg = e.deg ?? null, goal = goalOf(task); if (deg !== null && goal && e.good && g.phase !== "warmup" && task.kind === "reps") noteAngle(g, task.move, deg, goal.deep); }
        if (ev.length) handle(ev);
        const fix = posture.current.watch(g, body, stand.current, dt, !isSpeaking() && !openRec.current?.talking() && now - lastTalk.current > 1500, prefs.gentle, angles.current.now);
        if (fix && posture.current.risk) { warnUntil.current = now + 4500; sfx.bad(); }
        if (fix === "fix_ease") tune(g, -2);
        if (fix) { live.mood = fix === "fix_done" ? 0.8 : -0.6; const first = sample && fix === "fix_done" && !explained; explained ||= first; void say(first ? "sample_ok" : fix, true); }
        // The talking-only visit: Seat Fight, a few of the squats it earned, then the ticket checker, then the scorecard.
        if (tryout.current && g.phase === "ride" && g.storyDone && (sceneMs += dt) > 7000) { sceneMs = 0; if (g.leg === 1) handle(startScene(g, 2)); else finish("card"); return; }
        if (sample && !tryout.current && g.phase === "ride" && g.leg !== shoppedLeg && g.wallet >= 100) { shoppedLeg = g.leg; purchase(g.leg === 2 ? "chai" : "express"); } // so the sample shows the shop too
        const helped = g.phase === "ride" && g.idleN >= RIDE.nudge.helpAfter && canSkip(g) && !(g.task.kind === "reps" && g.task.move === "reach") && g.task.kind !== "pose";
        if ((g.phase === "warmup" || helped) && body && !sample) { // hands-free skip: both hands above the head
          const up = body.lWri.y < body.nose.y && body.rWri.y < body.nose.y && body.lWri.v > 0.5 && body.rWri.v > 0.5, s = shopHold.current;
          if (!up) shopHold.current = { item: null, ms: 0 }; else if ((s.ms += dt) > 1500) { shopHold.current = { item: null, ms: 0 }; handle(helped ? skipTask(g) : skipPhase(g)); }
        }
        if (g.phase === "station" && body && !sample) { // hands-free: one hand up for 1.2 s to shop, both hands to talk
          const l = body.lWri.y < body.nose.y, r = body.rWri.y < body.nose.y, want = l && r ? "talk" : l ? "chai" : r ? "express" : null;
          const s = shopHold.current; if (want && want === s.item) { s.ms += dt; if (s.ms > 1200) { s.ms = -99999; if (want === "talk") talkNow(); else purchase(want); } } else shopHold.current = { item: want, ms: 0 };
        }
      }
      if (game.current !== g) return;
      live.speed += ((frozen ? 0 : speedOf(g)) - live.speed) * (1 - Math.exp(-dt / 450));
      live.broke = g.brokeMs !== null; b.speed = frozen ? 0 : speedOf(g); b.combo = g.combo; b.on = g.phase === "ride";
      live.coach = sample ? acting : coachSpec(g, now);
      if (body && stand.current) squatting.current = hipDrop(body, stand.current) > SQUAT_BAR.easy;
      live.treatLeft = g.phase === "chai" ? 1 - g.phaseMs / (RIDE[g.treat].seconds * 1000) : g.phase === "station" ? 1 - Math.max(0, g.phaseMs) / (RIDE.stationSeconds * 1000) : Math.max(0, (sip.current - now) / 8000);
      const urgent = g.brokeMs !== null ? g.brokeMs : g.task.kind === "pose" && g.phase === "ride" ? g.task.leftMs : g.phase === "countdown" ? 1000 : g.phase === "rest" && g.restMs - g.phaseMs < 3200 ? 1000 : Infinity;
      if (!frozen && urgent < 10000 && now - beepAt > (urgent < 4000 ? 500 : 1000)) { beepAt = now; if (g.brokeMs !== null) sfx.heart(); sfx.beep(urgent < 4000); }

      const target = targetSpec(g), base = placed;
      if (target && base && !frozen && !(g.phase === "ride" && !g.inFrame)) {
        shown = mix(shown, target, 1 - Math.exp(-dt / 110));
        st.outline(buildShape(shown, base), aspect, { ok: g.task.kind === "pose" ? g.ok : {}, fill: g.task.kind === "reps" ? 0 : g.task.heldMs / g.task.needMs });
      }
      const risky = now < warnUntil.current;
      // Where the mistake is: this rep's last one, what stops the hold, or what is wrong right now.
      const shape = sample ? live.sampleStand && shapeToBody(buildShape(acting, live.sampleStand)) : body;
      if (shape && !tryout.current) st.points(shape, aspect, true);
      const slip = missed.current && now < missed.current.until ? missed.current : null, watching = !frozen && (g.phase === "ride" || g.phase === "warmup"), size = sample ? live.sampleStand : stand.current;
      const wrong = !watching ? null : slip?.fault ?? (g.task.kind === "hold" && g.phase === "ride" ? g.fault : null) ?? posture.current.live;
      if (shape && size && wrong && !(wrong === "shape" && g.task.kind === "hold")) st.mark(markOf(wrong, shape, size, slip ? slip.side : g.counter.side, g.ok), shape, aspect, now);
      if (body && shape && !frozen && (g.phase === "ride" || g.phase === "warmup" || g.phase === "argue")) st.angles(shape, aspect, labels(angles.current, g.task, sample ? shape : body, g.level), risky);
      legless = body && !sample && !frozen && !planking && !visible(body, ["lHip", "rHip", "lKne", "rKne"]) ? legless + dt : 0;
      if (now - hudAt > 100) { hudAt = now; setHud(snap(g)); setLegsLost(legless > 1200);
        const goal = goalOf(g.task), at = goal && working(g.task.kind === "reps" ? g.task.move : "sit", angles.current.now, g.counter.side), risk = risky && posture.current.risk ? RISK[posture.current.risk]! : "", live = watching ? posture.current.live : null;
        setForm(goal ? { name: goal.name, now: at === null ? null : Math.round(at), good: goal.full[g.level], deep: goal.deep, risk, live } : risk || live ? { name: "", now: null, good: 0, deep: "low", risk, live } : null);
      }
    };
    raf = requestAnimationFrame(frame);
    const hide = () => { if (document.hidden && screen === "ride") pause(true); };
    const key = (e: KeyboardEvent) => { if (e.target instanceof HTMLInputElement || document.querySelector("[popover]:popover-open")) return; if (e.key === "3") purchase("water"); if (e.key === "1") purchase("chai"); if (e.key === "2") purchase("express"); if (e.key === "v") talkNow(); if (e.key === "p" || e.key === "Escape") pause(true); };
    document.addEventListener("visibilitychange", hide); addEventListener("keydown", key);
    return () => { cancelAnimationFrame(raf); stage.current = null; b.stop(); document.removeEventListener("visibilitychange", hide); removeEventListener("keydown", key); };
  }, [screen, sample, handle, pause, purchase, say, talkNow, finish, prefs.gentle]);

  // The landing page's sample link opens the sample ride straight away.
  const auto = useRef(false);

  useEffect(() => { const id = setTimeout(() => void getTour().catch(() => {}), 3000); return () => clearTimeout(id); }, []); // ready before anyone presses Start
  const seen = () => load<Record<Mode, boolean>>("tour", { ride: false, story: false, duo: false });
  const openStory = (isSample: boolean) => { setError(""); audio(); setSaga({ sample: isSample, no: 0 }); };
  const learn = (mode: Mode, before: boolean, code: string | null = null) => { const s = seen(); setError(""); audio(); setGuest("coach"); setTour({ mode, before, knows: before && (Object.keys(s) as Mode[]).some((m) => m !== mode && s[m]), code }); setScreen("tour"); };
  /** The first ride in each mode starts with the tour. Skipping it counts as seen, and it stays in the lobby. */
  const go = (mode: Mode, code: string | null) => { if (mode === "story") openStory(false); else if (mode === "duo") { setError(""); audio(); setDuo({ code }); } else void start(false); };
  const board = (mode: Mode, code: string | null = null) => { if (!seen()[mode]) learn(mode, true, code); else go(mode, code); };
  const endTour = () => { const now = tour!; save("tour", { ...seen(), [now.mode]: true }); setTour(null); setScreen("setup"); if (now.before) go(now.mode, now.code); };
  useEffect(() => { const q = new URLSearchParams(location.search); if (!auto.current && (q.has("sample") || q.has("try") || q.has("story") || q.has("tour"))) { auto.current = true; if (q.has("tour")) { void Promise.resolve().then(() => learn(q.get("tour") === "story" ? "story" : q.get("tour") === "duo" ? "duo" : "ride", false)); return; } if (q.has("story")) { void Promise.resolve().then(() => setSaga({ sample: true, no: 0 })); return; } void Promise.resolve().then(() => start(true, q.has("try"))); } });

  const endStory = useCallback((why?: string) => { if (why !== "again") setError(why ?? ""); setSaga((s) => (why === "again" && s ? { ...s, no: s.no + 1 } : null)); }, []);
  const endDuo = useCallback((why?: string) => { setError(why ?? ""); setDuo(null); }, []);
  if (duo) return <DuoRide prefs={prefs} code={duo.code} progress={progress} onProgress={setProgress} onExit={endDuo} />;
  if (saga) return <StoryRide key={saga.no} prefs={prefs} sample={saga.sample} intro={saga.no === 0} progress={progress} onProgress={setProgress} onExit={endStory} />;

  const setup = screen === "setup" && <Setup onDuo={(code) => board("duo", code)} onStory={(s) => (s ? openStory(true) : board("story"))} onTour={(m, code) => learn(m, false, code)} offline={offline} prefs={prefs} set={change} progress={progress} onStart={(s, scenes) => (s ? void start(s, scenes) : board("ride"))} plan={plan} onPlan={changePlan} error={error && tr(error)} ticket={ticket} onTicket={setTicket} />;
  if (screen === "unwell" || screen === "urgent") return <UnwellScreen urgent={screen === "urgent"} onHome={() => setScreen("setup")} />;
  if (screen === "card" && final) return <Scorecard g={final} progress={progress} before={before} sample={sample} gentle={prefs.gentle} onAgain={() => setScreen("setup")} />;
  const station = STATIONS[Math.min(LEGS, (hud?.leg ?? 0) + 1)];
  return (
    <main className="play fixed inset-0 overflow-hidden bg-ink">
      <RideScene next={`अगला स्टेशन  ${station.name.toUpperCase()}`} guest={guest} sample={sample || screen === "tour"} duo={screen === "tour" && tour?.mode === "duo"} treat={treat} lobby={screen === "setup"} />{setup}<canvas ref={canvas} aria-hidden className={`absolute inset-0 z-10 size-full ${setup ? "hidden" : ""}`} />
      {screen === "tour" && tour && <Tour mode={tour.mode} joins={!!tour.code} gentle={prefs.gentle} level={prefs.level} knows={tour.knows} before={tour.before} onDone={endTour} />}
      {screen === "ride" && legsLost && <p role="alert" className="glass khand absolute inset-x-0 top-1/3 z-20 mx-auto w-fit max-w-[90%] px-8 py-4 text-center text-4xl font-bold text-cream max-md:text-xl">{tr("I can't see your legs. Step back or tilt the camera down")}</p>}
      {screen === "loading" && <div className="absolute inset-0 z-20 grid place-items-center bg-ink/55 text-center text-cream"><div><div aria-hidden className="mx-auto mb-6 flex h-1.5 w-56 overflow-hidden rounded-full bg-cream/20"><i className="loadbar h-full w-1/3 rounded-full bg-signal" /></div><p role="status" className="khand px-6 text-4xl font-bold max-md:text-2xl">{tr(status)}</p></div></div>}
      {screen === "calibrate" && <div className="hud absolute inset-x-0 top-5 z-20 text-center text-cream max-md:top-3"><p role="status" className="glass khand mx-auto w-fit max-w-[92%] px-7 py-3 text-4xl font-bold max-md:px-4 max-md:py-2 max-md:text-xl">{tr(status)}</p><button className="btn btn-paper fixed bottom-5 right-5 max-md:bottom-3 max-md:right-3" onClick={() => { cleanup(); setScreen("setup"); }}>{tr("Go back")}</button></div>}
      {screen === "ride" && hud && <Hud offline={offline} miss={miss} onSkipTask={() => { if (game.current) { handle(skipTask(game.current)); } }} sound={<AudioBar speakerOnly={sample && !trying} mic={micRef} micOn={!micOff} onMic={(on) => void turnMic(on)} />} s={hud} form={form} talking={!!story} ear={ear} pays={pays} sample={sample} onBuy={purchase} onTalk={talkNow} onPause={() => pause(true)} onSkip={() => { if (game.current) handle(skipPhase(game.current)); }} />}
      {screen === "ride" && hud && hud.express > 0 && <Express />}
      {screen === "ride" && !story && <Bubble talk={talk} low={sample && !trying} />}
      <Stamp mark={stamp} />
      {story && <ArguePanel squat={hud?.phase === "argue" ? hud.task : null} talk={talk} raise={raise} story={story} who={storyWho} level={micLevel} onPick={(t) => pick.current?.(t)} onDone={() => rec.current?.stop()} />}
      {paused && <PauseDialog facts={hud && [[time(todayOf(progress).ms + (sample ? 0 : hud.rideMs)), tr("Today so far")], [`${hud.points}`, tr("points")], [`₹${hud.wallet}`, tr("for your fare")]]} onResume={() => pause(false)} onUnwell={() => finish("unwell", true)} onEnd={() => finish("card")} />}
      {pain && <PainDialog heard={pain} onExcuse={() => painAnswer.current?.(false)} onReal={() => painAnswer.current?.(true)} />}
    </main>
  );
}
