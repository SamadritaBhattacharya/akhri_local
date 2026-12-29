"use client";
// The ride: the same realistic coach as the landing page, with Aunty on the left and one visitor on the right.
// The camera never zooms or follows, so the player keeps one size on the screen.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, Suspense, memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import type { Spec } from "@/core/body";
import { Effects, lens } from "./landing/Effects";
import { RIDE_FILES } from "./landing/files";
import { Human } from "./landing/Human";
import { Room } from "./landing/Inside";
import { fetchAll } from "./landing/load";
import { Pace, coachLight, guess, sharpness } from "./landing/quality";
import { damp, live } from "./live";
import { RIG } from "./Person";
import { Treats, type Treat } from "./Treats";

/** Who stands in the space to the right of the player. */
export type Guest = "coach" | "tc" | "conductor" | "chai" | "none";
const HERO_Z = 0.9, HEIGHT = 1.4, PAIR_X = 0.75; // PAIR_X: how far the two players of the tour stand from the middle. Same number as `mine` in Tour.tsx
const SERVE: Spec = { armL: [52, 84], armR: [18, 8] }; // holding the kettle out
const v = new THREE.Vector3();
const slim = (s: { width: number; height: number }) => s.width < s.height * 0.9;
/** The lobby puts the form over part of the train, so the picture slides until the coach stands in the free part. Same numbers as .lobby-panel in globals.css. */
const aside = (s: { width: number; height: number }) => (slim(s) ? { x: 0, y: 0.311, zoom: 0.74 } : { x: -(Math.min(Math.max(420, s.width * 0.37), s.width * 0.46, 700) + Math.min(Math.max(20, s.width * 0.032), 64)) / 2 / s.width, y: 0.05, zoom: 1.25 });
const CENTRE = { x: 0, y: 0, zoom: 1 };

void fetchAll(RIDE_FILES); // all at once, instead of one after the other as the scene finds them

function Rig({ sample, lobby, duo }: { sample: boolean; lobby: boolean; duo: boolean }) {
  const { camera, size } = useThree(), fov = useRef(54), scene = useThree((s) => s.scene), view = useRef<typeof CENTRE | null>(null), look = useRef(0);
  useFrame(({ clock }, dt) => {
    live.travel += live.speed * dt * 11;
    const t = clock.elapsedTime, k = live.reduced ? 0 : Math.min(2.4, live.speed), tall = slim(size);
    look.current = damp(look.current, lobby && !live.reduced ? live.look : 0, 3, dt);
    camera.position.set(look.current * 0.07 + Math.sin(t * 2.3) * 0.006 * k, HEIGHT + Math.sin(t * 11) * 0.0025 * k, 4.15);
    camera.rotation.set(tall ? -0.05 : -0.085, look.current * 0.012, Math.sin(t * 1.9) * 0.003 * k);
    fov.current = damp(fov.current, (tall ? 60 : 54) + (sample ? 0 : Math.max(0, k - 1) * 4), 2, dt); // speed is felt in the train; the sample player keeps one size too
    const c = camera as THREE.PerspectiveCamera; if (Math.abs(c.fov - fov.current) > 0.005) { c.fov = fov.current; c.updateProjectionMatrix(); }
    const to = lobby ? aside(size) : CENTRE, at = (view.current ??= { ...to }), ease = live.reduced ? 99 : 4.5; // from the lobby into the ride in one move
    for (const n of ["x", "y", "zoom"] as const) at[n] = Math.abs(at[n] - to[n]) < 0.0004 ? to[n] : damp(at[n], to[n], ease, dt);
    if (at.x || at.y || at.zoom !== 1) { c.zoom = at.zoom; c.setViewOffset(size.width, size.height, at.x * size.width, at.y * size.height, size.width, size.height); } else if (c.view) { c.zoom = 1; c.clearViewOffset(); }
    c.updateMatrixWorld();
    lens.focus = 3.5; lens.blur = 0.5; lens.warm = 1; lens.shafts = 0.35; lens.light.set(0, 2.3, -7);
    scene.environmentIntensity = damp(scene.environmentIntensity, live.broke ? 0.3 + Math.sin(t * 5) * 0.12 : 0.6, 6, dt); // no money: the lights falter
    if (!sample) { live.sampleStand = null; return; }
    // Measure the 3D sample player on screen, in the same units as the camera picture (1 = screen height).
    const x0 = duo && !tall ? -PAIR_X : 0, y = (h: number) => (1 - v.set(x0, h, HERO_Z).project(c).y) / 2, a = size.width / size.height;
    const px = (x: number, h: number) => ((v.set(x0 + x, h, HERO_Z).project(c).x + 1) / 2) * a;
    const foot = y(0.04), hip = y(-RIG.hipY), sho = y(-RIG.shoY - 0.02);
    live.sampleStand = { cx: px(0, 0.8), footY: foot, kneeY: (foot + hip) / 2, hipY: hip, shoY: sho, noseY: y(1.575), hipW: px(RIG.hipW / 2, 0.8) - px(-RIG.hipW / 2, 0.8), shoW: px(RIG.shoW / 2, 1.3) - px(-RIG.shoW / 2, 1.3), leg: foot - hip, torso: hip - sho, arm: (hip - sho) * 1.08, stance: (px(RIG.hipW / 2, 0.8) - px(-RIG.hipW / 2, 0.8)) / 2 };
  });
  return null;
}

const metal = <meshStandardMaterial color="#c3c9cb" metalness={0.95} roughness={0.25} />;
function Kettle() {
  return <group rotation={[0, 0, 0.28]}>
    <mesh castShadow><sphereGeometry args={[0.1, 28, 20]} />{metal}</mesh>
    <mesh position={[-0.115, 0.035, 0]} rotation={[0, 0, 0.9]}><cylinderGeometry args={[0.012, 0.024, 0.12, 14]} />{metal}</mesh>
    <mesh position={[0, 0.1, 0]}><cylinderGeometry args={[0.05, 0.055, 0.02, 24]} />{metal}</mesh>
    <mesh position={[0, 0.12, 0]}><torusGeometry args={[0.075, 0.009, 8, 28, Math.PI]} /><meshStandardMaterial color="#3a2418" roughness={0.6} /></mesh>
  </group>;
}

function Cast({ guest, sample, lobby, level }: { guest: Guest; sample: boolean; lobby: boolean; level: number }) {
  const tall = useThree((s) => slim(s.size)), x = tall ? 0.72 : 0.9, z = tall ? -0.5 : 0.35;
  const right = useRef<THREE.Group>(null!), coach = useRef<THREE.Group>(null!), step = useRef(lobby ? 0 : 1), shown = useRef<Guest>(guest);
  useFrame((_, dt) => {
    step.current = damp(step.current, lobby ? 0 : 1, 3.2, dt); // the coach steps aside when the player boards
    coach.current.position.set((x + 0.06) * step.current, 0, HERO_Z + (z - 0.45 - HERO_Z) * step.current);
    // the old guest steps out before the new one steps in
    const swap = shown.current !== guest;
    right.current.position.x = damp(right.current.position.x, swap ? 3 : 0, 6, dt);
    if (swap && right.current.position.x > 2.2) shown.current = guest;
    right.current.children.forEach((c) => { c.visible = c.name === shown.current && !(sample && c.name === "coach"); });
  });
  return (
    <>
      <Human cast="aunty" who="aunty" clip="aidle" talk="scold" akimbo mood={() => live.mood} position={[-x, 0, z]} rotation={[0, 0.38, 0]} />
      <group ref={right}>
        <group name="coach" ref={coach}><Human cast="hero" spec={() => live.coach} mood={0.5} rotation={[0, -0.12, 0]} /></group>
        <group name="tc"><Human cast="tc" who="tc" clip="idle" talk="ask" mood={-0.5} position={[x, 0, z]} rotation={[0, -0.4, 0]} /></group>
        <group name="conductor"><Human cast="man1" who="conductor" clip="look" talk="ask" mood={() => (live.broke ? -0.8 : 0.5)} position={[x, 0, z]} rotation={[0, -0.4, 0]} /></group>
        <group name="chai"><Human cast="man3" spec={() => SERVE} mood={0.8} position={[x, 0, z]} rotation={[0, -0.4, 0]} /><group position={[x - 0.4, 1.0, z + 0.26]}><Kettle /></group></group>
      </group>
      {sample && <Human cast="hero" spec={() => live.coach} mood={0.45} position={[0, 0, HERO_Z]} />}
      <Human cast="man2" clip="msit" fps={15} position={[-1.3, 0, -2.75]} rotation={[0, Math.PI / 2, 0]} seed={2} shadow={level > 0} />
      <Human cast="woman1" clip="fsit" fps={15} position={[1.3, 0, -1.3]} rotation={[0, -Math.PI / 2, 0]} seed={3} shadow={level > 0} />
      {level > 0 && <Human cast="woman2" clip="aidle" fps={12} position={[-0.5, 0, -5.6]} rotation={[0, 0.5, 0]} seed={7} shadow={false} />}
    </>
  );
}

/** Two friends in front, Aunty between them, turned to the one she is teasing. */
function Referee({ level, sample }: { level: number; sample: boolean }) {
  const tall = useThree((s) => slim(s.size)), at = useRef<THREE.Group>(null!);
  useFrame((_, dt) => { at.current.rotation.y = damp(at.current.rotation.y, tall ? -0.3 : live.turn * 0.75, 4, dt); });
  return (
    <>
      <group ref={at} position={tall ? [0.42, 0, -1] : [0, 0, -0.25]}><Human cast="aunty" who="aunty" clip="aidle" talk="scold" akimbo mood={() => live.mood} /></group>
      {sample && <Human cast="hero" spec={() => live.coach} mood={0.45} position={[tall ? 0 : -PAIR_X, 0, HERO_Z]} />}
      {sample && !tall && <Human cast="woman2" spec={() => live.friend} mood={0.45} position={[PAIR_X, 0, HERO_Z]} />}
      <Human cast="man2" clip="msit" fps={15} position={[-1.3, 0, -2.75]} rotation={[0, Math.PI / 2, 0]} seed={2} shadow={level > 0} />
      <Human cast="woman1" clip="fsit" fps={15} position={[1.3, 0, -2.1]} rotation={[0, -Math.PI / 2, 0]} seed={3} shadow={level > 0} />
    </>
  );
}

/** Dust floating through the tube light. */
function Dust() {
  const n = 90, geo = useMemo(() => { const p = new Float32Array(n * 3); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) p.set([(r() - 0.5) * 3, r() * 2.4, 2.6 - r() * 7], i * 3); return new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(p, 3)); }, []);
  const mat = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
    vertexShader: "uniform float t; varying float a; void main(){ vec3 p = position; p.y = mod(p.y + t * .035, 2.4); p.x += sin(t * .4 + position.z * 3.) * .09; p.z += cos(t * .3 + position.x * 5.) * .08; vec4 m = modelViewMatrix * vec4(p, 1.); a = smoothstep(.6, 1.6, -m.z) * (.4 + .6 * sin(t + position.x * 20.)); gl_PointSize = 9. / -m.z; gl_Position = projectionMatrix * m; }",
    fragmentShader: "varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .86, .6) * .55, smoothstep(.5, .1, d) * max(a, 0.) * .5); }" }), []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame(({ clock }) => { mat.uniforms.t.value = live.reduced ? 0 : clock.elapsedTime; });
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

function Light() {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene);
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl), made = coachLight(pm); lens.envIn = made.texture; scene.environment = made.texture; scene.environmentIntensity = 0.6;
    return () => { lens.envIn = null; scene.environment = null; made.dispose(); pm.dispose(); };
  }, [gl, scene]);
  return null;
}

/** The body tracker needs the graphics card too, so a small one draws the train 30 times a second. The player on top stays at full speed. */
function Beat({ level }: { level: number }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let raf = 0, last = 0; const gap = level > 1 ? 0 : 30;
    const tick = (now: number) => { raf = requestAnimationFrame(tick); if (now - last >= gap) { last = now; invalidate(); } };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [invalidate, level]);
  return null;
}

/** Without 3D the still picture stays, and every rep still counts. */
class Safe extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.warn("3D is off", e); }
  render() { return this.state.failed ? null : this.props.children; }
}

/** Memoised: the HUD updates ten times a second and must not re-render the train. */
export default memo(function RideScene({ next, guest, sample, treat, lobby = false, duo = false }: { duo?: boolean; next: string; guest: Guest; sample: boolean; treat: Treat; lobby?: boolean }) {
  const coach = useRef<THREE.Group>(null!), none = useRef<THREE.Group>(null!);
  const [first] = useState(guess), [level, setLevel] = useState(first.level), [ready, setReady] = useState(false);
  return (
    <div aria-hidden className={`ride-still absolute inset-0 ${lobby ? "aside" : ""}`}>
      <Safe>
        <Canvas className={`transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`} shadows={{ type: THREE.PCFShadowMap }} dpr={sharpness(level)} frameloop="demand" camera={{ fov: 54, near: 0.1, far: 60, position: [0, HEIGHT, 4.15] }} gl={{ antialias: false, powerPreference: "high-performance", toneMapping: THREE.NoToneMapping }} onCreated={({ gl }) => { gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production"; }}>
          <color attach="background" args={["#0c1c21"]} />
          <Light />
          <Suspense fallback={null}>
            <group ref={coach}>
              <Room next={next} level={level}>{duo ? <Referee level={level} sample={sample} /> : <Cast lobby={lobby} guest={lobby ? "coach" : sample && guest === "coach" ? "tc" : guest} sample={sample && !lobby} level={level} />}</Room>
              <Treats treat={treat} />
              {level > 0 && <Dust />}
            </group>
            <group ref={none} />
            <Effects level={level} out={coach} inn={none} />
            <Pace level={level} fixed={first.fixed} setLevel={setLevel} onReady={() => setReady(true)} slow={level > 1 ? 32 : 22} waits={false} />
          </Suspense>
          <Rig sample={sample && !lobby} lobby={lobby} duo={duo} />
          <Beat level={level} />
        </Canvas>
      </Safe>
    </div>
  );
});
