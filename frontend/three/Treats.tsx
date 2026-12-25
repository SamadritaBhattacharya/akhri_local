"use client";
// What the player ordered, big and close: a glass of cutting chai that empties as the break runs out, or a cold bottle of water.
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { damp, live } from "./live";

export type Treat = "chai" | "water" | null;
const pts = (l: [number, number][]) => l.map(([x, y]) => new THREE.Vector2(x, y));
const glass = new THREE.LatheGeometry(pts([[0, 0], [0.062, 0], [0.066, 0.012], [0.064, 0.05], [0.084, 0.2], [0.079, 0.2], [0.059, 0.05], [0.056, 0.018], [0, 0.018]]), 40);
const tea = new THREE.CylinderGeometry(0.075, 0.057, 0.15, 36); tea.translate(0, 0.075, 0);
const bottle = new THREE.LatheGeometry(pts([[0, 0], [0.06, 0], [0.066, 0.015], [0.066, 0.17], [0.06, 0.2], [0.026, 0.25], [0.026, 0.28], [0, 0.28]]), 36);
const drink = new THREE.CylinderGeometry(0.06, 0.06, 0.18, 32); drink.translate(0, 0.09, 0);

export function Treats({ treat }: { treat: Treat }) {
  const { size } = useThree(), root = useRef<THREE.Group>(null!), level = useRef<THREE.Mesh>(null!), cold = useRef<THREE.Mesh>(null!), steam = useRef<THREE.Group>(null!), shown = useRef<Treat>(null);
  const tall = size.width < size.height * 0.9;
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, g = root.current; if (treat) shown.current = treat;
    g.position.y = damp(g.position.y, treat ? 0.84 + (live.reduced ? 0 : Math.sin(t * 1.6) * 0.012) : -0.6, treat ? 5 : 8, dt);
    g.visible = g.position.y > -0.5; if (!g.visible) return;
    g.rotation.y = live.reduced ? 0.3 : Math.sin(t * 0.7) * 0.35;
    g.children.forEach((c) => { c.visible = c.name === shown.current; });
    const left = Math.max(0.04, live.treatLeft);
    level.current.scale.y = damp(level.current.scale.y, left, 5, dt); cold.current.scale.y = damp(cold.current.scale.y, left, 5, dt);
    steam.current.children.forEach((c, i) => {
      const q = (t * 0.45 + i / 7) % 1, m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
      c.position.set(Math.sin(t * 1.3 + i * 2.1) * 0.022 * (0.4 + q), 0.2 + q * 0.24, 0); c.scale.setScalar(0.014 + q * 0.034); m.opacity = Math.sin(q * Math.PI) * 0.3 * Math.min(1, left * 3);
    });
  });
  return (
    <group ref={root} position={[tall ? 0.3 : 0.62, -0.6, 2.45]} scale={tall ? 1.05 : 1.45}>
      <group name="chai">
        <mesh ref={level} geometry={tea} position={[0, 0.02, 0]}><meshStandardMaterial color="#a4531c" emissive="#8a3f0e" emissiveIntensity={0.45} roughness={0.35} /></mesh>
        <mesh geometry={glass} renderOrder={2}><meshPhysicalMaterial color="#e9fbf7" transparent opacity={0.17} roughness={0.06} metalness={0} clearcoat={1} side={THREE.DoubleSide} depthWrite={false} /></mesh>
        {Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return <mesh key={i} position={[Math.cos(a) * 0.072, 0.1, Math.sin(a) * 0.072]} rotation={[0, -a, -0.13]} renderOrder={3}><boxGeometry args={[0.003, 0.13, 0.008]} /><meshBasicMaterial color="#fff" transparent opacity={0.3} depthWrite={false} /></mesh>; })}
        <group ref={steam}>{Array.from({ length: 7 }, (_, i) => <mesh key={i} renderOrder={4}><sphereGeometry args={[1, 14, 10]} /><meshBasicMaterial color="#fff7e8" transparent opacity={0} depthWrite={false} /></mesh>)}</group>
      </group>
      <group name="water">
        <mesh ref={cold} geometry={drink} position={[0, 0.01, 0]}><meshStandardMaterial color="#5cc4dd" emissive="#1d7f9c" emissiveIntensity={0.3} roughness={0.2} /></mesh>
        <mesh geometry={bottle} renderOrder={2}><meshPhysicalMaterial color="#dff6ff" transparent opacity={0.22} roughness={0.08} clearcoat={1} side={THREE.DoubleSide} depthWrite={false} /></mesh>
        <mesh position={[0, 0.292, 0]}><cylinderGeometry args={[0.032, 0.032, 0.035, 24]} /><meshStandardMaterial color="#1f8a83" /></mesh>
        <mesh position={[0, 0.1, 0]}><cylinderGeometry args={[0.0675, 0.0675, 0.06, 32, 1, true]} /><meshStandardMaterial color="#ffc61a" side={THREE.DoubleSide} /></mesh>
      </group>
    </group>
  );
}
