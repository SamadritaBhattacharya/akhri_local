// Aunty's eye: works out what is wrong with the player's posture, so she can tease and tell them how to fix it.
// It only gives advice. It never takes money or reps away.
import { SPECS, feetSeen, mid, visible, type Body, type Stand } from "./body";
import type { MoveId } from "./config";
import type { Game } from "./engine";
import { LINES, type LineId } from "./lines";
import { hipDrop } from "./moves";

export type Fault = "up" | "side" | "shape" | "still" | "low" | "tall" | "tilt" | "knees" | "march" | "lunge" | "punch";
const BAD_REP: Record<MoveId, Fault> = { squat: "low", march: "march", reach: "up", lunge: "lunge", punch: "punch" };
const LAST_MS = 1500; // a mistake must last this long, so a player on the way into a pose is left alone
const AGAIN_MS = 14000; // do not nag about the same thing

/** What is wrong right now, or null. */
export function look(g: Game, b: Body, s: Stand): Fault | null {
  const t = g.task;
  if (!visible(b)) return null;
  const hip = mid(b.lHip, b.rHip), sho = mid(b.lSho, b.rSho), tilt = Math.abs(sho.x - hip.x) / s.torso;
  if (t.kind === "pose") {
    if (!Object.keys(g.ok).length) return null;
    const spec = SPECS[t.pose];
    if (!g.ok.hips) return spec.drop ? "low" : hipDrop(b, s) > 0.12 ? "tall" : null;
    for (const [arm, upper, fore] of [[spec.armL, "armLu", "armLf"], [spec.armR, "armRu", "armRf"]] as const) {
      if (g.ok[upper] && g.ok[fore]) continue;
      return arm[0] >= 150 ? "up" : arm[0] >= 70 && arm[0] <= 110 ? "side" : "shape";
    }
    return tilt > 0.27 ? "tilt" : null;
  }
  if (t.kind !== "reps" || t.move === "lunge") return null;
  if (tilt > 0.27) return "tilt";
  if (t.move === "squat" && feetSeen(b) && hipDrop(b, s) > 0.2 && Math.abs(b.rKne.x - b.lKne.x) < Math.abs(b.rAnk.x - b.lAnk.x) * 0.7) return "knees";
  return null;
}

export class Posture {
  private fault: Fault | null = null; private ms = 0; private clock = 0; private flips = 0; private matched = false; private task: unknown = null;
  private told: Partial<Record<Fault, number>> = {}; private turn: Partial<Record<Fault, number>> = {};
  private waiting: { fault: Fault; until: number } | null = null; private rep: { fault: Fault; until: number } | null = null;

  /** A rep was too small to count. */
  badRep(move: MoveId) { this.rep = { fault: BAD_REP[move], until: this.clock + 2500 }; }
  goodRep() { if (this.waiting && Object.values(BAD_REP).includes(this.waiting.fault)) this.praise = true; }
  private praise = false;

  /** Returns the line Aunty should say now. `free` is false while somebody is talking. */
  watch(g: Game, b: Body | null, s: Stand | null, dt: number, free: boolean, gentle: boolean): LineId | null {
    this.clock += dt;
    if (!b || !s || (g.phase !== "ride" && g.phase !== "warmup")) { this.ms = 0; return null; }
    if (this.task !== g.task) { this.task = g.task; this.ms = 0; this.flips = 0; this.matched = false; this.fault = null; }
    let now = look(g, b, s);
    if (g.task.kind === "pose") { // in and out of the outline means shaky arms
      const m = Object.keys(g.ok).length > 0 && Object.values(g.ok).every(Boolean);
      if (this.matched && !m) this.flips++;
      this.matched = m;
      if (this.flips >= 2 && !m && now !== "low" && now !== "tall") now = "still";
    }
    this.ms = now && now === this.fault ? this.ms + dt : 0; this.fault = now;

    if (this.waiting) {
      if (this.clock > this.waiting.until) { this.waiting = null; this.praise = false; }
      else if (free && (this.praise || (g.task.kind === "pose" && this.matched))) { this.waiting = null; this.praise = false; return "fix_done"; }
    }
    if (this.rep && this.clock > this.rep.until) this.rep = null;
    const bad = this.rep?.fault ?? (this.ms > (now === "still" ? 200 : LAST_MS) ? now : null);
    if (!bad || !free || this.clock - (this.told[bad] ?? -Infinity) < AGAIN_MS) return null;
    this.rep = null; this.told[bad] = this.clock; this.praise = false; this.waiting = { fault: bad, until: this.clock + 9000 };
    if (gentle) return `fix_${bad}_g` as LineId;
    const n = (this.turn[bad] = (this.turn[bad] ?? -1) + 1);
    return `fix_${bad}_${(n % 2) + 1}` as LineId;
  }
}
export const FIX_LINES = (Object.keys(LINES) as LineId[]).filter((k) => k.startsWith("fix_"));
