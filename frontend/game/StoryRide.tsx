"use client";
// Story Mode's one loop: read the body, move the story, tell the 3D scene, draw the screen. Loaded only when somebody starts the story.
import { useCallback, useEffect, useRef, useState } from "react";
import { Angles, goalOf, labels, lift } from "@/core/angles";
import { SAMPLE_STAND, SPECS, buildShape, mix, shapeToBody, standingStraight, visible, type Body, type Stand } from "@/core/body";
import { RIDE } from "@/core/config";
import { exerciseOf, noteAngle, tune } from "@/core/engine";
import { markOf } from "@/core/fix";
import { Fitter } from "@/core/fit";
import { isFull, working, type Fault } from "@/core/form";
import { HandPick, viewFor } from "@/core/frame";
import { lang, t as tr } from "@/core/i18n";
import { LINES, type LineId } from "@/core/lines";
import { Posture, RISK } from "@/core/posture";
import { FLAGS, TALE, canSkipJob, choose, jobOf, ladoosLeft, linesOf, nameOf, newSaga, nextLine, partOf, roadOf, skipJob, tell, timedUse, trainSpeed, type Hand, type Saga, type SagaEvent } from "@/core/saga";
import { FEEL, clipsOf, hingOf, type Feel } from "@/core/saga.hinglish";
import { SAGA, type EndingId, type Speaker } from "@/core/saga.lines";
import { coachSpec, sampleBody, slipSpec, targetSpec } from "@/core/sample";
import { afterRide, load, save, soreOf, type Prefs, type Progress } from "@/core/save";
import { live } from "@/three/live";
import { TOP } from "@/three/story/Platform";
import { DOOR_Z } from "@/three/story/nav";
import { FACE, lookOf, playing, tale, ticked } from "@/three/story/state";
import StoryScene from "@/three/story/StoryScene";
import { AudioBar } from "./AudioBar";
import { Intro } from "./Intro";
import { PauseDialog, UnwellScreen } from "./Dialogs";
import { snap, type Form, type Miss, type Raise, type Snap } from "./Hud";
import { PoseTracker, cameraProblem } from "./pose";
import { Beat, Score, audio, sfx } from "./sound";
import { Stage } from "./stage";
import { EndingCard, NOTE, StoryHud, type Line, type Offer, type Tale } from "./StoryHud";
import { hush, isSpeaking, narrate, perform, preloadClips, sayAloud, sayLine } from "./voice";

const VOICE: Record<Speaker, [number, number] | null> = { aunty: [1.35, 1.04], tc: [0.65, 0.92], conductor: [1.05, 1.2], chai: [1.15, 1], voice: [0.45, 0.85], bunty: [0.95, 1], you: null, text: null }; // the English version: pitch and speed. Captions and the player's own words are only shown there
const TITLE_FEEL: Feel[] = ["warm", "comic", "stern", "eerie", "tender"]; // the music while a chapter opens
const AUTO_PICK_MS = 5200, WAIT_FOR_3D_MS = 20000;
const jobText = (o: { use: Parameters<typeof nameOf>[0]; n: number }) => `${timedUse(o.use) ? tr("{n} seconds", { n: o.n }) : o.n} ${tr(nameOf(o.use).name)}`;
const offer = (s: Saga, h: Hand): Offer => { const side = h ? SAGA.chapters[s.chapter].right : SAGA.chapters[s.chapter].left, j = jobOf(s, h); return { label: side.label, why: side.why, job: jobText(j), use: j.use }; };
/** The normal HUD's numbers. A pose has no time limit here, so it is shown as a hold. */
function snapOf(s: Saga): Snap {
  const n = snap(s.g), k = s.g.task;
  return k.kind === "pose" ? { ...n, fault: s.beat === "work" && s.g.fault ? s.g.fault : null, task: { ...n.task, kind: "hold", done: Math.floor(k.heldMs / 1000), target: Math.round(k.needMs / 1000), left: 0, rush: false } } : n;
}
const copy = (s: Saga, line: Line): Tale => {
  const k = s.g.task, u = exerciseOf(k);
  return { chapter: s.chapter, beat: s.beat, ladoos: ladoosLeft(s), road: roadOf(s), line, offers: s.beat === "choice" ? [offer(s, 0), offer(s, 1)] : null,
    next: s.beat === "ready" ? { use: u, job: jobText({ use: u, n: k.kind === "reps" ? k.target : Math.round(k.needMs / 1000) }), hint: nameOf(u).hint, why: (s.pick ? SAGA.chapters[s.chapter].right : SAGA.chapters[s.chapter].left).why, left: Math.max(1, Math.ceil((TALE.readyMs - s.ms) / 1000)) } : null,
    helped: s.beat === "work" && s.g.idleN >= RIDE.nudge.helpAfter, ending: s.ending, clock: s.ending && ticked(s) ? SAGA.endings[s.ending].clock : "00:58" };
};

export default function StoryRide({ prefs, sample, intro, progress, onProgress, onExit }: { prefs: Prefs; sample: boolean; intro: boolean; progress: Progress; onProgress: (p: Progress) => void; onExit: (error?: string) => void }) {
  const [saga] = useState(() => { const s = newSaga(prefs.level, soreOf(prefs)), from = sample ? Number(new URLSearchParams(location.search).get("ch")) || 0 : 0; s.chapter = Math.min(4, Math.max(0, from)); return s; });
  const [screen, setScreen] = useState<"intro" | "loading" | "calibrate" | "ride" | "unwell">(() => (intro && !new URLSearchParams(location.search).has("ch") ? "intro" : "loading")), [status, setStatus] = useState("Opening the doors"), [ready, setReady] = useState(false);
  const [view, setView] = useState<Tale>(() => copy(saga, null)), [hud, setHud] = useState<Snap>(() => snapOf(saga)), [form, setForm] = useState<Form>(null), [miss, setMiss] = useState<Miss>(null);
  const [raise, setRaise] = useState<Raise>(null), [note, setNote] = useState<{ id: number; text: string } | null>(null), [paused, setPaused] = useState(false), [legsLost, setLegsLost] = useState(false);
  const [begun, setBegun] = useState(screen !== "intro"); // the camera stays off until the introduction ends
  const [found, setFound] = useState<EndingId[]>([]), [scene, setScene] = useState({ chapter: saga.chapter, look: lookOf(saga) });
  const canvas = useRef<HTMLCanvasElement>(null), tracker = useRef<PoseTracker | null>(null), fit = useRef(new Fitter()), stand = useRef<Stand | null>(null), held = useRef(false);
  const line = useRef<Line>(null), voiceOn = useRef(false), callAt = useRef(-1e9), missed = useRef<{ fault: Fault; side: "l" | "r" | null; until: number } | null>(null), ids = useRef(0), sent = useRef(0), over = useRef(false);

  const [music] = useState(() => new Score());
  const pause = useCallback((on: boolean) => { held.current = on; setPaused(on); if (on) hush(); }, []);
  const onReady = useCallback(() => setReady(true), []);

  // The camera, and the state the scene reads.
  useEffect(() => {
    let on = true; Object.assign(tale, { s: saga, sample, pull: 0, brake: 0, knock: 0, run: 0, hold: 0, ring: 0, speaker: null }); tale.fx.length = 0; live.speed = 0; live.mood = 0; live.broke = false; live.coach = SPECS.stand; audio(); preloadClips(clipsOf(SAGA, saga.chapter));
    if (!begun) { /* the scene loads behind the introduction */ }
    else if (sample) { stand.current = SAMPLE_STAND; void Promise.resolve().then(() => { if (on) setScreen("ride"); }); } // the story waits for its scene
    else { const t = (tracker.current = new PoseTracker()); void t.open((x) => { if (on) setStatus(x); }).then(() => { if (on) setScreen("calibrate"); }, (e) => { console.warn(e); if (on) onExit(cameraProblem(e)); }); }
    return () => { on = false; hush(); tracker.current?.close(); tracker.current = null; tale.s = null; live.sampleStand = null; live.speed = 0; live.mood = 0; };
  }, [saga, sample, begun, onExit]);
  const begin = useCallback(() => { setScreen("loading"); setBegun(true); }, []), feel = useCallback((f: Feel) => music.set(f), [music]);

  /** Somebody speaks. `big` interrupts, small talk waits its turn. */
  const speak = useCallback((who: Speaker, text: string, big: boolean) => {
    if (!big && (voiceOn.current || isSpeaking() || performance.now() - callAt.current < 3500)) return;
    line.current = { who, text }; tale.speaker = who; callAt.current = performance.now(); const v = VOICE[who]; voiceOn.current = false; hush();
    const h = hingOf(text), mine = ++sent.current, end = () => { if (mine === sent.current) voiceOn.current = false; };
    if (h) { voiceOn.current = true; music.set(h.feel); if (who === "aunty" || who === "bunty") live.mood = FEEL[h.feel].face; void perform(FACE[who], h).then(end); }
    else if (v) { voiceOn.current = true; void narrate(FACE[who], tr(text), ...v).then(end); }
  }, [music]);
  /** Aunty corrects the form: the normal game's lines. A saved recording when there is one, so she keeps her voice, else the browser. */
  const coach = useCallback((id: LineId) => { const l = LINES[id], mine = ++sent.current; line.current = { who: "aunty", text: l.text }; tale.speaker = "aunty"; callAt.current = performance.now(); voiceOn.current = true; void ((!l.device && id.endsWith("_g")) || (lang() !== "hinglish" && lang() !== "hi-IN") ? sayAloud(l.who, l.text, l.speech) : sayLine(id)).then(() => { if (mine === sent.current) voiceOn.current = false; }); }, []);
  const toast = useCallback((text: string) => { const id = ++ids.current; setNote({ id, text }); setTimeout(() => setNote((n) => (n?.id === id ? null : n)), 3600); }, []);

  const leave = useCallback((hurt: boolean) => {
    if (!sample) { const n = afterRide(progress, hurt ? { ...saga.g, plan: null } : saga.g, hurt), kept = { ...n, bestMs: progress.bestMs }; save("progress", kept); onProgress(kept); } // the story is not a race, so it never sets the time to beat
  }, [sample, progress, saga, onProgress]);

  const posture = useRef(new Posture()), angles = useRef(new Angles()), beatOf = useRef<string>("");
  const handle = useCallback((events: SagaEvent[]) => {
    const s = saga, g = s.g;
    for (const e of events) switch (e.type) {
      case "beat": {
        line.current = null; tale.speaker = null; sent.current++; voiceOn.current = false; setMiss(null); setScene((o) => { const n = { chapter: s.chapter, look: lookOf(s) }; return o.chapter === n.chapter && o.look === n.look ? o : n; });
        if (e.beat === "title") { tale.run = 0; live.mood = 0; hush(); music.set(TITLE_FEEL[s.chapter]); preloadClips(clipsOf(SAGA, s.chapter)); }
        if (e.beat === "choice") { sfx.chime(); hush(); }
        if (e.beat === "ready") { sfx.till(); hush(); }
        if (e.beat === "work") { sfx.whistle(); posture.current = new Posture(); }
        if (e.beat === "over" && !over.current) { over.current = true; hush(); leave(false); const id = s.ending!; if (sample) setFound([id]); else { const old = load<{ found: EndingId[] }>("saga", { found: [] }).found, all = old.includes(id) ? old : [...old, id]; save("saga", { found: all }); setFound(all); } }
        break;
      }
      case "say": speak(e.say.who, e.say.text, true);
        if (hingOf(e.say.text)) { /* the line brings its own feeling */ } else if (e.say.who === "bunty") live.mood = 0.9; else if (e.say.who === "aunty") live.mood = s.beat === "after" ? 0.6 : 0;
        if (s.ending !== "alone" && ticked(s) && s.line === (s.ending === "secret" ? 4 : 3)) { sfx.chime(); sfx.cheer(); }
        break;
      case "cheer": speak((s.pick ? SAGA.chapters[s.chapter].right : SAGA.chapters[s.chapter].left).by, e.text, false); break;
      case "rep": if (e.good) { posture.current.goodRep(); sfx.coin(g.combo); missed.current = null; setMiss(null); } else {
        sfx.bad(); tale.knock = 0.55; const why = e.why ?? "low", goal = goalOf(g.task), angle = goal && g.task.kind === "reps" && e.deg !== null && e.deg !== undefined && !isFull(g.task.move, e.deg, g.level), id = ++ids.current;
        setMiss({ id, why, detail: angle ? tr(goal.deep === "low" ? "You reached {a}°. It needs {b}° or less" : "You reached {a}°. It needs {b}° or more", { a: e.deg!, b: goal.full[g.level] }) : "" }); posture.current.badRep(why); missed.current = { fault: why, side: g.counter.side, until: performance.now() + 3500 };
        setTimeout(() => setMiss((m) => (m?.id === id ? null : m)), 3500);
      } break;
      case "second": sfx.tap(); break;
      case "ladoo": if (e.by > 0) { sfx.cheer(); toast("One ladoo came back"); } else { tale.knock = 1; sfx.bad(); if (e.form) speak("aunty", SAGA.crush[(RIDE.ladoos - ladoosLeft(s)) % SAGA.crush.length], true); toast(e.form ? "One ladoo crushed" : "One ladoo gone"); } break;
      case "idle": speak("aunty", SAGA.rest[(e.n - 1) % SAGA.rest.length], false); break;
      case "done": sfx.win(); live.mood = 0.8; if (s.pick !== null) toast(NOTE[FLAGS[s.chapter][s.pick]]); break;
      case "ending": hush(); break;
    }
  }, [saga, sample, speak, toast, leave, music]);

  const pick = useCallback((h: Hand) => { if (!held.current) handle(choose(saga, h)); }, [saga, handle]);
  const next = useCallback(() => { if (!held.current && saga.lineMs > 250) handle(nextLine(saga)); }, [saga, handle]);
  const skipScene = useCallback(() => { const was = saga.beat; let guard = 0; while (saga.beat === was && guard++ < 12) handle(nextLine(saga)); }, [saga, handle]);
  const skip = useCallback(() => { if (canSkipJob(saga)) handle(skipJob(saga)); }, [saga, handle]);

  const on = screen === "ride" && ready, busy = view.beat === "work" || view.beat === "ready";
  useEffect(() => { if (!on && screen !== "intro") return; if (on) music.set(TITLE_FEEL[saga.chapter]); music.start(); return () => music.stop(); }, [on, screen, music, saga]);
  useEffect(() => { if (on) music.volume(paused ? 0 : busy ? 0.35 : 1); }, [on, music, paused, busy]);

  useEffect(() => {
    if (screen !== "calibrate" && screen !== "ride") return;
    const st = new Stage(canvas.current!), b = new Beat(), hands = new HandPick(), s = saga, g = s.g; if (screen === "ride") b.start();
    let raf = 0, last = performance.now(), hudAt = 0, shown = SPECS.stand, legless = 0, waited = 0, asked = 0, skipMs = 0, arms = "", warnUntil = 0, played = new Set<string>();
    /** Things that happen once in a beat, at a moment. */
    const once = (key: string, when: boolean, job: () => void) => { if (when && !played.has(key)) { played.add(key); job(); } };
    const brake = (force: number) => { sfx.brake(); tale.brake = force; for (let i = 0; i < 6; i++) setTimeout(() => { if (tale.s === s) tale.fx.push({ name: "sparks", at: [0.9, 0.2, -0.9 - (i % 2) * 2.1] }); }, i * 320); };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame); const dt = Math.min(100, now - last); last = now; if (!canvas.current) return;
      const t = tracker.current, el = canvas.current, game = playing(s); let body: Body | null = null;
      if (t) body = t.read(now); else if (sample) body = sampleBody(g, now, slipSpec);
      st.begin(); const aspect = t ? t.aspect : el.width / Math.max(1, el.height); if (!sample) st.view = viewFor(el.clientWidth, el.clientHeight);
      if (t && (game || screen === "calibrate")) { if (screen === "ride" && body && stand.current && g.task.kind !== "hold") st.ground(stand.current, aspect); st.player(t, screen === "ride" && !!stand.current && stand.current.footY > 0.97); }

      if (screen === "calibrate") { // the same measuring as the normal ride
        const guide: Stand = { cx: aspect / 2, footY: 0.92, kneeY: 0.72, hipY: 0.52, shoY: 0.26, noseY: 0.15, hipW: 0.1, shoW: 0.17, leg: 0.4, torso: 0.26, arm: 0.28, stance: 0.05 }, f = fit.current, { outline, ok, done } = f.first(body, dt, guide);
        st.outline(buildShape(SPECS.stand, outline), aspect, { ok: ok ? { hips: true, armLu: true, armLf: true, armRu: true, armRf: true } : {}, fill: f.filled }); if (body) st.points(body, aspect, false); if (t) angles.current.update(t.world, dt, ok);
        if (now - hudAt > 150) { hudAt = now; setStatus(!body ? "Step back until your whole body fits" : !visible(body) ? "I can't see your legs. Step back or tilt the camera down" : !f.feetIn && !f.noFeet ? "Tilt the camera down to show your feet" : ok ? (f.noFeet ? "No feet in view, but we can play. Hold still" : "Hold still") : standingStraight(body, f.feetIn) ? "Good spot. Now stand still" : "Stand tall and face the camera"); }
        if (done) { stand.current = f.stand; if (t) t.locked = true; sfx.win(); setScreen("ride"); }
        return;
      }
      if (!ready) { if ((waited += dt) > WAIT_FOR_3D_MS) setReady(true); return; } // nobody should miss the first scene. If the 3D never comes, the story goes on without it
      const frozen = held.current || s.beat === "over", low = g.task.kind === "hold" || (g.task.kind === "pose" && !!SPECS[g.task.pose].drop), placed = sample ? live.sampleStand : fit.current.follow(body, dt, !low || !game);
      angles.current.update(t ? t.world : body && lift(body, SAMPLE_STAND), dt, !sample && !!body && fit.current.calm && !low && standingStraight(body, fit.current.feetIn)); if (!sample) stand.current = fit.current.stand;
      if (!held.current && s.beat === "choice") {
        const side = sample ? null : hands.next(body, dt); asked += dt; if (side !== null) pick(side); else if (asked > (sample ? AUTO_PICK_MS : TALE.choiceMs)) pick(0); // nobody answered: the kind choice
      } else { hands.reset(); asked = 0; }
      const up = hands.now, mark = up ? `${up.side}${Math.round(up.fill * 12)}` : ""; if (mark !== arms) { arms = mark; setRaise(up); }
      if (!frozen) {
        const task = g.task, ev = tell(s, dt, body, stand.current, angles.current.now, voiceOn.current);
        for (const e of ev) if (e.type === "rep") { const deg = e.deg ?? null, goal = goalOf(task); if (deg !== null && goal && e.good && task.kind === "reps") noteAngle(g, task.move, deg, goal.deep); }
        if (ev.length) handle(ev);
        if (s.beat === "work") {
          const fix = posture.current.watch(g, body, stand.current, dt, !voiceOn.current && !isSpeaking() && now - callAt.current > 1500, prefs.gentle, angles.current.now);
          if (fix && posture.current.risk) { warnUntil = now + 4500; sfx.bad(); } if (fix === "fix_ease") tune(g, -2); if (fix) { live.mood = fix === "fix_done" ? 0.8 : -0.6; coach(fix); }
          const helped = g.idleN >= RIDE.nudge.helpAfter && !(g.task.kind === "reps" && g.task.move === "reach") && g.task.kind !== "pose", high = helped && !!body && body.lWri.y < body.nose.y && body.rWri.y < body.nose.y && body.lWri.v > 0.5 && body.rWri.v > 0.5;
          skipMs = high && !sample ? skipMs + dt : 0; if (skipMs > 1500) { skipMs = 0; skip(); }
          if (now - callAt.current > 4200 && !voiceOn.current) { line.current = null; tale.speaker = null; }
        }
        // What the train and the effects do at each moment.
        const at = `${s.chapter}${s.beat}`; if (beatOf.current !== at) { beatOf.current = at; played = new Set(); }
        if (s.beat === "title") { once("horn", s.chapter === 0 && s.ms > 500, sfx.horn); once("brake", s.chapter > 0 && s.chapter < 4 && s.ms > 500, () => brake(1)); once("dawn", s.chapter === 4 && s.ms > 400, sfx.chime); }
        if (s.beat === "scene" && s.chapter !== 3) once("doors", s.ms > 200, () => { sfx.doors(); tale.fx.push({ name: "dust", at: s.chapter === 4 ? [-1.9, TOP, DOOR_Z] : [-1.9, TOP, -3.2] }); });
        if (s.beat === "work" && (s.chapter === 1 || s.chapter === 2)) once("bump", partOf(g.task) > 0.55, () => { brake(0.8); tale.knock = 0.5; speak("conductor", SAGA.brake[s.chapter], false); });
        if (s.beat === "after" && s.chapter === 0) once("go", s.ms > 600, () => { sfx.horn(); tale.fx.push({ name: "dust", at: [-1.9, TOP, -4.5] }); });
        if (s.beat === "after" && s.chapter === 3) once("run", s.ms > 300, sfx.whoosh);
        if (ticked(s) && s.ending !== "alone") for (const i of [0, 1, 2, 3]) once(`c${i}`, true, () => setTimeout(() => { if (tale.s === s) tale.fx.push({ name: "cheer", at: [-3.4 - (i % 2) * 1.8, TOP + 0.75, DOOR_Z + 2.6] }); }, i * 1500));
      }
      const l = linesOf(s)[s.line]; tale.ring = !!l && !frozen && (l.who === "voice" || (l.who === "text" && /phone (crackles|rings)|starts ringing/.test(l.text))) ? 1 : 0;
      const k = 1 - Math.exp(-dt / 260); tale.hold += ((s.beat === "work" && g.task.kind !== "reps" ? (g.fault ? 0.1 : 1) : 0) - tale.hold) * k;
      const speed = held.current ? 0 : trainSpeed(s); live.speed += (speed - live.speed) * (1 - Math.exp(-dt / 450)); b.speed = Math.max(0, live.speed); b.combo = g.combo; b.on = s.beat === "work";
      live.coach = sample ? slipSpec(g, now) : coachSpec(g, now);

      const watching = !held.current && s.beat === "work", target = watching ? targetSpec(g) : null;
      if (target && placed && g.inFrame) { shown = mix(shown, target, 1 - Math.exp(-dt / 110)); st.outline(buildShape(shown, placed), aspect, { ok: g.task.kind === "pose" ? g.ok : {}, fill: g.task.kind === "reps" ? 0 : partOf(g.task) }); }
      if (body && !sample && game) st.points(body, aspect, true);
      const shape = sample ? live.sampleStand && shapeToBody(buildShape(slipSpec(g, now), live.sampleStand)) : body, slip = missed.current && now < missed.current.until ? missed.current : null, size = sample ? live.sampleStand : stand.current, risky = now < warnUntil;
      const wrong = !watching ? null : slip?.fault ?? (g.task.kind !== "reps" ? g.fault : null) ?? posture.current.live;
      if (shape && size && wrong && !(wrong === "shape" && g.task.kind === "hold")) st.mark(markOf(wrong, shape, size, slip ? slip.side : g.counter.side, g.ok), shape, aspect, now);
      if (body && shape && watching) st.angles(shape, aspect, labels(angles.current, g.task, sample ? shape : body, g.level), risky);
      legless = body && !sample && game && !visible(body, ["lHip", "rHip", "lKne", "rKne"]) ? legless + dt : 0;
      if (now - hudAt > 100) { hudAt = now; setHud(snapOf(s)); setView(copy(s, line.current)); setLegsLost(legless > 1200);
        const goal = goalOf(g.task), deg = goal && working(g.task.kind === "reps" ? g.task.move : "sit", angles.current.now, g.counter.side), risk = risky && posture.current.risk ? RISK[posture.current.risk]! : "", now2 = watching ? posture.current.live : null;
        setForm(goal ? { name: goal.name, now: deg === null ? null : Math.round(deg), good: goal.full[g.level], deep: goal.deep, risk, live: now2 } : risk || now2 ? { name: "", now: null, good: 0, deep: "low", risk, live: now2 } : null); }
    };
    raf = requestAnimationFrame(frame);
    const hide = () => { if (document.hidden && screen === "ride" && !over.current) pause(true); };
    const key = (e: KeyboardEvent) => { if (document.querySelector("[popover]:popover-open, dialog[open]")) return; if ((e.key === "p" || e.key === "Escape") && !over.current) pause(true); if (e.target instanceof HTMLButtonElement) return; if (e.key === " " || e.key === "Enter") { if (linesOf(s).length && !over.current) { e.preventDefault(); next(); } } if (e.key === "ArrowLeft") pick(0); if (e.key === "ArrowRight") pick(1); };
    document.addEventListener("visibilitychange", hide); addEventListener("keydown", key);
    return () => { cancelAnimationFrame(raf); b.stop(); document.removeEventListener("visibilitychange", hide); removeEventListener("keydown", key); };
  }, [screen, ready, sample, saga, prefs.gentle, handle, pick, next, skip, speak, coach, pause]);

  if (screen === "unwell") return <UnwellScreen urgent={false} onHome={() => onExit()} />;
  const wait = screen === "loading" || (screen === "ride" && !ready);
  return (
    <main className="play fixed inset-0 overflow-hidden bg-ink">
      <StoryScene chapter={scene.chapter} look={scene.look} onReady={onReady} /><canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 z-10 size-full" />
      {screen === "ride" && legsLost && <p role="alert" className="glass khand pointer-events-none absolute inset-x-0 top-1/3 z-30 mx-auto w-fit max-w-[90%] px-8 py-4 text-center text-4xl font-bold text-cream max-md:text-xl">{tr("I can't see your legs. Step back or tilt the camera down")}</p>}
      {screen === "intro" && <Intro sample={sample} onFeel={feel} onDone={begin} />}
      {wait && <div className="absolute inset-0 z-20 grid place-items-center text-center text-cream"><div><div aria-hidden className="mx-auto mb-6 flex h-1.5 w-56 overflow-hidden rounded-full bg-cream/20"><i className="loadbar h-full w-1/3 rounded-full bg-signal" /></div><p role="status" className="khand px-6 text-4xl font-bold max-md:text-2xl">{tr(status)}</p></div></div>}
      {(screen === "calibrate" || wait) && <button className="btn btn-paper fixed bottom-5 right-5 z-30 max-md:bottom-3 max-md:right-3" onClick={() => onExit()}>{tr("Go back")}</button>}
      {screen === "calibrate" && <p role="status" className="hud glass khand absolute inset-x-0 top-5 z-20 mx-auto w-fit max-w-[92%] px-7 py-3 text-center text-4xl font-bold text-cream max-md:text-xl">{tr(status)}</p>}
      {screen === "ride" && ready && view.beat !== "over" && <StoryHud s={view} hud={hud} form={form} miss={miss} raise={raise} note={note} sample={sample} sound={<AudioBar speakerOnly micOn={false} onMic={() => {}} />} onPick={pick} onNext={next} onSkipScene={skipScene} onSkipJob={skip} onPause={() => pause(true)} />}
      {view.beat === "over" && view.ending && <EndingCard id={view.ending} ladoos={view.ladoos} reps={saga.g.stats.cleanReps} message={view.ending === "alone" ? SAGA.message.half : SAGA.message.whole} found={found} sample={sample} onAgain={() => onExit("again")} onHome={() => onExit()} />}
      {paused && <PauseDialog facts={[[`${view.chapter + 1}/5`, tr("chapter")], [`${view.ladoos}`, tr("ladoos")], [`${hud.points}`, tr("points")]]} onResume={() => pause(false)} onUnwell={() => { leave(true); setScreen("unwell"); }} onEnd={() => { leave(false); onExit(); }} />}
    </main>
  );
}
