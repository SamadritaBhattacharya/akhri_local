// "How to play": the steps, the little film behind each one, and where the card goes. Plain data and functions. The screen is in game/Tour.tsx.
import { SPECS, buildShape, matchPose, mix, shapeToBody, SAMPLE_STAND, type Spec } from "./body";
import { newGame, type Game } from "./engine";
import type { Level } from "./config";
import type { Fault } from "./form";
import { homeSpec, moveSpec } from "./sample";

export type Mode = "ride" | "story" | "duo";
export type StepId = "hello" | "count" | "shape" | "lines" | "cue" | "wrong" | "next" | "fare" | "shop" | "choice" | "box" | "pause" | "ready" | "score" | "aunty" | "call";
/** `at`: the parts of the screen to light up, as data-tour names. "body" is the player. */
export type TourStep = { id: StepId; title: string; text: string; at: string[]; basics?: true };

const BASICS: TourStep[] = [
  { id: "count", basics: true, at: ["count"], title: "Your exercise is here", text: "The big number counts only your clean reps. Below it: how many you need, and the name of the move." },
  { id: "shape", basics: true, at: ["body"], title: "Copy the dotted shape", text: "The dots show the pose to make. Move your body until it fills the shape." },
  { id: "lines", basics: true, at: ["body"], title: "These lines are you", text: "The camera follows your body with thin green lines. The number shows how far a joint bends." },
  { id: "cue", basics: true, at: ["body", "cue"], title: "Fill the bar, get the rep", text: "The bar fills as you go deeper. When it turns green, stand up." },
  { id: "wrong", basics: true, at: ["body", "cue"], title: "Red shows what to fix", text: "A wrong rep doesn't count. Move the red part the way the yellow arrow points, then try again." },
];
const HELLO: TourStep = { id: "hello", at: [], title: "Your body is the controller", text: "Here is how to read the screen. It takes one minute, and the camera is still off." };
const PAUSE: TourStep = { id: "pause", at: ["pause"], title: "Stop whenever you want", text: "Pause stops everything, and the train waits for you. If something hurts, press it straight away." };
const READY: TourStep = { id: "ready", at: [], title: "Now get in position", text: "" };
export const TOUR: Record<Mode, TourStep[]> = {
  ride: [HELLO, ...BASICS,
    { id: "next", at: ["next"], title: "See what comes next", text: "Before each new exercise you get a short break. This card names the move and how to do it, and the coach beside you shows it." },
    { id: "fare", at: ["fare", "route"], title: "Clean reps pay your fare", text: "The ride costs money all the time. Every clean rep earns some and pushes the train to the next station. At ₹0 you are thrown off!" },
    { id: "shop", at: ["shop"], title: "Tired? Use these", text: "They work at any time during the ride." },
    PAUSE, READY],
  story: [HELLO, ...BASICS,
    { id: "next", at: ["next"], title: "See what comes next", text: "Before each exercise this card names the move and how to do it. You get a few seconds to get ready." },
    { id: "choice", at: ["choice"], title: "Choose with your hands", text: "Raise your left or right hand and hold it for a second, or tap a card. Each choice is a different exercise, and changes the story." },
    { id: "box", at: ["box"], title: "Protect the ladoos", text: "Every three wrong reps crush one ladoo. How many are left decides who gets home." },
    PAUSE, READY],
  duo: [{ ...HELLO, title: "Race a friend on one train", text: "Each of you plays at home, with your own camera. Three rounds of 45 seconds: squats, march, handle grabs. This takes a minute, and the camera is still off." },
    ...BASICS.map((s) => (s.id === "count" ? { ...s, text: "The big number on the left is yours. It counts only clean reps, and below it is the name of the move." } : s)),
    { id: "score", at: ["score"], title: "Win rounds, win the seat", text: "The bar leans towards whoever has more points in this round. Win a round and you get a dot. Most dots gets the seat." },
    { id: "aunty", at: ["aunty"], title: "Aunty is the referee", text: "She teases you both by name, and you both hear it. Safety warnings are shown only to the player they are about." },
    { id: "call", at: ["call"], title: "See and hear each other", text: "Mute your mic, turn down the sound or hide your picture here. Your friend sees only your cut-out, never your room." },
    { ...PAUSE, text: "Pause stops the clock for both of you. If something hurts, press it straight away." }, READY],
};
/** Somebody who has learned the screen in one mode only needs what is new in the other. */
export const stepsFor = (mode: Mode, knows: boolean) => TOUR[mode].filter((s) => !(knows && s.basics));

/** One moment of the film: what the figure does, what the game would show. `beat` changes once, when something is worth a sound. */
export type Shot = { game: Game; spec: Spec; target: Spec | null; wrong: Fault | null; missId: number; beat: string };
const hump = (x: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, x))) ** 0.7;
const REP_MS = 3000, WRONG = { red: 3400, good: 6400, rest: 7200, all: 8800 };
const POSE = SPECS.handles, HALF: Spec = mix(SPECS.stand, POSE, 0.35);

/** `ms` is the time since the step began. `press` is how deep the player's own practice rep is, or null while the film plays by itself. */
export function shotAt(id: StepId, ms: number, level: Level, press: number | null = null, reps = 0): Shot {
  const game = newGame(level); game.phase = "ride"; game.wallet = 64; game.leg = 0; game.distance = 20; game.push = 0.7;
  const squat = (d: number, done: number, up: boolean) => { game.task = { kind: "reps", move: "squat", target: 10, done }; game.depth = d; game.counter.hit = up; return mix(SPECS.squatA, SPECS.squatB, d); };
  const still = (over: Partial<Shot>): Shot => ({ game, spec: SPECS.stand, target: null, wrong: null, missId: 0, beat: "", ...over });
  if (id === "hello" || id === "ready" || id === "pause" || id === "choice" || id === "box" || id === "aunty" || id === "call") { squat(0, 3, false); return still({}); }
  if (id === "shape") { // one arm first, then the other, then it is held
    const t = ms % 7200, l = Math.min(1, Math.max(0, (t - 900) / 900)), r = Math.min(1, Math.max(0, (t - 2300) / 900)), L = mix(HALF, POSE, l), R = mix(HALF, POSE, r), spec: Spec = { ...POSE, armL: L.armL, armR: R.armR };
    const m = matchPose(shapeToBody(buildShape(spec, SAMPLE_STAND)), POSE, SAMPLE_STAND); game.ok = m.ok;
    game.task = { kind: "pose", pose: "handles", heldMs: Math.max(0, Math.min(1, (t - 3400) / 2600)) * 1000, needMs: 1000, leftMs: 9000 - t, rush: false };
    return still({ spec, target: POSE, beat: t > 3400 ? `ok${Math.floor(ms / 7200)}` : "" });
  }
  if (id === "next") { game.phase = "rest"; game.restMs = 10000; game.phaseMs = ms % 8000; game.task = { kind: "reps", move: "lunge", target: 8, done: 0 }; return still({ spec: moveSpec("lunge", ms * 0.8) }); }
  if (id === "wrong") { // the mistake first, so nobody waits for the red lines
    const t = ms % WRONG.all, n = Math.floor(ms / WRONG.all);
    if (t < WRONG.red) { squat(0, 3, false); return still({ target: SPECS.squatB, wrong: "low", missId: n + 1, beat: `bad${n}` }); }
    if (t < WRONG.good) { const p = (t - WRONG.red) / (WRONG.good - WRONG.red), d = hump(p); return still({ spec: squat(d, 3, p > 0.5), target: p > 0.5 ? homeSpec("squat") : SPECS.squatB }); }
    if (t < WRONG.rest) { squat(0, 4, false); return still({ target: SPECS.squatB, beat: `good${n}` }); }
    return still({ spec: squat(hump((t - WRONG.rest) / (WRONG.all - WRONG.rest)) * 0.5, 4, false), target: SPECS.squatB });
  }
  if (press !== null) { const spec = squat(press, reps, press > 0.96); return still({ spec, target: press > 0.96 ? homeSpec("squat") : SPECS.squatB }); }
  const p = (ms % REP_MS) / REP_MS, n = Math.floor(ms / REP_MS), up = p > 0.5, spec = squat(hump(p), n % 10, up);
  return still({ spec, target: up ? homeSpec("squat") : SPECS.squatB, beat: n ? `rep${n}` : "" });
}

/** The pretend friend in the tour of the race: squats of their own, a little slower. In Aunty's step they barely bend, so she has something to say. */
export function friendAt(id: StepId, ms: number): { spec: Spec; reps: number } {
  const all = 3700, t = ms + 1500, p = (t % all) / all; if (id === "hello" || id === "ready" || id === "call") return { spec: SPECS.stand, reps: 3 };
  return { spec: mix(SPECS.squatA, SPECS.squatB, hump(p) * (id === "aunty" ? 0.35 : 1)), reps: id === "aunty" ? 3 : 3 + (Math.floor(t / all) % 9) };
}

export type Box = { x: number; y: number; w: number; h: number };
export type Place = { x: number; y: number; side: "left" | "right" | "above" | "below" | "over" };
const GAP = 64, EDGE = 16;
/** Beside what it talks about if there is room, else above or below, else at the end of the screen where it hides the least. */
export function placeCard(hole: Box | null, card: { w: number; h: number }, screen: { w: number; h: number }): Place {
  const clamp = (v: number, size: number, max: number) => Math.max(EDGE, Math.min(max - size - EDGE, v)), gap = screen.w < 768 ? 44 : GAP;
  if (!hole) return { x: (screen.w - card.w) / 2, y: clamp((screen.h - card.h) / 2, card.h, screen.h), side: "over" };
  const cx = hole.x + hole.w / 2, cy = hole.y + hole.h / 2, x = clamp(cx - card.w / 2, card.w, screen.w), y = clamp(cy - card.h / 2, card.h, screen.h);
  const right = screen.w - hole.x - hole.w, left = hole.x, below = screen.h - hole.y - hole.h, above = hole.y;
  if (right >= card.w + gap + EDGE) return { x: hole.x + hole.w + gap, y, side: "right" };
  if (left >= card.w + gap + EDGE) return { x: hole.x - gap - card.w, y, side: "left" };
  if (above >= card.h + gap + EDGE) return { x, y: hole.y - gap - card.h, side: "above" };
  if (below >= card.h + gap + EDGE) return { x, y: hole.y + hole.h + gap, side: "below" };
  const ends = [{ x, y: EDGE }, { x, y: screen.h - card.h - EDGE }, { x: screen.w - card.w - EDGE, y }, { x: EDGE, y }], hides = (p: { x: number; y: number }) => Math.max(0, Math.min(p.x + card.w, hole.x + hole.w) - Math.max(p.x, hole.x)) * Math.max(0, Math.min(p.y + card.h, hole.y + hole.h) - Math.max(p.y, hole.y));
  return { ...ends.reduce((best, p) => (hides(p) < hides(best) ? p : best)), side: "over" };
}
/** A soft curve from the card to the edge of the light. */
export function arrowPath(hole: Box, at: Place, card: { w: number; h: number }): string | null {
  if (at.side === "over") return null;
  const near = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), flat = at.side === "left" || at.side === "right", off = 8;
  if (flat) {
    const x1 = at.side === "right" ? at.x - 4 : at.x + card.w + 4, x2 = at.side === "right" ? hole.x + hole.w + off : hole.x - off, y1 = at.y + card.h / 2, y2 = near(y1, hole.y + Math.min(24, hole.h / 2), hole.y + hole.h - Math.min(24, hole.h / 2));
    return `M${x1} ${y1} Q${(x1 + x2) / 2} ${(y1 + y2) / 2 - 26} ${x2} ${y2}`;
  }
  const y1 = at.side === "below" ? at.y - 4 : at.y + card.h + 4, y2 = at.side === "below" ? hole.y + hole.h + off : hole.y - off, x1 = at.x + card.w / 2, x2 = near(x1, hole.x + Math.min(24, hole.w / 2), hole.x + hole.w - Math.min(24, hole.w / 2));
  return `M${x1} ${y1} Q${(x1 + x2) / 2 + 26} ${(y1 + y2) / 2} ${x2} ${y2}`;
}
