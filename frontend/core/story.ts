// The little story around the player's own workout: every exercise is something that happens on the last train home. Written by hand, so it costs nothing and stays kind.
import { HOLDS, MOVES, PACE, POSES, RIDE, STATIONS, type MoveId } from "./config";
import { gentler, roundsOf, type Plan, type PlanItem, type Sore, type Use } from "./engine";
import { t } from "./i18n";

/** {amount} becomes "20 seconds" or "10 reps". The two versions take turns. */
const BEATS: Record<Use, [string, string]> = {
  march: ["The train is rolling! March along the platform to keep up: {amount}.", "Wrong coach! March through the crowd to the right one: {amount}."],
  jump: ["Puddles on the platform. Hop over them: {amount}.", "The chaiwala drops his glasses. Hop clear of them: {amount}."],
  reach: ["The train jerks. Grab the handles above you: {amount}.", "Your bag goes on the top rack, and so does everyone else's: {amount}."],
  squat: ["A seat is free! No, taken. Sit and stand again: {amount}.", "Aunty tests every seat, and so do you: {amount}."],
  lunge: ["Mind the gap. Step wide across it: {amount}.", "Bags all over the aisle. Step wide around them: {amount}."],
  punch: ["Everybody pushes in. Make some room for your elbows: {amount}.", "The door is stuck. Push it open, one arm at a time: {amount}."],
  sit: ["No seat, so sit on air and look comfortable: {amount}.", "Aunty wants to see who sits longer without a seat: {amount}."],
  plank: ["Tiffin boxes need a flat table. Be the table: {amount}.", "The luggage rack is full. Hold flat like a shelf: {amount}."],
  handles: ["Sharp turn! Both hands on the handles: {amount}.", "The driver found the brakes. Hold both handles: {amount}."],
  door: ["Someone wants to jump off early. Block the door: {amount}.", "Hold the door for a late friend: {amount}."],
  pakad: ["Your hero entry. Hold the pole and pose: {amount}.", "Someone is filming. One hand up, look like a star: {amount}."],
  patli: ["Squeeze through the narrow aisle, thin as a ticket: {amount}.", "Three people, one gap. Stand narrow: {amount}."],
  namaste: ["Greet Aunty properly, low and polite: {amount}.", "The ticket checker walks by. A deep namaste: {amount}."],
};

/** The story of the ride, one chapter for each stop: a box of ladoos has to reach a birthday in Borivali. Clean reps carry it gently, sloppy ones crush the sweets. */
export const CHAPTERS: { title: string; text: string }[] = [
  { title: "The last local", text: "00:58, Churchgate. Aunty hands you a box of 12 ladoos: Bunty's birthday cake never came, so these must reach Borivali tonight. The train only moves when you do." },
  { title: "The only seat", text: "Dadar pours in and the box is getting squeezed. It needs a seat. There is one left, and Aunty is guarding it." },
  { title: "The smell of ladoo", text: "The ticket checker smells sweets and trouble. He wants your ticket, and your story had better stay the same." },
  { title: "Legs only", text: "The motor has given up after Andheri. From here the whole train runs on your legs. Bunty is waiting at the door." },
];
/** How it ends depends on the player's form. */
export const ending = (left: number, all: number) => (left === all ? t("All {n} ladoos arrived whole. Bunty shares the first one with you.", { n: all }) : t("{n} of {all} ladoos arrived whole. The rest are now ladoo powder. Cleaner reps next time!", { n: left, all }));

/** Done by the clock? Holds, poses, and moves with a time instead of reps. */
export const timed = (i: Pick<PlanItem, "use" | "reps" | "seconds">) => !(i.use in MOVES) || (!!i.seconds && !i.reps);
export const amountOf = (i: PlanItem) => (timed(i) ? t("{n} seconds", { n: i.seconds ?? RIDE.poseHoldS }) : t("{n} reps", { n: i.reps }));
/** What happens on the train during this exercise. `nth` counts how often the same one came before. */
export const beat = (i: PlanItem, nth: number, sore: Sore[] = []) => t(BEATS[gentler(i.use, sore)][nth % 2], { amount: amountOf(i) });

/** Which part of the line each exercise falls in, so the popup can show the ride station by station. */
export function storyOf(plan: Plan, sore: Sore[] = []): { from: string; to: string; text: string }[] {
  const seen: Partial<Record<Use, number>> = {}, n = plan.items.length, legs = STATIONS.length - 1;
  return plan.items.map((i, k) => {
    const use = gentler(i.use, sore), nth = seen[use] ?? 0, leg = Math.min(legs - 1, Math.floor((k / n) * legs)); seen[use] = nth + 1;
    return { from: STATIONS[leg].name, to: STATIONS[leg + 1].name, text: beat(i, nth, sore) };
  });
}
/** About how long the ride takes, with the warm-up, the stations and the cool-down. */
export function minutesOf(p: Plan): number {
  const work = (i: PlanItem) => (timed(i) ? (i.seconds ?? RIDE.poseHoldS) + 6 : i.reps * PACE[i.use as MoveId]) + (i.rest ?? RIDE.planRestS);
  return Math.max(1, Math.round((p.items.reduce((s, i) => s + work(i) * (i.sets ?? 1), 0) * roundsOf(p) + 210) / 60));
}
/** The most one set may ask for. The server has the same limits. */
export const limitOf = (i: Pick<PlanItem, "use" | "reps" | "seconds">) => (!timed(i) ? { march: 100, reach: 40, squat: 40, lunge: 40, punch: 80, jump: 30 }[i.use as MoveId] : i.use in MOVES ? 300 : i.use in HOLDS ? 120 : 60);
export const USES = [...Object.keys(MOVES), ...Object.keys(HOLDS), ...Object.keys(POSES)] as Use[];
