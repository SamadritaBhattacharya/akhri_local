"use client";
import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { memo, useRef } from "react";
import * as THREE from "three";
import { Compartment, CompartmentLights } from "./Compartment";
import { damp, live } from "./live";
import { LOOKS, Person, RIG } from "./Person";

/** Who stands in the space to the right of the player. */
export type Guest = "coach" | "tc" | "conductor" | "none";
const HERO_Z = 0.9;
const v = new THREE.Vector3();

function Rig({ sample }: { sample: boolean }) {
  const { camera, size } = useThree();
  const fov = useRef(56);
  useFrame(({ clock }, dt) => {
    live.travel += live.speed * dt * 11;
    const t = clock.elapsedTime, k = live.reduced ? 0 : Math.min(2.4, live.speed);
    camera.position.set(Math.sin(t * 2.3) * 0.007 * k, 1.36 + Math.sin(t * 11) * 0.003 * k, 4.15);
    camera.rotation.set(-0.075, 0, Math.sin(t * 1.9) * 0.0035 * k);
    fov.current = damp(fov.current, 54 + Math.max(0, k - 1) * 6, 2, dt);
    const c = camera as THREE.PerspectiveCamera; c.fov = fov.current; c.updateProjectionMatrix(); c.updateMatrixWorld();
    if (!sample) { live.sampleStand = null; return; }
    // Measure the 3D sample player on screen, in the same units as the camera picture (1 = screen height).
    const y = (h: number) => (1 - v.set(0, h, HERO_Z).project(c).y) / 2, a = size.width / size.height;
    const px = (x: number, h: number) => ((v.set(x, h, HERO_Z).project(c).x + 1) / 2) * a;
    const foot = y(0.04), hip = y(-RIG.hipY), sho = y(-RIG.shoY - 0.02);
    live.sampleStand = { cx: px(0, 0.8), footY: foot, kneeY: (foot + hip) / 2, hipY: hip, shoY: sho, noseY: y(-RIG.noseY), hipW: px(RIG.hipW / 2, 0.8) - px(-RIG.hipW / 2, 0.8), shoW: px(RIG.shoW / 2, 1.3) - px(-RIG.shoW / 2, 1.3), leg: foot - hip, torso: hip - sho, arm: (hip - sho) * 1.08, stance: (px(RIG.hipW / 2, 0.8) - px(-RIG.hipW / 2, 0.8)) / 2 };
  });
  return null;
}

function Cast({ guest, sample }: { guest: Guest; sample: boolean }) {
  const { size } = useThree();
  const tall = size.width < size.height * 0.9;
  const x = tall ? 0.8 : 1.08, z = tall ? -0.6 : 0.75;
  const right = useRef<THREE.Group>(null!), shown = useRef<Guest>(guest);
  useFrame((_, dt) => {
    // The old guest steps out before the new one steps in.
    const swap = shown.current !== guest;
    right.current.position.x = damp(right.current.position.x, swap ? 2.6 : 0, 7, dt);
    if (swap && right.current.position.x > 2) shown.current = guest;
    right.current.children.forEach((c) => { c.visible = c.name === shown.current; });
  });
  return (
    <>
      <Person look={LOOKS.aunty} who="aunty" position={[-x, 0, z]} rotation={[0, 0.42, 0]} mood={() => live.mood} />
      <group ref={right}>
        <group name="coach"><Person look={LOOKS.hero} spec={() => live.coach} position={[x + 0.08, 0, z - 0.5]} rotation={[0, -0.12, 0]} mood={() => 0.7} /></group>
        <group name="tc"><Person look={LOOKS.tc} who="tc" position={[x, 0, z]} rotation={[0, -0.42, 0]} mood={() => -0.6} /></group>
        <group name="conductor"><Person look={LOOKS.conductor} who="conductor" position={[x, 0, z]} rotation={[0, -0.42, 0]} mood={() => (live.broke ? -0.9 : 0.5)} /></group>
      </group>
      {sample && <Person look={{ ...LOOKS.hero, top: "#1f8a83" }} spec={() => live.coach} position={[0, 0, HERO_Z]} mood={() => 0.5} />}
    </>
  );
}

/** Memoised: the HUD updates ten times a second and must not re-render the train. */
export default memo(function RideScene({ next, guest, sample }: { next: string; guest: Guest; sample: boolean }) {
  return (
    <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={[1, 1.4]} camera={{ fov: 54, near: 0.1, far: 60, position: [0, 1.36, 4.15] }} gl={{ powerPreference: "high-performance" }}>
      <color attach="background" args={["#10262b"]} />
      <Environment resolution={64} frames={1}>
        <Lightformer intensity={1.6} color="#ffe6bd" position={[-4, 4, 5]} scale={[7, 4, 1]} />
        <Lightformer intensity={0.9} color="#6fd1c6" position={[5, 2, 2]} scale={[5, 5, 1]} />
      </Environment>
      <CompartmentLights />
      <Compartment next={next} />
      <Cast guest={sample && guest === "coach" ? "none" : guest} sample={sample} />
      <Rig sample={sample} />
    </Canvas>
  );
})
