"use client";
// One canvas behind the whole landing page. Scrolling moves the camera from the tracks into the compartment.
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import type { MoveId } from "@/core/config";
import { moveSpec } from "@/core/sample";
import { Effects, lens } from "./landing/Effects";
import { FIRST, LATER, SKY } from "./landing/files";
import { Inside } from "./landing/Inside";
import { fetchAll } from "./landing/load";
import { EXTRA, FOG, World } from "./landing/World";
import { damp, live } from "./live";

fetchAll(FIRST); useLoader.preload(HDRLoader, SKY);

export const view = { shot: 0, px: 0, py: 0, boost: 0, move: "squat" as MoveId, cover: null as HTMLElement | null };

type Shot = { inside: boolean; pos: [number, number, number]; at: [number, number, number]; tall?: { pos: [number, number, number]; at: [number, number, number] } };
const SHOTS: Shot[] = [
  { inside: false, pos: [-5.9, 1.35, 11.2], at: [-3.1, 2.75, -2], tall: { pos: [-5.2, 1.6, 17], at: [-0.6, 4.4, 0] } },
  { inside: false, pos: [-3.75, 2.55, -1.25], at: [-0.9, 2.3, -1.6], tall: { pos: [-5, 2.6, -1.2], at: [-1, 1.6, -2.5] } },
  { inside: true, pos: [0.05, 1.42, 3.5], at: [0.5, 1.12, 0], tall: { pos: [0.2, 1.5, 4.6], at: [0.3, 0.62, 0] } },
  { inside: true, pos: [-0.75, 1.9, 3.3], at: [-1.5, 1.3, -3], tall: { pos: [-0.4, 1.7, 3.6], at: [0.3, 1.2, -1] } },
  { inside: true, pos: [0.25, 1.62, 0.75], at: [-0.12, 1.42, -1.7], tall: { pos: [0.1, 1.6, 1.4], at: [-0.35, 1.05, -1.7] } },
  { inside: false, pos: [-9.5, 4.6, 21], at: [3, 7.5, -20] },
];
const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), a0 = new THREE.Vector3(), a1 = new THREE.Vector3(), look = new THREE.Vector3();
const NOSE = new THREE.Vector3(0, 2, 2), FOCUS: Record<number, THREE.Vector3> = { 1: new THREE.Vector3(-1.1, 2.6, -2.4), 2: new THREE.Vector3(0.55, 1.2, 0.1), 3: new THREE.Vector3(0.3, 1.3, -1), 4: new THREE.Vector3(-0.5, 1.55, -1.6) };

function Director({ out, inn }: { out: React.RefObject<THREE.Group>; inn: React.RefObject<THREE.Group> }) {
  const { camera, size, scene } = useThree(), fog = useMemo(() => new THREE.FogExp2(FOG, 0.0125), []);
  useEffect(() => { camera.layers.enable(EXTRA); }, [camera]);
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
    // On a narrow window the card takes half the picture, so turn left until the coach stands clear of it.
    if (!tall) { const turn = Math.min(1.3, Math.max(0, 1.78 - size.width / size.height) * 3.6); if (i === 2) a0.x -= turn; if (i + 1 === 2) a1.x -= turn; }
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
    inn.current.visible = !out.current.visible && lens.inside;
    if (!out.current.visible && !lens.inside && view.cover) view.cover.style.opacity = "1"; // a very quick scroller waits in the dark for a moment, not in front of an empty coach
    const k = live.reduced ? 0 : 1;
    eased.current.x = damp(eased.current.x, view.px * k, 3, dt); eased.current.y = damp(eased.current.y, view.py * k, 3, dt);
    const amp = inn.current.visible ? 0.22 : 0.75;
    camera.position.x += eased.current.x * amp; camera.position.y -= eased.current.y * amp * 0.45;
    const t = performance.now() / 1000;
    camera.position.y += Math.sin(t * 9) * 0.006 * live.speed * k;
    camera.lookAt(look);
    const inside = inn.current.visible;
    lens.focus = damp(lens.focus, inside ? camera.position.distanceTo(FOCUS[Math.round(s)] ?? look) : camera.position.distanceTo(s < 0.5 || s > 3 ? NOSE : FOCUS[1]!), 5, dt);
    lens.blur = inside ? 0.75 : s < 0.5 || s > 3 ? 0.55 : 0.9; lens.warm = inside ? 1 : 0; lens.shafts = inside ? 0 : Math.abs(s - 1) < 1 ? 1 - Math.max(0, 1 - Math.abs(s - 1) * 1.6) : 1;
    const env = inside ? lens.envIn : lens.envOut;
    if (env && scene.environment !== env) { scene.environment = env; scene.environmentIntensity = inside ? 0.6 : 0.75; scene.fog = inside ? null : fog; }
    const cam = camera as THREE.PerspectiveCamera; const fov = (inn.current.visible ? 52 : 40) + (live.speed - 1) * 4;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  });
  return null;
}

/** What shiny things reflect: the evening sky outside, tube lights and dark windows inside.
    The sky part is worked out while the other files are still coming in. The inside part waits until it is needed. */
function Reflections({ inside }: { inside: boolean }) {
  const gl = useThree((s) => s.gl), sky = useLoader(HDRLoader, SKY), pm = useMemo(() => new THREE.PMREMGenerator(gl), [gl]);
  useEffect(() => {
    sky.mapping = THREE.EquirectangularReflectionMapping; const made = pm.fromEquirectangular(sky); lens.envOut = made.texture;
    return () => { lens.envOut = null; made.dispose(); pm.dispose(); };
  }, [pm, sky]);
  useEffect(() => {
    if (!inside) return;
    const room = new THREE.Scene(), box = new THREE.BoxGeometry(), mats: THREE.Material[] = [];
    const put = (c: THREE.ColorRepresentation, k: number, p: [number, number, number], s: [number, number, number], side: THREE.Side = THREE.FrontSide) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side })); mats.push(m.material); m.position.set(...p); m.scale.set(...s); room.add(m); };
    put("#8d8370", 0.55, [0, 0, 0], [6, 4, 20], THREE.BackSide); put("#101417", 1, [0, -1.95, 0], [6, 0.1, 20]);
    for (const x of [-1.6, 1.6]) put("#fff0d6", 9, [x, 1.9, 0], [0.25, 0.1, 18]); for (const x of [-2.95, 2.95]) for (const z of [-7, -3.5, 0, 3.5, 7]) put("#31475c", 1, [x, 0.3, z], [0.1, 1.1, 2.4]);
    const made = pm.fromScene(room, 0.015); box.dispose(); mats.forEach((m) => m.dispose()); lens.envIn = made.texture;
    return () => { lens.envIn = null; made.dispose(); };
  }, [pm, inside]);
  return null;
}
/** Tells the effects that the interior is in the scene and can be prepared. */
function InsideHere() { useEffect(() => { lens.asked = true; return () => { lens.asked = false; }; }, []); return null; }

/** Coins that loop up out of the coach's hands. */
function Coins() {
  const g = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => {
    const on = view.shot > 2.4 && view.shot < 3.7, t = clock.elapsedTime;
    g.current.children.forEach((c, i) => { const k = (t * 0.28 + i / 16) % 1; c.position.set(0.55 + Math.sin(i * 2.4) * (0.2 + k * 0.75), 0.7 + k * 1.75, 0.15 + Math.cos(i * 1.7) * 0.5 * k); c.rotation.set(t * 2 + i, t * 3 + i, 0); c.scale.setScalar(damp(c.scale.x, on ? Math.sin(k * Math.PI) : 0, 6, 0.016)); });
  });
  return <group ref={g}>{Array.from({ length: 16 }, (_, i) => <mesh key={i} scale={0}><cylinderGeometry args={[0.075, 0.075, 0.018, 24]} /><meshStandardMaterial color="#f0b429" metalness={1} roughness={0.22} /></mesh>)}</group>;
}

/** A first guess at what this device can draw smoothly. `?q=0` to `?q=3` fixes the level, for testing. */
function guess(): { level: number; fixed: boolean } {
  const q = new URLSearchParams(location.search).get("q"); if (q && "0123".includes(q)) return { level: +q, fixed: true };
  if (matchMedia("(pointer: coarse)").matches) return { level: 0, fixed: false };
  const gl = document.createElement("canvas").getContext("webgl2"), info = gl?.getExtension("WEBGL_debug_renderer_info"), name = info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return { level: /swiftshader|llvmpipe|basic render/i.test(name) ? 0 : /intel(?!.*arc)/i.test(name) ? 1 : /radeon\(tm\) graphics|vega/i.test(name) ? 2 : 3, fixed: false };
}
/** Steps the quality down until the picture moves smoothly. */
function Pace({ level, fixed, setLevel, onReady, onSettled }: { level: number; fixed: boolean; setLevel: (n: number) => void; onReady: () => void; onSettled: () => void }) {
  const setDpr = useThree((s) => s.setDpr), run = useRef({ n: 0, sum: 0, skip: 0, seen: 0 });
  useEffect(() => { setDpr(Math.min(devicePixelRatio, [0.75, 0.85, 1, 1.5][level])); run.current = { ...run.current, n: 0, sum: 0, skip: 20 }; }, [level, setDpr]);
  useFrame((_, dt) => {
    if (!lens.ready) return;
    const r = run.current; if (++r.seen === 3) onReady(); if (r.seen === 24) onSettled(); // the fade has finished
    if (!lens.inside) { r.skip = 20; return; } // still loading the interior, so this is not the real speed
    if (fixed || r.skip-- > 0 || dt > 0.4) return; // loading and tab changes are not slowness
    r.sum += dt; r.n++; if (r.sum < 1.2) return;
    if (r.n / r.sum < 32 && level > 0) setLevel(level - 1);
    r.n = r.sum = 0;
  });
  return null;
}

export default function LandingScene({ active, onAunty, onReady }: { active: boolean; onAunty: () => void; onReady: () => void }) {
  const out = useRef<THREE.Group>(null!), inn = useRef<THREE.Group>(null!);
  const [first] = useState(guess), [level, setLevel] = useState(first.level), [inside, setInside] = useState(false);
  useEffect(() => { if (inside) fetchAll(LATER); }, [inside]);
  return (
    <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={1} frameloop={active ? "always" : "never"} camera={{ fov: 40, near: 0.15, far: 320, position: [-5.9, 1.35, 11.2] }} gl={{ antialias: false, powerPreference: "high-performance", toneMapping: THREE.NoToneMapping }} onCreated={({ gl }) => { gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production"; }}>
      <Suspense fallback={null}><Reflections inside={inside} /></Suspense>
      <Suspense fallback={null}>
        <group ref={out}><World dest="आख़री लोकल  AKHRI LOCAL" onAunty={onAunty} level={level} /></group>
        <group ref={inn} visible={false}>
          {inside && <Suspense fallback={null}>
            <Inside next="अगला स्टेशन  DADAR" spec={() => moveSpec(view.move, performance.now())} showCoach={() => view.shot < 3.35} level={level} />
            <Coins /><InsideHere />
          </Suspense>}
        </group>
        <Director out={out} inn={inn} />
        <Effects level={level} out={out} inn={inn} />
        <Pace level={level} fixed={first.fixed} setLevel={setLevel} onReady={onReady} onSettled={() => setInside(true)} />
      </Suspense>
    </Canvas>
  );
}
