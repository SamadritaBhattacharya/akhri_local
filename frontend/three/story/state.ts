// What the Story Mode scene needs every frame. Kept outside React, like live.ts.
import type { Saga } from "@/core/saga";
import type { Who } from "@/core/lines";
import type { Speaker } from "@/core/saga.lines";

export type Fx = "sparks" | "dust" | "cheer";
export const tale = {
  s: null as Saga | null, sample: false,
  pull: 0, // how hard the train pulls at things along its length, metres per second squared
  brake: 0, // 1 while the brakes scream, then it fades
  knock: 0, // one bump for the box, used up by the scene
  run: 0, // metres run along the platform
  hold: 0, // how well the door is being held, 0 to 1, eased
  ring: 0, // the hidden phone, 1 while it rings or talks
  speaker: null as Speaker | null, // whose line is on the screen
  fx: [] as { name: Fx; at: [number, number, number] }[],
  tools: { jolt: "loading", recast: "loading", effekseer: "loading" } as Record<"jolt" | "recast" | "effekseer", "loading" | "on" | "off">,
};
/** The face that moves for each voice. Four characters share the two spare names of the normal game. */
export const FACE: Record<Speaker, Who | null> = { aunty: "aunty", tc: "tc", conductor: "conductor", chai: "announcer", bunty: "player", voice: null, you: null, text: null };

/** The moment the station clock finally moves, and everybody may celebrate. */
export const ticked = (s: Saga) => !!s.ending && s.ending !== "passenger" && (s.beat === "over" || s.line >= (s.ending === "secret" ? 4 : 3));

export type Stage = "platform" | "coach";
/** Which of the two sets a moment is played on. */
export function setOf(s: Saga): Stage {
  if (s.beat === "title") return "platform"; // every chapter opens with the train from outside
  if (s.ending) return s.ending === "passenger" ? "coach" : "platform";
  return s.chapter === 0 ? (s.beat === "hook" ? "coach" : "platform") : s.chapter === 3 ? (s.beat === "hook" ? "platform" : "coach") : s.chapter === 4 ? "platform" : "coach";
}
/** The game view, where the player's own picture stands in the scene. Everything else is a film shot. */
export const playing = (s: Saga) => s.beat === "choice" || s.beat === "ready" || s.beat === "work";
/** Night until the tunnel is behind us. */
export const lookOf = (s: Saga) => (s.ending === "passenger" ? 2 : s.chapter === 3 && (s.beat === "after" || s.beat === "hook") ? 4 : s.beat === "title" && s.chapter > 0 && s.chapter < 4 ? s.chapter - 1 : s.chapter);
