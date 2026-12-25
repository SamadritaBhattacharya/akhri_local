"use client";
// One clay-style character rig for everyone. It is posed by the same Spec the rep counter uses.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { SPECS, buildShape, type Spec, type Stand } from "@/core/body";
import type { Who } from "@/core/lines";
import { live } from "./live";

export type Look = {
  kind: "hero" | "aunty" | "tc" | "conductor" | "commuter";
  skin: string; hair: string; top: string; bottom: string; accent?: string; shoes?: string; longHair?: boolean; longSleeve?: boolean; trousers?: boolean; glasses?: boolean; moustache?: boolean;
};
export const LOOKS: Record<"hero" | "aunty" | "tc" | "conductor" | "chaiwala", Look> = {
  hero: { kind: "hero", skin: "#d99a6c", hair: "#1b1412", top: "#ffc61a", bottom: "#17343b", accent: "#ee6c4d", shoes: "#f6ead6" },
  aunty: { kind: "aunty", skin: "#d2926a", hair: "#221a1c", top: "#ffc61a", bottom: "#c2286b", accent: "#ffc61a", glasses: true },
  tc: { kind: "tc", skin: "#b9794f", hair: "#2b2523", top: "#1d2633", bottom: "#e9e4d8", accent: "#ffc61a", longSleeve: true, trousers: true, moustache: true, shoes: "#15100e" },
  conductor: { kind: "conductor", skin: "#a86a45", hair: "#141010", top: "#5f7048", bottom: "#3f4c34", accent: "#d63c2f", trousers: true, moustache: true, shoes: "#2a1a12" },
  chaiwala: { kind: "commuter", skin: "#b5774c", hair: "#1d1614", top: "#f1e9d8", bottom: "#2f5d73", trousers: true, moustache: true, shoes: "#6b2f1f" },
};

// Metres, y down like the camera picture, then flipped when drawn.
export const RIG: Stand = { cx: 0, footY: 0, kneeY: -0.45, hipY: -0.84, shoY: -1.33, noseY: -1.62, hipW: 0.2, shoW: 0.4, leg: 0.78, torso: 0.49, arm: 0.53, stance: 0.1 };

const UP = new THREE.Vector3(0, 1, 0);
const cap = new THREE.CapsuleGeometry(1, 1, 8, 18);
const tube = new THREE.CylinderGeometry(1, 0.88, 1, 18, 1);
const ball = new THREE.SphereGeometry(1, 28, 22);
const torsoGeo = new THREE.LatheGeometry(([[0, -0.08], [0.13, -0.07], [0.165, 0], [0.155, 0.14], [0.175, 0.3], [0.19, 0.42], [0.165, 0.5], [0.09, 0.555], [0, 0.565]] as const).map(([x, y]) => new THREE.Vector2(x, y)), 32);
const skirtGeo = new THREE.LatheGeometry(([[0.0, 0.03], [0.27, 0.03], [0.285, 0.06], [0.25, 0.4], [0.205, 0.72], [0.17, 0.9], [0, 0.92]] as const).map(([x, y]) => new THREE.Vector2(x, y)), 36);

/** Cloth over the shoulder: a ribbon swept along a curve. */
function palluGeo() {
  const curve = new THREE.CatmullRomCurve3([[0.17, 0.86, 0.1], [0.08, 1.02, 0.17], [-0.06, 1.2, 0.17], [-0.165, 1.36, 0.06], [-0.18, 1.33, -0.1], [-0.16, 1.05, -0.17], [-0.17, 0.72, -0.2], [-0.19, 0.5, -0.22]].map((p) => new THREE.Vector3(...(p as [number, number, number]))));
  const n = 40, pos: number[] = [], uv: number[] = [], ix: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = curve.getPoint(t), w = 0.075 + t * 0.055;
    const across = new THREE.Vector3(0.8, 0.55 * (1 - t), 0).normalize().multiplyScalar(w);
    for (const [k, sgn] of [[0, -1], [1, 1]] as const) { pos.push(p.x + across.x * sgn, p.y + across.y * sgn, p.z); uv.push(k, t); }
    if (i < n) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}

const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), pole = new THREE.Vector3(), tmp = new THREE.Vector3();
/** Lay a tube between two points (thicker end at the first point). */
function lay(m: THREE.Object3D | null, p: THREE.Vector3, q: THREE.Vector3, r: number) {
  if (!m) return;
  d.subVectors(q, p); const len = Math.max(0.001, d.length());
  m.position.addVectors(p, q).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, d.multiplyScalar(-1 / len));
  m.scale.set(r, len, r);
}
/** Two-bone knee: where the joint sits when hip and ankle are fixed. */
function bend(p: THREE.Vector3, q: THREE.Vector3, l1: number, l2: number, dir: THREE.Vector3, out: THREE.Vector3) {
  d.subVectors(q, p); const D = Math.min(l1 + l2 - 0.001, Math.max(0.05, d.length())); d.normalize();
  const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  tmp.copy(dir).addScaledVector(d, -dir.dot(d)).normalize();
  return out.copy(p).addScaledVector(d, x).addScaledVector(tmp, h);
}

export function Person({ look, spec, who, seated = false, mood, shadow = true, seed = 0, ...group }: {
  look: Look; spec?: () => Spec; who?: Who; seated?: boolean; mood?: () => number; shadow?: boolean; seed?: number;
  position?: [number, number, number]; rotation?: [number, number, number]; scale?: number; visible?: boolean; onClick?: () => void; onPointerOver?: () => void; onPointerOut?: () => void;
}) {
  const r = useRef<Record<string, THREE.Object3D | null>>({});
  const set = (k: string) => (o: THREE.Object3D | null) => { r.current[k] = o; };
  const aunty = look.kind === "aunty";
  const uniform = look.kind === "tc" || look.kind === "conductor";
  const pallu = useMemo(() => (aunty ? palluGeo() : null), [aunty]);
  const v = useMemo(() => ({ hip: new THREE.Vector3(), ank: new THREE.Vector3(), kne: new THREE.Vector3(), sho: new THREE.Vector3(), elb: new THREE.Vector3(), wri: new THREE.Vector3(), mid: new THREE.Vector3() }), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + seed * 1.7, o = r.current;
    const talking = who !== undefined && live.speaking === who;
    let s: Spec = spec ? spec() : SPECS.stand;
    if (talking && !spec) { const w = Math.sin(t * 7) * 16; s = { ...s, armR: [38 + w * 0.4, 118 + w], armL: aunty ? [32, -58] : [14, 8] }; }
    else if (aunty && !spec) s = { ...s, armL: [34, -58], armR: [34, -58] };
    const shape = buildShape(s, RIG);
    const breathe = Math.sin(t * 2.1) * 0.006;
    const sit = seated ? -0.4 : 0;
    for (const [side, k] of [[-1, "l"], [1, "r"]] as const) {
      const p = (j: "Hip" | "Ank" | "Sho" | "Elb" | "Wri") => shape[`${k}${j}`];
      v.hip.set(p("Hip").x, -p("Hip").y + sit, 0); v.ank.set(p("Ank").x, -p("Ank").y + 0.07, 0);
      v.ank.z = 0.38 * ((side < 0 ? s.liftL : s.liftR) ?? 0); // foot under the knee, so a marching thigh comes up level
      if (seated) { v.ank.z = 0.36; v.ank.x = side * 0.13; }
      pole.set(side * (0.25 + (s.feet ? s.feet[0] : 0) * 1.6), seated ? 1.4 : 0, 1);
      bend(v.hip, v.ank, 0.4, 0.4, pole, v.kne);
      lay(o[`thigh${k}`], v.hip, v.kne, look.trousers ? 0.082 : 0.078);
      if (o[`short${k}`]) { v.mid.lerpVectors(v.hip, v.kne, 0.72); lay(o[`short${k}`], v.hip, v.mid, 0.1); }
      lay(o[`shin${k}`], v.kne, v.ank, look.trousers ? 0.07 : 0.056);
      o[`knee${k}`]?.position.copy(v.kne); o[`hipb${k}`]?.position.copy(v.hip);
      o[`shoe${k}`]?.position.set(v.ank.x, v.ank.y - 0.02, v.ank.z + 0.045);
      const folded = p("Wri").y > p("Sho").y + 0.02 && Math.abs(p("Wri").x - shape.nose.x) < 0.2;
      v.sho.set(p("Sho").x - side * 0.02, -p("Sho").y - 0.035 + sit + breathe, 0); v.elb.set(p("Elb").x, -p("Elb").y + sit, folded ? 0.1 : 0.03); v.wri.set(p("Wri").x, -p("Wri").y + sit, folded ? 0.24 : 0.05);
      if (seated && !talking) { v.elb.set(side * 0.27, 0.68, 0.08); v.wri.set(side * 0.13, 0.56, 0.3); }
      lay(o[`upper${k}`], v.sho, v.elb, look.longSleeve ? 0.06 : 0.05);
      lay(o[`fore${k}`], v.elb, v.wri, look.longSleeve ? 0.052 : 0.043);
      if (o[`sleeve${k}`]) { v.mid.lerpVectors(v.sho, v.elb, 0.62); lay(o[`sleeve${k}`], v.sho, v.mid, 0.069); }
      o[`hand${k}`]?.position.copy(v.wri); o[`elbow${k}`]?.position.copy(v.elb); o[`shob${k}`]?.position.copy(v.sho);
    }
    const hx = (shape.lHip.x + shape.rHip.x) / 2, hy = -shape.lHip.y + sit, sx = (shape.lSho.x + shape.rSho.x) / 2, sy = -shape.lSho.y + sit;
    a.set(hx, hy, 0); b.set(sx, sy, 0);
    if (o.torso) { o.torso.position.copy(a); o.torso.quaternion.setFromUnitVectors(UP, d.subVectors(b, a).normalize()); o.torso.scale.set(1 + breathe, 1, 0.72 + breathe * 2); }
    if (o.saree) o.saree.position.y = sit + breathe;
    if (o.head) {
      o.head.position.set(sx, sy + 0.335 + breathe * 1.4, 0.01);
      o.head.rotation.set(talking ? Math.sin(t * 9) * 0.06 : Math.sin(t * 0.9) * 0.025, Math.sin(t * 0.6 + seed) * (talking ? 0.12 : 0.2), talking ? Math.sin(t * 5) * 0.07 : 0);
    }
    const m = mood ? mood() : 0.25;
    const blink = (t + seed) % 3.7 < 0.12 ? 0.12 : 1;
    if (o.eyes) o.eyes.scale.y = blink;
    if (o.browl && o.browr) { o.browl.rotation.z = Math.PI / 2 + m * 0.42; o.browr.rotation.z = Math.PI / 2 - m * 0.42; }
    if (o.smile) { o.smile.visible = !talking; o.smile.rotation.z = m < -0.1 ? 0 : Math.PI; o.smile.position.y = m < -0.1 ? -0.128 : -0.082; }
    if (o.mouth) { o.mouth.visible = talking; const open = talking ? 0.35 + Math.abs(Math.sin(t * 13) * Math.sin(t * 5.3)) * 1.3 : 0.16; o.mouth.scale.set(0.045 - open * 0.006, 0.022 * open, 0.014); }
  });

  const std = (color: string, rough = 0.62) => <meshStandardMaterial color={color} roughness={rough} />;
  const limb = (key: string, color: string) => <mesh key={key} ref={set(key)} geometry={tube} castShadow={shadow}>{std(color)}</mesh>;
  const joint = (key: string, color: string, r: number) => <mesh ref={set(key)} geometry={ball} scale={r} castShadow={shadow}>{std(color)}</mesh>;
  const forearm = look.longSleeve ? look.top : look.skin;
  return (
    <group {...group}>
      {(["l", "r"] as const).map((k) => (
        <group key={k}>
          {!aunty && limb(`thigh${k}`, look.trousers ? look.bottom : look.skin)}
          {!aunty && !look.trousers && limb(`short${k}`, look.bottom)}
          {!(aunty && !seated) && limb(`shin${k}`, look.trousers || aunty ? look.bottom : look.skin)}
          {aunty && seated && limb(`thigh${k}`, look.bottom)}
          <group ref={set(`shoe${k}`)}>
            <mesh geometry={ball} scale={[0.058, 0.052, 0.115]} position={[0, 0, 0.012]} castShadow={shadow}>{std(aunty ? look.skin : look.shoes ?? "#f6ead6")}</mesh>
            <mesh geometry={ball} scale={[0.062, 0.02, 0.122]} position={[0, -0.034, 0.012]}>{std(aunty ? "#6b2f1f" : look.accent ?? "#fff")}</mesh>
          </group>
          {(!aunty || seated) && joint(`knee${k}`, look.trousers || aunty ? look.bottom : look.skin, look.trousers || aunty ? 0.073 : 0.066)}
          {!aunty && joint(`hipb${k}`, look.bottom, look.trousers ? 0.084 : 0.1)}
          {joint(`elbow${k}`, look.longSleeve ? look.top : look.skin, look.longSleeve ? 0.053 : 0.045)}
          {joint(`shob${k}`, look.top, look.longSleeve ? 0.066 : 0.072)}
          {limb(`upper${k}`, look.longSleeve ? look.top : look.skin)}
          {limb(`fore${k}`, forearm)}
          {!look.longSleeve && limb(`sleeve${k}`, look.top)}
          <group ref={set(`hand${k}`)}>
            <mesh geometry={ball} scale={[0.052, 0.058, 0.045]} castShadow={shadow}>{std(look.skin)}</mesh>
            {aunty && [0, 1, 2].map((i) => <mesh key={i} position={[0, 0.045 + i * 0.016, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.05, 0.007, 6, 20]} /><meshStandardMaterial color={i === 1 ? "#1f8a83" : "#ffc61a"} metalness={0.6} roughness={0.3} /></mesh>)}
          </group>
        </group>
      ))}
      <group ref={set("torso")}>
        <mesh geometry={torsoGeo} castShadow={shadow}>{std(look.top)}</mesh>
        {look.kind === "tc" && <>
          <mesh position={[0, 0.35, 0.16]} rotation={[0.08, 0, Math.PI]}><coneGeometry args={[0.075, 0.3, 3]} /><meshStandardMaterial color="#fbf6ea" /></mesh>
          <mesh position={[0, 0.32, 0.2]}><boxGeometry args={[0.032, 0.24, 0.012]} /><meshStandardMaterial color="#a3231f" /></mesh>
          <mesh position={[0.095, 0.36, 0.2]}><boxGeometry args={[0.07, 0.024, 0.014]} /><meshStandardMaterial color="#ffc61a" metalness={0.5} roughness={0.35} /></mesh>
        </>}
        {look.kind === "conductor" && <>
          <mesh position={[0, 0.22, 0]} rotation={[0, 0, 0.72]}><torusGeometry args={[0.235, 0.014, 6, 40]} /><meshStandardMaterial color="#5b2d18" /></mesh>
          <mesh position={[0.2, 0.02, 0.1]} castShadow><boxGeometry args={[0.16, 0.13, 0.07]} /><meshStandardMaterial color="#5b2d18" roughness={0.5} /></mesh>
        </>}
        {look.kind === "hero" && <mesh position={[0, 0.3, 0.186]} rotation={[-0.06, 0, 0]} scale={[1, 1, 0.5]}><torusGeometry args={[0.05, 0.016, 8, 28]} /><meshStandardMaterial color={look.accent} /></mesh>}
      </group>
      {aunty && pallu && <group ref={set("saree")}>
        {!seated && <mesh geometry={skirtGeo} scale={[1, 1, 0.82]} castShadow={shadow}>{std(look.bottom, 0.5)}</mesh>}
        {!seated && [0.075, 0.115].map((y, i) => <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.82, 1]}><torusGeometry args={[0.283 - i * 0.004, i ? 0.006 : 0.016, 8, 48]} /><meshStandardMaterial color={look.accent} metalness={0.45} roughness={0.35} /></mesh>)}
        <mesh geometry={pallu} castShadow={shadow}><meshStandardMaterial color={look.bottom} side={THREE.DoubleSide} roughness={0.5} /></mesh>
      </group>}
      <group ref={set("head")}>
        <mesh position={[0, -0.19, -0.01]} geometry={cap} scale={[0.056, 0.06, 0.056]}>{std(look.skin)}</mesh>
        <mesh geometry={ball} scale={[0.148, 0.18, 0.152]} castShadow={shadow}>{std(look.skin, 0.55)}</mesh>
        <mesh geometry={ball} position={[0, -0.085, 0.03]} scale={[0.112, 0.098, 0.115]}>{std(look.skin, 0.55)}</mesh>
        {[-1, 1].map((x) => <mesh key={x} geometry={ball} position={[x * 0.147, -0.015, -0.005]} scale={[0.024, 0.042, 0.032]}>{std(look.skin)}</mesh>)}
        <mesh geometry={ball} position={[0, -0.035, 0.158]} scale={[0.026, 0.034, 0.032]}>{std(look.skin, 0.5)}</mesh>
        <group ref={set("eyes")} position={[0, 0.018, 0]}>
          {[-1, 1].map((x) => <group key={x} position={[x * 0.056, 0, 0.13]}>
            <mesh geometry={ball} scale={[0.031, 0.036, 0.02]}><meshStandardMaterial color="#fffdf6" roughness={0.25} /></mesh>
            <mesh geometry={ball} position={[-x * 0.003, 0, 0.014]} scale={[0.018, 0.021, 0.011]}><meshStandardMaterial color="#3a1f12" roughness={0.2} /></mesh>
            <mesh geometry={ball} position={[0.005, 0.008, 0.024]} scale={[0.005, 0.005, 0.004]}><meshBasicMaterial color="#fff" /></mesh>
          </group>)}
        </group>
        {(["l", "r"] as const).map((k, i) => <mesh key={k} ref={set(`brow${k}`)} position={[(i ? 1 : -1) * 0.057, 0.073, 0.137]} rotation={[0, 0, Math.PI / 2]} geometry={cap} scale={[0.0095, 0.021, 0.01]}>{std(look.hair)}</mesh>)}
        <mesh ref={set("mouth")} geometry={ball} position={[0, -0.103, 0.139]} scale={[0.045, 0.004, 0.014]}><meshStandardMaterial color="#5e1d1f" roughness={0.4} /></mesh>
        <mesh ref={set("smile")} position={[0, -0.082, 0.137]} rotation={[0, 0, Math.PI]} scale={[1, 0.62, 1]}><torusGeometry args={[0.042, 0.0062, 8, 24, Math.PI]} /><meshStandardMaterial color="#6b2422" roughness={0.5} /></mesh>
        {look.moustache && [-1, 1].map((x) => <mesh key={x} geometry={cap} position={[x * 0.03, -0.073, 0.152]} rotation={[0, 0, x * 1.15]} scale={[0.014, 0.024, 0.014]}>{std(look.hair)}</mesh>)}
        {look.glasses && <group position={[0, 0.016, 0.158]}>{[-1, 1].map((x) => <mesh key={x} position={[x * 0.057, 0, 0]}><torusGeometry args={[0.046, 0.0055, 8, 28]} /><meshStandardMaterial color="#d9a13b" metalness={0.8} roughness={0.25} /></mesh>)}<mesh rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.004, 0.004, 0.025]} /><meshStandardMaterial color="#d9a13b" metalness={0.8} roughness={0.25} /></mesh></group>}
        {/* hair */}
        <mesh position={[0, 0.03, -0.016]} rotation={[-0.32, 0, 0]} scale={[0.158, 0.172, 0.164]}><sphereGeometry args={[1, 28, 16, 0, Math.PI * 2, 0, 1.6]} /><meshStandardMaterial color={look.hair} roughness={0.5} side={THREE.DoubleSide} /></mesh>
        {(look.kind === "hero" || (look.kind === "commuter" && !look.longHair)) && [[-0.06, 0.15, 0.09, 0.7], [0, 0.172, 0.1, 0.4], [0.06, 0.158, 0.085, 0.1], [0.02, 0.185, 0.03, 0.3], [-0.05, 0.178, 0.01, 0.5]].map(([x, y, z, q], i) => <mesh key={i} geometry={ball} position={[x, y, z]} rotation={[0.3, 0, q]} scale={[0.066, 0.042, 0.072]}>{std(look.hair, 0.45)}</mesh>)}
        {look.kind === "hero" && <mesh position={[0, 0.088, -0.004]} rotation={[Math.PI / 2 - 0.12, 0, 0]} scale={[1, 1.04, 1.6]}><torusGeometry args={[0.15, 0.014, 8, 40]} /><meshStandardMaterial color={look.accent} /></mesh>}
        {(aunty || look.longHair) && <>
          <mesh geometry={ball} position={[0, 0.03, -0.185]} scale={[0.09, 0.09, 0.07]}>{std(look.hair, 0.45)}</mesh>
          {aunty && Array.from({ length: 13 }, (_, i) => { const q = (i / 13) * Math.PI * 2; return <mesh key={i} geometry={ball} position={[Math.cos(q) * 0.1, 0.03 + Math.sin(q) * 0.1, -0.175]} scale={0.02}><meshStandardMaterial color="#fffbe9" emissive="#fff3cf" emissiveIntensity={0.25} /></mesh>; })}
        </>}
        {aunty && <>
          <mesh geometry={ball} position={[0, 0.082, 0.143]} scale={[0.0125, 0.0125, 0.006]}><meshStandardMaterial color="#d3122f" /></mesh>
          {[-1, 1].map((x) => <mesh key={x} position={[x * 0.152, -0.072, 0.012]}><torusGeometry args={[0.02, 0.005, 6, 18]} /><meshStandardMaterial color="#ffc61a" metalness={0.8} roughness={0.25} /></mesh>)}
        </>}
        {uniform && <group position={[0, 0.115, 0]}>
          <mesh castShadow={shadow}><cylinderGeometry args={[0.185, 0.158, 0.075, 28]} />{std(look.top)}</mesh>
          <mesh position={[0, -0.028, 0]}><cylinderGeometry args={[0.163, 0.16, 0.026, 28]} />{std(look.accent!)}</mesh>
          <mesh position={[0, -0.04, 0.125]} rotation={[0.22, 0, 0]} scale={[1, 1, 0.7]}><cylinderGeometry args={[0.125, 0.125, 0.012, 24]} />{std("#14100e", 0.3)}</mesh>
          <mesh geometry={ball} position={[0, 0.008, 0.172]} scale={[0.022, 0.022, 0.008]}><meshStandardMaterial color="#ffc61a" metalness={0.8} roughness={0.25} /></mesh>
        </group>}
      </group>
    </group>
  );
}
