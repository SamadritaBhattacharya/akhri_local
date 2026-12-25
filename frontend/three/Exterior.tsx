"use client";
// The night outside: train, tracks, palms, moon. The train stands still and the world slides past it.
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { live } from "./live";
import { LOOKS, Person, type Look } from "./Person";
import * as T from "./textures";

const W = 3, FLOOR = 1.05, WALL = 2.15, COACHES = 5, GAP = 0.45;
const L = T.COACH.len;

/** One coach side with real holes where the doors are. */
function sideGeo() {
  const door = 0.085, pos: number[] = [], uv: number[] = [], ix: number[] = [];
  const quad = (u0: number, u1: number, v0: number, v1: number) => {
    const n = pos.length / 3;
    for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) { pos.push((u - 0.5) * L, v * WALL, 0); uv.push(u, v); }
    ix.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  let x = 0;
  for (const d of T.COACH.doors) { quad(x, d - door / 2, 0, 1); quad(d - door / 2, d + door / 2, 0.88, 1); x = d + door / 2; }
  quad(x, 1, 0, 1);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}
/** Curved roof, extruded along the coach. */
function roofGeo(len: number) {
  const s = new THREE.Shape(); s.moveTo(-W / 2, 0); s.bezierCurveTo(-W / 2, 0.45, -0.8, 0.62, 0, 0.62); s.bezierCurveTo(0.8, 0.62, W / 2, 0.45, W / 2, 0); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false, curveSegments: 14 });
}
function noseGeo() {
  const s = new THREE.Shape(); const h = WALL + 0.62, w = W / 2;
  s.moveTo(-w + 0.12, 0); s.lineTo(w - 0.12, 0); s.quadraticCurveTo(w, 0, w, 0.14); s.lineTo(w, WALL); s.bezierCurveTo(w, h - 0.17, 0.8, h, 0, h); s.bezierCurveTo(-0.8, h, -w, h - 0.17, -w, WALL); s.lineTo(-w, 0.14); s.quadraticCurveTo(-w, 0, -w + 0.12, 0);
  return new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.24, bevelSize: 0.02, bevelOffset: -0.02, bevelSegments: 5, curveSegments: 14 });
}
function rounded(w: number, h: number, r: number) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return new THREE.ShapeGeometry(s);
}

function Nose({ dest }: { dest: string }) {
  const g = useMemo(() => ({ body: noseGeo(), glass: rounded(1.08, 0.78, 0.13), band: rounded(2.5, 0.46, 0.15), lamp: new THREE.CircleGeometry(0.105, 24) }), []);
  const z = 0.56;
  return (
    <group position={[0, FLOOR, 0]}>
      <mesh geometry={g.body} castShadow><meshStandardMaterial color={T.C.yellow} roughness={0.38} /></mesh>
      <mesh position={[0, 0.12, 0.3]}><boxGeometry args={[W + 0.03, 0.3, 0.5]} /><meshStandardMaterial color={T.C.mauve} roughness={0.5} /></mesh>
      {[-0.68, 0.68].map((x) => <group key={x} position={[x, 1.66, z]}>
        <mesh geometry={g.glass} scale={[1.09, 1.12, 1]}><meshStandardMaterial color="#14181a" roughness={0.5} /></mesh>
        <mesh geometry={g.glass} position={[0, 0, 0.006]}><meshStandardMaterial color="#1b4650" roughness={0.08} metalness={0.5} emissive="#e79a3f" emissiveIntensity={0.18} /></mesh>
        <mesh position={[0.05, -0.12, 0.02]} rotation={[0, 0, 0.6]}><boxGeometry args={[0.018, 0.6, 0.012]} /><meshStandardMaterial color="#0b0d0e" /></mesh>
      </group>)}
      <mesh position={[0, 2.3, z + 0.002]}><planeGeometry args={[1.5, 0.25]} /><meshBasicMaterial map={T.led(dest)} toneMapped={false} /></mesh>
      <mesh geometry={g.band} position={[0, 0.78, z]}><meshStandardMaterial color="#14181a" roughness={0.45} /></mesh>
      {[-0.98, -0.7, 0.7, 0.98].map((x) => <mesh key={x} geometry={g.lamp} position={[x, 0.78, z + 0.01]}><meshBasicMaterial color="#fff6d8" toneMapped={false} /></mesh>)}
      {[-0.42, 0.42].map((x) => <mesh key={x} geometry={g.lamp} scale={0.55} position={[x, 0.78, z + 0.01]}><meshBasicMaterial color="#ff4b33" toneMapped={false} /></mesh>)}
      <pointLight position={[0, 0.8, 3]} color="#ffe9b0" intensity={16} distance={14} />
      {/* bumper, coupler and buffers */}
      <mesh position={[0, -0.16, 0.36]} castShadow><boxGeometry args={[2.7, 0.3, 0.34]} /><meshStandardMaterial color="#2a3437" roughness={0.6} /></mesh>
      {[-0.85, 0.85].map((x) => <mesh key={x} position={[x, -0.1, 0.68]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.19, 0.12, 0.34, 20]} /><meshStandardMaterial color="#59686b" metalness={0.6} roughness={0.4} /></mesh>)}
      <mesh position={[0, -0.12, 0.72]}><boxGeometry args={[0.24, 0.26, 0.4]} /><meshStandardMaterial color="#59686b" metalness={0.6} roughness={0.4} /></mesh>
      {Array.from({ length: 11 }, (_, i) => <mesh key={i} position={[(i - 5) * 0.24, -0.5, 0.42]} rotation={[-0.25, 0, 0]}><boxGeometry args={[0.07, 0.42, 0.04]} /><meshStandardMaterial color="#6b787a" metalness={0.5} roughness={0.5} /></mesh>)}
      {[-0.55, 0.55].map((x) => <mesh key={x} position={[x, 2.8, 0.2]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.1, 0.03, 0.34, 16]} /><meshStandardMaterial color="#d9dedb" metalness={0.7} roughness={0.3} /></mesh>)}
    </group>
  );
}

const HANG: Look[] = [
  { kind: "commuter", skin: "#b5784f", hair: "#17110f", top: "#ee6c4d", bottom: "#26363a", trousers: true },
  { kind: "commuter", skin: "#d79c70", hair: "#17110f", top: "#7fb6ad", bottom: "#35506a", trousers: true },
];

function Coaches({ onAunty }: { onAunty: () => void }) {
  const g = useMemo(() => ({ side: sideGeo(), roof: roofGeo(L) }), []);
  const sway = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => { const t = clock.elapsedTime; sway.current.forEach((c, i) => { if (c) { c.rotation.z = Math.sin(t * 2.2 - i * 0.7) * 0.006 * Math.min(2, live.speed); c.position.y = Math.sin(t * 7 - i) * 0.008 * live.speed; } }); });
  return (
    <group>
      {Array.from({ length: COACHES }, (_, i) => {
        const z = -(i * (L + GAP)) - L / 2;
        return (
          <group key={i} ref={(o) => { sway.current[i] = o; }}>
            <group position={[0, FLOOR, z]}>
              {[-1, 1].map((s) => <mesh key={s} geometry={g.side} position={[s * W / 2, 0, 0]} rotation={[0, s * Math.PI / 2, 0]} castShadow><meshStandardMaterial map={T.coachSide(false)} emissiveMap={T.coachSide(true)} emissive="#fff" emissiveIntensity={0.85} roughness={0.5} side={THREE.DoubleSide} /></mesh>)}
              <mesh geometry={g.roof} position={[0, WALL, -L / 2]} castShadow><meshStandardMaterial color="#c8cfc9" roughness={0.6} /></mesh>
              <mesh position={[0, 0.02, 0]}><boxGeometry args={[W, 0.06, L]} /><meshStandardMaterial color="#5d4632" emissive="#e79a3f" emissiveIntensity={0.25} /></mesh>
              <mesh position={[0.35, WALL / 2, 0]}><boxGeometry args={[0.04, WALL, L - 0.2]} /><meshStandardMaterial color="#e7b063" emissive="#e79a3f" emissiveIntensity={0.55} /></mesh>
              <mesh position={[0, -0.28, 0]}><boxGeometry args={[2.5, 0.5, L - 0.4]} /><meshStandardMaterial color="#22302f" roughness={0.8} /></mesh>
              {[-4.6, -3, 3, 4.6].flatMap((wz) => [-0.8, 0.8].map((x) => <mesh key={`${wz}${x}`} position={[x, -0.62, wz]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.36, 0.36, 0.14, 24]} /><meshStandardMaterial color="#3d4b4c" metalness={0.5} roughness={0.5} /></mesh>))}
              {i === 1 && <Pantograph />}
              {i !== 0 && <Person look={HANG[i % 2]} position={[-1.34, 0.05, L * (0.5 - T.COACH.doors[i % 3])]} rotation={[0, -Math.PI / 2, 0]} seed={i * 3} shadow={false} />}
            </group>
          </group>
        );
      })}
      {/* Aunty owns the first door */}
      <Person look={LOOKS.aunty} who="aunty" position={[-1.36, FLOOR + 0.05, -L * T.COACH.doors[0]]} rotation={[0, -Math.PI / 2 + 0.35, 0]} scale={1.04} onClick={onAunty} onPointerOver={() => { document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }} />
      <pointLight position={[-2.6, 2.9, -1.6]} color="#ffdca0" intensity={5} distance={6} />
    </group>
  );
}
function Pantograph() {
  const m = <meshStandardMaterial color="#8b2e22" metalness={0.4} roughness={0.5} />;
  return (
    <group position={[0, WALL + 0.62, 2]}>
      {[-0.5, 0.5].map((x) => <group key={x}><mesh position={[x, 0.35, 0.3]} rotation={[0.75, 0, 0]}><cylinderGeometry args={[0.025, 0.025, 0.95, 8]} />{m}</mesh><mesh position={[x, 0.95, 0.3]} rotation={[-0.75, 0, 0]}><cylinderGeometry args={[0.025, 0.025, 0.95, 8]} />{m}</mesh></group>)}
      <mesh position={[0, 1.28, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.03, 0.03, 1.7, 8]} />{m}</mesh>
    </group>
  );
}

/** Copies one object along the track and recycles it as the world moves. */
function Loop({ span, count, children }: { span: number; count: number; children: (i: number) => React.ReactNode }) {
  const ref = useRef<THREE.Group>(null!);
  useFrame(() => { ref.current.children.forEach((c, i) => { const z = i * span - live.travel; c.position.z = ((z % (span * count)) + span * count) % (span * count) - span * count + 26; }); });
  return <group ref={ref}>{Array.from({ length: count }, (_, i) => <group key={i}>{children(i)}</group>)}</group>;
}

const frond = (() => {
  const p: number[] = [], ix: number[] = []; const n = 8;
  for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08)) * 0.3, y = 0.5 * t - 1.5 * t * t; p.push(t * 2.1, y - w * 0.35, -w, t * 2.1, y, 0, t * 2.1, y - w * 0.35, w); if (i < n) { const a = i * 3; ix.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
})();
const trunk = (() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0.15, 2, 0], [0.5, 4, 0], [1.05, 5.8, 0]].map((v) => new THREE.Vector3(...(v as [number, number, number])))), 14, 0.13, 8))();

function Palm({ s, turn, seed }: { s: number; turn: number; seed: number }) {
  const top = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => { top.current.rotation.z = Math.sin(clock.elapsedTime * 0.9 + seed) * 0.05 * (1 + live.speed * 0.4); });
  return (
    <group scale={s} rotation={[0, turn, 0]}>
      <mesh geometry={trunk}><meshStandardMaterial color="#3d3a35" roughness={0.9} /></mesh>
      <group ref={top} position={[1.05, 5.75, 0]}>{Array.from({ length: 9 }, (_, i) => <mesh key={i} geometry={frond} rotation={[0, (i / 9) * Math.PI * 2, (i % 2) * 0.35]}><meshStandardMaterial color={i % 2 ? "#17594f" : "#1f7263"} side={THREE.DoubleSide} roughness={0.8} /></mesh>)}</group>
    </group>
  );
}

function Sleepers() {
  const ref = useRef<THREE.InstancedMesh>(null!); const n = 230, gap = 0.62;
  useLayoutEffect(() => { const o = new THREE.Object3D(); for (let i = 0; i < n; i++) { o.position.set(i % 2 ? 0 : -5, 0.09, 24 - Math.floor(i / 2) * gap); o.updateMatrix(); ref.current.setMatrixAt(i, o.matrix); } ref.current.computeBoundingSphere(); }, []);
  useFrame(() => { ref.current.position.z = -(live.travel % gap); });
  return <instancedMesh ref={ref} args={[undefined, undefined, n]} receiveShadow><boxGeometry args={[2.7, 0.12, 0.24]} /><meshStandardMaterial color="#54413a" roughness={0.9} /></instancedMesh>;
}

function skyMat() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `varying vec3 p; float h(vec2 v){ return fract(sin(dot(v, vec2(12.98,78.23)))*43758.5); }
      void main(){ float y = max(p.y, 0.); vec3 c = mix(vec3(.93,.38,.24), vec3(.93,.60,.34), smoothstep(0.,.05,y)); c = mix(c, vec3(.16,.42,.43), smoothstep(.04,.24,y)); c = mix(c, vec3(.028,.125,.155), smoothstep(.2,.62,y));
      vec2 g = floor(vec2(atan(p.z,p.x)*230., p.y*230.)); float s = step(.9985, h(g)) * smoothstep(.22,.5,y); c += s*.8; gl_FragColor = vec4(c,1.);
      #include <colorspace_fragment>
      }`,
  });
}

export function Exterior({ dest, onAunty }: { dest: string; onAunty: () => void }) {
  const sky = useMemo(() => skyMat(), []);
  const skyline = useMemo(() => { let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; return Array.from({ length: 34 }, (_, i) => ({ x: 34 + r() * 26, z: 30 - i * 5.2, w: 3 + r() * 4, h: 5 + r() * r() * 26, t: r() > 0.5 })); }, []);
  const rail = <meshStandardMaterial color="#c9d2cf" metalness={0.8} roughness={0.25} />;
  return (
    <group>
      <mesh material={sky} scale={150}><sphereGeometry args={[1, 40, 24]} /></mesh>
      <group position={[62, 31, -95]}>
        <mesh rotation={[0, -0.58, 0]}><circleGeometry args={[15, 64]} /><meshBasicMaterial color="#ffe9bd" fog={false} toneMapped={false} /></mesh>
        <mesh rotation={[0, -0.58, 0]} position={[0, 0, -1]}><circleGeometry args={[19, 64]} /><meshBasicMaterial color="#ffd48a" transparent opacity={0.16} fog={false} toneMapped={false} /></mesh>
      </group>
      {skyline.map((b, i) => <mesh key={i} position={[b.x, b.h / 2, b.z]}><boxGeometry args={[b.w, b.h, 4]} /><meshStandardMaterial color={b.t ? "#154048" : "#1a4e54"} roughness={1} emissive={b.t ? "#ffb454" : "#7fe0d2"} emissiveIntensity={0.035} /></mesh>)}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -30]} receiveShadow><planeGeometry args={[220, 220]} /><meshStandardMaterial color="#173f41" roughness={1} /></mesh>
      {/* ballast: the coral stripes of an old travel poster */}
      {[[-2.5, 12.6, "#6c4a45", 0], [-2.5, 10.4, "#b45a48", 0.012], [-2.5, 9, "#59494a", 0.024]].map(([x, w, c, y]) => <mesh key={String(w)} rotation={[-Math.PI / 2, 0, 0]} position={[x as number, y as number, -40]} receiveShadow><planeGeometry args={[w as number, 160]} /><meshStandardMaterial color={c as string} roughness={1} /></mesh>)}
      <Sleepers />
      {[-0.8, 0.8, -5.8, -4.2].map((x) => <mesh key={x} position={[x, 0.22, -40]} receiveShadow><boxGeometry args={[0.08, 0.15, 160]} />{rail}</mesh>)}
      <Nose dest={dest} />
      <Coaches onAunty={onAunty} />
      <Loop span={11} count={11}>{(i) => <group position={[6 + (i % 3) * 3.2, 0, 0]}><Palm s={0.95 + (i % 4) * 0.22} turn={i * 1.9} seed={i} /></group>}</Loop>
      <Loop span={24} count={5}>{(i) => (
        <group>
          <mesh position={[3.1, 3.6, 0]}><cylinderGeometry args={[0.09, 0.12, 7.2, 8]} /><meshStandardMaterial color="#6d7c7c" metalness={0.4} roughness={0.6} /></mesh>
          <mesh position={[0.3, 6.6, 0]}><boxGeometry args={[5.8, 0.1, 0.1]} /><meshStandardMaterial color="#6d7c7c" metalness={0.4} roughness={0.6} /></mesh>
          {i % 2 === 0 && <group position={[4.6, 0, 6]} rotation={[0, -0.75, 0]}>
            <mesh position={[0, 2.5, 0]}><planeGeometry args={[3.2, 1.2]} /><meshStandardMaterial map={T.stationSign(i ? "Dadar" : "Churchgate", i ? "दादर" : "चर्चगेट")} side={THREE.DoubleSide} /></mesh>
            {[-1.3, 1.3].map((x) => <mesh key={x} position={[x, 1.2, -0.05]}><cylinderGeometry args={[0.06, 0.06, 2.4, 8]} /><meshStandardMaterial color="#1a2224" /></mesh>)}
          </group>}
        </group>
      )}</Loop>
      <mesh position={[0, 5.15, -40]}><boxGeometry args={[0.025, 0.025, 160]} /><meshBasicMaterial color="#1a2224" /></mesh>
      <hemisphereLight args={["#9fd8d2", "#5d3a35", 1.5]} />
      <directionalLight position={[-12, 12, 14]} intensity={2.1} color="#ffd9a6" castShadow shadow-mapSize={[1536, 1536]} shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={12} shadow-camera-bottom={-8} shadow-camera-far={60} shadow-bias={-0.0006} shadow-normalBias={0.04} />
      <directionalLight position={[18, 10, -20]} intensity={1.6} color="#ff8a5c" />
    </group>
  );
}
