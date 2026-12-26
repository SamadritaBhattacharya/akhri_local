// Landmark maths. Points are in image space with y pointing down, x already mirrored and
// scaled by the aspect ratio, so one unit is the image height in both directions.
import type { MoveId, PoseId } from "./config";

export type P = { x: number; y: number; v: number };
export type XY = { x: number; y: number };

// MediaPipe pose indexes. "l" means the side shown on the left of the mirrored picture.
export const IDX = { nose: 0, lSho: 11, rSho: 12, lElb: 13, rElb: 14, lWri: 15, rWri: 16, lHip: 23, rHip: 24, lKne: 25, rKne: 26, lAnk: 27, rAnk: 28, lHee: 29, rHee: 30, lToe: 31, rToe: 32 } as const;
export type Joint = keyof typeof IDX;
export type Body = Record<Joint, P>;
export type Shape = Record<Joint, XY>;
const JOINTS = Object.keys(IDX) as Joint[];

/** Body measurements taken while the player stands still. Everything is judged relative to these. */
export type Stand = { cx: number; footY: number; kneeY: number; hipY: number; shoY: number; noseY: number; hipW: number; shoW: number; leg: number; torso: number; arm: number; stance: number };

export function toBody(landmarks: { x: number; y: number; visibility?: number }[], aspect: number): Body {
  const out = {} as Body;
  for (const j of JOINTS) {
    const p = landmarks[IDX[j]];
    out[j] = { x: (1 - p.x) * aspect, y: p.y, v: p.visibility ?? 1 };
  }
  for (const k of ["l", "r"] as const) { // a hidden ankle can be worked out from the heel or the toe
    const ank = out[`${k}Ank`], hee = out[`${k}Hee`], toe = out[`${k}Toe`], foot = hee.v >= toe.v ? hee : toe;
    if (ank.v < 0.5 && foot.v > ank.v) out[`${k}Ank`] = { x: foot.x, y: foot.y - (foot.y - out[`${k}Kne`].y) * 0.14, v: foot.v };
  }
  return out;
}

/** Exponential smoothing so jitter does not count as movement. */
export function smooth(prev: Body | null, next: Body, k = 0.55): Body {
  if (!prev) return next;
  const out = {} as Body;
  for (const j of JOINTS) out[j] = { x: prev[j].x + (next[j].x - prev[j].x) * k, y: prev[j].y + (next[j].y - prev[j].y) * k, v: next[j].v };
  return out;
}

export const mid = (a: XY, b: XY): XY => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);

export const ALL: Joint[] = JOINTS;
export function visible(b: Body, joints: Joint[] = ["lSho", "rSho", "lHip", "rHip", "lKne", "rKne"], min = 0.5): boolean {
  return joints.every((j) => b[j].v >= min && b[j].y > -0.05 && b[j].y < 1.05);
}

/** Are both feet really in the picture? Laptops on a desk often cut them off, and then the tracker pins the ankles to the bottom edge. */
export const feetSeen = (b: Body) => visible(b, ["lAnk", "rAnk"]) && Math.max(b.lAnk.y, b.rAnk.y) < 0.965;

/** Which of the tracked people is playing? Stay with the last known player; otherwise take the one with clear legs, large and central. */
export function pickPlayer(people: Body[], aspect: number, last: XY | null): number {
  let best = -1, top = -Infinity;
  people.forEach((b, i) => {
    if (!visible(b, ["lSho", "rSho", "lHip", "rHip"])) return;
    const hip = mid(b.lHip, b.rHip), gap = last ? dist(hip, last) : 0;
    if (gap > 0.35) return; // somebody else, not a player who moved
    const legs = Math.min(b.lKne.v, b.rKne.v, b.lAnk.v, b.rAnk.v), torso = dist(hip, mid(b.lSho, b.rSho));
    const score = last ? -gap : legs + torso * 2 - Math.abs(hip.x - aspect / 2);
    if (score > top) { top = score; best = i; }
  });
  return best;
}

export function measure(b: Body, feet = feetSeen(b)): Stand {
  const hip = mid(b.lHip, b.rHip), sho = mid(b.lSho, b.rSho), kne = mid(b.lKne, b.rKne);
  // Without feet, the knees tell us the rest: thigh and shin are about the same length.
  const ank = feet ? mid(b.lAnk, b.rAnk) : { x: kne.x, y: hip.y + (kne.y - hip.y) * 2 };
  const leg = Math.max(0.1, ank.y - hip.y), torso = Math.max(0.08, hip.y - sho.y);
  return {
    cx: hip.x, footY: ank.y, kneeY: kne.y, hipY: hip.y, shoY: sho.y, noseY: Math.min(b.nose.y, sho.y - torso * 0.3), leg, torso, // bending to the camera must not turn the head upside down
    hipW: Math.max(0.03, Math.abs(b.rHip.x - b.lHip.x)), shoW: Math.max(0.06, Math.abs(b.rSho.x - b.lSho.x)),
    stance: Math.min(Math.max(Math.abs(b.rAnk.x - b.lAnk.x), Math.abs(b.rHip.x - b.lHip.x)), Math.abs(b.rSho.x - b.lSho.x) * 1.2) / 2, // how wide this player stands
    arm: torso * 1.08, // arms are often bent while standing, so estimate from the torso
  };
}

/** Is the player standing straight and still enough to measure? */
export function standingStraight(b: Body, feet = feetSeen(b)): boolean {
  if (!visible(b)) return false;
  const s = measure(b, feet);
  const kneeStraight = Math.abs(b.lKne.x - b.lHip.x) < s.leg * 0.28 && Math.abs(b.rKne.x - b.rHip.x) < s.leg * 0.28;
  return kneeStraight && s.leg > s.torso * 1.05 && s.leg + s.torso > 0.24;
}

export type Spec = {
  drop?: number; // hips down, as a share of leg length
  shift?: number; // hips sideways, as a share of leg length
  armL: [number, number]; armR: [number, number]; // upper arm and forearm angles in degrees: 0 down, 90 outwards, 180 up
  feet?: [number, number]; // extra foot spread, as a share of leg length
  liftL?: number; liftR?: number; // knee lift 0..1
  rise?: number; // the whole body off the floor, as a share of leg length
};

const REST: [number, number] = [12, 6];
export const SPECS: Record<PoseId | "stand" | `${MoveId}A` | `${MoveId}B`, Spec> = {
  stand: { armL: REST, armR: REST },
  handles: { armL: [158, 172], armR: [158, 172] },
  door: { armL: [90, 90], armR: [90, 90] },
  pakad: { armL: [165, 172], armR: [48, -62] },
  patli: { armL: [172, 188], armR: [172, 188] },
  namaste: { drop: 0.24, armL: [28, -128], armR: [28, -128], feet: [0.16, 0.16] },
  squatA: { armL: REST, armR: REST, feet: [0.12, 0.12] },
  squatB: { drop: 0.36, armL: [30, -128], armR: [30, -128], feet: [0.12, 0.12] },
  marchA: { armL: [20, 60], armR: [20, 60], liftL: 1 },
  marchB: { armL: [20, 60], armR: [20, 60], liftR: 1 },
  reachA: { armL: [35, 150], armR: [35, 150] },
  reachB: { armL: [168, 176], armR: [168, 176] },
  lungeA: { drop: 0.2, shift: -0.34, armL: [30, -120], armR: [30, -120], feet: [0.42, 0.42] },
  lungeB: { drop: 0.2, shift: 0.34, armL: [30, -120], armR: [30, -120], feet: [0.42, 0.42] },
  punchA: { armL: [90, 90], armR: [35, 150] },
  jumpA: { armL: [30, 40], armR: [30, 40], drop: 0.1 },
  jumpB: { armL: [40, 70], armR: [40, 70], rise: 0.22 },
  punchB: { armL: [35, 150], armR: [90, 90] },
};

export function mix(a: Spec, b: Spec, t: number): Spec {
  const n = (x = 0, y = 0) => x + (y - x) * t;
  const pair = (x: [number, number] = [0, 0], y: [number, number] = [0, 0]): [number, number] => [n(x[0], y[0]), n(x[1], y[1])];
  return { drop: n(a.drop, b.drop), shift: n(a.shift, b.shift), armL: pair(a.armL, b.armL), armR: pair(a.armR, b.armR), feet: pair(a.feet, b.feet), liftL: n(a.liftL, b.liftL), liftR: n(a.liftR, b.liftR), rise: n(a.rise, b.rise) };
}

/** Knee position for a leg seen from the front: the leg looks shorter as it bends, so the knee moves outwards. */
function kneeAt(hip: XY, ank: XY, leg: number, side: number): XY {
  const m = mid(hip, ank);
  const bend = Math.max(0, 1 - dist(hip, ank) / leg);
  return { x: m.x + side * leg * bend * 0.62, y: m.y };
}

/** Where the player's joints should be for a pose, built from their own measurements. */
export function buildShape(spec: Spec, s: Stand): Shape {
  const hip = { x: s.cx + (spec.shift ?? 0) * s.leg, y: s.hipY + ((spec.drop ?? 0) - (spec.rise ?? 0)) * s.leg };
  const lean = (spec.shift ?? 0) * s.leg * 0.12;
  const sho = { x: hip.x - lean, y: hip.y - s.torso };
  const [fl, fr] = spec.feet ?? [0, 0];
  const side = (sign: -1 | 1, arm: [number, number], foot: number, lift: number) => {
    const S = { x: sho.x + (sign * s.shoW) / 2, y: sho.y };
    const H = { x: hip.x + (sign * s.hipW) / 2, y: hip.y };
    const seg = (from: XY, deg: number, len: number): XY => ({ x: from.x + sign * Math.sin((deg * Math.PI) / 180) * len, y: from.y + Math.cos((deg * Math.PI) / 180) * len });
    const E = seg(S, arm[0], s.arm * 0.52);
    const W = seg(E, arm[1], s.arm * 0.48);
    const planted = { x: s.cx + sign * (s.stance + foot * s.leg), y: s.footY - (spec.rise ?? 0) * s.leg };
    const straight = kneeAt(H, planted, s.leg, sign);
    const up = { x: H.x + sign * s.leg * 0.04, y: H.y + s.leg * 0.12 };
    const K = { x: straight.x + (up.x - straight.x) * lift, y: straight.y + (up.y - straight.y) * lift };
    const A = { x: planted.x, y: planted.y - s.leg * 0.42 * lift };
    const hee = { x: A.x, y: A.y + s.leg * 0.05 }, toe = { x: A.x + sign * s.leg * 0.06, y: A.y + s.leg * 0.1 };
    return { S, H, E, W, K, A, hee, toe };
  };
  const l = side(-1, spec.armL, fl, spec.liftL ?? 0), r = side(1, spec.armR, fr, spec.liftR ?? 0);
  return { nose: { x: sho.x, y: sho.y - (s.shoY - s.noseY) }, lSho: l.S, rSho: r.S, lElb: l.E, rElb: r.E, lWri: l.W, rWri: r.W, lHip: l.H, rHip: r.H, lKne: l.K, rKne: r.K, lAnk: l.A, rAnk: r.A, lHee: l.hee, rHee: r.hee, lToe: l.toe, rToe: r.toe };
}

export const LIMBS: Record<string, [Joint, Joint]> = {
  armLu: ["lSho", "lElb"], armLf: ["lElb", "lWri"], armRu: ["rSho", "rElb"], armRf: ["rElb", "rWri"],
};

/** How well the player fills the outline, 0..1, plus which parts match. Judged on shape, so standing a bit off-centre is fine. */
export function matchPose(b: Body, spec: Spec, s: Stand): { score: number; ok: Record<string, boolean> } {
  const want = buildShape(spec, s);
  const ok: Record<string, boolean> = {};
  let total = 0;
  for (const [name, [from, to]] of Object.entries(LIMBS)) {
    const a = Math.atan2(b[to].y - b[from].y, b[to].x - b[from].x), w = Math.atan2(want[to].y - want[from].y, want[to].x - want[from].x);
    const err = Math.abs(Math.atan2(Math.sin(a - w), Math.cos(a - w))) * (180 / Math.PI);
    // A forearm pointing at the camera looks short and its angle is noise, so allow more there.
    const free = name.endsWith("f") ? 48 : 30;
    ok[name] = err < free && b[to].v > 0.3;
    total += Math.max(0, 1 - Math.max(0, err - free * 0.5) / 60) * 0.19;
  }
  const drop = (mid(b.lHip, b.rHip).y - s.hipY) / s.leg;
  const dropErr = Math.abs(drop - (spec.drop ?? 0));
  ok.hips = spec.drop ? drop > spec.drop - 0.09 : dropErr < 0.12;
  total += Math.max(0, 1 - Math.max(0, dropErr - 0.06) / 0.3) * 0.24;
  return { score: Math.min(1, total), ok };
}
export const isMatch = (m: { ok: Record<string, boolean> }) => Object.values(m.ok).every(Boolean);

/** Turn a target shape back into landmarks. Used by the sample ride and the tests. */
export function shapeToBody(shape: Shape): Body {
  const out = {} as Body;
  for (const j of JOINTS) out[j] = { ...shape[j], v: 1 };
  return out;
}
export const SAMPLE_STAND: Stand = { cx: 0.667, footY: 0.93, kneeY: 0.73, hipY: 0.53, shoY: 0.27, noseY: 0.16, hipW: 0.1, shoW: 0.17, leg: 0.4, torso: 0.26, arm: 0.28, stance: 0.05 };
