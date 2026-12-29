"use client";
// "How to play": the real game screen, with the 3D figure acting out each lesson. A light and an arrow show where to look.
// It runs before the camera opens, so nobody has to stand up for it. It can be skipped at any moment.
import { ArrowLeft, ArrowRight, Camera, Coffee, FastForward, GlassWater, Mic, MoveHorizontal, PersonStanding, SkipForward, X, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Angles, goalOf, labels, lift } from "@/core/angles";
import { SAMPLE_STAND, SPECS, buildShape, mix, shapeToBody, type Stand } from "@/core/body";
import type { Level } from "@/core/config";
import { DUO, callOf, newMatch, newPlay, wordsOf, type Seat } from "@/core/duo";
import { markOf } from "@/core/fix";
import { working } from "@/core/form";
import { formal, t } from "@/core/i18n";
import { jobOf, nameOf, newSaga, timedUse, type Hand } from "@/core/saga";
import { SAGA } from "@/core/saga.lines";
import { arrowPath, friendAt, placeCard, shotAt, stepsFor, type Box, type Mode, type Place, type StepId } from "@/core/tour";
import { live } from "@/three/live";
import { AudioBar } from "./AudioBar";
import { COLOUR, Controls, DuoHud, Named, type DuoView } from "./DuoHud";
import { Hud, snap, type Form, type Miss, type Snap } from "./Hud";
import { Legend, type Swatch } from "./Legend";
import { StoryHud, type Offer, type Tale } from "./StoryHud";
import { dotsOf, figure } from "./link";
import { sfx } from "./sound";
import { Stage } from "./stage";
import { hush, sayClip } from "./voice";

const COLOURS: Partial<Record<StepId, Swatch[]>> = { shape: ["yellow", "green"], lines: ["you", "going", "full", "careful"] };
const SHOP: [LucideIcon, string, string][] = [[GlassWater, "Free water", "a short break, once"], [Coffee, "Chai", "a longer break, for money"], [FastForward, "Express", "the train goes faster"], [SkipForward, "Skip", "leave this exercise, no fine"], [Mic, "Talk", "ask Aunty anything"]];
const STAND: [LucideIcon, string][] = [[MoveHorizontal, "Stand about 2 metres back"], [PersonStanding, "Show your whole body, head to feet"], [Camera, "Prop up the phone or laptop, and allow the camera"]];
const none = () => {};
const storyJob = (h: Hand): Offer => { const c = SAGA.chapters[0], side = h ? c.right : c.left, j = jobOf(newSaga("normal"), h); return { label: side.label, why: side.why, use: j.use, job: `${timedUse(j.use) ? t("{n} seconds", { n: j.n }) : j.n} ${t(nameOf(j.use).name)}` }; };
function taleOf(id: StepId, s: Snap): Tale {
  const job = storyJob(0), beat = id === "choice" ? "choice" : id === "next" ? "ready" : "work";
  return { chapter: 0, beat, ladoos: 12, road: 0.12, line: null, offers: beat === "choice" ? [job, storyJob(1)] : null, next: beat === "ready" ? { job: job.job, use: job.use, hint: nameOf(job.use).hint, why: job.why, left: Math.max(1, Math.min(5, s.left)) } : null, helped: false, ending: null, clock: "00:58" };
}
const ME = "Ustad", FRIEND = "Bahana Master"; // two ready-made names, so Aunty already has a recording of both
const roast = (gentle: boolean) => wordsOf(gentle ? "own:kind_1" : "joke:bahana")!;
/** The race as it would look at this moment of the film. The one who joins is green, as in the real match. */
function raceOf(id: StepId, v: View, seat: Seat, gentle: boolean): DuoView {
  const mine = newPlay(), theirs = newPlay(), no = id === "shape" ? 2 : 0, reps = [v.hud.task.kind === "reps" ? v.hud.task.done + (id === "score" ? 5 : 0) : 2, v.theirs], pair = [mine, theirs] as [typeof mine, typeof mine], names: [string, string] = [ME, FRIEND]; // the shape in the film is the pose of the last round
  pair.forEach((p, i) => { p.rounds[no] = { reps: reps[i], pts: reps[i] * DUO.repPoints, bad: 0 }; }); if (seat) { pair.reverse(); names.reverse(); }
  return { seat, names, m: { ...newMatch(), phase: "round", no, wins: no ? [seat, (1 - seat) as Seat] : [] }, left: 32000, plays: pair, road: 0.12 + no * 0.33, hud: v.hud, form: v.form, miss: v.miss, theirMiss: false, say: id === "aunty" ? { to: gentle ? 2 : ((1 - seat) as Seat), text: roast(gentle).text } : null, theirCam: true, reach: "live" };
}
type View = { hud: Snap; form: Form; miss: Miss; theirs: number };
const first = (id: StepId, level: Level): View => ({ hud: snap(shotAt(id, 0, level).game), form: null, miss: null, theirs: friendAt(id, 0).reps });

export default function Tour({ mode, joins, gentle, level, knows, before, onDone }: { mode: Mode; joins: boolean; gentle: boolean; level: Level; knows: boolean; before: boolean; onDone: (finished: boolean) => void }) {
  const [steps] = useState(() => stepsFor(mode, knows)), [no, setNo] = useState(0), step = steps[no], last = no === steps.length - 1;
  const [view, setView] = useState<View>(() => first("hello", level)), [hole, setHole] = useState<Box | null>(null), [size, setSize] = useState({ w: 0, h: 0 }), [card, setCard] = useState({ w: 384, h: 240 }), [reps, setReps] = useState(0);
  const duo = mode === "duo", seat: Seat = joins ? 1 : 0, them = (1 - seat) as Seat, friend = useRef<HTMLCanvasElement>(null);
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), panel = useRef<HTMLDivElement>(null), next = useRef<HTMLButtonElement>(null);
  const hold = useRef({ on: false, used: false, depth: 0, hit: false, reps: 0 }), leaving = useRef(false);

  const done = useCallback((finished: boolean) => { if (leaving.current) return; leaving.current = true; if (finished) sfx.win(); else sfx.tap(); onDone(finished); }, [onDone]);
  const go = useCallback((by: 1 | -1) => {
    if (by > 0 && no === steps.length - 1) return done(true);
    const to = Math.max(0, no + by); if (to === no) return;
    sfx.tap(); hold.current = { on: false, used: false, depth: 0, hit: false, reps: 0 }; setReps(0); setHole(null); setView(first(steps[to].id, level)); setNo(to);
  }, [no, steps, level, done]);

  useEffect(() => { next.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") done(false); if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  }, [go, done]);
  useLayoutEffect(() => {
    const el = panel.current!, look = () => { setSize({ w: innerWidth, h: innerHeight }); setCard({ w: el.offsetWidth, h: el.offsetHeight }); }, seen = new ResizeObserver(look);
    seen.observe(el); addEventListener("resize", look); return () => { seen.disconnect(); removeEventListener("resize", look); };
  }, []);

  // Aunty really says her line, from the recordings.
  useEffect(() => {
    if (step.id !== "aunty") return; let on = true; const w = roast(gentle), n = callOf(FRIEND); live.turn = gentle ? 0 : 1; live.mood = gentle ? 0.6 : -0.55;
    const id = setTimeout(() => void (async () => { if (!gentle) await sayClip(n.clip, n.speech, FRIEND); if (on) await sayClip(w.clip, w.speech, w.text); })(), 500);
    return () => { on = false; clearTimeout(id); hush(); live.turn = 0; live.mood = 0.4; };
  }, [step, gentle]);

  // The film: move the 3D figure, draw the lines over it, and find the part to light up.
  useEffect(() => {
    const stage = new Stage(canvas.current!), angles = new Angles(), id = step.id; let raf = 0, last = performance.now(), ms = 0, hudAt = -1e9, shown = SPECS.stand, spec = live.coach, beat = "", lit: Box | null = null, screen = "";
    live.speed = 0.7; live.broke = false; live.mood = 0.4;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame); if (!canvas.current || !root.current) return; const dt = Math.min(100, now - last), h = hold.current; last = now; ms += dt;
      if (h.used) { h.depth = Math.max(0, Math.min(1, h.depth + (h.on ? dt : -dt) / 750)); if (h.depth > 0.96) h.hit = true; if (h.hit && h.depth < 0.05) { h.hit = false; h.reps++; setReps(h.reps); sfx.coin(h.reps * 2); } }
      const shot = shotAt(id, ms, level, id === "cue" && h.used ? h.depth : null, h.reps), { game } = shot; if (h.used && h.hit) game.counter.hit = true;
      if (shot.beat !== beat) { beat = shot.beat; if (beat.startsWith("bad")) sfx.bad(); else if (beat.startsWith("good") || beat.startsWith("ok")) sfx.coin(3); }
      spec = mix(spec, shot.spec, 1 - Math.exp(-dt / 60)); live.coach = spec; const pal = friendAt(id, ms); live.friend = mix(live.friend, pal.spec, 1 - Math.exp(-dt / 60)); live.speed += (0.7 - live.speed) * 0.05;
      const w = canvas.current.clientWidth, H = canvas.current.clientHeight, aspect = w / H, at: Stand = live.sampleStand ?? { ...SAMPLE_STAND, cx: aspect / 2 };
      stage.begin(); const body = shapeToBody(buildShape(spec, at)); angles.update(lift(shapeToBody(buildShape(spec, SAMPLE_STAND)), SAMPLE_STAND), dt, false);
      if (shot.target) { shown = mix(shown, shot.target, 1 - Math.exp(-dt / 110)); stage.outline(buildShape(shown, at), aspect, { ok: game.task.kind === "pose" ? game.ok : {}, fill: game.task.kind === "pose" ? game.task.heldMs / game.task.needMs : 0 }); }
      if (id !== "hello" && id !== "ready" && id !== "next" && id !== "choice") { stage.points(body, aspect, true); if (shot.wrong) stage.mark(markOf(shot.wrong, body, at), body, aspect, now); stage.angles(body, aspect, game.task.kind === "pose" ? [] : labels(angles, game.task, body, level), false); }
      if (friend.current?.offsetParent) figure(friend.current, dotsOf(shapeToBody(buildShape(live.friend, SAMPLE_STAND)), SAMPLE_STAND.cx), COLOUR[them]); // a phone shows the friend in a small window
      if (now - hudAt < 100) return; hudAt = now;
      const goal = goalOf(game.task), deg = goal && working(game.task.kind === "reps" ? game.task.move : "sit", angles.now, null);
      setView({ hud: snap(game), form: goal ? { name: goal.name, now: deg === null ? null : Math.round(deg), good: goal.full[level], deep: goal.deep, risk: "", live: null } : null, miss: shot.wrong ? { id: shot.missId, why: shot.wrong, detail: "" } : null, theirs: pal.reps });
      // The light only grows during a step, so a longer word never makes it shake.
      if (`${w}x${H}` !== screen) { screen = `${w}x${H}`; lit = null; }
      const parts: Box[] = []; for (const name of step.at) {
        if (name === "body") { const all = [spec, shot.target ?? spec, SPECS.stand].flatMap((s) => Object.values(buildShape(s, at))), xs = all.map((p) => p.x * H), ys = all.map((p) => p.y * H), side = at.torso * H * 0.55, top = at.torso * H * 0.75; parts.push({ x: Math.min(...xs) - side, y: Math.min(...ys) - top, w: Math.max(...xs) - Math.min(...xs) + side * 2, h: Math.max(...ys) - Math.min(...ys) + top + side * 0.3 }); }
        else root.current.querySelectorAll(`[data-tour="${name}"]`).forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.height) parts.push({ x: r.x - 10, y: r.y - 10, w: r.width + 20, h: r.height + 20 }); });
      }
      if (!parts.length) return; const old = lit, every = old ? [...parts, old] : parts, x = Math.max(4, Math.min(...every.map((b) => b.x))), y = Math.max(4, Math.min(...every.map((b) => b.y))), r = Math.min(w - 4, Math.max(...every.map((b) => b.x + b.w))), b = Math.min(H - 4, Math.max(...every.map((o) => o.y + o.h))), fresh = { x: Math.round(x), y: Math.round(y), w: Math.round(r - x), h: Math.round(b - y) };
      if (!old || Math.abs(fresh.x - old.x) + Math.abs(fresh.y - old.y) + Math.abs(fresh.w - old.w) + Math.abs(fresh.h - old.h) > 6) { lit = fresh; setHole(fresh); }
    };
    raf = requestAnimationFrame(frame); return () => cancelAnimationFrame(raf);
  }, [step, level, them]);
  useEffect(() => () => { live.coach = live.friend = SPECS.stand; live.sampleStand = null; }, []);

  const at: Place = placeCard(hole, card, size.w ? size : { w: 1280, h: 720 }), arrow = hole && size.w ? arrowPath(hole, at, card) : null, colours = COLOURS[step.id], s = view.hud, wide = !size.w || size.w >= size.h * 0.9;
  const mine = wide && size.w ? 50 - (22.6 * size.h) / size.w : 50; // where PAIR_X in RideScene.tsx lands on the screen, in %
  const press = (on: boolean) => { const h = hold.current; if (on) h.used = true; h.on = on; };
  return (
    <div ref={root} className="absolute inset-0 z-20">
      <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 z-10 size-full" />
      <div inert aria-hidden className={step.at.length ? "contents" : "hidden"}>
        {duo ? <div className="duo" style={{ "--me": `${mine}vw`, "--them": COLOUR[them] } as React.CSSProperties}>{!wide && <div className="duo-them"><canvas ref={friend} /><p className="duo-name khand truncate"><Named s={them} name={FRIEND} /></p></div>}<DuoHud v={raceOf(step.id, view, seat, gentle)} sore={[]} /><Controls sound={<AudioBar micOn onMic={none} />} cam canPause onCam={none} onPause={none} onLeave={none} /></div>
          : mode === "story" ? <StoryHud s={taleOf(step.id, s)} hud={s} form={view.form} miss={view.miss} raise={step.id === "choice" ? { side: 0, fill: 0.6 } : null} note={null} sample={false} sound={null} onPick={none} onNext={none} onSkipScene={none} onSkipJob={none} onPause={none} />
          : <Hud offline={false} sound={null} miss={view.miss} onSkipTask={none} s={s} form={view.form} pays={[]} onBuy={none} onTalk={none} onPause={none} onSkip={none} sample={false} talking={false} ear={{ state: "off", heard: "" }} />}
      </div>
      <div className="absolute inset-0 z-30 overflow-hidden"><div aria-hidden className={`tour-light ${hole ? "" : "off"}`} style={hole ? { left: hole.x, top: hole.y, width: hole.w, height: hole.h } : { left: size.w / 2, top: size.h / 2, width: 0, height: 0 }} /></div>
      {arrow && <svg aria-hidden key={`${step.id}${arrow}`} className="tour-arrow pointer-events-none absolute inset-0 z-40 size-full"><defs><marker id="tour-tip" viewBox="0 0 12 12" refX="9" refY="6" markerWidth="5" markerHeight="5" orient="auto"><path d="M1.5 1.5 9.5 6l-8 4.5" fill="none" stroke="#ffc61a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></marker></defs><path d={arrow} pathLength={1} fill="none" stroke="#ffc61a" strokeWidth="4" strokeLinecap="round" markerEnd="url(#tour-tip)" /></svg>}
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="tour-title" className="tour-card z-40" style={{ transform: `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)` }}>
        <div className="flex items-center gap-3"><p className="text-sm font-bold tabular-nums text-ink/70">{t("{n} of {of}", { n: no + 1, of: steps.length })}</p><div aria-hidden className="flex flex-1 gap-1">{steps.map((x, i) => <i key={x.id} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i <= no ? "bg-signal" : "bg-ink/12"}`} />)}</div>
          <button type="button" data-tour-skip className="tour-skip" onClick={() => done(false)}>{before ? t("Skip") : t("Close")}<X aria-hidden className="size-4" strokeWidth={2.6} /></button></div>
        <div key={step.id} aria-live="polite" className="tour-in">
          <h2 id="tour-title" className="khand mt-3 text-3xl font-bold max-md:text-2xl">{t(step.title)}</h2>
          {step.text && <p className="mt-2 text-lg font-medium leading-snug max-md:text-base">{step.id === "pause" ? formal(step.text) : t(step.text)}</p>}
          {step.id === "hello" && joins && before && <p className="mt-3 rounded-xl bg-signal/25 px-3 py-2 font-bold leading-snug">{t("Your friend is waiting. In a hurry? Press Skip. How to play stays on the ticket page.")}</p>}
          <div className="text-base max-md:text-sm">
            {colours && <div className="mt-3"><Legend of={colours} /></div>}
            {step.id === "shop" && <ul className="mt-3 grid gap-2">{SHOP.map(([I, name, what]) => <li key={name} className="flex items-center gap-3 leading-snug"><span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-ink text-signal"><I className="size-4" /></span><span><b>{t(name)}</b>: {t(what)}</span></li>)}</ul>}
            {step.id === "ready" && <ol className="mt-3 grid gap-2.5">{STAND.map(([I, what]) => <li key={what} className="flex items-center gap-3 font-semibold leading-snug"><span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-ink text-signal"><I className="size-5" /></span>{t(what)}</li>)}</ol>}
            {step.id === "ready" && <p className="mt-3 text-ink/75">{t("Then stand still for a moment, so the outline can fit you. To see this again, tap How to play.")}</p>}
          </div>
          {step.id === "cue" && <button type="button" className="tour-try" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); press(true); }} onPointerUp={() => press(false)} onPointerCancel={() => press(false)} onContextMenu={(e) => e.preventDefault()} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); press(true); } }} onKeyUp={() => press(false)} onBlur={() => press(false)}>{reps ? t("Clean rep! Hold for one more") : t("Hold to squat, let go to stand")}</button>}
        </div>
        <div className="tour-foot mt-4 flex items-center gap-2">
          {no > 0 && <button type="button" className="btn btn-paper !px-3" aria-label={t("Back")} onClick={() => go(-1)}><ArrowLeft aria-hidden className="size-5" /></button>}
          <button ref={next} type="button" data-tour-next className="btn btn-go flex-1" onClick={() => go(1)}>{last ? (before ? t(duo ? (joins ? "Join your friend" : "Invite a friend") : mode === "story" ? "Start the story" : "Board the train") : t("Got it")) : no ? t("Next") : t("Show me")}{!last && <ArrowRight aria-hidden className="size-5" />}</button>
        </div>
      </div>
    </div>
  );
}
