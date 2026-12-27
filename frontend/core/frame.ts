// Where the player goes on the screen: always between the station board and whatever is at the bottom, whole, from head to feet.
import type { Body, Stand } from "./body";

/** The camera picture is drawn `z` screens tall, starting `y` screens from the top. `x` moves it sideways from the middle, also in screen heights. */
export type View = { z: number; y: number; x?: number };
export const FLOOR = 0.95; // where feet stand when nothing covers the bottom of the screen
const MIN = 0.18, MAX = 1.3, MAX_TOP = 0.34, MIN_ROOM = 0.18;

/** `top` and `bottom` are the free part of the screen, 0 to 1. `armsUp` keeps room for hands above the head. */
export function frameFor(s: Stand, top: number, bottom: number, armsUp = false): View {
  const roof = Math.min(MAX_TOP, Math.max(0, top)), floor = Math.max(roof + MIN_ROOM, Math.min(1, bottom));
  const head = s.noseY - (s.shoY - s.noseY) * 1.05, high = armsUp ? Math.min(head, s.shoY - s.arm * 1.12) : head;
  const foot = s.footY + s.leg * 0.12, cut = foot > 1; // the camera cuts the feet off, so its bottom edge goes to the bottom of the free part
  const low = cut ? 1 : foot, line = cut && bottom >= FLOOR ? 1 : floor;
  const z = Math.min(MAX, Math.max(MIN, (line - roof) / Math.max(0.2, low - high)));
  return { z, y: Math.max(roof - high * z, line - low * z) }; // if both cannot fit, the head wins
}
/** On a narrow phone, a player who stands to one side would be cut off. Move the picture just enough to show their shoulders and hands. */
export function panFor(s: Stand, aspect: number, z: number, screen: number): number {
  const at = (s.cx - aspect / 2) * z, room = Math.max(0, screen / 2 - (s.shoW / 2 + s.arm * 0.75) * z);
  return Math.min(room, Math.max(-room, at)) - at;
}
/** Before the player is measured: the whole camera picture, under the message. */
export const wholePicture = (top: number): View => { const y = Math.min(MAX_TOP, Math.max(0, top)); return { z: 1 - y, y }; };
/** The same idea for the 3D train while a panel is open: everybody moves up and gets a little smaller. */
export function sceneFor(top: number, bottom: number): View {
  const HEADS = 0.25, FEET = 0.93; if (bottom >= FLOOR) return { z: 1, y: 0 };
  const z = Math.min(1, Math.max(0.6, (bottom - top) / (FEET - HEADS)));
  return { z, y: Math.min(0, bottom - FEET * z) };
}
export const glide = (a: View, b: View, dt: number, ms = 260): View => { const t = 1 - Math.exp(-dt / ms); return { z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t, x: (a.x ?? 0) + ((b.x ?? 0) - (a.x ?? 0)) * t }; };

/** Choosing with a raised hand, for a player who stands too far away to tap. Hands must come down first, so an old gesture never answers a new question. */
export class HandPick {
  private armed = false; private side: 0 | 1 | null = null; private ms = 0;
  static HOLD_MS = 1200;
  reset() { this.armed = false; this.side = null; this.ms = 0; }
  /** Returns the chosen side once: 0 is the hand on the left of the screen. */
  next(b: Body | null, dt: number): 0 | 1 | null {
    if (!b) { this.side = null; this.ms = 0; return null; }
    const up = (k: "l" | "r") => b[`${k}Wri`].v > 0.5 && b[`${k}Wri`].y < b.nose.y, l = up("l"), r = up("r");
    if (!l && !r) { this.armed = true; this.side = null; this.ms = 0; return null; }
    const side = l && r ? null : l ? 0 : 1;
    if (!this.armed || side === null) { this.side = null; this.ms = 0; return null; }
    if (side !== this.side) { this.side = side; this.ms = 0; }
    if ((this.ms += dt) < HandPick.HOLD_MS) return null;
    this.reset(); return side;
  }
  get now(): { side: 0 | 1; fill: number } | null { return this.side === null ? null : { side: this.side, fill: Math.min(1, this.ms / HandPick.HOLD_MS) }; }
}
