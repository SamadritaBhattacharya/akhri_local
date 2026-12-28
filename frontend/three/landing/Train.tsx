"use client";
// The local itself: a shaped nose, coaches with real door and window openings, lit inside. Paint, dirt and rain streaks are drawn by the shader.
import { useFrame, useLoader } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { live } from "../live";
import * as T from "../textures";
import { Fuse } from "./Fuse";
import { Human } from "./Human";
import { NOISE, dropsNormal } from "./shaders";
import { Picture } from "./load";

export const FLOOR = 1.05, L = 14;
const COACHES = 5, GAP = 0.5, HALF = 1.5;
const DOORS = [-4.62, 0, 4.62], DOOR_W = 1.3, WINDOWS = [-6.2, -3.05, -1.55, 1.55, 3.05, 6.2];
/** Outline of the coach, from the skirt up to the middle of the roof: half width, height above the floor. */
const EDGE: [number, number][] = [[1.34, -0.5], [1.43, -0.18], [1.49, 0.25], [HALF, 0.8], [HALF, 1.5], [1.46, 2.02], [1.36, 2.3], [1.12, 2.53], [0.7, 2.69], [0.3, 2.75], [0, 2.76]];
const wide = (y: number) => { for (let i = 1; i < EDGE.length; i++) if (y <= EDGE[i][1]) { const [a, b] = [EDGE[i - 1], EDGE[i]]; return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]); } return 0; };

function build(quads: THREE.Vector3[][]) {
  const pos: number[] = [], ix: number[] = [];
  for (const q of quads) { const n = pos.length / 3; for (const v of q) pos.push(v.x, v.y, v.z); ix.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); return g;
}
/** Both sides and the roof, with holes where the doors and windows are. */
function shell() {
  const cuts = (list: number[]) => [...new Set(list)].sort((a, b) => a - b), p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const zs = cuts([-L / 2, L / 2, ...DOORS.flatMap((d) => [d - DOOR_W / 2, d + DOOR_W / 2]), ...WINDOWS.flatMap((w) => [w - 0.55, w + 0.55])]);
  const ys = [-0.5, -0.18, 0.02, 0.25, 0.8, 0.94, 1.5, 1.74, 2.02, 2.3];
  const open = (z: number, y: number) => (DOORS.some((d) => Math.abs(z - d) < DOOR_W / 2) && y > 0.02 && y < 2.02) || (WINDOWS.some((w) => Math.abs(z - w) < 0.55) && y > 0.94 && y < 1.74);
  const q: THREE.Vector3[][] = [], nor: number[] = [];
  const add = (a: THREE.Vector3[], n: (v: THREE.Vector3) => [number, number]) => { q.push(a); for (const v of a) { const [x, y] = n(v), l = Math.hypot(x, y); nor.push(x / l, y / l, 0); } };
  const slope = (v: THREE.Vector3): [number, number] => { const e = 0.09, y = Math.min(v.y, 2.68), s = Math.sign(v.x) || 1; return v.y > 2.7 ? [v.x * 0.5, 1] : [s * 2 * e, wide(y - e) - wide(y + e)]; };
  for (const s of [-1, 1]) {
    for (let i = 1; i < zs.length; i++) for (let j = 1; j < ys.length; j++) {
      const [z0, z1, y0, y1] = [zs[i - 1], zs[i], ys[j - 1], ys[j]]; if (open((z0 + z1) / 2, (y0 + y1) / 2)) continue;
      const a = [p(s * wide(y0), y0, z0), p(s * wide(y0), y0, z1), p(s * wide(y1), y1, z1), p(s * wide(y1), y1, z0)]; add(s > 0 ? a.reverse() : a, slope);
    }
    for (let j = 7; j < EDGE.length; j++) { const [a, b] = [EDGE[j - 1], EDGE[j]]; const f = [p(s * a[0], a[1], -L / 2), p(s * a[0], a[1], L / 2), p(s * b[0], b[1], L / 2), p(s * b[0], b[1], -L / 2)]; add(s > 0 ? f.reverse() : f, slope); }
  }
  const g = build(q); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); return g;
}
/** The nose: the coach outline, pulled in and down towards a rounded tip. */
const NOSE = 2.7;
function nose() {
  const N = 44, ring = [...EDGE.map(([x, y]) => [-x, y]), ...EDGE.slice(0, -1).reverse()], fine: number[][] = [];
  for (let i = 0; i < ring.length - 1; i++) for (let k = 0; k < 4; k++) fine.push([ring[i][0] + ((ring[i + 1][0] - ring[i][0]) * k) / 4, ring[i][1] + ((ring[i + 1][1] - ring[i][1]) * k) / 4]);
  fine.push(ring[ring.length - 1]);
  const pos: number[] = [], ix: number[] = [], M = fine.length;
  for (let i = 0; i <= N; i++) {
    const s = 1 - (1 - i / N) ** 1.9, w = Math.max(0, 1 - s ** 3.4) ** 0.42, top = 2.76 - 1.95 * s ** 1.75 - 0.3 * s ** 14, bot = -0.5 + 0.22 * s ** 3;
    for (const [x, y] of fine) pos.push(x * w, bot + ((y + 0.5) / 3.26) * (top - bot), s * NOSE);
    if (i < N) for (let k = 0; k < M - 1; k++) { const a = i * M + k; ix.push(a, a + M, a + 1, a + 1, a + M, a + M + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}

/** White, plum and yellow paint over steel, with panel joints, dust near the wheels and water running down. */
function paint(front: boolean, board: THREE.Texture | null) {
  const m = new THREE.MeshPhysicalMaterial({ color: "#fff", roughness: 0.4, metalness: 0.05, clearcoat: front ? 1 : 0.7, clearcoatRoughness: 0.12, side: THREE.DoubleSide });
  const time = { value: 0 }, sign = { value: board };
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = time; s.uniforms.uBoard = sign;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vL;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvL = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vL; uniform float uT; uniform sampler2D uBoard; ${NOISE}\nfloat pGlass, pWet; vec3 pGlow;`)
      .replace("#include <color_fragment>", `
        float y = vL.y, z = vL.z, ax = abs(vL.x); pGlass = 0.; pGlow = vec3(0.);
        ${front ? "float s = z / 2.7; float yy = y + s * s * .34;" : "float s = 0.; float yy = y;"}
        vec3 c = vec3(.74, .73, .69);
        c = mix(c, vec3(.17, .025, .12), smoothstep(.275, .285, yy) * smoothstep(.785, .775, yy));
        c = mix(c, vec3(.92, .47, .015), smoothstep(.825, .832, yy) * smoothstep(.888, .881, yy));
        c = mix(c, vec3(.17, .025, .12), smoothstep(2.0, 2.01, y) * smoothstep(2.32, 2.31, y) * ${front ? "(1. - smoothstep(.1, .25, s))" : "1."});
        c = mix(c, vec3(.045, .05, .055), smoothstep(-.1, -.13, yy));
        c = mix(c, vec3(.30, .32, .33), smoothstep(2.34, 2.37, y) * ${front ? "(1. - smoothstep(.12, .3, s))" : "1."});
        ${front ? "" : "float joint = min(abs(fract(z / 1.4 + .5) - .5) * 1.4, 9.); c *= .72 + .28 * smoothstep(.004, .012, joint);"}
        float dirt = noise(vec2(z * 1.7, y * 2.3)) * .6 + noise(vec2(z * 9., y * 7.)) * .4;
        float run = noise(vec2(z * 26., y * .9 + 3.)); // long marks under the windows
        c = mix(c, vec3(.17, .13, .095), clamp(smoothstep(.95, -.5, y) * dirt * .75 + smoothstep(.62, .95, run) * .28 * smoothstep(1.9, .4, y), 0., .8));
        pWet = smoothstep(.45, .8, noise(vec2(z * 34. ${front ? "+ vL.x * 34." : ""}, y * 1.6 + uT * .5)));
        ${front ? `
        float top = 2.13 - ax * ax * .10, low = 1.2 + ax * ax * .06, side = 1.17 - (y - 1.2) * .2;
        float d = min(min(top - y, y - low), side - ax); float on = step(.18, s);
        c = mix(c, vec3(.008), smoothstep(-.13, -.12, d) * on); pGlass = smoothstep(.0, .012, d) * on;
        vec2 b = vec2((vL.x + .62) / 1.24, (y - 2.17) / .17); if (b.x > 0. && b.x < 1. && b.y > 0. && b.y < 1. && s > .1) { c = vec3(0.); pGlow += texture2D(uBoard, b).rgb * 2.6; }
        vec2 h = vec2(ax - .93, (y - .56) - (ax - .93) * .42); float lamp = length(h * vec2(1., 1.9)); float house = length(h * vec2(.8, 1.55));
        if (s > .45) { c = mix(c, vec3(.01), smoothstep(.255, .245, house)); pGlow += vec3(1., .93, .78) * smoothstep(.13, .06, lamp) * 16.; pGlow += vec3(1., .95, .85) * smoothstep(.012, .004, abs(house - .222)) * 1.6; }
        vec2 r = vec2(ax - .52, y - .42); if (s > .5) pGlow += vec3(1., .03, .01) * smoothstep(.05, .03, length(r)) * 3.;
        c *= .5 + .5 * smoothstep(.0, .012, abs(ax - .001 * y) + step(y, 1.1) + step(2.2, y) + .0); // centre joint
        c = mix(c, vec3(.012, .02, .026), pGlass); pGlow += vec3(1., .55, .2) * pGlass * .035 * smoothstep(1.9, 1.2, y);` : ""}
        if (!gl_FrontFacing) { c = mix(vec3(.40, .37, .31), vec3(.25, .29, .28), step(y, .85)) * (.75 + .25 * smoothstep(.0, .01, abs(fract(z / 1.17) - .5) * 1.17 - .005)); pGlow = c * vec3(1., .74, .45) * .32 * (.35 + .65 * smoothstep(0., 2.2, y)); }
        diffuseColor.rgb = c;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(mix(.46, .2, pWet), .04, pGlass);")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += pGlow;")
      .replace("#include <clearcoat_normal_fragment_begin>", "#include <clearcoat_normal_fragment_begin>\nclearcoatNormal = normalize(clearcoatNormal + (noise(vL.zy * 60. + vec2(0., uT)) - .5) * .05);");
  };
  m.customProgramCacheKey = () => `paint-${front}`;
  return { m, time };
}

function many(at: [number, number, number, number?][]) {
  return (ref: THREE.InstancedMesh | null) => { if (!ref) return; const o = new THREE.Object3D(); at.forEach(([x, y, z, ry = 0], i) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.updateMatrix(); ref.setMatrixAt(i, o.matrix); }); ref.instanceMatrix.needsUpdate = true; ref.computeBoundingSphere(); };
}
/** A metal frame around a window. */
function frame(w: number, h: number, t: number) {
  const box = (W: number, H: number, r: number, s: THREE.Shape | THREE.Path) => { s.moveTo(-W + r, -H); s.lineTo(W - r, -H); s.quadraticCurveTo(W, -H, W, -H + r); s.lineTo(W, H - r); s.quadraticCurveTo(W, H, W - r, H); s.lineTo(-W + r, H); s.quadraticCurveTo(-W, H, -W, H - r); s.lineTo(-W, -H + r); s.quadraticCurveTo(-W, -H, -W + r, -H); return s; };
  const s = box(w / 2 + t, h / 2 + t, 0.09, new THREE.Shape()) as THREE.Shape; s.holes.push(box(w / 2 - t, h / 2 - t, 0.06, new THREE.Path()) as THREE.Path);
  return new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 5 });
}
const steel = <meshStandardMaterial color="#c3cacb" metalness={0.95} roughness={0.27} />;
const lamp = <meshStandardMaterial color="#000" emissive="#ffe2ae" emissiveIntensity={3} />;

function Coach({ index, body, clear }: { index: number; body: THREE.Material; clear: boolean }) {
  const near = index < 2;
  const g = useMemo(() => ({ shell: shell(), frame: frame(1.1, 0.8, 0.035), glass: new THREE.PlaneGeometry(1.06, 0.76), bar: new THREE.CylinderGeometry(0.009, 0.009, 1.06, 6).rotateX(Math.PI / 2), pole: new THREE.CylinderGeometry(0.022, 0.022, 2, 10), seat: new RoundedBoxGeometry(0.62, 0.11, 1.9, 3, 0.045).translate(0, 0.42, 0), back: new RoundedBoxGeometry(0.1, 0.5, 1.9, 3, 0.04).translate(0, 0.72, 0), grip: new THREE.TorusGeometry(0.07, 0.011, 6, 20).rotateY(Math.PI / 2) }), []);
  const at = useMemo(() => {
    const w = [-1, 1].flatMap((s) => WINDOWS.map((z) => [s, z] as const));
    const seats = [-1, 1].flatMap((s) => [-2.32, 2.32].map((z) => [s, z] as const));
    return {
      seats: seats.map(([s, z]) => [s * 1.1, 0, z] as [number, number, number]), backs: seats.map(([s, z]) => [s * 1.38, 0, z] as [number, number, number]),
      grips: [-0.72, 0.72].flatMap((x) => Array.from({ length: 22 }, (_, i) => [x, 1.77, 6.2 - i * 0.58] as [number, number, number])),
      frames: w.map(([s, z]) => [s * 1.475, 1.34, z, (s * Math.PI) / 2] as [number, number, number, number]),
      glass: w.map(([s, z]) => [s * 1.47, 1.34, z, (s * Math.PI) / 2] as [number, number, number, number]),
      bars: w.flatMap(([s, z]) => [1.08, 1.21, 1.34, 1.47, 1.6].map((y) => [s * 1.44, y, z] as [number, number, number])),
      poles: [-1, 1].flatMap((s) => DOORS.flatMap((z) => [[s * 1.4, 1.02, z + 0.52], [s * 1.4, 1.02, z + 0.6], [s * 1.4, 1.02, z - 0.6]] as [number, number, number][])),
    };
  }, []);
  const drops = useMemo(() => dropsNormal(), []);
  return (
    <group position={[0, FLOOR, -(index * (L + GAP)) - L / 2]}>
      <mesh geometry={g.shell} material={body} castShadow receiveShadow />
      {/* inside, seen through the openings */}
      <mesh position={[0, 0, 0]}><boxGeometry args={[2.9, 0.05, L]} /><meshStandardMaterial color="#5a5046" roughness={0.5} emissive="#ffb468" emissiveIntensity={0.05} /></mesh>
      <mesh position={[0, 2.26, 0]}><boxGeometry args={[2.6, 0.03, L - 0.1]} /><meshStandardMaterial color="#d8cdb8" emissive="#ffc98a" emissiveIntensity={0.14} /></mesh>
      {[-0.55, 0.55].map((x) => <mesh key={x} position={[x, 2.22, 0]}><boxGeometry args={[0.09, 0.04, L - 1.4]} />{lamp}</mesh>)}
      <instancedMesh ref={many(at.seats)} args={[g.seat, undefined, at.seats.length]}><meshStandardMaterial color="#17607a" roughness={0.45} emissive="#17607a" emissiveIntensity={0.12} /></instancedMesh>
      <instancedMesh ref={many(at.backs)} args={[g.back, undefined, at.backs.length]}><meshStandardMaterial color="#17607a" roughness={0.45} emissive="#17607a" emissiveIntensity={0.12} /></instancedMesh>
      {[-0.72, 0.72].map((x) => <mesh key={x} position={[x, 1.98, 0]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.017, 0.017, L - 1, 8]} />{steel}</mesh>)}
      {near && <instancedMesh ref={many(at.grips)} args={[g.grip, undefined, at.grips.length]}><meshStandardMaterial color="#e4e0d4" roughness={0.35} /></instancedMesh>}
      {[-L / 2 + 0.02, L / 2 - 0.02].map((z) => <mesh key={z} position={[0, 1.05, z]}><boxGeometry args={[2.86, 2.9, 0.05]} /><meshStandardMaterial color="#6d6457" roughness={0.6} emissive="#ffb468" emissiveIntensity={0.06} /></mesh>)}
      <instancedMesh ref={many(at.frames)} args={[g.frame, undefined, at.frames.length]}>{steel}</instancedMesh>
      <instancedMesh ref={many(at.glass)} args={[g.glass, undefined, at.glass.length]}>
        {clear && index === 0 ? <meshPhysicalMaterial transmission={1} thickness={0.04} ior={1.45} roughness={0.08} normalMap={drops} normalScale={[0.8, 0.8]} color="#e8f2f2" side={THREE.DoubleSide} forceSinglePass /> : <meshPhysicalMaterial transparent opacity={0.22} roughness={0.06} color="#8fb0b4" normalMap={drops} normalScale={[0.7, 0.7]} depthWrite={false} side={THREE.DoubleSide} forceSinglePass />}
      </instancedMesh>
      {near && <instancedMesh ref={many(at.bars)} args={[g.bar, undefined, at.bars.length]}>{steel}</instancedMesh>}
      <instancedMesh ref={many(at.poles)} args={[g.pole, undefined, at.poles.length]}>{steel}</instancedMesh>
      {DOORS.flatMap((z) => [-1, 1].map((s) => <group key={`${s}${z}`}>
        <mesh position={[s * 1.5, 0, z]} castShadow><boxGeometry args={[0.16, 0.05, 1.34]} /><meshStandardMaterial color="#d59a14" roughness={0.55} metalness={0.3} /></mesh>
        <mesh position={[s * 1.4, -0.42, z]}><boxGeometry args={[0.24, 0.04, 1.1]} />{steel}</mesh>
      </group>))}
      {/* bogies, tanks and gear under the floor */}
      <mesh position={[0, -0.36, 0]}><boxGeometry args={[1.9, 0.42, 5]} /><meshStandardMaterial color="#1c1f20" roughness={0.85} metalness={0.3} /></mesh>
      {[-4.7, 4.7].map((z) => <group key={z} position={[0, -0.5, z]}>
        {[-1.02, 1.02].map((x) => <mesh key={x} position={[x, 0, 0]} castShadow><boxGeometry args={[0.16, 0.24, 2.9]} /><meshStandardMaterial color="#2a2622" roughness={0.8} metalness={0.5} /></mesh>)}
        <Wheels />
        {[-1.05, 1.05].flatMap((x) => [-0.32, 0.32].map((q) => <mesh key={`${x}${q}`} position={[x, 0.16, q]}><cylinderGeometry args={[0.09, 0.09, 0.3, 12]} /><meshStandardMaterial color="#4a4038" metalness={0.7} roughness={0.5} /></mesh>))}
      </group>)}
      {/* roof gear and the dark bellows between coaches */}
      {[-5, -1.6, 3.4].map((z) => <mesh key={z} position={[0, 2.79, z]} castShadow><boxGeometry args={[1.35, 0.2, 1.7]} /><meshStandardMaterial color="#5c6263" metalness={0.5} roughness={0.55} /></mesh>)}
      <mesh position={[0, 1.1, -L / 2 - GAP / 2]}><boxGeometry args={[2.3, 2.6, GAP]} /><meshStandardMaterial color="#0c0d0e" roughness={0.95} /></mesh>
      {index === 1 && <Pantograph />}
    </group>
  );
}
function Wheels() {
  return <group position={[0, -0.02, 0]}>{[-0.95, 0.95].map((z) => <group key={z} position={[0, 0, z]}>
    {[-0.8, 0.8].map((x) => <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.41, 0.41, 0.12, 24]} /><meshStandardMaterial color="#5b5551" metalness={0.9} roughness={0.35} /></mesh>)}
  </group>)}</group>;
}
function Pantograph() {
  const m = <meshStandardMaterial color="#7a2b20" metalness={0.5} roughness={0.45} />;
  return <group position={[0, 2.86, 2]}>
    {[-0.5, 0.5].map((x) => <group key={x}><mesh position={[x, 0.35, 0.3]} rotation={[0.75, 0, 0]}><cylinderGeometry args={[0.022, 0.03, 0.95, 8]} />{m}</mesh><mesh position={[x, 0.95, 0.3]} rotation={[-0.75, 0, 0]}><cylinderGeometry args={[0.022, 0.022, 0.95, 8]} />{m}</mesh><mesh position={[x, 0.02, 0]}><cylinderGeometry args={[0.07, 0.09, 0.2, 12]} /><meshStandardMaterial color="#6b2c1e" roughness={0.25} /></mesh></group>)}
    <mesh position={[0, 1.28, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.03, 0.03, 1.7, 8]} />{m}</mesh>
  </group>;
}

/** A loaded gym barbell carried across the front of the train, like the logo. Rubber plates with a raised rim, a coloured band and a steel hub. */
const PLATES: [x: number, r: number, wide: number, color: string][] = [[1.02, 0.46, 0.15, "#8f1f17"], [1.185, 0.46, 0.15, "#8f1f17"], [1.325, 0.34, 0.11, "#c98f0c"]];
function plate(r: number, w: number) {
  const h = w / 2, rim: [number, number][] = [[0.052, -h * 0.55], [r * 0.7, -h * 0.55], [r * 0.76, -h * 0.94], [r * 0.95, -h], [r * 0.99, -h * 0.82], [r, -h * 0.5], [r, h * 0.5], [r * 0.99, h * 0.82], [r * 0.95, h], [r * 0.76, h * 0.94], [r * 0.7, h * 0.55], [0.052, h * 0.55]];
  return new THREE.LatheGeometry(rim.map(([x, y]) => new THREE.Vector2(x, y)), 56);
}
function Barbell() {
  const shapes = useMemo(() => PLATES.map(([, r, w]) => plate(r, w)), []);
  useLayoutEffect(() => () => shapes.forEach((s) => s.dispose()), [shapes]);
  return <group position={[0, -0.12, 2.98]}>
    <mesh rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.028, 0.028, 2, 18]} /><meshStandardMaterial color="#aeb5b8" metalness={1} roughness={0.34} /></mesh>
    {[-1, 1].map((side) => <group key={side}>
      <mesh position={[side * 1.25, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.048, 0.048, 0.66, 22]} />{steel}</mesh>
      <mesh position={[side * 0.915, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.074, 0.074, 0.05, 24]} />{steel}</mesh>
      {PLATES.map(([x, r, wide, color], i) => <group key={x} position={[side * x, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <mesh geometry={shapes[i]} castShadow><meshStandardMaterial color="#1b1d1f" roughness={0.62} /></mesh>
        <mesh><cylinderGeometry args={[r + 0.003, r + 0.003, wide * 0.44, 56, 1, true]} /><meshStandardMaterial color={color} roughness={0.5} /></mesh>
        {[-1, 1].map((k) => <mesh key={k} position={[0, k * (wide / 2 + 0.002), 0]} rotation={[-k * Math.PI / 2, 0, 0]}><ringGeometry args={[r * 0.79, r * 0.91, 56]} /><meshStandardMaterial color={color} roughness={0.5} /></mesh>)}
        <mesh><cylinderGeometry args={[r * 0.3, r * 0.3, wide * 0.72, 32]} />{steel}</mesh>
      </group>)}
      <mesh position={[side * 1.425, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.082, 0.082, 0.07, 24]} /><meshStandardMaterial color="#16191a" roughness={0.5} metalness={0.4} /></mesh>
    </group>)}
  </group>;
}

export function Train({ dest, onAunty, clear }: { dest: string; onAunty: () => void; clear: boolean }) {
  const rust = useLoader(Picture, "/landing/world/rust.webp");
  const look = useMemo(() => { rust.colorSpace = THREE.SRGBColorSpace; return { side: paint(false, null), front: paint(true, T.led(dest)), nose: nose() }; }, [dest, rust]);
  const screen = useRef<THREE.Group>(null!), sway = useRef<THREE.Group>(null!);
  useLayoutEffect(() => () => { look.nose.dispose(); }, [look]);
  useFrame(({ clock }) => { const t = clock.elapsedTime, k = live.reduced ? 0 : Math.min(2, live.speed); sway.current.rotation.z = Math.sin(t * 2.1) * 0.004 * k; sway.current.position.y = Math.sin(t * 7) * 0.005 * k; look.side.time.value = look.front.time.value = clock.elapsedTime; for (const [i, w] of screen.current.children.entries()) w.rotation.z = (i ? 1 : -1) * 0.15 + Math.sin(clock.elapsedTime * 2.6) * (live.reduced ? 0 : 0.42); });
  const door = (coach: number, d: number) => -(coach * (L + GAP)) - L / 2 + DOORS[d];
  return (
    <group ref={sway}>
      <group position={[0, FLOOR, 0]}>
        <mesh geometry={look.nose} material={look.front.m} castShadow />
        <group ref={screen}>{[-0.42, 0.42].map((x) => <group key={x} position={[x, 1.2, 2.02]} rotation={[-0.72, 0, 0, "YXZ"]}><mesh position={[0, 0.36, 0]}><boxGeometry args={[0.018, 0.72, 0.014]} /><meshStandardMaterial color="#050607" roughness={0.4} /></mesh></group>)}</group>
        {/* coupler, brake pipes and the cow catcher */}
        <mesh position={[0, -0.36, 2.55]}><boxGeometry args={[0.3, 0.3, 0.7]} /><meshStandardMaterial map={rust} metalness={0.6} roughness={0.7} /></mesh>
        <Fuse><Barbell /></Fuse>
        <mesh position={[0, -0.62, 2.1]} rotation={[-0.18, 0, 0]} castShadow><boxGeometry args={[2.3, 0.34, 0.1]} /><meshStandardMaterial color="#b98512" metalness={0.3} roughness={0.55} /></mesh>
        <mesh position={[0, -0.45, 1.3]}><boxGeometry args={[2.1, 0.3, 1.6]} /><meshStandardMaterial color="#17191a" roughness={0.9} /></mesh>
        {[-0.55, 0.55].map((x) => <mesh key={x} position={[x, 2.72, 0.5]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.09, 0.03, 0.36, 18]} />{steel}</mesh>)}
      </group>
      <Fuse>{Array.from({ length: COACHES }, (_, i) => <Coach key={i} index={i} body={look.side.m} clear={clear} />)}</Fuse>
      {/* Aunty owns the first door */}
      <Human cast="aunty" who="aunty" clip="aidle" talk="scold" akimbo mood={-0.55} position={[-1.12, FLOOR + 0.03, door(0, 2) - 0.02]} rotation={[0, -Math.PI / 2 + 0.62, 0]} onClick={onAunty} />
      <Human cast="man1" clip="look" fps={24} position={[-1.05, FLOOR + 0.03, door(0, 1) - 0.1]} rotation={[0, -Math.PI / 2 - 0.2, 0]} seed={2} />
      <Human cast="man3" clip="phone" fps={24} position={[-1.0, FLOOR + 0.03, door(0, 0) + 0.2]} rotation={[0, -Math.PI / 2 + 0.5, 0]} seed={3} shadow={false} />
      <Human cast="woman1" clip="aidle" fps={20} position={[-1.05, FLOOR + 0.03, door(1, 2)]} rotation={[0, -Math.PI / 2 + 0.2, 0]} seed={5} shadow={false} />
      <pointLight position={[-2.7, FLOOR + 1.75, door(0, 2) + 0.9]} color="#ffcf98" intensity={3.6} distance={5} decay={1.6} />
    </group>
  );
}
