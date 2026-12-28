"use client";
// One canvas behind the whole landing page. Scrolling moves the camera from the tracks into the compartment.
import { useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Suspense, startTransition, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import type { MoveId } from "@/core/config";
import { moveSpec } from "@/core/sample";
import { Effects, lens } from "./landing/Effects";
import { FIRST, LATER, SKY } from "./landing/files";
import { Inside } from "./landing/Inside";
import { fetchAll, filesHere } from "./landing/load";
import { Pace, coachLight, guess, sharpness } from "./landing/quality";
import { EXTRA, FOG, World } from "./landing/World";
import { damp, live } from "./live";

fetchAll(FIRST); useLoader.preload(HDRLoader, SKY);

const FILES = FIRST.models.length + FIRST.pictures.length + 1;
/** How much of the first picture is ready, from 0 to 1. Counts real files, then pictures sent to the graphics card. The coach interior is prepared later. */
export const progress = () => (lens.ready ? 1 : 0.6 * Math.min(1, filesHere() / FILES) + 0.35 * lens.sent);

/** `intro` runs from 1 to 0 when the loader opens: the camera comes in from the dark. */
export const view = { intro: 0, shot: 0, px: 0, py: 0, boost: 0, move: "squat" as MoveId, cover: null as HTMLElement | null };

export const toView = (v: Partial<typeof view>) => { Object.assign(view, v); };

type Shot = { inside: boolean; pos: [number, number, number]; at: [number, number, number]; tall?: { pos: [number, number, number]; at: [number, number, number] } };
const SHOTS: Shot[] = [
  { inside: false, pos: [-5.9, 1.35, 11.2], at: [-3.1, 2.75, -2], tall: { pos: [-5.6, 1.7, 15.5], at: [-0.9, 2.35, 0] } },
  { inside: false, pos: [-3.75, 2.55, -1.25], at: [-0.9, 2.3, -1.6], tall: { pos: [-5, 2.6, -1.2], at: [-1, 1.6, -2.5] } },
  { inside: true, pos: [0.05, 1.42, 3.5], at: [0.5, 1.12, 0], tall: { pos: [0.2, 1.5, 4.6], at: [0.3, 0.62, 0] } },
  { inside: true, pos: [-0.1, 1.5, 3.1], at: [-0.95, 1.22, -2], tall: { pos: [-0.4, 1.7, 3.6], at: [0.3, 1.2, -1] } },
  { inside: true, pos: [0.25, 1.62, 0.75], at: [-0.12, 1.42, -1.7], tall: { pos: [0.1, 1.6, 1.4], at: [-0.35, 1.05, -1.7] } },
  { inside: false, pos: [-9.5, 4.6, 21], at: [3, 7.5, -20] },
];
const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), a0 = new THREE.Vector3(), a1 = new THREE.Vector3(), look = new THREE.Vector3();
const NOSE = new THREE.Vector3(0, 2, 2), FOCUS: Record<number, THREE.Vector3> = { 1: new THREE.Vector3(-1.1, 2.6, -2.4), 2: new THREE.Vector3(0.55, 1.2, 0.1), 3: new THREE.Vector3(0.3, 1.3, -1), 4: new THREE.Vector3(-0.5, 1.55, -1.6) };

function Director({ out, inn }: { out: React.RefObject<THREE.Group>; inn: React.RefObject<THREE.Group> }) {
  const { camera, size, scene } = useThree(), fog = useMemo(() => new THREE.FogExp2(FOG, 0.0125), []);
  useEffect(() => { camera.layers.enable(EXTRA); }, [camera]);
  const eased = useRef({ x: 0, y: 0 }), held = useRef<number | null>(null);
  useFrame((_, dt) => {
    lens.hold = view.intro > 0.02;
    live.travel += live.speed * dt * 11;
    view.boost = Math.max(0, view.boost - dt * 0.4);
    live.speed = damp(live.speed, 1 + view.boost * 2.4, 2, dt);
    const tall = size.width < size.height * 0.85;
    // A quick scroller can arrive before the coach is ready. Aunty at her door stays in the picture until then, and the camera goes in when it can.
    let shot = view.shot; const early = !lens.inside && shot > 1 && shot < 4.5;
    if (early) held.current = shot = 1; else if (held.current !== null) { held.current = damp(held.current, shot, 5, dt); if (Math.abs(held.current - shot) < 0.02) held.current = null; else shot = held.current; }
    const s = Math.min(SHOTS.length - 1.0001, Math.max(0, shot)), i = Math.floor(s), f = s - i;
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
    if (view.intro > 0 && s < 1) { camera.position.x -= view.intro * 2.6; camera.position.y += view.intro * 2.1; camera.position.z += view.intro * 7; look.y += view.intro * 1.4; }
    const k = live.reduced ? 0 : 1;
    eased.current.x = damp(eased.current.x, view.px * k, 3, dt); eased.current.y = damp(eased.current.y, view.py * k, 3, dt);
    const amp = inn.current.visible ? 0.22 : 0.75;
    camera.position.x += eased.current.x * amp; camera.position.y -= eased.current.y * amp * 0.45;
    const t = performance.now() / 1000;
    camera.position.y += Math.sin(t * 9) * 0.006 * live.speed * k;
    camera.lookAt(look);
    const inside = inn.current.visible;
    lens.focus = damp(lens.focus, inside ? camera.position.distanceTo(FOCUS[Math.round(s)] ?? look) : camera.position.distanceTo(s < 0.5 || s > 3 ? NOSE : FOCUS[1]!), 5, dt);
    lens.blur = inside ? 0.75 : s < 0.5 || s > 3 ? 0.55 : 0.9; lens.warm = inside ? 1 : 0; lens.flare = inside ? 0.1 : 0.38; lens.shafts = inside ? 0 : Math.abs(s - 1) < 1 ? 1 - Math.max(0, 1 - Math.abs(s - 1) * 1.6) : 1;
    const env = inside ? lens.envIn : lens.envOut;
    if (env && scene.environment !== env) { scene.environment = env; scene.environmentIntensity = inside ? 0.6 : 0.75; scene.fog = inside ? null : fog; }
    const cam = camera as THREE.PerspectiveCamera; const fov = (inn.current.visible ? 52 : 40) + (live.speed - 1) * 4;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  });
  return null;
}

/** What shiny things reflect: the evening sky outside, tube lights and dark windows inside.
    Worked out while the other files are still coming in. */
function Reflections() {
  const gl = useThree((s) => s.gl), sky = useLoader(HDRLoader, SKY), pm = useMemo(() => new THREE.PMREMGenerator(gl), [gl]);
  useEffect(() => {
    sky.mapping = THREE.EquirectangularReflectionMapping; const made = pm.fromEquirectangular(sky); lens.envOut = made.texture; const room = coachLight(pm); lens.envIn = room.texture; // both now: later it would freeze the open page
    return () => { lens.envOut = lens.envIn = null; made.dispose(); room.dispose(); pm.dispose(); };
  }, [pm, sky]);
  return null;
}
/** Tells the effects that the interior is in the scene and can be prepared. */
function InsideHere() { useEffect(() => { lens.asked = true; return () => { lens.asked = false; }; }, []); return null; }
/** Calls back when the graphics card has really finished what it was given, not only received it. */
function settled(gl: WebGL2RenderingContext, done: () => void) {
  const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), start = performance.now(); gl.flush();
  const look = () => { if (!mark || gl.isContextLost() || performance.now() - start > 1500 || gl.getSyncParameter(mark, gl.SYNC_STATUS) === gl.SIGNALED) { gl.deleteSync(mark); done(); } else setTimeout(look, 16); }; look();
}
/** Fetches the coach's files. Unpacking pictures takes the graphics card's time, so not in the same moment as the opening. */
function download() { fetchAll({ models: [], pictures: LATER.pictures }); for (const m of LATER.models) void fetch(m, { priority: "low" }).catch(() => {}); }
/** The coach interior. It waits until the opening glide is over, or until somebody scrolls, and is then built in small slices between pictures. */
function Later({ level }: { level: number }) {
  const [go, setGo] = useState(false), asked = useRef(false), fetched = useRef(false);
  useFrame(() => {
    if (!fetched.current && lens.ready && view.intro < 0.5) { fetched.current = true; download(); }
    if (asked.current || !lens.ready || (view.shot < 0.02 && view.intro > 0.004)) return;
    asked.current = true; for (const m of LATER.models) useGLTF.preload(m); startTransition(() => setGo(true));
  });
  return go && <Suspense fallback={null}>
    <Inside next="अगला स्टेशन  DADAR" spec={() => moveSpec(view.move, performance.now())} showCoach={() => view.shot < 3.35} level={level} />
    <InsideHere />
  </Suspense>;
}

export default function LandingScene({ active, onAunty, onReady }: { active: boolean; onAunty: () => void; onReady: () => void }) {
  const out = useRef<THREE.Group>(null!), inn = useRef<THREE.Group>(null!);
  const [first, setFirst] = useState<ReturnType<typeof guess> | null>(null), [level, setLevel] = useState(1), up = useRef(onReady), card = useRef<WebGL2RenderingContext>(null);
  useEffect(() => { up.current = onReady; }, [onReady]);
  const ready = useMemo(() => () => { const go = () => up.current(); if (card.current) settled(card.current, go); else go(); }, []);
  return (
    <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={sharpness(level)} frameloop={active ? "always" : "never"} camera={{ fov: 40, near: 0.15, far: 320, position: [-5.9, 1.35, 11.2] }} gl={{ antialias: false, powerPreference: "high-performance", toneMapping: THREE.NoToneMapping }} onCreated={({ gl }) => { const g = guess(card.current = gl.getContext() as WebGL2RenderingContext); setLevel(g.level); setFirst(g); gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production"; }}>
      <Suspense fallback={null}><Reflections /></Suspense>
      {first && <Suspense fallback={null}>
        <group ref={out}><World dest="आख़री लोकल  AKHRI LOCAL" onAunty={onAunty} level={level} /></group>
        <group ref={inn} visible={false}>
          <Later level={level} />
        </group>
        <Director out={out} inn={inn} />
        <Effects level={level} out={out} inn={inn} />
        <Pace level={level} fixed={first.fixed} setLevel={setLevel} slow={30} onReady={ready} />
      </Suspense>}
    </Canvas>
  );
}
