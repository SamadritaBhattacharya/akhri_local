// Values that change every frame. Kept outside React so 60 updates a second cost nothing.
import type { Spec, Stand } from "@/core/body";
import { SPECS } from "@/core/body";
import type { Who } from "@/core/lines";

export const live = {
  speed: 1, // train speed, 0 = stopped
  travel: 0, // metres travelled, for anything that scrolls past
  speaking: null as Who | null,
  mood: 0, // -1 angry .. 1 happy
  coach: SPECS.stand as Spec, // what the 3D coach is doing
  friend: SPECS.stand as Spec, // what the pretend friend is doing in "How to play"
  sampleStand: null as Stand | null, // where the 3D sample player stands on screen
  treatLeft: 0, // how much of the chai or water is left, 1 = full
  broke: false,
  reduced: false,
  turn: 0, // whom Aunty faces when two friends play: -1 the left one, 1 the right one
  look: 0, // where the mouse is in the lobby, -1 left .. 1 right
};
export const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
