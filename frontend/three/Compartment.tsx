"use client";
// Inside the second class compartment. The camera looks down the aisle towards -z.
import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Bake } from "./Bake";
import { live } from "./live";
import { Person, type Look } from "./Person";
import * as T from "./textures";

export const LEN = 15, W = 3.5, H = 2.55;
const steel = <meshStandardMaterial color="#cfd8d6" metalness={0.75} roughness={0.28} />;

function Many({ geo, mat, at }: { geo: THREE.BufferGeometry; mat: React.ReactElement; at: [number, number, number, number?, number?, number?][] }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    at.forEach(([x, y, z, rx = 0, ry = 0, rz = 0], i) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.updateMatrix(); ref.current.setMatrixAt(i, o.matrix); });
    ref.current.instanceMatrix.needsUpdate = true; ref.current.computeBoundingSphere();
  }, [at]);
  return <instancedMesh ref={ref} args={[geo, undefined, at.length]} castShadow receiveShadow>{mat}</instancedMesh>;
}

function Handles() {
  const group = useRef<THREE.Group>(null!);
  const tri = useMemo(() => {
    const s = new THREE.CatmullRomCurve3([[0, 0, 0], [0.085, -0.13, 0], [0.07, -0.155, 0], [-0.07, -0.155, 0], [-0.085, -0.13, 0]].map((p) => new THREE.Vector3(...(p as [number, number, number]))), true, "catmullrom", 0.25);
    return new THREE.TubeGeometry(s, 40, 0.0125, 8, true);
  }, []);
  const spots = useMemo(() => [-0.82, 0.82].flatMap((x) => Array.from({ length: 13 }, (_, i) => [x, 3.4 - i * 0.78] as const)), []);
  const lean = useRef(0);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, k = live.reduced ? 0.15 : Math.min(1.5, live.speed);
    lean.current += ((live.speed - 1) * 0.16 - lean.current) * 0.04;
    group.current.children.forEach((h, i) => { h.rotation.z = Math.sin(t * 4.2 + i * 0.35) * 0.13 * k; h.rotation.x = lean.current + Math.sin(t * 6.1 + i * 0.8) * 0.06 * k; });
  });
  return (
    <group>
      {[-0.82, 0.82].map((x) => <mesh key={x} position={[x, 2.16, -2.3]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.018, 0.018, LEN - 2, 10]} />{steel}</mesh>)}
      <group ref={group}>
        {spots.map(([x, z], i) => <group key={i} position={[x, 2.15, z]}>
          <mesh position={[0, -0.07, 0]}><boxGeometry args={[0.03, 0.14, 0.008]} /><meshStandardMaterial color="#26363a" /></mesh>
          <mesh geometry={tri} position={[0, -0.13, 0]} rotation={[0, 0.5, 0]} castShadow><meshStandardMaterial color={T.C.yellow} roughness={0.35} /></mesh>
        </group>)}
      </group>
    </group>
  );
}

function Fans() {
  const g = useRef<THREE.Group>(null!);
  useFrame((_, dt) => { for (const f of g.current.children) f.children[0].rotation.y += dt * 13; });
  return (
    <group ref={g}>
      {[1.7, -1.1, -3.9, -6.7].map((z, i) => (
        <group key={z} position={[i % 2 ? 0.28 : -0.28, H - 0.17, z]}>
          <group>{[0, 1, 2].map((k) => <mesh key={k} rotation={[0.22, (k * Math.PI * 2) / 3, 0]}><boxGeometry args={[0.38, 0.006, 0.09]} /><meshStandardMaterial color="#8fb7b0" /></mesh>)}</group>
          {[0.07, 0.13, 0.19, 0.225].map((r) => <mesh key={r} position={[0, -0.05 + r * 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[r, 0.004, 5, 30]} />{steel}</mesh>)}
          <mesh geometry={undefined} position={[0, 0.07, 0]}><cylinderGeometry args={[0.05, 0.07, 0.12, 14]} /><meshStandardMaterial color="#26363a" /></mesh>
        </group>
      ))}
    </group>
  );
}

function Windows() {
  const tex = useMemo(() => { const t = T.cityStrip().clone(); t.repeat.set(1.1, 1); t.needsUpdate = true; return t; }, []);
  const mats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  useFrame(() => { const o = (live.travel / 26) % 1; for (const m of mats.current) if (m?.map) m.map.offset.x = o; });
  const zs = [2.1, -0.15, -2.4, -4.65, -6.9];
  const bars = useMemo(() => [-1, 1].flatMap((s) => zs.flatMap((z) => [1.18, 1.34, 1.5, 1.66].map((y) => [s * (W / 2 - 0.035), y, z, Math.PI / 2, 0, 0] as [number, number, number, number, number, number]))), []); // eslint-disable-line react-hooks/exhaustive-deps
  const barGeo = useMemo(() => new THREE.CylinderGeometry(0.009, 0.009, 1.62, 6), []);
  return (
    <group>
      {[-1, 1].map((s, i) => (
        <group key={s}>
          <mesh position={[s * (W / 2 + 0.6), 1.5, -2.2]} rotation={[0, -s * Math.PI / 2, 0]} scale={[s, 1, 1]}><planeGeometry args={[LEN + 6, 2.6]} /><meshBasicMaterial ref={(m) => { mats.current[i] = m; }} map={tex} side={THREE.DoubleSide} toneMapped={false} /></mesh>
          {/* wall below and above the windows, with pillars between them */}
          <mesh position={[s * W / 2, 0.5, -2.2]} receiveShadow><boxGeometry args={[0.07, 1, LEN]} /><meshStandardMaterial color={T.C.cream} roughness={0.55} /></mesh>
          <mesh position={[s * W / 2, 2.2, -2.2]} receiveShadow><boxGeometry args={[0.07, 0.72, LEN]} /><meshStandardMaterial color={T.C.cream} roughness={0.55} /></mesh>
          <mesh position={[s * (W / 2 - 0.04), 0.94, -2.2]}><boxGeometry args={[0.03, 0.07, LEN]} /><meshStandardMaterial color={T.C.mauve} /></mesh>
          {[3.25, ...zs.map((z) => z - 1.125)].map((z) => <mesh key={z} position={[s * W / 2, 1.42, z]}><boxGeometry args={[0.08, 0.9, 0.6]} /><meshStandardMaterial color={T.C.cream} roughness={0.55} /></mesh>)}
          {[1.4, -1.6, -4.7].map((z, k) => <mesh key={z} position={[s * (W / 2 - 0.045), 2.11, z]} rotation={[0, -s * Math.PI / 2, 0]}><planeGeometry args={[1.05, 0.44]} /><meshStandardMaterial map={T.poster(k + i * 2)} roughness={0.8} /></mesh>)}
        </group>
      ))}
      <Many geo={barGeo} at={bars} mat={steel} />
    </group>
  );
}

function Benches() {
  const zs = [1.7, -0.75, -3.2, -5.65];
  return (
    <group>
      {[-1, 1].flatMap((s) => zs.map((z) => (
        <group key={`${s}${z}`} position={[s * (W / 2 - 0.33), 0, z]}>
          <RoundedBox args={[0.52, 0.09, 1.95]} radius={0.04} position={[0, 0.44, 0]} castShadow receiveShadow><meshStandardMaterial color={T.C.teal} roughness={0.45} /></RoundedBox>
          <RoundedBox args={[0.08, 0.46, 1.95]} radius={0.035} position={[s * 0.24, 0.72, 0]} rotation={[0, 0, -s * 0.1]} castShadow><meshStandardMaterial color={T.C.teal} roughness={0.45} /></RoundedBox>
          <mesh position={[0, 0.2, 0]}><boxGeometry args={[0.4, 0.4, 1.8]} /><meshStandardMaterial color="#24474d" roughness={0.7} /></mesh>
          {[-1.04, 1.04].map((e) => <mesh key={e} position={[-s * 0.22, 1.28, e]}><cylinderGeometry args={[0.019, 0.019, 2.5, 10]} />{steel}</mesh>)}
          {/* luggage rack */}
          {[0, 0.12, 0.24, 0.36].map((k) => <mesh key={k} position={[s * (0.3 - k), 1.88, 0]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.01, 0.01, 2, 6]} />{steel}</mesh>)}
        </group>
      )))}
      <RoundedBox args={[0.34, 0.3, 0.46]} radius={0.06} position={[-1.52, 2.05, -0.6]}><meshStandardMaterial color={T.C.coral} /></RoundedBox>
      <RoundedBox args={[0.3, 0.24, 0.6]} radius={0.05} position={[1.52, 2.02, -3.4]}><meshStandardMaterial color="#35506a" /></RoundedBox>
    </group>
  );
}

const CROWD: { look: Look; at: [number, number, number]; ry: number; seated: boolean; seed: number }[] = [
  { look: { kind: "commuter", skin: "#b5784f", hair: "#17110f", top: "#7fb6ad", bottom: "#26363a", trousers: true, longSleeve: true, shoes: "#2b1d16" }, at: [-1.36, 0, -2.8], ry: Math.PI / 2, seated: true, seed: 2 },
  { look: { kind: "commuter", skin: "#d79c70", hair: "#1c1414", top: "#ee6c4d", bottom: "#3b4a63", trousers: true, longHair: true, shoes: "#f6ead6" }, at: [-1.36, 0, -3.5], ry: Math.PI / 2, seated: true, seed: 5 },
  { look: { kind: "commuter", skin: "#c4865a", hair: "#6d6a66", top: "#f6ead6", bottom: "#7a6248", trousers: true, longSleeve: true, glasses: true, moustache: true }, at: [1.36, 0, -1.1], ry: -Math.PI / 2, seated: true, seed: 8 },
  { look: { kind: "commuter", skin: "#9d6340", hair: "#120d0c", top: "#a3487f", bottom: "#1d2f35", trousers: true }, at: [1.36, 0, -3.3], ry: -Math.PI / 2, seated: true, seed: 11 },
  { look: { kind: "commuter", skin: "#bd7f55", hair: "#120d0c", top: "#35506a", bottom: "#20292b", trousers: true, longSleeve: true }, at: [-0.62, 0, -6.2], ry: 0.5, seated: false, seed: 14 },
  { look: { kind: "commuter", skin: "#d79c70", hair: "#241715", top: "#1f8a83", bottom: "#a3487f", trousers: true, longHair: true }, at: [0.6, 0, -6.6], ry: -0.4, seated: false, seed: 17 },
];

export function Compartment({ next, crowd = true }: { next: string; crowd?: boolean }) {
  const sign = useMemo(() => T.led(next), [next]);
  const tubes = useRef<THREE.MeshStandardMaterial>(null!);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    // When the money runs out the lights turn red and pulse slowly (never a fast flash).
    const target = live.broke ? 0.9 + Math.sin(t * 3) * 0.35 : 1.7;
    tubes.current.emissiveIntensity += (target - tubes.current.emissiveIntensity) * 0.1;
    tubes.current.emissive.lerp(tmpColor.set(live.broke ? "#ff5a3c" : "#fff3d8"), 0.06);
  });
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -2.2]} receiveShadow><planeGeometry args={[W, LEN]} /><meshStandardMaterial map={T.floorTex()} roughness={0.32} metalness={0.1} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} rotation={[-Math.PI / 2, 0, 0]} position={[s * 0.98, 0.004, -2.2]}><planeGeometry args={[0.05, LEN]} /><meshStandardMaterial color={T.C.yellow} /></mesh>)}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, H, -2.2]}><planeGeometry args={[W, LEN]} /><meshStandardMaterial color="#e9dfcb" roughness={0.7} emissive="#b9a888" emissiveIntensity={0.42} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 1.55, H - 0.16, -2.2]} rotation={[0, 0, s * 0.75]}><boxGeometry args={[0.62, 0.03, LEN]} /><meshStandardMaterial color="#e9dfcb" roughness={0.7} emissive="#b9a888" emissiveIntensity={0.42} /></mesh>)}
      <group>{[-0.6, 0.6].flatMap((x, i) => [2.9, 0.3, -2.4, -5.1].map((z, k) => <mesh key={`${x}${z}`} position={[x, H - 0.03, z]}><boxGeometry args={[0.09, 0.035, 1.5]} />{i + k === 0 ? <meshStandardMaterial ref={tubes} color="#fff" emissive="#fff3d8" emissiveIntensity={1.7} /> : <TubeMat source={tubes} />}</mesh>))}</group>
      {/* end wall */}
      <mesh position={[0, H / 2, -9.6]}><planeGeometry args={[W, H]} /><meshStandardMaterial color={T.C.cream} /></mesh>
      <RoundedBox args={[1.05, 2.05, 0.06]} radius={0.03} position={[0, 1.02, -9.56]}><meshStandardMaterial color="#9fb3b1" metalness={0.4} roughness={0.4} /></RoundedBox>
      <mesh position={[0, 1.45, -9.52]}><planeGeometry args={[0.6, 0.7]} /><meshStandardMaterial color="#123c44" roughness={0.2} /></mesh>
      {/* hanging board */}
      <group position={[0, 2.2, -1.9]}>
        <RoundedBox args={[1.5, 0.25, 0.07]} radius={0.03}><meshStandardMaterial color="#1a2224" /></RoundedBox>
        <mesh position={[0, 0, 0.037]}><planeGeometry args={[1.42, 0.178]} /><meshBasicMaterial map={sign} toneMapped={false} /></mesh>
        {[-0.6, 0.6].map((x) => <mesh key={x} position={[x, 0.24, 0]}><cylinderGeometry args={[0.012, 0.012, 0.26]} />{steel}</mesh>)}
      </group>
      <Windows /><Bake><Benches /></Bake><Handles /><Fans />
      {crowd && <Bake>{CROWD.map((c) => <Person key={c.seed} look={c.look} position={c.at} rotation={[0, c.ry, 0]} seated={c.seated} seed={c.seed} scale={0.96} shadow={false} />)}</Bake>}
    </group>
  );
}
const tmpColor = new THREE.Color();
function TubeMat({ source }: { source: React.RefObject<THREE.MeshStandardMaterial> }) {
  const m = useRef<THREE.MeshStandardMaterial>(null!);
  useFrame(() => { if (source.current) { m.current.emissive.copy(source.current.emissive); m.current.emissiveIntensity = source.current.emissiveIntensity; } });
  return <meshStandardMaterial ref={m} color="#fff" emissive="#fff3d8" emissiveIntensity={1.7} />;
}

export function CompartmentLights({ shadows = true }: { shadows?: boolean }) {
  return (
    <>
      <hemisphereLight args={["#fff2da", "#4f8a8c", 1.9]} />
      <directionalLight position={[1.6, 5, 5]} intensity={1.5} color="#fff0d6" castShadow={shadows} shadow-mapSize={[1024, 1024]} shadow-camera-left={-3} shadow-camera-right={3} shadow-camera-top={4} shadow-camera-bottom={-4} shadow-bias={-0.0006} shadow-normalBias={0.03} />
      <pointLight position={[-1.5, 1.5, 2.6]} color="#ee6c4d" intensity={2.2} distance={5} />
      <pointLight position={[1.4, 1.6, -4.5]} color="#7fe0d2" intensity={3} distance={7} />
    </>
  );
}
