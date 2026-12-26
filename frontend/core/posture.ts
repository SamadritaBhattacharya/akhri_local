// Aunty's eye: works out what is wrong with the player's posture, so she can tease and tell them how to fix it.
// It only gives advice. It never takes money or reps away. Form that can hurt somebody comes first, before any other remark.
import { SPECS, feetSeen, mid, visible, type Body, type Stand } from "./body";
import type { Deg } from "./angles";
import type { MoveId } from "./config";
import type { Game } from "./engine";
import { LINES, type LineId } from "./lines";
import { PLANK_LINE, hipDrop, plank } from "./moves";

export type Fault = "up" | "side" | "shape" | "still" | "low" | "tall" | "tilt" | "knees" | "march" | "lunge" | "punch" | "lean" | "fast" | "sag";
/** Form that can cause an injury, with the plain instruction for the screen. Drafts: these need a trainer's review. */
export const RISK: Partial<Record<Fault, string>> = {
  knees: "Careful: push your knees out, over your toes", lean: "Careful: chest up, back straight", fast: "Careful: go down slowly, count to three", sag: "Careful: lift your hips into one straight line",
};
const RISK_MS: Partial<Record<Fault, number>> = { knees: 300, lean: 350, sag: 800 }; // a squat is only low for a moment
const FAST_MS = 150; // from the start of a squat to three quarters down
const LEAN = 50; // degrees forward
const BAD_REP: Partial<Record<MoveId, Fault>> = { squat: "low", march: "march", reach: "up", lunge: "lunge", punch: "punch" };
const LAST_MS = 1500; // a mistake must last this long, so a player on the way into a pose is left alone
const AGAIN_MS = 14000; // do not nag about the same thing

/** What is wrong right now, or null. */
export function look(g: Game, b: Body, s: Stand, deg: Deg = {}): Fault | null {
  const t = g.task;
  if (t.kind === "hold" && t.hold === "plank") { const p = plank(b); return p && p.flat && p.sag && p.line < PLANK_LINE ? "sag" : null; }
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
  const squat = t.kind === "hold" || t.move === "squat";
  if (squat && hipDrop(b, s) > 0.12 && (deg.lean ?? 0) > LEAN) return "lean";
  if (squat && feetSeen(b) && hipDrop(b, s) > 0.2 && Math.abs(b.rKne.x - b.lKne.x) < Math.abs(b.rAnk.x - b.lAnk.x) * 0.7) return "knees";
  if (t.kind !== "reps" || t.move === "lunge") return null;
  return tilt > 0.27 ? "tilt" : null;
}

export class Posture {
  private fault: Fault | null = null; private ms = 0; private clock = 0; private flips = 0; private matched = false; private task: unknown = null;
  private told: Partial<Record<Fault, number>> = {}; private turn: Partial<Record<Fault, number>> = {};
  private waiting: { fault: Fault; until: number } | null = null; private rep: { fault: Fault; until: number } | null = null;

  /** A rep was too small to count. */
  badRep(move: MoveId) { const fault = BAD_REP[move]; if (fault) this.rep = { fault, until: this.clock + 2500 }; }
  goodRep() { if (this.waiting && Object.values(BAD_REP).includes(this.waiting.fault)) this.praise = true; }
  private praise = false;
  private seen: Body | null = null; private seenAt = 0; private gap = 0; // how long the camera takes between pictures
  private warned = 0; private dropAt = 0; private quick = 0; private high = true;
  /** The risk that was just spoken about, for the screen. */
  risk: Fault | null = null;

  /** Two squats in a row that fall instead of being lowered. */
  private falling(g: Game, b: Body, s: Stand): boolean {
    if (g.task.kind !== "reps" || g.task.move !== "squat") { this.high = true; this.quick = 0; return false; }
    const d = hipDrop(b, s);
    if (d < 0.08) { this.high = true; this.dropAt = this.clock; return false; }
    if (!this.high || d < 0.25) return false;
    this.high = false; this.quick = this.gap < 70 && this.clock - this.dropAt < FAST_MS ? this.quick + 1 : 0; // a slow camera makes every squat look sudden, so then she says nothing
    return this.quick >= 2;
  }

  /** Returns the line Aunty should say now. `free` is false while somebody is talking. */
  watch(g: Game, b: Body | null, s: Stand | null, dt: number, free: boolean, gentle: boolean, deg: Deg = {}): LineId | null {
    this.clock += dt;
    if (b !== this.seen) { this.gap += (Math.min(500, this.clock - this.seenAt) - this.gap) * 0.3; this.seen = b; this.seenAt = this.clock; }
    if (!b || !s || (g.phase !== "ride" && g.phase !== "warmup")) { this.ms = 0; return null; }
    if (this.task !== g.task) { this.task = g.task; this.ms = 0; this.flips = 0; this.matched = false; this.fault = null; }
    let now = look(g, b, s, deg);
    if (this.falling(g, b, s)) { this.quick = 0; this.rep = { fault: "fast", until: this.clock + 3000 }; }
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
    const risky = now && RISK_MS[now] && this.ms > RISK_MS[now]! ? now : null;
    const bad = risky ?? this.rep?.fault ?? (this.ms > (now === "still" ? 200 : (now && RISK_MS[now]) ?? LAST_MS) ? now : null);
    if (!bad || !free || this.clock - (this.told[bad] ?? -Infinity) < AGAIN_MS) return null;
    this.rep = null; this.told[bad] = this.clock; this.praise = false; this.waiting = { fault: bad, until: this.clock + 9000 };
    this.risk = RISK[bad] ? bad : null;
    if (this.risk && ++this.warned % 3 === 0) return "fix_ease"; // a trainer would stop the set and make it easier
    if (gentle) return `fix_${bad}_g` as LineId;
    const n = (this.turn[bad] = (this.turn[bad] ?? -1) + 1);
    return `fix_${bad}_${(n % 2) + 1}` as LineId;
  }
}
export const FIX_LINES = (Object.keys(LINES) as LineId[]).filter((k) => k.startsWith("fix_"));
