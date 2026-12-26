"use client";
// One canvas behind the whole landing page. Scrolling moves the camera from the tracks into the compartment.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { useRef } from "react";
import * as THREE from "three";
import type { MoveId } from "@/core/config";
import { moveSpec } from "@/core/sample";
import { Compartment, CompartmentLights } from "./Compartment";
import { Exterior } from "./Exterior";
import { damp, live } from "./live";
import { LOOKS, Person } from "./Person";

export const view = { shot: 0, px: 0, py: 0, boost: 0, move: "squat" as MoveId, cover: null as HTMLElement | null };

type Shot = { inside: boolean; pos: [number, number, number]; at: [number, number, number]; tall?: { pos: [number, number, number]; at: [number, number, number] } };
const SHOTS: Shot[] = [
  { inside: false, pos: [-6.4, 2.05, 8.6], at: [-2.6, 2.75, -3], tall: { pos: [-5.6, 2.3, 13.5], at: [-0.9, 4.3, 0] } },
  { inside: false, pos: [-5, 2.35, 0.6], at: [-0.9, 2.15, -1.35], tall: { pos: [-6, 2.7, -0.4], at: [-1, 1.45, -2.5] } },
  { inside: true, pos: [0.15, 1.42, 3.9], at: [0.72, 1.08, 0], tall: { pos: [0, 1.5, 5], at: [0, 0.62, 0] } },
  { inside: true, pos: [-0.75, 1.9, 3.3], at: [-1.5, 1.3, -3], tall: { pos: [-0.4, 1.7, 3.6], at: [0.3, 1.2, -1] } },
  { inside: true, pos: [0.35, 1.5, 1.6], at: [-0.42, 1.36, -1.6], tall: { pos: [0.1, 1.6, 2.3], at: [0, 0.95, -1.4] } },
  { inside: false, pos: [-10, 6.5, 19], at: [2, 5, -12] },
];
const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), a0 = new THREE.Vector3(), a1 = new THREE.Vector3(), look = new THREE.Vector3();

function Director({ out, inn }: { out: React.RefObject<THREE.Group>; inn: React.RefObject<THREE.Group> }) {
  const { camera, size } = useThree();
  const eased = useRef({ x: 0, y: 0 });
  useFrame((_, dt) => {
    live.travel += live.speed * dt * 11;
    view.boost = Math.max(0, view.boost - dt * 0.4);
    live.speed = damp(live.speed, 1 + view.boost * 2.4, 2, dt);
    const tall = size.width < size.height * 0.85;
    const s = Math.min(SHOTS.length - 1.0001, Math.max(0, view.shot)), i = Math.floor(s), f = s - i;
    const A = SHOTS[i], B = SHOTS[i + 1], cut = A.inside !== B.inside;
    const pick = (q: Shot) => (tall && q.tall ? q.tall : q);
    p0.fromArray(pick(A).pos); p1.fromArray(pick(B).pos); a0.fromArray(pick(A).at); a1.fromArray(pick(B).at);
    const e = f * f * (3 - 2 * f);
    if (cut) { // push towards a doorway, cut in the dark, then settle
      const half = f < 0.5;
      if (half) { p1.copy(a0).lerp(p0, 0.35); camera.position.lerpVectors(p0, p1, f * f * 2.4); look.copy(a0); }
      else { p0.copy(p1).add(new THREE.Vector3(0, 0, B.inside ? 1.1 : 6)); camera.position.lerpVectors(p0, p1, 1 - (1 - f) * (1 - f) * 4); look.copy(a1); }
      if (view.cover) view.cover.style.opacity = String(Math.min(1, Math.max(0, 1.25 - Math.abs(f - 0.5) * 6)));
      out.current.visible = half ? !A.inside : !B.inside;
    } else {
      camera.position.lerpVectors(p0, p1, e); look.lerpVectors(a0, a1, e);
      if (view.cover) view.cover.style.opacity = "0";
      out.current.visible = !A.inside;
    }
    inn.current.visible = !out.current.visible;
    const k = live.reduced ? 0 : 1;
    eased.current.x = damp(eased.current.x, view.px * k, 3, dt); eased.current.y = damp(eased.current.y, view.py * k, 3, dt);
    const amp = inn.current.visible ? 0.22 : 0.75;
    camera.position.x += eased.current.x * amp; camera.position.y -= eased.current.y * amp * 0.45;
    const t = performance.now() / 1000;
    camera.position.y += Math.sin(t * 9) * 0.006 * live.speed * k;
    camera.lookAt(look);
    const cam = camera as THREE.PerspectiveCamera; const fov = (inn.current.visible ? 52 : 40) + (live.speed - 1) * 4;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  });
  return null;
}

function Coach() {
  const g = useRef<THREE.Group>(null!);
  useFrame(() => { g.current.visible = view.shot < 3.35; });
  return <group ref={g}><Person look={LOOKS.hero} spec={() => moveSpec(view.move, performance.now())} position={[0.55, 0, 0]} mood={() => 0.6} /></group>;
}

/** Coins that loop up out of the coach's hands. */
function Coins() {
  const g = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => {
    const on = view.shot > 2.4 && view.shot < 3.7, t = clock.elapsedTime;
    g.current.children.forEach((c, i) => { const k = (t * 0.28 + i / 16) % 1; c.position.set(0.55 + Math.sin(i * 2.4) * (0.2 + k * 0.75), 0.7 + k * 1.75, 0.15 + Math.cos(i * 1.7) * 0.5 * k); c.rotation.set(t * 2 + i, t * 3 + i, 0); c.scale.setScalar(damp(c.scale.x, on ? Math.sin(k * Math.PI) : 0, 6, 0.016)); });
  });
  return <group ref={g}>{Array.from({ length: 16 }, (_, i) => <mesh key={i} scale={0}><cylinderGeometry args={[0.075, 0.075, 0.018, 24]} /><meshStandardMaterial color="#ffc61a" metalness={0.75} roughness={0.25} /></mesh>)}</group>;
}

export default function LandingScene({ active, onAunty }: { active: boolean; onAunty: () => void }) {
  const out = useRef<THREE.Group>(null!), inn = useRef<THREE.Group>(null!);
  return (
    <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={[1, 1.6]} frameloop={active ? "always" : "never"} camera={{ fov: 40, near: 0.1, far: 320, position: [-6.4, 2, 8.6] }} gl={{ antialias: true, powerPreference: "high-performance" }}>
      <Environment resolution={64} frames={1}>
        <Lightformer intensity={1.6} color="#ffe6bd" position={[-4, 4, 5]} scale={[7, 4, 1]} />
        <Lightformer intensity={0.9} color="#6fd1c6" position={[5, 2, 2]} scale={[5, 5, 1]} />
        <Lightformer intensity={0.7} color="#ee6c4d" position={[0, 1, -6]} scale={[9, 2, 1]} />
      </Environment>
      <group ref={out}><Exterior dest="आख़री लोकल  AKHRI LOCAL" onAunty={onAunty} /></group>
      <group ref={inn} visible={false}>
        <Compartment next="अगला स्टेशन  DADAR" />
        <CompartmentLights />
        <Coach />
        <Coins />
        <group position={[0, 0, 0]}><Person look={LOOKS.tc} who="tc" position={[-0.55, 0, -1.7]} rotation={[0, 0.3, 0]} mood={() => -0.5} /></group>
      </group>
      <Director out={out} inn={inn} />
    </Canvas>
  );
}
