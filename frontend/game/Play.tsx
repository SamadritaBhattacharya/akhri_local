"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { SPECS, buildShape, mix, visible, standingStraight, SAMPLE_STAND, type Body, type Stand } from "@/core/body";
import { Fitter } from "@/core/fit";
import { FIX_LINES, Posture } from "@/core/posture";
import { RIDE, STATIONS } from "@/core/config";
import { LEGS, buy, newGame, resolveStory, skipPhase, speedOf, step, type Game, type GameEvent, type Item } from "@/core/engine";
import { LINES, type LineId, type Who } from "@/core/lines";
import { sampleBody, sampleSpec, targetSpec } from "@/core/sample";
import { PREFS, PROGRESS, afterRide, load, save, type Prefs, type Progress } from "@/core/save";
import { live } from "@/three/live";
import type { Guest } from "@/three/RideScene";
import { argue, question, type Claim, type Pain, type Said } from "./api";
import { PainDialog, PauseDialog, Scorecard, UnwellScreen } from "./Dialogs";
import { ArguePanel, Bubble, Hud, snap, type Snap, type Story, type Talk } from "./Hud";
import { PoseTracker, TrackerError } from "./pose";
import { Setup } from "./Setup";
import { Beat, audio, sfx } from "./sound";
import { Stage } from "./stage";
import { Mic, hush, isSpeaking, preload, sayLine, sayReply } from "./voice";

const RideScene = dynamic(() => import("@/three/RideScene"), { ssr: false });
type Screen = "setup" | "loading" | "calibrate" | "ride" | "card" | "unwell" | "urgent";

const AUNTY_OPTIONS = ["Aunty, subah 6 baje ki train pakdi thi, tab se seat nahi mili.", "Seat do, agle station pe chai meri taraf se.", "Seat meri hai!"];
const TC_OPTIONS = ["Churchgate se aa rahe hain, ghar jaana hai.", "Dadar se aa rahe hain, dost ki shaadi hai.", "Yaad nahi, sir."];
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export default function Play() {
  const [screen, setScreen] = useState<Screen>("setup");
  const [prefs, setPrefs] = useState<Prefs>(PREFS);
  const [legsLost, setLegsLost] = useState(false);
  const [progress, setProgress] = useState<Progress>(PROGRESS);
  const [error, setError] = useState(""); const [status, setStatus] = useState("");
  const [sample, setSample] = useState(false);
  const [hud, setHud] = useState<Snap | null>(null);
  const [talk, setTalk] = useState<Talk>(null); const [guest, setGuest] = useState<Guest>("conductor");
  const [story, setStory] = useState<Story>(null); const [storyWho, setStoryWho] = useState<Who>("aunty");
  const [micLevel, setMicLevel] = useState(0);
  const [paused, setPaused] = useState(false); const [pain, setPain] = useState("");
  const [pays, setPays] = useState<{ id: number; text: string; good: boolean }[]>([]);
  const [final, setFinal] = useState<Game | null>(null);

  const canvas = useRef<HTMLCanvasElement>(null);
  const tracker = useRef<PoseTracker | null>(null), mic = useRef<Mic | null>(null), beat = useRef<Beat | null>(null);
  const game = useRef<Game | null>(null), stand = useRef<Stand | null>(null), fit = useRef(new Fitter()), posture = useRef(new Posture());
  const hold = useRef({ paused: false, thinking: false, pain: false });
  const run = useRef(0); // changes when a ride ends, so late replies are dropped
  const pick = useRef<((t: string | null) => void) | null>(null), rec = useRef<ReturnType<Mic["record"]> | null>(null);
  const painAnswer = useRef<((real: boolean) => void) | null>(null);
  const emit = useRef<(e: GameEvent[]) => void>(() => {}); // the story scenes report back through this
  const lastTalk = useRef(0), payId = useRef(0), shopHold = useRef({ item: null as Item | null, ms: 0 });

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- saved answers only exist in the browser
    setPrefs(load("prefs", PREFS)); setProgress(load("progress", PROGRESS));
    live.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);
  const change = (p: Partial<Prefs>) => setPrefs((old) => { const n = { ...old, ...p }; save("prefs", n); return n; });

  const cleanup = useCallback(() => {
    run.current++; hush(); rec.current?.cancel(); pick.current?.(null); painAnswer.current?.(true);
    tracker.current?.close(); tracker.current = null; mic.current?.close(); mic.current = null; beat.current?.stop();
    setTalk(null); setStory(null); setPain(""); setPaused(false); hold.current = { paused: false, thinking: false, pain: false };
  }, []);
  useEffect(() => cleanup, [cleanup]);

  /** Show and speak a ready-made line. One voice at a time; small talk waits its turn, big moments interrupt. */
  const say = useCallback(async (id: LineId, big = false) => {
    const l = LINES[id];
    if (prefs.gentle && !l.gentle) return;
    if (!big && (isSpeaking() || performance.now() - lastTalk.current < 5000)) return;
    lastTalk.current = performance.now();
    if (l.who !== "aunty") setGuest(l.who);
    setTalk({ who: l.who, text: l.text });
    await sayLine(id);
    lastTalk.current = performance.now();
    setTalk((t) => (t?.text === l.text ? null : t));
    if (l.who === "conductor") setGuest((g) => (g === "conductor" ? "coach" : g));
  }, [prefs.gentle]);

  const finish = useCallback((to: Screen, hurt = false) => {
    const g = game.current; cleanup();
    if (g) {
      setFinal(g);
      if (!sample) setProgress((p) => { const n = afterRide(p, g, hurt); save("progress", n); return n; });
    }
    setScreen(to);
  }, [cleanup, sample]);

  /** Get one spoken or tapped reply. Null means nothing was said. */
  const listen = useCallback(async (options: string[]): Promise<Said | null> => {
    const useMic = !prefs.quiet && !sample && !!mic.current?.ready;
    setStory((s) => s && { ...s, stage: "listening", options, mic: useMic });
    if (useMic) { rec.current = mic.current!.record(setMicLevel); const b = await rec.current.done; rec.current = null; return b; }
    return new Promise((res) => {
      const t = sample ? setTimeout(() => done(options[0]), 7000) : undefined; // the sample ride never gets stuck
      const done = (v: string | null) => { clearTimeout(t); pick.current = null; res(v); };
      pick.current = done;
    });
  }, [prefs.quiet, sample]);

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

  const seatFight = useCallback(async () => {
    const g = game.current!, id = run.current, alive = () => id === run.current;
    const past: { who: string; said: string }[] = [];
    let won = false, extra = 0, excuse = "", quietTries = 0;
    live.mood = -0.6; setStoryWho("aunty"); setStory({ stage: "speaking", heard: "", trust: 0.25, options: [], mic: false });
    await say("aunty_seat", true); if (!alive()) return;
    for (let round = 0; round < 2; ) {
      const said = await listen(AUNTY_OPTIONS); if (!alive()) return;
      try {
        const r = said ? await think(argue(said, past, prefs.gentle), "aunty_think") : null; if (!alive()) return;
        if (!r || !r.heard) { if (++quietTries >= 2) break; setStory((s) => s && { ...s, heard: "" }); continue; }
        if (!(await checkPain(r.pain, r.heard)) || !alive()) return;
        if (r.pain !== "none") { if (++quietTries >= 2) break; continue; }
        if (!r.reply) break;
        if (r.heard.length > excuse.length) excuse = r.heard;
        past.push({ who: "player", said: r.heard }, { who: "aunty", said: r.reply.text });
        live.mood = r.verdict === "convinced" ? 0.9 : r.verdict === "rejected" ? -1 : -0.3;
        setStory((s) => s && { ...s, stage: "speaking", heard: r.heard, trust: r.trust ?? s.trust });
        setTalk({ who: "aunty", text: r.reply.text }); await sayReply("aunty", r.reply); if (!alive()) return;
        round++;
        if (r.verdict === "convinced") { won = true; break; }
        if (r.verdict === "rejected") extra += 2;
      } catch { if (!alive()) return; extra = 0; await say("aunty_lost", true); break; }
    }
    if (!alive()) return;
    if (g.task.kind === "hold" && g.task.heldMs >= g.task.needMs) g.wallet += RIDE.taskBonus * 2;
    live.mood = won ? 0.8 : 0.1; setTalk(null); setStory(null);
    emit.current(resolveStory(g, { won, extra: won ? 0 : extra, move: "squat", excuse }));
    if (won) sfx.win();
  }, [say, listen, think, checkPain, prefs.gentle]);

  const jhoothPakda = useCallback(async () => {
    const g = game.current!, id = run.current, alive = () => id === run.current;
    const claims: Claim[] = []; let asked = LINES.tc_open.text, caught = false, quietTries = 0, excuse = "", ok = true;
    setGuest("tc"); setStoryWho("tc"); setStory({ stage: "speaking", heard: "", trust: null, options: [], mic: false });
    await wait(500); await say("tc_open", true); if (!alive()) return;
    for (let round = 0; round < 3; ) {
      const said = await listen(round === 2 ? [TC_OPTIONS[1], TC_OPTIONS[0], TC_OPTIONS[2]] : TC_OPTIONS); if (!alive()) return;
      try {
        const r = said ? await think(question(said, claims, asked, round === 2), "tc_think") : null; if (!alive()) return;
        if (!r || !r.heard) { if (++quietTries >= 2) break; continue; }
        if (!(await checkPain(r.pain, r.heard)) || !alive()) return;
        if (r.pain !== "none") { if (++quietTries >= 2) break; continue; }
        if (!r.reply) break;
        if (r.claim) claims.push(r.claim);
        if (r.heard.length > excuse.length) excuse = r.heard;
        setStory((s) => s && { ...s, stage: "speaking", heard: r.heard });
        asked = r.reply.text; setTalk({ who: "tc", text: r.reply.text }); await sayReply("tc", r.reply); if (!alive()) return;
        round++;
        if (r.result === "contradiction") { caught = true; break; }
      } catch { if (!alive()) return; ok = false; await say("tc_lost", true); break; }
    }
    if (!alive()) return;
    if (ok) await say(caught ? "tc_caught" : "tc_ok", true);
    if (!alive()) return;
    setTalk(null); setStory(null); setGuest("coach");
    emit.current(resolveStory(g, { won: ok && !caught && claims.length > 0, extra: caught ? 3 : 0, move: "lunge", excuse }));
  }, [say, listen, think, checkPain]);

  const handle = useCallback((events: GameEvent[]) => {
    const g = game.current; if (!g) return;
    const float = (text: string, good: boolean) => { const id = ++payId.current; setPays((p) => [...p.slice(-4), { id, text, good }]); setTimeout(() => setPays((p) => p.filter((x) => x.id !== id)), 900); };
    for (const e of events) switch (e.type) {
      case "rep": if (e.good) { posture.current.goodRep(); sfx.coin(g.combo); if (e.pay) float(`+₹${Math.round(e.pay * 10) / 10}`, true); } else { sfx.bad(); float("Half", false); if (g.task.kind === "reps") posture.current.badRep(g.task.move); } break;
      case "task_done": sfx.win(); break;
      case "pose_ok": sfx.win(); float(`+₹${e.rush ? RIDE.rush.pay : RIDE.posePay}`, true); live.mood = 0.7; void say("aunty_pose_ok"); break;
      case "pose_missed": sfx.bad(); if (e.rush) float(`-₹${RIDE.rush.fine}`, false); void say("aunty_pose_bad"); break;
      case "streak": live.mood = 0.9; void say(g.stats.cleanReps % 2 ? "aunty_streak" : "aunty_streak2"); break;
      case "slowing": live.mood = -0.5; void say(g.taskNo % 2 ? "aunty_slow" : "aunty_slow2"); break;
      case "broke": void say("con_broke", true); break;
      case "saved": void say("con_saved", true); break;
      case "lost": sfx.lose(); void sayLine("con_thrown"); setTimeout(() => { if (game.current === g) finish("card"); }, 2600); setTalk({ who: "conductor", text: LINES.con_thrown.text }); break;
      case "won": finish("card"); break;
      case "station": sfx.brake(); if (e.index >= LEGS) void say("aunty_finish", true); break;
      case "leg": sfx.horn(); void say(e.index === 0 ? "con_start" : "aunty_stop"); break;
      case "rush": sfx.whoosh(); void say("con_rush", true); break;
      case "bought": sfx.win(); void say(e.item === "express" ? "con_express" : "aunty_chai", true); break;
      case "too_poor": sfx.bad(); void say("con_nopaisa"); break;
      case "argue": void seatFight(); break;
      case "question": void jhoothPakda(); break;
    }
    setHud(snap(g));
  }, [say, finish, seatFight, jhoothPakda]);

  useEffect(() => { emit.current = handle; }, [handle]);

  const purchase = useCallback((i: Item) => { if (game.current) handle(buy(game.current, i)); }, [handle]);
  const pause = useCallback((on: boolean) => { hold.current.paused = on; setPaused(on); if (on) hush(); }, []);

  const start = async (isSample: boolean) => {
    setError(""); setSample(isSample); setStatus("Opening the doors"); setScreen("loading"); audio();
    preload(["con_start", "aunty_welcome", "aunty_slow", "aunty_half", "aunty_streak", "aunty_seat", "tc_open"]);
    const id = run.current;
    try {
      if (!isSample) {
        if (!prefs.quiet) { mic.current = new Mic(); await mic.current.open().catch(() => { mic.current = null; }); } // no mic: tap replies appear instead
        const t = new PoseTracker(); tracker.current = t; await t.open(setStatus);
      }
      if (id !== run.current) return;
      const g = newGame(prefs.level, prefs.sore, isSample ? 0 : progress.adjust);
      if (isSample) { g.leg = Math.min(LEGS - 1, Math.max(0, Number(new URLSearchParams(location.search).get("leg")) || 0)); skipPhase(g); stand.current = SAMPLE_STAND; } else { stand.current = null; fit.current = new Fitter(); posture.current = new Posture(); preload(FIX_LINES.filter((k) => prefs.gentle ? k.endsWith("_g") : !k.endsWith("_g"))); }
      game.current = g; live.broke = false; live.mood = 0; live.speed = 0;
      setGuest("coach"); setHud(snap(g)); setScreen(isSample ? "ride" : "calibrate");
    } catch (e) {
      console.warn(e); cleanup();
      const name = e instanceof DOMException ? e.name : "";
      setError(e instanceof TrackerError ? "The pose tracker did not load. Refresh the page, or watch the sample ride." : name === "NotAllowedError" ? "The camera is blocked. Allow it in your browser's address bar, then try again." : name === "NotFoundError" ? "No camera found. Plug one in, or watch the sample ride." : "The camera could not start. Close other apps using it, then try again.");
      setScreen("setup");
    }
  };

  // The one loop: read the body, move the game, draw the 2D layer.
  useEffect(() => {
    if (screen !== "calibrate" && screen !== "ride") return;
    const st = new Stage(canvas.current!), b = (beat.current ??= new Beat());
    if (screen === "ride") b.start();
    let raf = 0, last = performance.now(), hudAt = 0, beepAt = 0, shown = SPECS.stand, shoppedLeg = -1, legless = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(100, now - last); last = now;
      const g = game.current; if (!g || !canvas.current) return;
      const t = tracker.current; let body: Body | null = null;
      if (t) body = t.read(now); else if (sample) body = sampleBody(g, now);
      st.begin();
      const aspect = t ? t.aspect : canvas.current!.width / canvas.current!.height;
      if (t) st.player(t, true);

      if (screen === "calibrate") {
        const guide: Stand = { cx: aspect / 2, footY: 0.92, kneeY: 0.72, hipY: 0.52, shoY: 0.26, noseY: 0.15, hipW: 0.1, shoW: 0.17, leg: 0.4, torso: 0.26, arm: 0.28, stance: 0.05 };
        const f = fit.current, { outline, ok, done } = f.first(body, dt, guide);
        st.outline(buildShape(SPECS.stand, outline), aspect, { ok: ok ? { hips: true, armLu: true, armLf: true, armRu: true, armRf: true } : {}, fill: f.filled });
        if (body) st.points(body, aspect, false);
        if (now - hudAt > 150) { hudAt = now; setStatus(!body ? "Step back until your whole body fits" : !visible(body) ? "I can't see your legs. Step back or tilt the camera down" : !f.feetIn && !f.noFeet ? "Tilt the camera down to show your feet" : ok ? (f.noFeet ? "No feet in view, but we can play. Hold still" : "Hold still") : standingStraight(body, f.feetIn) ? "Good spot. Now stand still" : "Stand tall and face the camera"); }
        if (done) { stand.current = f.stand; if (t) t.locked = true; sfx.win(); setScreen("ride"); void say("aunty_welcome", true); }
        return;
      }

      const h = hold.current, frozen = h.paused || h.pain || h.thinking;
      // Keep the outline on the player, except while they are meant to be holding a squat.
      const low = g.phase === "argue" || (g.task.kind === "pose" && !!SPECS[g.task.pose].drop), placed = sample ? live.sampleStand : fit.current.follow(body, dt, !low);
      if (!sample) stand.current = fit.current.stand;
      if (!frozen) {
        const ev = step(g, dt, body, stand.current); if (ev.length) handle(ev);
        const fix = posture.current.watch(g, body, stand.current, dt, !isSpeaking() && now - lastTalk.current > 1500, prefs.gentle);
        if (fix) { live.mood = fix === "fix_done" ? 0.8 : -0.6; void say(fix, true); }
        if (sample && g.phase === "ride" && g.leg !== shoppedLeg && g.wallet >= 100) { shoppedLeg = g.leg; purchase(g.leg === 2 ? "chai" : "express"); } // so the sample shows the shop too
        if (g.phase === "station" && body && !sample) { // hands-free shop: one hand up for 1.2 s
          const l = body.lWri.y < body.nose.y, r = body.rWri.y < body.nose.y, want: Item | null = l && !r ? "chai" : r && !l ? "express" : null;
          const s = shopHold.current; if (want && want === s.item) { s.ms += dt; if (s.ms > 1200) { purchase(want); s.ms = -99999; } } else shopHold.current = { item: want, ms: 0 };
        }
      }
      if (game.current !== g) return;
      live.speed += ((frozen ? 0 : speedOf(g)) - live.speed) * (1 - Math.exp(-dt / 450));
      live.broke = g.brokeMs !== null; b.speed = frozen ? 0 : speedOf(g); b.combo = g.combo; b.on = g.phase === "ride";
      live.coach = sampleSpec(g, now);
      const urgent = g.brokeMs !== null ? g.brokeMs : g.task.kind === "pose" && g.phase === "ride" ? g.task.leftMs : g.phase === "countdown" ? 1000 : Infinity;
      if (!frozen && urgent < 10000 && now - beepAt > (urgent < 4000 ? 500 : 1000)) { beepAt = now; sfx.beep(urgent < 4000); }

      const target = targetSpec(g), base = placed;
      if (target && base && !frozen && !(g.phase === "ride" && !g.inFrame)) {
        shown = mix(shown, target, 1 - Math.exp(-dt / 110));
        st.outline(buildShape(shown, base), aspect, { ok: g.task.kind === "pose" ? g.ok : {}, fill: g.task.kind === "reps" ? 0 : g.task.heldMs / g.task.needMs });
      }
      if (body && !sample) st.points(body, aspect, true);
      legless = body && !sample && !frozen && !visible(body, ["lHip", "rHip", "lKne", "rKne"]) ? legless + dt : 0;
      if (now - hudAt > 100) { hudAt = now; setHud(snap(g)); setLegsLost(legless > 1200); }
    };
    raf = requestAnimationFrame(frame);
    const hide = () => { if (document.hidden && screen === "ride") pause(true); };
    const key = (e: KeyboardEvent) => { if (e.target instanceof HTMLInputElement) return; if (e.key === "1") purchase("chai"); if (e.key === "2") purchase("express"); if (e.key === "p" || e.key === "Escape") pause(true); };
    document.addEventListener("visibilitychange", hide); addEventListener("keydown", key);
    return () => { cancelAnimationFrame(raf); b.stop(); document.removeEventListener("visibilitychange", hide); removeEventListener("keydown", key); };
  }, [screen, sample, handle, pause, purchase, say, prefs.gentle]);

  // The landing page's sample link opens the sample ride straight away.
  const auto = useRef(false);
  useEffect(() => { if (!auto.current && new URLSearchParams(location.search).has("sample")) { auto.current = true; void Promise.resolve().then(() => start(true)); } });

  if (screen === "setup") return <Setup prefs={prefs} set={change} progress={progress} onStart={(s) => void start(s)} error={error} />;
  if (screen === "unwell" || screen === "urgent") return <UnwellScreen urgent={screen === "urgent"} onHome={() => setScreen("setup")} />;
  if (screen === "card" && final) return <Scorecard g={final} progress={progress} sample={sample} onAgain={() => setScreen("setup")} />;
  const station = STATIONS[Math.min(LEGS, (hud?.leg ?? 0) + 1)];
  return (
    <main className="fixed inset-0 overflow-hidden bg-ink">
      {screen !== "loading" && <><RideScene next={`अगला स्टेशन  ${station.name.toUpperCase()}`} guest={guest} sample={sample} /><canvas ref={canvas} aria-hidden className="absolute inset-0 z-10 size-full" /></>}
      {screen === "ride" && legsLost && <p role="alert" className="khand absolute inset-x-0 top-1/3 z-20 mx-auto w-fit max-w-[90%] rounded-xl bg-ink/85 px-8 py-4 text-center text-5xl font-bold text-cream max-md:text-3xl">I can&apos;t see your legs. Step back or tilt the camera down</p>}
      {(screen === "loading" || screen === "calibrate") && <div className={`absolute inset-x-0 z-20 text-center text-cream ${screen === "loading" ? "top-1/3" : "top-6"}`}><p role="status" className="khand mx-auto w-fit rounded-xl bg-ink/85 px-8 py-4 text-5xl font-bold max-md:text-3xl">{status}</p>{screen === "calibrate" && <button className="btn btn-paper fixed bottom-5 right-5" onClick={() => { cleanup(); setScreen("setup"); }}>Back</button>}</div>}
      {screen === "ride" && hud && <Hud s={hud} pays={pays} sample={sample} onBuy={purchase} onPause={() => pause(true)} onSkip={() => { if (game.current) handle(skipPhase(game.current)); }} />}
      {screen === "ride" && <Bubble talk={talk} />}
      {story && <ArguePanel story={story} who={storyWho} level={micLevel} onPick={(t) => pick.current?.(t)} onDone={() => rec.current?.stop()} />}
      {paused && <PauseDialog onResume={() => pause(false)} onUnwell={() => finish("unwell", true)} onEnd={() => finish("card")} />}
      {pain && <PainDialog heard={pain} onExcuse={() => painAnswer.current?.(false)} onReal={() => painAnswer.current?.(true)} />}
    </main>
  );
}
