"use client";
// The things the story turns around: the box of ladoos, the hidden phone, the cat and the luggage cart. All of them are made in code.
import { RoundedBox } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SimplexNoise } from "three/examples/jsm/math/SimplexNoise.js";
import { RIDE } from "@/core/config";
import { ladoosLeft, workOf } from "@/core/saga";
import { damp, live } from "../live";
import { canvasTex, font } from "../textures";
import { playing, tale } from "./state";
import { LADOO, TRAY, TRUNK, makeTray, nest, type Tray } from "./tray";

/** A phone screen is narrow, so things beside the player move closer to them. */
export const useTall = () => useThree((s) => s.size.width < s.size.height * 0.9);
export const boxAt = (tall: boolean): [number, number, number] => (tall ? [0.44, 0.5, 1.75] : [0.94, 0.5, 1.4]);

function ladooGeo() {
  const raw = new THREE.IcosahedronGeometry(LADOO, 11); raw.deleteAttribute("uv"); raw.deleteAttribute("normal"); const g = mergeVertices(raw), p = g.attributes.position, n = new SimplexNoise({ random: () => 0.37 }), v = new THREE.Vector3(), c = new Float32Array(p.count * 3), a = new THREE.Color("#f39a12"), b = new THREE.Color("#c65a05"), nut = new THREE.Color("#7d3a12"), x = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const boondi = n.noise3d(v.x * 6.5, v.y * 6.5, v.z * 6.5) * 0.6 + n.noise3d(v.x * 13, v.y * 13, v.z * 13) * 0.5, fleck = n.noise3d(v.x * 3 + 9, v.y * 3, v.z * 3);
    v.multiplyScalar(LADOO * (1 + boondi * 0.05)); p.setXYZ(i, v.x, v.y, v.z); x.copy(b).lerp(a, 0.55 + boondi * 0.5); if (fleck > 0.66) x.lerp(nut, 0.8); x.toArray(c, i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}
const lidArt = () => canvasTex("mithai", 512, 384, (c, w, h) => {
  c.fillStyle = "#b3141f"; c.fillRect(0, 0, w, h); c.strokeStyle = "#f2b632"; c.lineWidth = 9; c.strokeRect(22, 22, w - 44, h - 44); c.lineWidth = 3; c.strokeRect(38, 38, w - 76, h - 76);
  for (let i = 0; i < 26; i++) { c.fillStyle = "#f2b632"; c.beginPath(); c.arc(60 + ((w - 120) * i) / 25, 58, 4, 0, 7); c.arc(60 + ((w - 120) * i) / 25, h - 58, 4, 0, 7); c.fill(); }
  c.fillStyle = "#ffe3a0"; c.textAlign = "center"; c.font = `700 92px ${font("khand")}`; c.fillText("HAPPY", w / 2, 172); c.fillText("BIRTHDAY", w / 2, 252); c.font = `700 50px ${font("khand")}`; c.fillText("Bunty, 8", w / 2, 312);
});

const buf = new Float32Array(7), V = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), M4 = new THREE.Matrix4();
/** The box on its trunk. Jolt moves it. Without Jolt it only rocks a little, and the count is still right. */
export function LadooBox({ hidden }: { hidden: () => boolean }) {
  const tall = useTall(), at = boxAt(tall), all = useRef<THREE.Group>(null!), tray = useRef<THREE.Group>(null!), sweets = useRef<THREE.InstancedMesh>(null!), crumbs = useRef<THREE.InstancedMesh>(null!), phys = useRef<Tray | null>(null);
  const geo = useMemo(() => ladooGeo(), []), crumb = useMemo(() => { const n = new SimplexNoise({ random: () => 0.71 }); return mergeGeometries(Array.from({ length: 22 }, (_, i) => new THREE.IcosahedronGeometry(0.006 + 0.007 * Math.abs(n.noise(i, 3)), 0).translate(n.noise(i * 3.1, 0) * 0.05, 0.005, n.noise(0, i * 2.7) * 0.05)))!; }, []);
  const size = useRef(new Float32Array(RIDE.ladoos).fill(1)), gone = useRef(new Set<number>()), jump = useRef(0), hum = useRef(0);
  useEffect(() => {
    let on = true; void makeTray().then((t) => { if (!on) return t.dispose(); phys.current = t; tale.tools.jolt = "on"; }).catch((e) => { console.warn("Jolt is off", e); tale.tools.jolt = "off"; });
    return () => { on = false; phys.current?.dispose(); phys.current = null; };
  }, []);
  useEffect(() => () => { geo.dispose(); crumb.dispose(); }, [geo, crumb]);
  useFrame(({ clock }, dt) => {
    const s = tale.s; all.current.visible = !!s && !hidden(); if (!s) return;
    const t = clock.elapsedTime, k = live.reduced ? 0 : Math.min(1.7, live.speed), p = phys.current;
    // The last ones go first, and they come back in the same order.
    const left = ladoosLeft(s); for (let i = 0; i < RIDE.ladoos; i++) { const out = i >= left; if (out && !gone.current.has(i)) { gone.current.add(i); p?.drop(i); } else if (!out && gone.current.delete(i)) p?.back(i); }
    if (tale.knock) { p?.knock(tale.knock * (live.reduced ? 0.4 : 1)); jump.current = tale.knock; tale.knock = 0; }
    if (p) {
      hum.current -= dt; if (k > 0.3 && hum.current < 0) { hum.current = 1.1 / k; p.knock(0.05 * k); } // rail joints
      p.grip(!!s.flags.boxSafe); p.step(dt, Math.sin(t * 1.9) * 0.5 * k, tale.pull + Math.sin(t * 0.7) * 0.25 * k);
      p.read(12, buf); tray.current.position.set(buf[0], buf[1], buf[2]); tray.current.quaternion.set(buf[3], buf[4], buf[5], buf[6]);
    } else { jump.current = damp(jump.current, 0, 6, dt); tray.current.position.set(Math.sin(t * 1.9) * 0.006 * k, jump.current * 0.03, tale.pull * -0.012); }
    for (let i = 0; i < RIDE.ladoos; i++) {
      const out = gone.current.has(i); size.current[i] = damp(size.current[i], out ? 0 : 1, 9, dt);
      if (p && !out) { p.read(i, buf); V.set(buf[0], buf[1], buf[2]); Q.set(buf[3], buf[4], buf[5], buf[6]); } else { V.fromArray(nest(i)).applyQuaternion(tray.current.quaternion).add(tray.current.position); if (!p) V.y += Math.abs(Math.sin(t * 9 + i)) * jump.current * 0.05; Q.copy(tray.current.quaternion); }
      const k1 = size.current[i]; sweets.current.setMatrixAt(i, M4.compose(V, Q, S.set(k1, k1 * k1, k1))); // squashed flat, then only powder is left
      V.fromArray(nest(i)).setY(0.014).applyQuaternion(tray.current.quaternion).add(tray.current.position); crumbs.current.setMatrixAt(i, M4.compose(V, tray.current.quaternion, S.setScalar(out && i < RIDE.ladoos - s.lost ? 1 - k1 : 0))); // taken away whole leaves nothing
    }
    sweets.current.instanceMatrix.needsUpdate = crumbs.current.instanceMatrix.needsUpdate = true;
  });
  return <group position={at}><Glow /><group ref={all}>
    <group position={[0, -0.25, 0]}><RoundedBox args={[TRUNK.x * 2, 0.5, TRUNK.z * 2]} radius={0.03} castShadow receiveShadow><meshStandardMaterial color="#27566b" metalness={0.35} roughness={0.5} /></RoundedBox>
      {[-1, 1].map((x) => <mesh key={x} position={[x * 0.2, 0, TRUNK.z + 0.004]}><boxGeometry args={[0.03, 0.5, 0.012]} /><meshStandardMaterial color="#b98a3a" metalness={0.8} roughness={0.35} /></mesh>)}<mesh position={[0, 0.12, TRUNK.z + 0.012]}><boxGeometry args={[0.09, 0.07, 0.03]} /><meshStandardMaterial color="#c9a24a" metalness={0.9} roughness={0.3} /></mesh></group>
    <group ref={tray}>
      <mesh position={[0, 0.006, 0]} receiveShadow castShadow><boxGeometry args={[TRAY.x * 2, 0.012, TRAY.z * 2]} /><meshStandardMaterial color="#e9dcc0" roughness={0.8} /></mesh>
      {[-1, 1].map((s) => <group key={s}><mesh position={[s * TRAY.x, TRAY.wall / 2, 0]} castShadow><boxGeometry args={[0.012, TRAY.wall, TRAY.z * 2]} /><meshStandardMaterial color="#b3141f" roughness={0.55} /></mesh><mesh position={[0, TRAY.wall / 2, s * TRAY.z]} castShadow><boxGeometry args={[TRAY.x * 2 + 0.012, TRAY.wall, 0.012]} /><meshStandardMaterial color="#b3141f" roughness={0.55} /></mesh></group>)}
      <group position={[0, TRAY.wall, -TRAY.z]} rotation={[-0.42, 0, 0]}><mesh position={[0, TRAY.z * 0.95, 0]} castShadow><boxGeometry args={[TRAY.x * 2, TRAY.z * 1.9, 0.008]} />{[0, 1, 2, 3].map((i) => <meshStandardMaterial key={i} attach={`material-${i}`} color="#b3141f" />)}<meshStandardMaterial attach="material-4" map={lidArt()} roughness={0.5} /><meshStandardMaterial attach="material-5" color="#8d0f18" /></mesh></group>
    </group>
    <instancedMesh ref={sweets} args={[geo, undefined, RIDE.ladoos]} castShadow frustumCulled={false}><meshStandardMaterial vertexColors roughness={0.42} /></instancedMesh>
    <instancedMesh ref={crumbs} args={[crumb, undefined, RIDE.ladoos]} frustumCulled={false}><meshStandardMaterial color="#e08a16" roughness={0.8} /></instancedMesh>
    <Phone />
  </group></group>;
}

/** The phone's light. Never hidden: if the number of lights changes, every material is built again and the picture freezes for seconds. */
function Glow() {
  const light = useRef<THREE.PointLight>(null!), k = useRef(0);
  useFrame(({ clock }, dt) => { k.current = damp(k.current, tale.ring, 10, dt); light.current.intensity = k.current * (0.6 + 0.4 * Math.sin(clock.elapsedTime * 13)) * 0.55; });
  return <pointLight ref={light} position={[0.275, 0.17, 0.17]} intensity={0} color="#a8ff5a" distance={1.6} />;
}
/** 1998: a grey brick with a green screen. It lights up whenever the message plays. */
function Phone() {
  const all = useRef<THREE.Group>(null!), glass = useRef<THREE.MeshStandardMaterial>(null!), k = useRef(0);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime; k.current = damp(k.current, tale.ring, 10, dt); const beat = k.current * (0.6 + 0.4 * Math.sin(t * 13));
    glass.current.emissiveIntensity = 0.25 + beat * 3.4; all.current.rotation.z = live.reduced ? 0 : Math.sin(t * 70) * 0.035 * k.current; all.current.visible = !tale.s?.flags.hid || !!tale.s.ending || tale.s.chapter > 3;
  });
  return <group ref={all} position={[0.275, 0.012, 0.1]} rotation={[-1.25, 0, 0]}>
    <RoundedBox args={[0.055, 0.145, 0.026]} radius={0.011} castShadow><meshStandardMaterial color="#4a525a" roughness={0.45} /></RoundedBox>
    <mesh position={[0.019, 0.09, 0]}><cylinderGeometry args={[0.005, 0.007, 0.045, 10]} /><meshStandardMaterial color="#23282c" /></mesh>
    <mesh position={[0, 0.033, 0.0138]}><planeGeometry args={[0.04, 0.034]} /><meshStandardMaterial ref={glass} color="#1a2b12" emissive="#a8ff5a" emissiveIntensity={0.25} /></mesh>
    {Array.from({ length: 12 }, (_, i) => <mesh key={i} position={[((i % 3) - 1) * 0.014, -0.012 - Math.floor(i / 3) * 0.013, 0.014]}><boxGeometry args={[0.01, 0.008, 0.004]} /><meshStandardMaterial color="#cfd6d8" roughness={0.6} /></mesh>)}
  </group>;
}

/** Painted once: orange fur with dark stripes, a cream belly. */
function catBody() {
  const parts: THREE.BufferGeometry[] = [], n = new SimplexNoise({ random: () => 0.52 }), fur = new THREE.Color("#c8691c"), dark = new THREE.Color("#6d2f0c"), cream = new THREE.Color("#f0d9b4"), c = new THREE.Color();
  const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, s: [number, number, number] = [1, 1, 1], r: [number, number, number] = [0, 0, 0], plain = false) => {
    const h = g.index ? g.toNonIndexed() : g; h.deleteAttribute("uv"); h.scale(...s); h.rotateX(r[0]); h.rotateY(r[1]); h.rotateZ(r[2]); h.translate(x, y, z);
    const p = h.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const [a, b, d] = [p.getX(i), p.getY(i), p.getZ(i)], stripe = Math.sin(b * 95 + d * 40 + n.noise(a * 14, b * 14) * 3); c.copy(fur); if (stripe > 0.45) c.lerp(dark, 0.75); if (plain || (d > 0.055 && b < 0.2 && Math.abs(a) < 0.05)) c.copy(cream); c.toArray(col, i * 3); }
    h.setAttribute("color", new THREE.BufferAttribute(col, 3)); parts.push(h);
  };
  const ball = (r: number) => new THREE.SphereGeometry(r, 26, 20);
  put(ball(0.1), 0, 0.105, -0.03, [0.95, 1.05, 1.15]); put(ball(0.075), 0, 0.19, 0.02, [0.92, 1.35, 0.9], [0.25, 0, 0]); // sitting: hips and chest
  for (const s of [-1, 1]) { put(new THREE.CapsuleGeometry(0.021, 0.12, 6, 12), s * 0.036, 0.085, 0.07); put(ball(0.026), s * 0.036, 0.018, 0.085, [1, 0.7, 1.35], [0, 0, 0], true); put(ball(0.055), s * 0.075, 0.06, 0.0, [0.75, 1, 1.35]); }
  return mergeGeometries(parts)!;
}
const TAIL = 34;
function catHead() {
  const fur = new THREE.MeshStandardMaterial({ color: "#cf7022", roughness: 0.85 }); return fur;
}
/** Sits, watches, sways its tail. `place` says where it is now, or null when it is not in the scene. */
export function Cat({ place }: { place: () => { at: [number, number, number]; face: number; angry: boolean; trapped: boolean } | null }) {
  const all = useRef<THREE.Group>(null!), head = useRef<THREE.Group>(null!), tail = useRef<THREE.InstancedMesh>(null!), eyes = useRef<THREE.MeshStandardMaterial>(null!), lids = useRef<THREE.Group>(null!);
  const body = useMemo(() => catBody(), []), fur = useMemo(() => catHead(), []), black = useMemo(() => new THREE.MeshStandardMaterial({ color: "#0a0806", roughness: 0.3 }), []);
  useEffect(() => () => { body.dispose(); fur.dispose(); black.dispose(); }, [body, fur, black]);
  useEffect(() => { const c = new THREE.Color(); for (let i = 0; i < TAIL; i++) tail.current.setColorAt(i, c.set(i > 28 ? "#3a1a08" : Math.floor(i / 3) % 2 ? "#8a4210" : "#cf7022")); tail.current.instanceColor!.needsUpdate = true; }, []);
  useFrame(({ clock }) => {
    const p = place(), t = clock.elapsedTime; all.current.visible = !!p; if (!p) return;
    all.current.position.fromArray(p.at); all.current.rotation.set(0, p.face, 0); all.current.scale.set(1.25, p.trapped ? 0.95 : 1.25, 1.25);
    head.current.rotation.set(p.trapped ? 0.1 : Math.sin(t * 0.6) * 0.08, Math.sin(t * 0.43) * 0.45, Math.sin(t * 0.9) * 0.06);
    for (let i = 0; i < TAIL; i++) { const a = i / (TAIL - 1), w = Math.sin(t * (p.angry ? 6 : 1.7) - a * 4.5) * (p.angry ? 0.05 : 0.03) * a * 2; tail.current.setMatrixAt(i, M4.compose(V.set(0.05 + Math.sin(a * 2.1) * 0.13 + w, 0.035 + a * a * 0.2, -0.09 + a * 0.06), Q.identity(), S.setScalar((1 - a * 0.25) * (p.angry ? 1.35 : 1)))); } tail.current.instanceMatrix.needsUpdate = true;
    eyes.current.emissiveIntensity = tale.s?.chapter === 3 ? 5 : p.trapped ? 1.6 : 0.5; lids.current.scale.y = (t % 4.3 < 0.12 ? 0.08 : p.angry ? 0.5 : 1);
  });
  return <group ref={all}>
    <mesh geometry={body} castShadow><meshStandardMaterial vertexColors roughness={0.85} /></mesh>
    <instancedMesh ref={tail} args={[undefined, undefined, TAIL]} castShadow frustumCulled={false}><sphereGeometry args={[0.021, 14, 10]} /><meshStandardMaterial roughness={0.85} /></instancedMesh>
    <group ref={head} position={[0, 0.315, 0.05]}>
      <mesh material={fur} scale={[1.08, 0.92, 0.95]} castShadow><sphereGeometry args={[0.068, 28, 22]} /></mesh>
      {[-1, 1].map((s) => <group key={s}><mesh material={fur} position={[s * 0.042, 0.062, -0.004]} rotation={[0, s * 0.4, -s * 0.28]}><coneGeometry args={[0.027, 0.055, 4]} /></mesh><mesh position={[s * 0.02, -0.02, 0.058]}><sphereGeometry args={[0.021, 14, 12]} /><meshStandardMaterial color="#f0d9b4" roughness={0.9} /></mesh></group>)}
      <group ref={lids}>{[-1, 1].map((s) => <group key={s} position={[s * 0.027, 0.012, 0.055]}><mesh><sphereGeometry args={[0.0145, 16, 12]} />{s < 0 ? <meshStandardMaterial ref={eyes} color="#c9d94a" emissive="#c9ff3a" emissiveIntensity={0.5} roughness={0.15} /> : <EyeTwin of={eyes} />}</mesh><mesh material={black} position={[0, 0, 0.0105]} scale={[0.35, 1, 0.5]}><sphereGeometry args={[0.0105, 12, 10]} /></mesh></group>)}</group>
      <mesh position={[0, -0.007, 0.077]}><sphereGeometry args={[0.007, 10, 8]} /><meshStandardMaterial color="#c4646a" roughness={0.4} /></mesh>
      {[-1, 1].flatMap((s) => [-0.16, 0, 0.16].map((r) => <mesh key={`${s}${r}`} position={[s * 0.06, -0.018 + r * 0.05, 0.062]} rotation={[0, s * 0.35, Math.PI / 2 + r * s]}><cylinderGeometry args={[0.0007, 0.0007, 0.07, 4]} /><meshStandardMaterial color="#fff8e8" /></mesh>))}
    </group>
  </group>;
}
function EyeTwin({ of }: { of: React.RefObject<THREE.MeshStandardMaterial> }) {
  const me = useRef<THREE.MeshStandardMaterial>(null!); useFrame(() => { me.current.emissiveIntensity = of.current?.emissiveIntensity ?? 0.5; });
  return <meshStandardMaterial ref={me} color="#c9d94a" emissive="#c9ff3a" emissiveIntensity={0.5} roughness={0.15} />;
}

/** A fallen porter's cart. It tips up with every squat, as high as the player has worked. */
export function Cart({ at }: { at: [number, number, number] }) {
  const tip = useRef<THREE.Group>(null!), k = useRef(0);
  useFrame((_, dt) => { const s = tale.s; if (!s) return; const w = s.chapter === 0 && s.pick !== 1 ? workOf(s) : s.pick === 1 && s.beat === "after" ? 1 : 0; k.current = damp(k.current, playing(s) && s.g.task.kind === "reps" && s.pick === 0 ? Math.min(1, w * 0.75 + s.g.depth * 0.3) : w, 9, dt); tip.current.rotation.z = 0.2 + k.current * 0.75; });
  const bag = (p: [number, number, number], a: [number, number, number], c: string, r = 0.05) => <RoundedBox args={a} radius={r} position={p} castShadow receiveShadow><meshStandardMaterial color={c} roughness={0.7} /></RoundedBox>;
  return <group position={at} rotation={[0, 0.25, 0]}><group position={[-0.62, 0.06, 0]}><group ref={tip}>
    <mesh position={[0.6, 0, 0]} castShadow receiveShadow><boxGeometry args={[1.25, 0.05, 0.7]} /><meshStandardMaterial color="#6e4a2a" roughness={0.8} /></mesh>
    {[-0.3, 0.3].map((z) => <mesh key={z} position={[0.6, -0.045, z]}><boxGeometry args={[1.3, 0.05, 0.05]} /><meshStandardMaterial color="#8d9698" metalness={0.8} roughness={0.35} /></mesh>)}
    {[-0.36, 0.36].map((z) => <mesh key={z} position={[0.18, -0.06, z]} rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.15, 0.15, 0.06, 26]} /><meshStandardMaterial color="#1b1d1e" roughness={0.8} /></mesh>)}
    {bag([0.4, 0.16, 0], [0.6, 0.26, 0.56], "#7a2a22")}{bag([0.92, 0.15, 0.02], [0.4, 0.24, 0.5], "#27465f")}{bag([0.5, 0.38, -0.02], [0.7, 0.18, 0.44], "#9b7b34", 0.03)}{bag([0.72, 0.55, 0.04], [0.36, 0.16, 0.3], "#3f5b3a", 0.07)}
    <mesh position={[0, 0.42, 0]}><boxGeometry args={[0.04, 0.8, 0.66]} /><meshStandardMaterial color="#8d9698" metalness={0.8} roughness={0.35} wireframe /></mesh>
  </group></group></group>;
}
