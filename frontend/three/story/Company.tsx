"use client";
// Everybody in Story Mode. The table below says where each person should be; Recast finds the way there, and the clips in moves.glb do the acting.
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { Spec } from "@/core/body";
import { moveSpec } from "@/core/sample";
import { lens } from "../landing/Effects";
import { playing, FACE, setOf, tale, ticked, type Stage } from "./state";
import { workOf, type Saga } from "@/core/saga";
import type { Speaker } from "@/core/saga.lines";
import { Human, type Cast, type Clip } from "../landing/Human";
import { damp, live } from "../live";
import { COACH, DOOR_Z as D, PLATFORM, makeWalkers, type Walkers } from "./nav";
import { TOP } from "./Platform";
import { useTall } from "./Props";

/** Where the player's own picture stands on each set: a point, and which way the camera looks at it. */
export const frameOf = (s: Saga): { at: [number, number, number]; turn: number } => (setOf(s) === "coach" ? { at: [0, 0, 0], turn: 0 } : s.chapter === 0 ? { at: [-3.4, TOP, 0], turn: 0 } : { at: [-1.05, TOP, D], turn: -Math.PI / 2 });
export const HERO_Z = 0.9;

type Id = "aunty" | "tc" | "conductor" | "bunty" | "hero" | "w1" | "w2" | "m3" | "d1" | "d2";
/** `seat`: walk to the aisle first, then sit down. `from`: where they come in. */
type Cue = { x: number; z: number; face: number; act?: Clip; seat?: boolean; from?: [number, number]; strike?: "cheer" | "march" | "coach"; asleep?: boolean };
const SEATS: Partial<Record<Id, [number, number]>> = { w1: [1.3, -1.15], w2: [-1.3, -3.35], m3: [1.3, -3], d1: [-1.3, -2.5], d2: [1.3, -5.2] };
const CROWD: Partial<Record<Id, [number, number]>> = { m3: [0.5, -0.75], w1: [-0.4, -1.1], d1: [0.12, -1.9], w2: [-0.5, -2.5], d2: [0.55, -3] };
const OUT: Partial<Record<Id, [number, number, number]>> = { aunty: [-3.45, D + 0.45, 0.1], w1: [-4.9, D - 1.7, 0.6], m3: [-3.1, D - 2.3, 0.4], d1: [-2.5, D + 3, -1.4], w2: [-5.6, D - 0.2, 1.1], d2: [-4.4, D + 3.6, Math.PI], conductor: [-2.3, D - 1.2, 0], tc: [-2.4, D - 2.4, 0.2] };
const WAKING: Id[] = ["w1", "m3", "d1", "w2", "d2"];

function cue(id: Id, s: Saga, tall: boolean): Cue | null {
  const { chapter: c, beat: b, ending } = s, party = ticked(s) && ending !== "alone" ? "cheer" as const : undefined, set = setOf(s), w = workOf(s), side = tall ? 0.72 : 0.92, deep = tall ? -0.5 : 0.3, done = b === "after" || b === "hook";
  if (b === "title") return null;
  if (id === "hero") {
    const f = frameOf(s), local = (x: number, z: number): [number, number] => (f.turn ? [f.at[0] - z, f.at[2] + x] : [f.at[0] + x, f.at[2] + z]);
    if (ending === "passenger") return { x: -0.55, z: 0.2, face: 0.5 };
    if (ending) return ending === "alone" ? { x: -3.9, z: D + 0.5, face: 0.3 } : { x: -4.6, z: D + 1.1, face: 1.2, strike: party };
    if (!playing(s)) { if (tale.speaker !== "you" && (set === "coach" || tale.speaker === "aunty")) return null; const [x, z] = local(0, HERO_Z); return { x, z, face: f.turn }; }
    if (!tale.sample && b === "choice") return null;
    const [x, z] = tale.sample ? local(0, HERO_Z) : local(c === 4 ? (tall ? -0.72 : -1.35) : side + 0.08, c === 4 ? 1 : deep - 0.3);
    return { x, z, face: f.turn - (tale.sample ? 0 : c === 4 ? -0.2 : 0.14), strike: "coach" };
  }
  if (set === "platform") {
    if (c === 0) return null; // Aunty and the conductor are already in the doors of the train
    const free = !!ending && ending !== "alone", leaving = c === 4 && ((done && s.pick === 0) || free);
    if (id === "bunty") return { x: free ? -3.45 : leaving ? -3.2 : -2.7, z: D + (free ? 1.45 : 1.65), face: free ? Math.PI : leaving ? 2.6 : -Math.PI / 2 - 0.35, strike: party };
    if (leaving && OUT[id]) { const [x, z, face] = OUT[id]!; return { x, z, face, strike: id === "aunty" || id === "tc" ? undefined : party, from: [-0.6, D] }; }
    if (id === "tc" && s.flags.truth) return { x: -2.5, z: D - 1.75, face: -Math.PI / 2 + 0.5 };
    const inside: Partial<Record<Id, [number, number]>> = { aunty: [-0.75, D - 0.42], w1: [-0.7, D + 0.95], m3: [-0.35, D - 1.05], d1: [-0.3, D + 0.4], conductor: [-0.55, D + 1.35], w2: [0.1, D - 0.3] };
    return inside[id] ? { x: inside[id]![0], z: inside[id]![1], face: -Math.PI / 2, asleep: s.flags.woke ? false : id !== "aunty" && id !== "conductor" } : null;
  }
  if (id === "bunty") return null;
  if (id === "aunty") return ending ? { x: -0.95, z: 0.25, face: 0.5 } : c < 2 ? { x: -side, z: deep, face: 0.38 } : c === 2 ? { x: -0.5, z: -1.55, face: 0.25 } : { x: 0.62, z: -1.35, face: -0.3 };
  if (id === "tc") return c === 2 ? { x: -side, z: deep, face: 0.38, from: [0, -7.4] } : c === 3 ? { x: -0.6, z: -4.4, face: 0.1, asleep: !(s.pick === 0 && w > 0.9) } : null;
  if (id === "conductor") return c === 1 && !done ? { x: -0.08, z: -0.45 - w, face: 0, from: [0.2, -8] } : c === 3 ? { x: -side, z: deep, face: 0.38 } : null;
  if (c === 1 && !done) { const [x, z] = CROWD[id]!, back = s.pick === 0 ? (Math.floor(w * 4) / 4) * 1.9 : 0; return { x, z: z - back, face: 0, act: "idle", from: [x * 0.6, z - 6.5] }; } // each punch pushes the crowd back
  if (id === "m3" && c === 2) return { x: 0.4, z: -2.1, face: -0.1 };
  if (c === 3 && !ending) { const i = WAKING.indexOf(id), up = s.pick === 0 && w > (i + 0.6) / 5.4; if (up) return { x: [-0.45, 0.5, 0.05, -0.55, 0.5][i], z: [-1.2, -2.1, -2.7, -3.3, -3.9][i], face: 0, strike: "march" }; }
  const [x, z] = SEATS[id]!; return { x, z, face: x > 0 ? -Math.PI / 2 : Math.PI / 2, act: id[0] === "w" || id === "d2" ? "fsit" : "msit", seat: true, asleep: c === 3 && !ending };
}

const feet: Record<Stage, Walkers | null> = { coach: null, platform: null };
const cheer = (seed: number): Spec => { const t = performance.now() + seed * 330; return moveSpec("reach", t * 1.5); };
const turn = (a: number, b: number, k: number, dt: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * (1 - Math.exp(-k * dt));
const COLD = new THREE.Color(0.2, 0.27, 0.38);

function Actor({ id, cast, role, stand = "idle", talk = "ask", walk = "walkm", tint, seed, fps, shadow, hat }: { id: Id; cast: Cast; role?: Speaker; stand?: Clip; talk?: Clip; walk?: Clip; tint?: string; seed: number; fps: number; shadow: boolean; hat?: boolean }) {
  const tall = useTall(), all = useRef<THREE.Group>(null!), act = useRef<Clip>(stand), pose = useRef<Cue["strike"]>(undefined);
  const me = useRef({ set: null as Stage | null, x: 0, z: 0, face: 0, tx: NaN, tz: NaN, ids: {} as Partial<Record<Stage, number>>, near: true, awake: 1 }), skin = useRef<{ m: THREE.MeshStandardMaterial; base: THREE.Color }[] | null>(null);
  useFrame((_, dt) => {
    const s = tale.s, c = s && cue(id, s, tall), o = all.current; o.visible = !!c || !lens.inside; if (!s || !c) { me.current.set = null; if (!lens.inside) o.position.y = -40; return; } // under the floor until the graphics card has met everybody, so nobody stutters when they first appear
    if (!skin.current) { // their own colours, so sleepers can turn cold and grey
      const list: { m: THREE.MeshStandardMaterial; base: THREE.Color }[] = []; let head: THREE.Object3D | null = null;
      o.traverse((q) => { const m = (q as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial) { if (tint && q.name.startsWith("body")) m.color.multiply(new THREE.Color(tint)); list.push({ m, base: m.color.clone() }); } if (q.name === "Bip01_Head") head = q; });
      if (list.length) skin.current = list; if (hat && head) (head as THREE.Object3D).add(party());
    }
    const q = me.current, set = setOf(s), w = feet[set], aisle = c.seat ? Math.sign(c.x) * 0.66 : c.x;
    if (q.set !== set) { const from = c.from ?? [c.x, c.z]; Object.assign(q, { set, x: from[0], z: from[1], face: c.face, tx: NaN, tz: NaN, near: !c.from }); if (w && q.ids[set] !== undefined) w.put(q.ids[set]!, c.from ? from[0] : aisle, from[1]); }
    if (w && q.ids[set] === undefined) q.ids[set] = w.add(c.from && !q.near ? q.x : aisle, q.z, 1.25 + (seed % 3) * 0.12);
    if (q.tx !== c.x || q.tz !== c.z) { if (!Number.isNaN(q.tx) || c.from) q.near = Math.hypot(c.x - q.x, c.z - q.z) < 0.12; q.tx = c.x; q.tz = c.z; if (w) w.go(q.ids[set]!, aisle, c.z); }
    const step = Math.min(dt, 0.1); let walking = false;
    if (!q.near) {
      let vx: number, vz: number;
      if (w) { const p = w.at(q.ids[set]!), x0 = q.x, z0 = q.z; q.x = damp(q.x, p.x, 14, step); q.z = damp(q.z, p.z, 14, step); vx = q.x - x0; vz = q.z - z0; if (Math.hypot(p.x - aisle, p.z - c.z) < 0.2 || (Math.hypot(p.vx, p.vz) < 0.05 && Math.hypot(p.x - aisle, p.z - c.z) < 0.5)) q.near = true; } // close enough, or somebody else stands there
      else { const dx = aisle - q.x, dz = c.z - q.z, d = Math.hypot(dx, dz), k = Math.min(1, (1.3 * step) / Math.max(d, 0.001)); vx = dx * k; vz = dz * k; q.x += vx; q.z += vz; if (d < 0.1) q.near = true; } // without Recast: straight there
      walking = Math.hypot(vx, vz) > 0.15 * step; if (walking) q.face = turn(q.face, Math.atan2(vx, vz), 9, step);
    } else { q.x = damp(q.x, c.x, 4, step); q.z = damp(q.z, c.z, 4, step); q.face = turn(q.face, c.face, 6, step); }
    o.position.set(q.x, set === "platform" ? TOP + (q.x > -1.62 ? 0.08 : 0) : 0, q.z); o.rotation.y = q.face;
    act.current = walking ? walk : role && tale.speaker === role && !c.seat ? talk : c.act ?? stand; pose.current = walking ? undefined : c.strike;
    const awake = c.asleep ? 0 : 1; if (Math.abs(q.awake - awake) > 0.002 && skin.current) { q.awake = damp(q.awake, awake, 2.5, step); for (const { m, base } of skin.current) { m.color.copy(base).multiply(COLD).lerp(base, q.awake); } }
  });
  const spec = () => (pose.current === "coach" ? live.coach : pose.current === "cheer" ? cheer(seed) : pose.current === "march" ? moveSpec("march", performance.now() + seed * 90) : null);
  return <group ref={all} visible={false}><Human cast={cast} who={role ? FACE[role] ?? undefined : undefined} clip={stand} act={() => act.current} strike={spec} walker mood={id === "aunty" ? () => live.mood : 0.35} seed={seed} fps={fps} shadow={shadow} /></group>;
}
/** A paper hat for a man who has waited for his party since he was eight. */
function party() {
  const g = new THREE.Group(), cone = new THREE.Mesh(new THREE.ConeGeometry(7.5, 21, 28, 1, true), new THREE.MeshStandardMaterial({ color: "#e0447c", roughness: 0.6, side: THREE.DoubleSide })), ball = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 12), new THREE.MeshStandardMaterial({ color: "#ffc61a", roughness: 0.7 }));
  ball.position.y = 11; g.add(cone, ball); for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(6.3 - i * 1.9, 0.55, 8, 28), new THREE.MeshStandardMaterial({ color: "#ffc61a" })); r.rotation.x = Math.PI / 2; r.position.y = -7 + i * 5.4; g.add(r); }
  g.rotation.z = -Math.PI / 2; g.position.set(27, 1, 0); return g;
}

export function Company({ level }: { level: number }) {
  useEffect(() => {
    let on = true; void Promise.all([makeWalkers(COACH), makeWalkers(PLATFORM)]).then(([a, b]) => { if (!on) { a.dispose(); b.dispose(); return; } feet.coach = a; feet.platform = b; tale.tools.recast = "on"; }).catch((e) => { console.warn("Recast is off", e); tale.tools.recast = "off"; });
    return () => { on = false; feet.coach?.dispose(); feet.platform?.dispose(); feet.coach = feet.platform = null; };
  }, []);
  useFrame((_, dt) => { const s = tale.s; if (s) feet[setOf(s)]?.step(dt); });
  const far = { fps: level > 1 ? 30 : 15, shadow: level > 1 };
  return <>
    <Actor id="hero" cast="hero" role="you" seed={0} fps={60} shadow />
    <Actor id="aunty" cast="aunty" role="aunty" stand="aidle" talk="scold" walk="walkf" seed={0} fps={60} shadow />
    <Actor id="tc" cast="tc" role="tc" seed={1} fps={60} shadow />
    <Actor id="conductor" cast="man1" role="conductor" stand="look" seed={2} fps={30} shadow />
    <Actor id="bunty" cast="man2" role="bunty" seed={3} fps={30} shadow hat />
    <Actor id="w1" cast="woman1" stand="aidle" walk="walkf" seed={4} {...far} /><Actor id="m3" cast="man3" role="chai" seed={5} {...far} /><Actor id="d1" cast="man1" stand="phone" tint="#7fa3c9" seed={7} {...far} />
    {level > 0 && <><Actor id="w2" cast="woman2" stand="aidle" walk="walkf" seed={6} {...far} /><Actor id="d2" cast="woman1" stand="aidle" walk="walkf" tint="#c98f6a" seed={9} {...far} /></>}
  </>;
}
