"use client";
// Two friends in one train. Each device counts its own player and sends only small notes; the picture and voice go straight to the friend.
// The host's device keeps the clock and picks Aunty's lines, so both hear the same one at the same moment. Nothing here calls Sarvam.
import { useCallback, useEffect, useRef, useState } from "react";
import { Angles, goalOf, labels } from "@/core/angles";
import { SPECS, buildShape, mix, standingStraight, visible, type Stand } from "@/core/body";
import { LEVELS, MOVES, type Level } from "@/core/config";
import { DUO, Referee, RISKY, addDuel, callOf, clipsFor, duoGame, easier, funnyName, leftOf, nameIdOf, newMatch, newPlay, openRound, otherName, play, roadOf, startMatch, tick, winnerOf, wordsOf, type Duel, type Match, type Play, type Say, type SayId, type Seat } from "@/core/duo";
import { noteAngle, type Game } from "@/core/engine";
import { Fitter } from "@/core/fit";
import { markOf } from "@/core/fix";
import { isFull, working, type Fault } from "@/core/form";
import { formal, t as tr, translated } from "@/core/i18n";
import { Posture, RISK } from "@/core/posture";
import { moveSpec, targetSpec } from "@/core/sample";
import { afterRide, load, save, soreOf, type Prefs, type Progress } from "@/core/save";
import { live } from "@/three/live";
import RideScene from "@/three/RideScene";
import { AudioBar } from "./AudioBar";
import { onSound, route, sound } from "./devices";
import { PauseDialog, UnwellScreen } from "./Dialogs";
import { COLOUR, CallCheck, Controls, DuoHud, Invite, NameCard, Named, Result, type DuoView } from "./DuoHud";
import { snap, type Form, type Miss } from "./Hud";
import { Link, Viewer, dotsOf, figure, makeRoom, type LinkState, type Note, type Why } from "./link";
import { PoseTracker, cameraProblem } from "./pose";
import { Beat, audio, sfx } from "./sound";
import { Stage } from "./stage";
import { Mic, canRead, hush, isSpeaking, preloadClips, sayClip } from "./voice";

type Screen = "name" | "room" | "fit" | "match" | "hurt";
const WHY: Record<Why, string> = { full: "Two friends are already on that train. Ask for a new link.", gone: "That invite has ended. Ask your friend for a new link.", moved: "You opened this ride in another tab, so it stopped here.", bad: "Too many tries. Wait a minute, then open the link again." };
type Side = { name: string; level: Level; gentle: boolean; ready: boolean; fit: boolean; again: boolean; paused: boolean; cam: boolean; body: [number, number] | null }; // body: how high the nose and the feet are in their picture
const side = (name: string, level: Level, gentle: boolean): Side => ({ name, level, gentle, ready: false, fit: false, again: false, paused: false, cam: true, body: null });
/** Everything that changes many times a second lives here, outside React. */
type Core = { seat: Seat; me: Side; them: Side; plays: [Play, Play]; m: Match; g: Game; ref: Referee; dots: number[]; dotsAt: number[]; say: DuoView["say"]; queue: number; talking: boolean; theirMiss: number; micOn: boolean; voices: Record<string, string>; roast: Say[]; duel: Duel | null }; // voices: typed names in Aunty's own voice, when the server may make them

let c = null as unknown as Core; // one ride at a time, and React never needs to know about it
/** A new ride. Returns the name to offer: the last one, or a funny one. */
function board(prefs: Prefs, code: string | null): string {
  const name = load<{ name: string }>("duo", { name: "" }).name || funnyName([]);
  c = { seat: code ? 1 : 0, me: side(name, prefs.level, prefs.gentle), them: side("", prefs.level, false), plays: [newPlay(), newPlay()], m: newMatch(), g: duoGame(prefs.level, soreOf(prefs)), ref: new Referee(prefs.gentle, ["", ""]), dots: [], dotsAt: [], say: null, queue: 0, talking: false, theirMiss: 0, micOn: true, voices: {}, roast: [], duel: null };
  return name;
}

export default function DuoRide({ prefs, code, progress, onProgress, onExit }: { prefs: Prefs; code: string | null; progress: Progress; onProgress: (p: Progress) => void; onExit: (error?: string) => void }) {
  const [first] = useState(() => board(prefs, code));
  const [screen, setScreen] = useState<Screen>("name"), [status, setStatus] = useState(""), [note, setNote] = useState(""), [room, setRoom] = useState(code ?? ""), [net, setNet] = useState<LinkState>({ online: false, friend: false, seen: false, failed: false });
  const [on, setOn] = useState(false), [camReady, setCamReady] = useState(false), [paused, setPaused] = useState(false), [micOn, setMicOn] = useState(!prefs.quiet), [ended, setEnded] = useState<"" | "bye" | "hurt">("");
  const [view, setView] = useState<DuoView | null>(null), [talk, setTalk] = useState<[number, number]>([0, 0]), [legs, setLegs] = useState(false), [risk, setRisk] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null), seenAs = useRef<HTMLCanvasElement>(null), shadow = useRef<HTMLCanvasElement>(null), video = useRef<HTMLVideoElement>(null);
  const link = useRef<Link | null>(null), tracker = useRef<PoseTracker | null>(null), mic = useRef<Mic | null>(null), fit = useRef(new Fitter()), stand = useRef<Stand | null>(null), form = useRef<Form>(null), miss = useRef<Miss>(null), at = useRef<Screen>("name"), finished = useRef(false);
  const go = useCallback((s: Screen) => { at.current = s; setScreen(s); }, []);

  /** The browser's own voice is not removed from the call by the echo filter, so our mic rests while it speaks. */
  const aloud = useCallback(async (speech: string, text: string) => { const x = mic.current?.track; if (x) x.enabled = false; await sayClip(null, speech, text); if (x) x.enabled = c.micOn; }, []);
  const tell = useCallback(() => link.current?.send({ t: "hello", s: c.me }), []);
  const names = useCallback((): [string, string] => (c.seat ? [c.them.name, c.me.name] : [c.me.name, c.them.name]), []);

  /** Aunty speaks: the name, then the line. Both devices run this with the same list. */
  const perform = useCallback(async (list: Say[]) => {
    if (list.some((s) => String(s.id).startsWith("own:end_"))) c.roast = list.filter((s) => wordsOf(s.id)); // stays on the result page
    const mine = ++c.queue; c.talking = true; const v = video.current; if (v) v.volume = sound().volume * 0.3;
    for (const s of list) {
      const w = wordsOf(s.id); if (!w || mine !== c.queue) continue; const name = s.to === 2 ? "" : names()[s.to], call = name ? callOf(name) : null;
      c.say = { to: s.to, text: w.text }; live.turn = s.to === 2 ? 0 : s.to === c.seat ? -1 : 1; live.mood = w.gentle ? 0.6 : -0.55;
      const own = call && (call.clip ?? c.voices[name]);
      if (w.clip) { if (call && own) await sayClip(own, call.speech, name); else if (call && canRead()) await aloud(call.speech, `${name}!`); if (mine !== c.queue) break; await sayClip(w.clip, `${call?.speech ?? ""} ${w.speech}`, `${name ? `${name}! ` : ""}${w.text}`); }
      else await aloud(`${call?.speech ?? ""} ${w.speech}`, `${name ? `${name}! ` : ""}${w.text}`);
      if (mine === c.queue) await new Promise((r) => setTimeout(r, 250));
    }
    if (mine !== c.queue) return; c.talking = false; if (v) v.volume = sound().volume;
    setTimeout(() => { if (mine === c.queue) { c.say = null; live.turn = 0; live.mood = 0; } }, 900);
  }, [names, aloud]);
  const quiet = useCallback(() => { c.queue++; c.talking = false; c.say = null; live.turn = 0; live.mood = 0; hush(); if (video.current) video.current.volume = sound().volume; }, []);
  /** Host only: the friend starts at the same moment, so ours waits as long as the note travels. */
  const order = useCallback((list: Say[]) => { if (!list.length) return; link.current?.send({ t: "say", list }); c.talking = true; const mine = ++c.queue; setTimeout(() => { if (mine === c.queue) void perform(list); }, link.current?.state.seen ? 70 : 130); }, [perform]);

  /** Back to the call, as if both had just arrived. */
  const restart = useCallback(() => { quiet(); c.m = newMatch(); for (const s of [c.me, c.them]) s.ready = s.again = s.paused = false; c.them.fit = false; setPaused(false); if (at.current !== "name" && at.current !== "hurt") go("room"); tell(); }, [quiet, tell, go]);
  const keep = useCallback((hurt: boolean) => {
    if (finished.current || c.g.stats.cleanReps + c.g.stats.badReps === 0) return; finished.current = true;
    c.g.phase = "won"; const n = afterRide(progress, c.g, hurt), kept = { ...n, bestMs: progress.bestMs, adjust: progress.adjust }; save("progress", kept); onProgress(kept); // a race with a friend changes neither the time to beat nor the next ride
  }, [progress, onProgress]);

  const heard = useCallback((n: Note) => {
    const them = (1 - c.seat) as Seat;
    if (n.t === "hello" && n.s && typeof n.s === "object") {
      const s = n.s as Side; c.them = { ...side("", "normal", false), ...s, name: String(s.name).slice(0, DUO.nameMax), level: s.level in LEVELS ? s.level : "normal" };
      if (c.seat === 1) { const mine = otherName(c.me.name, c.them.name); if (mine !== c.me.name) { c.me.name = mine; tell(); } }
      setEnded((e) => (e === "bye" ? "" : e));
    } else if (n.t === "sc") { const p = n.p as Play; if (Array.isArray(p?.rounds) && p.rounds.length === DUO.rounds.length) { if (p.rounds[c.m.no].bad > c.plays[them].rounds[c.m.no].bad) c.theirMiss = performance.now() + 2200; c.plays[them] = p; } }
    else if (n.t === "m" && c.seat === 1) { const m = n.m as Match; if (DUO.rounds[m.no]) c.m = { ...m }; }
    else if (n.t === "say" && c.seat === 1 && Array.isArray(n.list)) void perform((n.list as Say[]).slice(0, 4).map((s) => ({ id: String(s.id) as SayId, to: s.to })));
    else if (n.t === "b" && Array.isArray(n.p)) c.dots = n.p as number[];
    else if (n.t === "bye" || n.t === "hurt") { quiet(); setPaused(false); setEnded(n.t); }
  }, [tell, perform, quiet]);

  // The room. A host makes one, a friend walks into it.
  useEffect(() => {
    let live = true, l: Link | null = null;
    const open = (id: string) => {
      if (!live) return; setRoom(id); history.replaceState(null, "", `/play?duo=${id}`);
      l = link.current = new Link(id, { note: heard, state: setNet, end: (why) => { if (live) onExit(WHY[why]); }, arrived: (again) => { c.seat = link.current?.host ? 0 : 1; if (again) { restart(); } tell(); } }, (navigator.hardwareConcurrency ?? 4) >= 8 && !matchMedia("(pointer: coarse)").matches ? 720 : 480);
    };
    if (code) void Promise.resolve().then(() => open(code)); else makeRoom().then(open, () => { if (live) onExit("The room could not be made. Check your internet and try again."); });
    return () => { live = false; l?.close(); if (link.current === l) link.current = null; };
  }, [code, heard, tell, restart, onExit]);
  useEffect(() => { const id = setInterval(tell, 1000); return () => clearInterval(id); }, [tell]); // the whole state every second, so a lost note never matters
  const out = useCallback((error?: string) => { quiet(); history.replaceState(null, "", "/play"); onExit(error); }, [quiet, onExit]);

  // The camera and the mic, after the name.
  useEffect(() => {
    if (!on) return; let alive = true; const p = (tracker.current = new PoseTracker()), sharp = (navigator.hardwareConcurrency ?? 4) >= 8 && !matchMedia("(pointer: coarse)").matches; audio();
    void p.open((x) => { if (alive) setStatus(x); }, sharp).then(() => { if (alive) setCamReady(true); }, (e) => { console.warn(e); if (alive) out(cameraProblem(e)); });
    return () => { alive = false; p.close(); tracker.current = null; };
  }, [on, out]);
  useEffect(() => {
    c.micOn = micOn; if (!on || !micOn) { mic.current?.mute(true); return; }
    if (mic.current) { mic.current.mute(false); return; }
    const m = (mic.current = new Mic()); m.onTrack = (x) => link.current?.setMic(x);
    m.open().catch(() => { if (mic.current === m) mic.current = null; setMicOn(false); setNote("The mic is blocked, so your friend can't hear you. You can still race."); });
  }, [on, micOn]);
  useEffect(() => () => { mic.current?.close(); mic.current = null; hush(); live.turn = 0; live.mood = 0; live.speed = 0; }, []);
  useEffect(() => { if (net.friend && mic.current?.track) link.current?.setMic(mic.current.track); }, [net.friend]);

  // The friend's sound and picture.
  useEffect(() => {
    const v = video.current, el = seenAs.current; if (!on || !v || !el) return; const eye = new Viewer(el);
    const fresh = () => { const s = link.current?.stream; if (s && v.srcObject !== s) v.srcObject = s; if (v.paused && s?.getTracks().length) void v.play().catch(() => {}); };
    const loud = () => { v.volume = sound().volume * (c.talking ? 0.3 : 1); v.muted = sound().muted; void route(v); }, id = setInterval(fresh, 500), off = onSound(loud); loud(); eye.watch(v);
    return () => { clearInterval(id); off(); eye.close(); v.srcObject = null; };
  }, [on]);

  const pause = useCallback((x: boolean) => { c.me.paused = x; setPaused(x); if (x) quiet(); tell(); }, [quiet, tell]);
  const ready = useCallback((x: boolean) => { c.me.ready = x; tell(); audio(); }, [tell]);
  const again = useCallback(() => { c.me.again = true; tell(); sfx.chime(); }, [tell]);

  // The one loop.
  useEffect(() => {
    if (!on || !camReady) return;
    const st = new Stage(canvas.current!), beat = new Beat(), angles = new Angles(); let posture = new Posture(), raf = 0, last = performance.now(), hudAt = 0, sentAt = 0, clockAt = 0, dotAt = 0, meter = 0, was = "", tock = -1, frameWas: unknown = null, mid = 0.6, shown = SPECS.stand, legless = 0, busyMs = 0, quietAt = 0, warnUntil = 0, missUntil = 0, ids = 0, slip: { fault: Fault; side: "l" | "r" | null } | null = null;
    link.current?.startPicture(); beat.on = false; beat.start();

    /** A new part of the match, on both devices. */
    const enter = () => {
      const { m, g } = c; miss.current = null; slip = null; tock = -1; const no = m.no;
      if (m.phase === "intro") { c.roast = []; c.duel = null; c.plays = [newPlay(), newPlay()]; c.g = duoGame(easier(c.me.level, c.them.level), soreOf(prefs)); finished.current = false; c.me.again = c.them.again = false; go("match"); sfx.horn(); tell(); }
      if (m.phase === "break" || (m.phase === "count" && g.task.kind === "reps" && g.task.target !== 999)) { openRound(c.g, no); posture = new Posture(); }
      if (m.phase === "round") { if (c.g.task.kind !== "reps" || c.g.task.target !== 999) openRound(c.g, no); c.g.phase = "ride"; sfx.whistle(); } else c.g.phase = "rest";
      if (m.phase === "settle") { sfx.brake(); send(); } if (m.phase === "verdict") sfx.chime(); if (m.phase === "over") {
        sfx.cheer(); keep(false); const w = winnerOf(m, ...c.plays), all = addDuel(load<{ all: Duel[] }>("duels", { all: [] }).all, c.me.name, c.them.name, w === 2 ? "tied" : w === c.seat ? "won" : "lost"); save("duels", { all }); c.duel = all[0];
      }
      if (c.seat === 0) { if (m.phase === "intro") c.ref = new Referee(c.me.gentle || c.them.gentle, names()); link.current?.send({ t: "m", m }); order(c.ref.phase(m, ...c.plays)); }
    };
    const send = () => { sentAt = performance.now(); link.current?.send({ t: "sc", p: c.plays[c.seat] }); };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame); const dt = Math.min(100, now - last); last = now; const p = tracker.current, el = canvas.current, l = link.current; if (!p || !el || !l) return;
      const { m, me } = c, g = c.g, body = p.read(now), aspect = p.aspect, fitting = at.current === "fit" && !me.fit, tall = el.clientWidth < el.clientHeight * 0.9; st.begin(); st.view = tall ? { z: 0.76, y: 0.16 } : { z: 0.8, y: 0.145 };

      // My picture, and the same cut-out for my friend.
      const inRound = m.phase === "round" && !m.held, placed = stand.current && !fitting ? fit.current.follow(body, dt, true) : null; if (placed) stand.current = fit.current.stand;
      if (placed) st.ground(placed, aspect);
      if (p.mask || !p.frame) st.player(p, !!stand.current && stand.current.footY > 0.97); // never the room, not even on this screen
      if (p.frame && p.frame !== frameWas) { frameWas = p.frame; const cx = body && visible(body, ["lHip", "rHip"], 0.4) ? (body.lHip.x + body.rHip.x) / 2 : aspect / 2; mid += (cx - mid) * 0.12; if (l.state.friend) l.paint(me.cam && p.mask ? st.cutout : null, mid); }
      if (body && l.state.friend && (!me.cam || !l.state.seen) && now - dotAt > 100) { dotAt = now; l.send({ t: "b", p: dotsOf(body, mid) }); }

      // Standing in place, before the first round.
      if (fitting) {
        const guide: Stand = { cx: aspect / 2, footY: 0.92, kneeY: 0.72, hipY: 0.52, shoY: 0.26, noseY: 0.15, hipW: 0.1, shoW: 0.17, leg: 0.4, torso: 0.26, arm: 0.28, stance: 0.05 }, f = fit.current, { outline, ok, done } = f.first(body, dt, guide);
        st.outline(buildShape(SPECS.stand, outline), aspect, { ok: ok ? { hips: true, armLu: true, armLf: true, armRu: true, armRf: true } : {}, fill: f.filled }); if (body) st.points(body, aspect, false); angles.update(p.world, dt, ok);
        if (now - hudAt > 150) setStatus(!body ? "Step back until your whole body fits" : !visible(body) ? "I can't see your legs. Step back or tilt the camera down" : !f.feetIn && !f.noFeet ? "Tilt the camera down to show your feet" : ok ? (f.noFeet ? "No feet in view, but we can play. Hold still" : "Hold still") : standingStraight(body, f.feetIn) ? "Good spot. Now stand still" : "Stand tall and face the camera");
        if (done) { stand.current = f.stand; p.locked = true; me.fit = true; me.body = [f.stand!.noseY, f.stand!.footY]; sfx.win(); tell(); }
      }

      // The host moves the match on.
      const there = l.state.friend;
      if (at.current === "room" && me.ready && c.them.ready && there) go("fit");
      if (c.seat === 0) {
        const held = me.paused || c.them.paused || !there || document.hidden; if (held !== m.held) { m.held = held; l.send({ t: "m", m }); }
        if (there && ((m.phase === "wait" && at.current === "fit" && me.fit && c.them.fit) || (m.phase === "over" && me.again && c.them.again))) { me.again = c.them.again = false; startMatch(m); }
        tick(m, dt, c.talking || isSpeaking(), ...c.plays);
        if (now - clockAt > 1000) { clockAt = now; if (m.phase !== "wait") l.send({ t: "m", m }); }
      } else if (!m.held && m.phase !== "wait" && m.phase !== "over") m.ms += dt; // the next note from the host puts it right
      const key = `${m.phase}${m.no}`; if (key !== was) { const from = was; was = key; if (m.phase !== "wait" && !(from === "" && m.phase === "over")) enter(); }

      // My reps.
      const mine = c.plays[c.seat]; angles.update(p.world, dt, !!body && fit.current.calm && standingStraight(body, fit.current.feetIn));
      if (inRound && leftOf(m) > 0) {
        g.stats.rideMs += dt; const rep = play(c.g, mine, m.no, dt, body, stand.current, angles.now), goal = goalOf(c.g.task);
        if (rep?.good) { posture.goodRep(); sfx.coin(c.g.combo); miss.current = null; slip = null; if (rep.deg !== null && goal && c.g.task.kind === "reps") noteAngle(c.g, c.g.task.move, rep.deg, goal.deep); }
        else if (rep) { sfx.bad(); const why = rep.why ?? "low", short = goal && c.g.task.kind === "reps" && rep.deg !== null && !isFull(c.g.task.move, rep.deg, c.g.level); posture.badRep(why); slip = { fault: why, side: c.g.counter.side }; missUntil = now + 3200; miss.current = { id: ++ids, why, detail: short ? tr(goal.deep === "low" ? "You reached {a}°. It needs {b}° or less" : "You reached {a}°. It needs {b}° or more", { a: rep.deg!, b: goal.full[c.g.level] }) : "" }; }
        if (rep || now - sentAt > 350) send();
        const safe = posture.watch(c.g, body, stand.current, dt, !c.talking && !isSpeaking(), true, angles.now); // a safety warning is only for me, and always in the kind words
        if (safe && posture.risk && RISKY.has(posture.risk)) { warnUntil = now + 4500; sfx.bad(); }
      }
      if (now > missUntil) { miss.current = null; slip = null; }

      // Aunty, once a good moment comes: she does not talk over them, unless they never stop.
      if (c.seat === 0 && m.phase === "round") {
        if (Math.max(l.loud("mine"), l.loud("theirs")) > 0.45) quietAt = now; const free = !c.talking && !isSpeaking(), calm = now - quietAt > 500; busyMs = calm ? 0 : busyMs + dt;
        const s = c.ref.round(m, c.plays[0], c.plays[1], dt, free && (calm || busyMs > 4000)); if (s) order([s]);
      }
      const sec = Math.ceil(leftOf(m) / 1000); if (!m.held && sec !== tock) { tock = sec; if ((m.phase === "count" && sec > 0) || (m.phase === "round" && sec > 0 && sec <= 5)) sfx.beep(sec === 1); }
      const speed = m.held || m.phase === "wait" ? 0 : m.phase === "round" ? 1 + Math.min(1.2, (c.plays[0].combo + c.plays[1].combo) * 0.08) : m.phase === "over" ? 0 : 0.55; live.speed += (speed - live.speed) * (1 - Math.exp(-dt / 500)); beat.speed = Math.max(0, live.speed); beat.combo = c.g.combo; beat.on = m.phase === "round" && !m.held;

      // The outline to copy, my joints, and what is wrong.
      const move = c.g.task.kind === "reps" ? c.g.task.move : "squat", target = m.phase === "break" ? moveSpec(DUO.rounds[m.no] in MOVES ? move : "squat", now) : inRound ? targetSpec(c.g) : null;
      if (target && placed && !mine.away) { shown = mix(shown, target, 1 - Math.exp(-dt / 110)); st.outline(buildShape(shown, placed), aspect, { ok: {}, fill: 0 }); }
      if (body && inRound) { st.points(body, aspect, true); const wrong = slip?.fault ?? posture.live; if (wrong && placed) st.mark(markOf(wrong, body, placed, slip ? slip.side : c.g.counter.side, c.g.ok), body, aspect, now); st.angles(body, aspect, labels(angles, c.g.task, body, c.g.level), now < warnUntil); }
      legless = body && inRound && !visible(body, ["lHip", "rHip", "lKne", "rKne"]) ? legless + dt : 0;

      // My friend: the real picture when it comes through, else a figure from a few points.
      const pic = seenAs.current, fig = shadow.current, showPic = l.state.seen && c.them.cam;
      if (pic && fig) {
        pic.style.opacity = showPic ? "1" : "0"; fig.style.opacity = showPic || !there ? "0" : "1";
        if (!showPic && c.dots.length) { if (c.dotsAt.length !== c.dots.length) c.dotsAt = [...c.dots]; const k = 1 - Math.exp(-dt / 70); c.dots.forEach((v, i) => { c.dotsAt[i] += (v - c.dotsAt[i]) * k; }); figure(fig, c.dotsAt, COLOUR[1 - c.seat]); }
        const b = c.them.body, own = me.body, goal: [number, number] | null = tall ? [0.12, 0.93] : own; let css = "none"; // both stand on one floor and look about as tall
        if (b && goal && b[1] - b[0] > 0.2) { const z = Math.max(0.7, Math.min(tall ? 1.5 : 1.35, (goal[1] - goal[0]) / (b[1] - b[0]))); css = `translateY(${((goal[1] - b[1] * z) * 100).toFixed(1)}%) scale(${z.toFixed(3)})`; }
        if (pic.style.transform !== css) pic.style.transform = fig.style.transform = css;
      }

      if (now - meter > 90 && at.current === "room") { meter = now; setTalk([mic.current ? l.loud("mine") : 0, l.loud("theirs")]); }
      if (now - hudAt > 100) {
        hudAt = now; setLegs(legless > 1200); const goal = goalOf(c.g.task), deg = goal && c.g.task.kind === "reps" ? working(c.g.task.move, angles.now, c.g.counter.side) : null, danger = now < warnUntil && posture.risk ? RISK[posture.risk] ?? "" : "", now2 = inRound ? posture.live : null;
        form.current = goal && inRound ? { name: goal.name, now: deg === null ? null : Math.round(deg), good: goal.full[c.g.level], deep: goal.deep, risk: danger, live: now2 } : null; setRisk(danger);
        setView({ seat: c.seat, names: names(), m: { ...m, wins: [...m.wins] }, left: leftOf(m), plays: [c.plays[0], c.plays[1]].map((x) => ({ ...x, rounds: x.rounds.map((r) => ({ ...r })) })) as [Play, Play], road: roadOf(m), hud: snap(c.g), form: form.current, miss: miss.current, theirMiss: now < c.theirMiss, say: c.say, theirCam: c.them.cam, reach: l.state.seen ? "live" : l.state.failed ? "none" : "wait" });
      }
    };
    raf = requestAnimationFrame(frame);
    const hide = () => { if (document.hidden && at.current === "match" && c.m.phase !== "over") pause(true); }; const key = (e: KeyboardEvent) => { if (document.querySelector("[popover]:popover-open, dialog[open]")) return; if ((e.key === "p" || e.key === "Escape") && at.current === "match" && c.m.phase !== "over") pause(true); };
    document.addEventListener("visibilitychange", hide); addEventListener("keydown", key);
    return () => { cancelAnimationFrame(raf); beat.stop(); document.removeEventListener("visibilitychange", hide); removeEventListener("keydown", key); };
  }, [on, camReady, prefs, go, tell, names, order, keep, pause]);
  useEffect(() => { if (net.friend && view) preloadClips(clipsFor(view.names)); }, [net.friend, view?.names.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps -- only when a name changes

  // A typed name in Aunty's own voice. The server makes only a few (DUO_NAMES). When it says no, the browser reads it.
  useEffect(() => { if (screen !== "fit") return; for (const n of names()) if (!callOf(n).clip && !nameIdOf(n) && !c.voices[n]) void fetch(`/api/duo/${room}/name`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: n }) }).then(async (r) => { if (r.status === 200) c.voices[n] = URL.createObjectURL(await r.blob()); }).catch(() => {}); }, [screen, room, names]);

  if (screen === "hurt") return <UnwellScreen urgent={false} onHome={() => out()} />;
  const url = room && typeof location !== "undefined" ? `${location.origin}/play?duo=${room}` : "", local = typeof location !== "undefined" && /^(localhost|127\.)/.test(location.hostname), them = (1 - (view?.seat ?? 0)) as Seat, other = view?.names[them] ?? "", playing = screen === "match", over = playing && view?.m.phase === "over", lost = playing && !net.friend && !ended;
  return (
    <main className="play duo fixed inset-0 overflow-hidden bg-ink">
      <RideScene duo next="अगला स्टेशन  BORIVALI" guest="none" sample={false} treat={null} />
      {on && <><canvas ref={canvas} aria-hidden className="duo-mine" /><div className="duo-them" style={{ "--them": COLOUR[them] } as React.CSSProperties} hidden={!net.friend}><canvas ref={seenAs} aria-hidden /><canvas ref={shadow} aria-hidden /><p className="duo-name khand truncate"><Named s={them} name={other} /></p></div><video ref={video} playsInline autoPlay aria-hidden className="pointer-events-none fixed bottom-0 left-0 size-px opacity-0" /></>}
      {screen === "name" && <NameCard host={!code} first={first} note={note} onHear={(n) => { audio(); const x = callOf(n); void sayClip(x.clip, x.speech, `${n}!`); }} onGo={(n) => { audio(); c.me.name = n; save("duo", { name: n }); setNote(""); setOn(true); go("room"); tell(); }} onHome={() => out()} />}
      {on && !camReady && <div className="absolute inset-x-0 top-6 z-20 text-center text-cream"><p role="status" className="glass khand mx-auto w-fit max-w-[92%] px-6 py-3 text-2xl font-bold max-md:text-lg">{tr(status)}</p></div>}
      {screen === "room" && !net.friend && url && <Invite link={url} local={local} />}
      {screen === "room" && net.friend && view && <CallCheck v={view} ready={c.me.ready} theirs={c.them.ready} level={tr(LEVELS[easier(c.me.level, c.them.level)].label)} talk={talk} onReady={ready} />}
      {screen === "fit" && <div className="hud absolute inset-x-0 top-5 z-20 text-center text-cream max-md:top-3"><p role="status" className="glass khand mx-auto w-fit max-w-[92%] px-7 py-3 text-4xl font-bold max-md:px-4 max-md:py-2 max-md:text-xl">{c.me.fit ? tr("Perfect. Waiting for {name} to stand in place", { name: other }) : tr(status)}</p></div>}
      {playing && view && !over && <DuoHud v={view} sore={c.g.sore} />}
      {over && view && <Result v={view} roast={c.roast} duel={c.duel} sore={c.g.sore} again={c.me.again} theirs={c.them.again} onAgain={again} onHome={() => out()} />}
      {risk && <div role="alert" className="cue pop absolute left-1/2 top-1/3 z-30 -translate-x-1/2 bg-stop text-white"><p className="khand">{formal(risk)}</p>{translated() && <span lang="en" className="mt-1 block text-base">{risk}</span>}</div>}
      {playing && legs && <p role="alert" className="glass khand pointer-events-none absolute inset-x-0 top-1/3 z-30 mx-auto w-fit max-w-[90%] px-8 py-4 text-center text-3xl font-bold text-cream max-md:text-xl">{tr("I can't see your legs. Step back or tilt the camera down")}</p>}
      {on && <Controls sound={<AudioBar micOn={micOn} onMic={setMicOn} />} cam={c.me.cam} canPause={playing && !over} onCam={() => { c.me.cam = !c.me.cam; tell(); }} onPause={() => pause(true)} onLeave={over ? null : () => { keep(false); out(); }} />}
      {on && note && <p role="status" className="glass absolute inset-x-0 top-20 z-30 mx-auto w-fit max-w-[92%] px-4 py-2 text-center text-base text-cream">{tr(note)}</p>}
      {(lost || (view?.m.held && c.them.paused && !paused && !ended)) && <div className="duo-note"><div role="status" className="duo-card glass text-center"><h2 className="khand text-4xl font-bold max-md:text-2xl">{lost ? tr("{name} lost the network", { name: other }) : tr("{name} paused", { name: other })}</h2><p className="mt-2 text-lg">{lost ? tr("The clock has stopped. It goes on by itself when they are back.") : tr("Take a breath. The clock is waiting.")}</p>{lost && <button className="btn btn-paper mt-4" onClick={() => { keep(false); out(); }}>{tr("Go home")}</button>}</div></div>}
      {ended && <div className="duo-note"><div role="alert" className="duo-card glass text-center"><h2 className="khand text-4xl font-bold max-md:text-2xl">{ended === "hurt" ? formal("Your friend needs to rest") : tr("{name} got off the train", { name: other || tr("Your friend") })}</h2><p className="mt-2 text-lg">{ended === "hurt" ? formal("They don't feel well, so the match has stopped. Check on them.") : tr("Your clean reps are saved.")}</p><button autoFocus className="btn btn-go mt-4" onClick={() => { keep(false); out(); }}>{tr("Go home")}</button></div></div>}
      {paused && <PauseDialog facts={null} onResume={() => pause(false)} onUnwell={() => { quiet(); link.current?.send({ t: "hurt" }); keep(true); setPaused(false); setOn(false); go("hurt"); }} onEnd={() => { keep(false); out(); }} />}
    </main>
  );
}
