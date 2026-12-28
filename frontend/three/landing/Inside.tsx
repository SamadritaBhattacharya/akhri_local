"use client";
// Inside a second class compartment: steel, worn blue seats, tube lights and a wet floor that mirrors them.
import { RoundedBox } from "@react-three/drei";
import { useFrame, useLoader } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Spec } from "@/core/body";
import { live } from "../live";
import * as T from "../textures";
import { Fuse } from "./Fuse";
import { Human } from "./Human";
import { NOISE, dropsNormal } from "./shaders";
import { Mirror } from "./World";
import { Picture } from "./load";

const zs = [2.2, -0.05, -2.3, -4.55, -6.8], rows = [1.75, -0.7, -3.15, -5.6]; // windows, benches
const LEN = 16, W = 3.5, H = 2.6, MID = -3;
type At = [number, number, number, number?, number?, number?];
function Many({ geo, at, children, shadow = true }: { geo: THREE.BufferGeometry; at: At[]; children: React.ReactNode; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  useLayoutEffect(() => { const o = new THREE.Object3D(); at.forEach(([x, y, z, rx = 0, ry = 0, rz = 0], i) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.updateMatrix(); ref.current.setMatrixAt(i, o.matrix); }); ref.current.instanceMatrix.needsUpdate = true; ref.current.computeBoundingSphere(); }, [at]);
  return <instancedMesh ref={ref} args={[geo, undefined, at.length]} castShadow={shadow} receiveShadow>{children}</instancedMesh>;
}
/** The shape `RoundedBox` makes, worked out once and shared by all the benches. */
function soft(w: number, h: number, d: number, radius: number) {
  const e = 0.00001, r = radius - e, s = new THREE.Shape(); s.absarc(e, e, e, -Math.PI / 2, -Math.PI, true); s.absarc(e, h - r * 2, e, Math.PI, Math.PI / 2, true); s.absarc(w - r * 2, h - r * 2, e, Math.PI / 2, 0, true); s.absarc(w - r * 2, e, e, 0, -Math.PI / 2, true);
  return toCreasedNormals(new THREE.ExtrudeGeometry(s, { depth: d - radius * 2, bevelEnabled: true, bevelSegments: 8, steps: 1, bevelSize: r, bevelThickness: radius, curveSegments: 4 }).center(), 0.4);
}
const steel = <meshStandardMaterial color="#c9d0d1" metalness={1} roughness={0.22} />;
const tubeAt = (r: number, l: number) => new THREE.CylinderGeometry(r, r, l, 12);

/** Cream laminate with scratches and grime towards the floor. */
function panel(color: string) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.42 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;").replace("#include <project_vertex>", "#include <project_vertex>\nvP = (modelMatrix * vec4(transformed, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vP; ${NOISE}`).replace("#include <color_fragment>", "#include <color_fragment>\nfloat gr = fbm(vP.zy * vec2(2.2, 3.)); diffuseColor.rgb *= mix(vec3(1.), vec3(.55, .47, .38), clamp(smoothstep(1.1, 0., vP.y) * gr * 1.2 + smoothstep(.62, .85, fbm(vP.zy * vec2(9., 14.))) * .25, 0., .8)); float jn = abs(fract(vP.z / 2.25 + .28) - .5); diffuseColor.rgb *= .55 + .45 * smoothstep(.0, .004, .5 - jn);").replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness + (gr - .5) * .3;");
  };
  return m;
}
function floorMat() {
  const m = new THREE.MeshStandardMaterial({ color: "#fff", roughness: 0.35 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;").replace("#include <project_vertex>", "#include <project_vertex>\nvP = (modelMatrix * vec4(transformed, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vP; ${NOISE}`).replace("#include <color_fragment>", `
      vec2 p = vP.xz; float sp = noise(p * 190.); vec3 c = mix(vec3(.050, .062, .066), vec3(.20, .22, .22), smoothstep(.72, .9, sp)); c = mix(c, vec3(.02, .03, .035), smoothstep(.2, .08, noise(p * 160. + 40.)) * .7);
      vec2 st = fract(p * 22.) - .5; float stud = smoothstep(.3, .22, length(st)) * smoothstep(.62, .60, abs(p.x)); c = mix(c, c * 1.5 + .012, stud);
      c = mix(c, vec3(.50, .33, .02), smoothstep(.022, .018, abs(abs(p.x) - .92))); float mu = fbm(p * 1.6 + 3.); c = mix(c, vec3(.075, .058, .042), smoothstep(.5, .75, mu) * .6); diffuseColor.rgb = c;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(.5, .16, smoothstep(.35, .6, fbm(p * 1.1 + 20.)));");
  };
  return m;
}

function Outside() {
  const wood = useLoader(Picture, "/landing/world/jungle.webp");
  const m = useMemo(() => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { a: { value: wood }, go: { value: 0 } }, vertexShader: "varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform sampler2D a; uniform float go; varying vec3 p; ${NOISE} void main(){ float y = p.y / 3. + .5; vec3 c = mix(vec3(.10, .15, .20), vec3(.17, .22, .30), y); float far = noise(vec2(p.x * .5 + go * .05, 1.)) * .16 + .42; c = mix(c, vec3(.055, .085, .10), smoothstep(far + .02, far - .02, y)); vec4 w = vec4(0.); for (int i = 0; i < 5; i++) w += texture2D(a, vec2(p.x * .10 + go * .085 + float(i) * .006, y * 1.5)) * .2; c = mix(c, w.rgb * w.rgb * vec3(.42, .55, .6), smoothstep(.2, .7, w.a) * .92);
      float id = floor(p.x * .22 + go * .19), f = fract(p.x * .22 + go * .19); float on = step(.55, hash(vec2(id, 3.))); c += vec3(1., .62, .28) * on * smoothstep(.10, 0., length(vec2(f - .5, (y - .5 - hash(vec2(id, 1.)) * .2) * 1.1))) * 2.2; gl_FragColor = vec4(c, 1.); }` }), [wood]);
  useFrame(() => { m.uniforms.go.value = live.travel % 4000; });
  return <>{[-1, 1].map((s) => <mesh key={s} material={m} position={[s * (W / 2 + 1), 1.5, MID]} rotation={[0, (-s * Math.PI) / 2, 0]} scale={[s, 1, 1]}><planeGeometry args={[LEN + 12, 3]} /></mesh>)}</>;
}

function Handles() {
  const ring = useRef<THREE.InstancedMesh>(null!), belt = useRef<THREE.InstancedMesh>(null!);
  const g = useMemo(() => { const c = new THREE.CatmullRomCurve3([[0, -0.2, 0], [0.075, -0.3, 0], [0.07, -0.335, 0], [-0.07, -0.335, 0], [-0.075, -0.3, 0]].map((p) => new THREE.Vector3(...(p as [number, number, number]))), true, "catmullrom", 0.3); return { ring: new THREE.TubeGeometry(c, 36, 0.013, 8, true), belt: new THREE.BoxGeometry(0.034, 0.23, 0.007).translate(0, -0.11, 0) }; }, []);
  const spots = useMemo(() => [-0.72, 0.72].flatMap((x) => Array.from({ length: 20 }, (_, i) => [x, 3.7 - i * 0.62] as const)), []), o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => { const t = clock.elapsedTime, k = live.reduced ? 0.1 : Math.min(1.6, live.speed); spots.forEach(([x, z], i) => { o.position.set(x, 2.16, z); o.rotation.set(Math.sin(t * 2.3 + i * 0.37) * 0.09 * k, 0, Math.sin(t * 1.9 + i * 0.21) * 0.11 * k); o.updateMatrix(); ring.current.setMatrixAt(i, o.matrix); belt.current.setMatrixAt(i, o.matrix); }); ring.current.instanceMatrix.needsUpdate = belt.current.instanceMatrix.needsUpdate = true; });
  return <><instancedMesh ref={ring} args={[g.ring, undefined, spots.length]} castShadow frustumCulled={false}><meshStandardMaterial color="#e6e3da" roughness={0.3} /></instancedMesh><instancedMesh ref={belt} args={[g.belt, undefined, spots.length]} frustumCulled={false}><meshStandardMaterial color="#23272a" roughness={0.7} /></instancedMesh></>;
}
function Fans() {
  const g = useRef<THREE.Group>(null!); useFrame((_, dt) => { for (const f of g.current.children) f.children[0].rotation.y += dt * 15; });
  return <group ref={g}>{[1.9, -0.8, -3.5, -6.2].map((z, i) => <group key={z} position={[i % 2 ? 0.32 : -0.32, H - 0.2, z]}>
    <group>{[0, 1, 2].map((k) => <mesh key={k} rotation={[0.25, (k * Math.PI * 2) / 3, 0]} position={[0, 0, 0]}><boxGeometry args={[0.38, 0.005, 0.1]} /><meshStandardMaterial color="#39464b" metalness={0.6} roughness={0.4} /></mesh>)}</group>
    {[0.06, 0.1, 0.14, 0.18, 0.22].map((r) => <mesh key={r} position={[0, -0.075 + r * r * 1.2, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[r, 0.0032, 5, 36]} />{steel}</mesh>)}
    {[0, 1, 2, 3, 4, 5].map((k) => <mesh key={k} position={[0, -0.05, 0]} rotation={[0, (k * Math.PI) / 6, 0]}><boxGeometry args={[0.44, 0.004, 0.004]} />{steel}</mesh>)}
    <mesh position={[0, 0.07, 0]}><cylinderGeometry args={[0.06, 0.09, 0.14, 18]} /><meshStandardMaterial color="#2d3538" metalness={0.5} roughness={0.5} /></mesh>
  </group>)}</group>;
}

/** Bags, a water bottle and a steel tiffin: what a real rack looks like at the end of the day. */
function Luggage() {
  return <group>
    <RoundedBox args={[0.34, 0.3, 0.46]} radius={0.09} position={[-1.5, 2.07, -0.5]} castShadow><meshStandardMaterial color="#7d2f1d" roughness={0.85} /></RoundedBox>
    <RoundedBox args={[0.2, 0.13, 0.3]} radius={0.05} position={[-1.33, 2.02, -0.5]}><meshStandardMaterial color="#662515" roughness={0.85} /></RoundedBox>
    <RoundedBox args={[0.32, 0.24, 0.6]} radius={0.06} position={[1.5, 2.04, -2.9]}><meshStandardMaterial color="#27374a" roughness={0.8} /></RoundedBox>
    <RoundedBox args={[0.3, 0.34, 0.4]} radius={0.12} position={[1.48, 2.09, 0.9]}><meshStandardMaterial color="#3b4030" roughness={0.9} /></RoundedBox>
    {[0, 0.085, 0.17].map((y) => <mesh key={y} position={[-1.42, 1.965 + y, 0.5]} castShadow><cylinderGeometry args={[0.07, 0.07, 0.08, 24]} />{steel}</mesh>)}
  </group>;
}

/** The empty coach with its lights. Whoever is travelling goes in as children. Story Mode brings its own world to pass the windows. */
export function Room({ next, level, outside, children }: { next: string; level: number; outside?: React.ReactNode; children?: React.ReactNode }) {
  const [seat, seatN] = useLoader(Picture, ["/landing/world/seat.webp", "/landing/world/seat_n.webp"]);
  const m = useMemo(() => { seat.colorSpace = THREE.SRGBColorSpace; for (const t of [seat, seatN]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1); } return { wall: panel("#d3cbb6"), low: panel("#8f9a92"), top: panel("#dcd5c4"), floor: floorMat(), seat: new THREE.MeshStandardMaterial({ map: seat, normalMap: seatN, color: "#2f9fc4", roughness: 0.42 }) }; }, [seat, seatN]);
  const drops = dropsNormal();
  const g = useMemo(() => ({ bar: tubeAt(0.009, 1.62), post: tubeAt(0.02, 2.55), rack: tubeAt(0.0085, 2.05), rail: tubeAt(0.017, LEN - 1), glass: new THREE.PlaneGeometry(1.62, 0.42), seat: soft(0.56, 0.1, 2.02, 0.045), back: soft(0.09, 0.5, 2.02, 0.04) }), []);
  const at = useMemo(() => ({
    bars: [-1, 1].flatMap((s) => zs.flatMap((z) => [1.1, 1.24, 1.38, 1.52, 1.66].map((y) => [s * (W / 2 - 0.03), y, z, Math.PI / 2] as At))),
    posts: [-1, 1].flatMap((s) => rows.flatMap((z) => [-1.08, 1.08].map((e) => [s * 1.08, 1.28, z + e] as At))),
    racks: [-1, 1].flatMap((s) => rows.flatMap((z) => [0, 0.07, 0.14, 0.21, 0.28, 0.35, 0.42].map((k) => [s * (1.7 - k), 1.88 + k * 0.05, z, Math.PI / 2] as At))),
    rails: [-0.72, 0.72].map((x) => [x, 2.17, MID, Math.PI / 2] as At),
    glass: [-1, 1].flatMap((s) => zs.map((z) => [s * (W / 2 - 0.05), 1.58, z, 0, (-s * Math.PI) / 2] as At)),
  }), []);
  return (
    <group>
      {outside ?? <Outside />}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, MID]} material={m.floor} receiveShadow><planeGeometry args={[W, LEN]} /></mesh>
      {level > 1 && <Mirror size={FLOOR_SIZE} position={[0, 0.003, MID]} tint="#0b0e10" strength={0.42} ripples={0.12} res={768} slow={level < 3} fog={false} />}
      <Fuse>
      {/* ceiling: a flat middle, slanted sides and long tube lights */}
      <mesh position={[0, H, MID]} rotation={[Math.PI / 2, 0, 0]} material={m.top}><planeGeometry args={[W, LEN]} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 1.52, H - 0.17, MID]} rotation={[0, 0, s * 0.7]} material={m.top}><boxGeometry args={[0.66, 0.03, LEN]} /></mesh>)}
      {[-1.02, 1.02].map((x) => <group key={x}><mesh position={[x, H - 0.03, MID]}><boxGeometry args={[0.2, 0.05, LEN - 0.4]} /><meshStandardMaterial color="#a9afae" metalness={0.8} roughness={0.35} /></mesh>{[2.6, 0.6, -1.4, -3.4, -5.4, -7.4].map((z) => <mesh key={z} position={[x, H - 0.065, z]} rotation={[Math.PI / 2, 0, 0]}><capsuleGeometry args={[0.022, 1.55, 6, 12]} /><meshStandardMaterial color="#000" emissive="#fff0d2" emissiveIntensity={4.2} /></mesh>)}</group>)}
      {/* walls, pillars and window frames */}
      {[-1, 1].map((s) => <group key={s}>
        <mesh position={[s * W / 2, 0.5, MID]} material={m.low} receiveShadow><boxGeometry args={[0.07, 1, LEN]} /></mesh>
        <mesh position={[s * W / 2, 2.22, MID]} material={m.wall}><boxGeometry args={[0.07, 0.8, LEN]} /></mesh>
        <mesh position={[s * (W / 2 - 0.045), 1.02, MID]}><boxGeometry args={[0.05, 0.05, LEN]} />{steel}</mesh><mesh position={[s * (W / 2 - 0.045), 1.81, MID]}><boxGeometry args={[0.04, 0.04, LEN]} />{steel}</mesh>
        {[3.35, ...zs.map((z) => z - 1.125)].map((z) => <mesh key={z} position={[s * W / 2, 1.42, z]} material={m.wall}><boxGeometry args={[0.09, 0.84, 0.6]} /></mesh>)}
        {[1.1, -1.35, -4.5].map((z, k) => <mesh key={z} position={[s * (W / 2 - 0.04), 2.1, z]} rotation={[0, (-s * Math.PI) / 2, 0]}><planeGeometry args={[0.9, 0.36]} /><meshStandardMaterial map={T.poster(k + (s > 0 ? 2 : 0))} roughness={0.45} color="#b9b4aa" /></mesh>)}
      </group>)}
      <Many geo={g.bar} at={at.bars}>{steel}</Many><Many geo={g.post} at={at.posts}>{steel}</Many><Many geo={g.rack} at={at.racks} shadow={false}>{steel}</Many><Many geo={g.rail} at={at.rails}>{steel}</Many>
      <Many geo={g.glass} at={at.glass} shadow={false}>{level > 2 ? <meshPhysicalMaterial transmission={1} thickness={0.05} ior={1.4} roughness={0.12} normalMap={drops} normalMap-repeat={[3, 1]} normalScale={[0.9, 0.9]} color="#dfeef0" side={THREE.DoubleSide} forceSinglePass /> : <meshPhysicalMaterial transparent opacity={0.25} roughness={0.08} color="#9fc0c8" normalMap={drops} depthWrite={false} side={THREE.DoubleSide} forceSinglePass />}</Many>
      {[-1, 1].flatMap((s) => rows.map((z) => <group key={`${s}${z}`} position={[s * (W / 2 - 0.36), 0, z]}>
        <mesh geometry={g.seat} position={[0, 0.43, 0]} castShadow receiveShadow material={m.seat} />
        <mesh geometry={g.back} position={[s * 0.27, 0.73, 0]} rotation={[0, 0, -s * 0.12]} castShadow material={m.seat} />
        <mesh position={[0, 0.36, 0]}><boxGeometry args={[0.52, 0.03, 1.98]} />{steel}</mesh>
        {[-0.85, 0.85].map((e) => <mesh key={e} position={[-s * 0.16, 0.18, e]}><cylinderGeometry args={[0.02, 0.02, 0.36, 10]} />{steel}</mesh>)}
      </group>))}
      {/* end of the coach, with the door to the next one */}
      <mesh position={[0, H / 2, -10.9]} material={m.wall}><planeGeometry args={[W, H]} /></mesh>
      <RoundedBox args={[1.05, 2.05, 0.06]} radius={0.03} position={[0, 1.02, -10.86]}>{steel}</RoundedBox><mesh position={[0, 1.45, -10.82]}><planeGeometry args={[0.6, 0.7]} /><meshStandardMaterial color="#0b161b" roughness={0.1} metalness={0.4} /></mesh>
      <group position={[0, 2.28, -2.3]}><RoundedBox args={[1.5, 0.24, 0.08]} radius={0.03}><meshStandardMaterial color="#0e1112" roughness={0.35} metalness={0.5} /></RoundedBox><mesh position={[0, 0, 0.043]}><planeGeometry args={[1.42, 0.178]} /><meshBasicMaterial map={T.led(next)} color={[1.7, 1.7, 1.7]} /></mesh></group>
      <Luggage />
      </Fuse>
      <Handles /><Fans />

      {children}

      <hemisphereLight args={["#fff1dc", "#3a474d", 1.5]} />
      <directionalLight position={[0.9, 5, 3.4]} intensity={2.6} color="#ffeccf" castShadow shadow-mapSize={[1024, 1024]} shadow-radius={5} shadow-camera-left={-2.6} shadow-camera-right={2.6} shadow-camera-top={4} shadow-camera-bottom={-6} shadow-bias={-0.0006} shadow-normalBias={0.03} />
      <pointLight position={[-1.6, 1.5, 1.4]} color="#7fa9d6" intensity={3} distance={5} />
      <pointLight position={[0.4, 2.2, -4.6]} color="#ffdfb0" intensity={4} distance={7} />
    </group>
  );
}
/** The landing page's coach. */
export function Inside({ next, spec, showCoach, level }: { next: string; spec: () => Spec; showCoach: () => boolean; level: number }) {
  const coach = useRef<THREE.Group>(null!); useFrame(() => { coach.current.visible = showCoach(); });
  return (
    <Room next={next} level={level}>
      <group ref={coach}><Human cast="hero" spec={spec} mood={0.45} position={[0.55, 0, 0]} /></group>
      <Human cast="tc" who="tc" clip="idle" talk="ask" mood={-0.4} position={[-0.42, 0, -1.6]} rotation={[0, 0.3, 0]} />
      <Human cast="man2" clip="msit" fps={20} position={[-1.3, 0, -2.75]} rotation={[0, Math.PI / 2, 0]} seed={2} />
      <Human cast="woman2" clip="fsit" fps={20} position={[-1.3, 0, -3.55]} rotation={[0, Math.PI / 2, 0]} seed={5} />
      <Human cast="woman1" clip="fsit" fps={20} position={[1.3, 0, -1.15]} rotation={[0, -Math.PI / 2, 0]} seed={3} />
      <Human cast="man3" clip="msit" fps={20} position={[1.3, 0, -3.0]} rotation={[0, -Math.PI / 2, 0]} seed={4} />
      <Human cast="man1" clip="phone" fps={20} position={[0.62, 0, -5.4]} rotation={[0, -0.5, 0]} seed={6} />
      {level > 0 && <Human cast="woman2" clip="aidle" fps={15} position={[-0.55, 0, -6.7]} rotation={[0, 0.5, 0]} seed={7} shadow={false} />}
    </Room>
  );
}
const FLOOR_SIZE: [number, number] = [W, LEN];
