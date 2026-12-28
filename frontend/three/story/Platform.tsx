"use client";
// The platform: Churchgate at night and Borivali at dawn. The train itself is the one from the landing page.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { STATIONS } from "@/core/config";
import { workOf } from "@/core/saga";
import { SAGA } from "@/core/saga.lines";
import { Fuse } from "../landing/Fuse";
import { NOISE } from "../landing/shaders";
import { Train } from "../landing/Train";
import { damp } from "../live";
import * as T from "../textures";
import { DOOR_Z } from "./nav";
import { lookOf, tale, ticked } from "./state";

export const TOP = 1; // height of the platform
const nothing = () => {}, LEN = 74, MID = -20, EVERY = 6;
/** How far the train has rolled from where it stood. The runner's door comes closer with every step. */
export const roll = { z: 1 };

function tiles() {
  const go = { value: 0 }, m = new THREE.MeshStandardMaterial({ color: "#fff", roughness: 0.5 });
  m.onBeforeCompile = (s) => {
    s.uniforms.go = go;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;").replace("#include <project_vertex>", "#include <project_vertex>\nvP = (modelMatrix * vec4(transformed, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform float go; varying vec3 vP; ${NOISE}`).replace("#include <color_fragment>", `
      vec2 p = vec2(vP.x, vP.z + go); vec2 q = p / .6, id = floor(q), f = abs(fract(q) - .5); float seam = smoothstep(.5, .485, max(f.x, f.y)); float n = fbm(p * 1.3), wear = noise(p * 40.);
      vec3 c = mix(vec3(.17, .165, .155), vec3(.27, .26, .24), hash(id)) * (.72 + .4 * n) * (.9 + .2 * wear); c *= mix(.35, 1., seam);
      float line = smoothstep(.02, .0, abs(vP.x + 2.35) - .2); vec2 d = fract(p * 14.) - .5; c = mix(c, vec3(.78, .5, .04) * (.75 + .5 * smoothstep(.35, .2, length(d))) * (.6 + .6 * n), line);
      c = mix(c, vec3(.62, .6, .55) * (.7 + .5 * n), smoothstep(.01, 0., abs(vP.x + 1.72) - .09)); float wet = smoothstep(.52, .72, fbm(p * .55 + 4.)); c *= mix(1., .45, wet); diffuseColor.rgb = c;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(.62, .1, wet);");
  };
  return { m, go };
}
const clockFace = (time: string) => T.canvasTex(`clock-${time}`, 512, 200, (c, w, h) => { c.fillStyle = "#070a0b"; c.fillRect(0, 0, w, h); c.fillStyle = "#ff3b24"; c.shadowColor = "#ff3b24"; c.shadowBlur = 22; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `700 190px ${T.font("khand")}`; c.fillText(time, w / 2, h / 2 + 14); });

/** Signs, pillars and lamps that pass by while the player runs. */
function Passing({ chapter }: { chapter: number }) {
  const all = useRef<THREE.Group>(null!), sign = T.stationSign(STATIONS[chapter].name, STATIONS[chapter].hi);
  useFrame(() => { all.current.position.z = -(tale.run % EVERY); });
  return <group ref={all}><Fuse>
    {Array.from({ length: 14 }, (_, i) => 18 - i * EVERY).map((z, i) => <group key={z} position={[-6.9, TOP, z - 2.7]}>
      <mesh position={[0, 1.7, 0]} castShadow><cylinderGeometry args={[0.13, 0.16, 3.4, 18]} /><meshStandardMaterial color="#8d2f28" metalness={0.4} roughness={0.45} /></mesh><mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.24, 0.28, 0.4, 18]} /><meshStandardMaterial color="#c9b68c" roughness={0.6} /></mesh>
      <mesh position={[1.1, 3.36, 0]} rotation={[0, 0, 0.09]}><boxGeometry args={[4.6, 0.1, 0.12]} /><meshStandardMaterial color="#6d2620" metalness={0.4} roughness={0.5} /></mesh><mesh position={[0.62, 2.98, 0]} rotation={[0, 0, 0.75]}><boxGeometry args={[1.5, 0.07, 0.07]} /><meshStandardMaterial color="#6d2620" metalness={0.4} roughness={0.5} /></mesh>
      {i % 2 === 0 && <group position={[-0.95, 0, 0.8]}><mesh position={[0, 0.45, 0]} castShadow><boxGeometry args={[0.5, 0.06, 1.7]} /><meshStandardMaterial color="#8b9799" metalness={0.7} roughness={0.35} /></mesh>{[-0.7, 0.7].map((q) => <mesh key={q} position={[0, 0.22, q]}><boxGeometry args={[0.4, 0.44, 0.06]} /><meshStandardMaterial color="#59676b" roughness={0.6} /></mesh>)}</group>}
    </group>)}
  </Fuse>
    {[6, -6, -18, -30].map((z) => <group key={z} position={[-5.1, TOP + 2.72, z - 3]}>{[0.031, -0.031].map((d) => <mesh key={d} position={[0, 0, d]} rotation={[0, d < 0 ? Math.PI : 0, 0]}><planeGeometry args={[1.7, 0.64]} /><meshStandardMaterial map={sign} roughness={0.5} emissive="#ffffff" emissiveMap={sign} emissiveIntensity={0.32} /></mesh>)}<mesh><boxGeometry args={[1.76, 0.7, 0.06]} /><meshStandardMaterial color="#15181a" /></mesh></group>)}
  </group>;
}

/** The two halves of the train door. They lean in on the player and give way only while the arms are out. */
function Leaves() {
  const two = useRef<THREE.Group>(null!), gap = useRef(0.62);
  useFrame(({ clock }, dt) => {
    const s = tale.s; if (!s) return; const left = s.pick === 0, done = s.beat === "after" || s.beat === "hook" || s.beat === "ending" || s.beat === "over";
    const want = s.chapter < 4 ? 0.62 : done ? (left || s.flags.door ? 0.66 : s.beat === "after" && s.pick === null ? 0.62 : 0.03) : s.beat === "work" ? (left ? 0.36 + 0.26 * tale.hold : 0.6 - workOf(s) * 0.32) : s.beat === "scene" && s.line > 0 ? 0.42 : s.beat === "scene" ? 0.62 : 0.42;
    gap.current = damp(gap.current, want, 4, dt); const shake = s.beat === "work" && left ? Math.sin(clock.elapsedTime * 41) * 0.006 : 0;
    two.current.children.forEach((c, i) => { c.position.z = (i ? 1 : -1) * (gap.current + 0.33 + shake); });
  });
  return <group ref={two} position={[-1.545, TOP + 0.06, DOOR_Z]}>{[-1, 1].map((k) => <group key={k}><mesh position={[0, 1, 0]} castShadow><boxGeometry args={[0.045, 2, 0.66]} /><meshStandardMaterial color="#aeb8ba" metalness={0.85} roughness={0.32} /></mesh><mesh position={[-0.025, 1.35, 0]}><planeGeometry args={[0.01, 0.01]} /></mesh>
    <mesh position={[-0.026, 1.36, 0]} rotation={[0, -Math.PI / 2, 0]}><planeGeometry args={[0.4, 0.7]} /><meshStandardMaterial color="#1a2b31" emissive="#ffc98a" emissiveIntensity={0.22} roughness={0.08} metalness={0.3} /></mesh><mesh position={[-0.028, 1, -k * 0.318]}><boxGeometry args={[0.03, 2, 0.026]} /><meshStandardMaterial color="#111416" roughness={0.9} /></mesh><mesh position={[-0.03, 0.72, 0]}><boxGeometry args={[0.012, 0.05, 0.6]} /><meshStandardMaterial color="#ffc61a" roughness={0.5} /></mesh></group>)}</group>;
}

export function Platform({ chapter, level }: { chapter: number; level: number }) {
  const train = useRef<THREE.Group>(null!), floor = useMemo(() => tiles(), []), sun = useRef<THREE.DirectionalLight>(null!), sky = useRef<THREE.HemisphereLight>(null!), hot = useRef<THREE.PointLight>(null!), aim = useMemo(() => new THREE.Object3D(), []);
  const dawn = chapter === 4, time = useRef(""), face = useRef<THREE.MeshBasicMaterial[]>([]);
  useEffect(() => () => floor.m.dispose(), [floor]);
  useFrame((_, dt) => {
    const s = tale.s; if (!s) return; const w = workOf(s);
    const want = s.chapter > 0 ? 0 : s.beat === "work" ? (s.pick === 1 ? -1 + w * 7.3 : 1 + w * 1.4) : s.beat === "after" ? (s.pick === 1 ? 6.3 : 2.4) + s.ms / 900 : s.beat === "ready" && s.pick === 1 ? -1 : 1;
    roll.z = s.beat === "title" || Math.abs(want - roll.z) > 9 ? want : damp(roll.z, want, s.beat === "work" ? 2.4 : 5, dt); train.current.position.z = roll.z; floor.go.value = tale.run % 600;
    const day = lookOf(s) === 4, home = s.chapter >= 3; aim.position.set(-3, TOP, home ? DOOR_Z : -0.5); sun.current.position.set(day ? -9 : -4.6, TOP + (day ? 6.5 : 7), aim.position.z + (day ? 5 : 4)); sun.current.color.set(day ? "#ffc089" : "#ffe6c4"); sun.current.intensity = day ? 3.4 : 2.1;
    sky.current.color.set(day ? "#ffd9bd" : "#c9d6ea"); sky.current.groundColor.set(day ? "#56505c" : "#232a31"); sky.current.intensity = day ? 1.7 : 1.05;
    if (s.beat === "title" && s.chapter > 0 && s.chapter < 4) { aim.position.set(0.8, 0.4, -2); sun.current.position.set(6.5, 3.4, 5); sun.current.color.set("#b9cdf2"); sun.current.intensity = 3; } // the moon, on the wheels
    hot.current.intensity = damp(hot.current.intensity, tale.brake > 0.05 ? 34 * tale.brake * (0.6 + 0.4 * Math.random()) : 0, 20, dt);
    const shown = ticked(s) ? SAGA.endings[s.ending!].clock : "00:58"; if (shown !== time.current) { time.current = shown; const map = clockFace(shown); for (const m of face.current) if (m) { m.map = map; m.needsUpdate = true; } }
  });
  return <group>
    <group ref={train}><Train dest="00:58  आख़री लोकल" onAunty={nothing} clear={false} /></group>
    <mesh position={[-5.42, TOP, MID]} rotation={[-Math.PI / 2, 0, 0]} material={floor.m} receiveShadow><planeGeometry args={[7.6, LEN]} /></mesh>
    <Fuse>
      <mesh position={[-1.67, 0.42, MID]}><boxGeometry args={[0.1, 1.15, LEN]} /><meshStandardMaterial color="#4a4640" roughness={0.9} /></mesh>
      <mesh position={[2, -0.02, MID]}><boxGeometry args={[14, 0.1, LEN + 60]} /><meshStandardMaterial color="#24211e" roughness={0.98} /></mesh>
      {[-0.8, 0.8].map((x) => <group key={x}><mesh position={[x, 0.09, MID]}><boxGeometry args={[0.07, 0.13, LEN + 60]} /><meshStandardMaterial color="#59412f" metalness={0.6} roughness={0.6} /></mesh><mesh position={[x, 0.158, MID]}><boxGeometry args={[0.05, 0.008, LEN + 60]} /><meshStandardMaterial color="#e2e8ea" metalness={1} roughness={0.16} /></mesh></group>)}
      {Array.from({ length: 90 }, (_, i) => <mesh key={i} position={[0, 0.035, 14 - i * 0.7]}><boxGeometry args={[2.5, 0.07, 0.24]} /><meshStandardMaterial color="#5d5a54" roughness={0.9} /></mesh>)}
      <mesh position={[-6.1, TOP + 3.5, MID]} rotation={[0, 0, 0.09]}><boxGeometry args={[5.6, 0.06, LEN]} /><meshStandardMaterial color="#3d4a4d" roughness={0.7} side={THREE.DoubleSide} /></mesh>
      {Array.from({ length: 10 }, (_, i) => 11 - i * 7).map((z) => <mesh key={z} position={[-5.2, TOP + 3.32, z]} rotation={[Math.PI / 2, 0, 0]}><capsuleGeometry args={[0.03, 2.2, 6, 12]} /><meshStandardMaterial color="#000" emissive={dawn ? "#ffd9a0" : "#eaf4ff"} emissiveIntensity={3.4} /></mesh>)}
      <mesh position={[-9.25, TOP + 0.5, MID]}><boxGeometry args={[0.16, 1, LEN]} /><meshStandardMaterial color="#b8a47c" roughness={0.8} /></mesh><mesh position={[-9.25, TOP + 1.03, MID]}><boxGeometry args={[0.24, 0.08, LEN]} /><meshStandardMaterial color="#7a2a22" roughness={0.7} /></mesh>
    </Fuse>
    {[2, -9, DOOR_Z + 1.5].map((z, i) => <group key={z} position={[-8.6, TOP, z]}><mesh position={[0, 1.15, 0]} castShadow><boxGeometry args={[0.9, 2.3, 2.2]} /><meshStandardMaterial color={["#1f5a58", "#7b3a1c", "#28486b"][i]} roughness={0.6} /></mesh><mesh position={[0.46, 1.35, 0]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[1.9, 0.8]} /><meshStandardMaterial map={T.poster(i)} emissive="#ffffff" emissiveMap={T.poster(i)} emissiveIntensity={dawn ? 0.35 : 0.75} /></mesh></group>)}
    {/* the clock that will not move */}
    {[[-3.55, TOP + 2.95, -5.2, 0], [-3.6, TOP + 2.95, DOOR_Z - 4.6, 0], [-3.6, TOP + 2.95, DOOR_Z - 4.7, Math.PI]].map(([x, y, z, r], i) => <group key={i} position={[x, y, z]} rotation={[0, r, 0]}><mesh position={[0, 0, -0.045]}><boxGeometry args={[1.16, 0.5, 0.08]} /><meshStandardMaterial color="#1a1e20" metalness={0.5} roughness={0.5} /></mesh><mesh><planeGeometry args={[1.04, 0.4]} /><meshBasicMaterial ref={(m) => { if (m) face.current[i] = m; }} map={clockFace("00:58")} color={[1.9, 1.9, 1.9]} /></mesh><mesh position={[0, 0.45, -0.045]}><boxGeometry args={[0.05, 0.5, 0.05]} /><meshStandardMaterial color="#1a1e20" /></mesh></group>)}
    <Passing chapter={chapter} /><Leaves />
    <primitive object={aim} />
    <hemisphereLight ref={sky} args={["#c9d6ea", "#232a31", 1.05]} />
    <directionalLight ref={sun} target={aim} intensity={2.1} castShadow shadow-mapSize={level > 0 ? [1024, 1024] : [512, 512]} shadow-radius={4} shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-camera-far={24} shadow-bias={-0.0006} shadow-normalBias={0.03} />
    <pointLight position={[-4.6, TOP + 2.9, -1.5]} color="#e4efff" intensity={9} distance={11} /><pointLight position={[-4.4, TOP + 2.6, DOOR_Z + 1.4]} color="#ffd9b0" intensity={8} distance={10} />
    <pointLight ref={hot} position={[1.35, 0.4, -0.9]} color="#ff9a3c" intensity={0} distance={7} />
  </group>;
}
