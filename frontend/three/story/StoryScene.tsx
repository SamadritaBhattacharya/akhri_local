"use client";
// Story Mode's stage: two sets, one camera that cuts like a film between scenes and stands perfectly still while the player exercises.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, Suspense, memo, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { trainSpeed, workOf, type Saga } from "@/core/saga";
import { Effects, lens } from "../landing/Effects";
import { RIDE_FILES } from "../landing/files";
import { Room } from "../landing/Inside";
import { fetchAll } from "../landing/load";
import { Pace, coachLight, guess, sharpness } from "../landing/quality";
import { damp, live } from "../live";
import { RIG } from "../Person";
import { Company, HERO_Z, frameOf } from "./Company";
import { Hills } from "./Hills";
import { DOOR_Z as D } from "./nav";
import { Platform, TOP, roll } from "./Platform";
import { Cart, Cat, LadooBox, boxAt, useTall } from "./Props";
import { Sparkle } from "./Sparkle";
import { lookOf, playing, setOf, tale } from "./state";

type P3 = [number, number, number];
type Shot = { key: string; pos: P3; at: P3; fov?: number; push?: number };
const HEIGHT = 1.4;
void fetchAll(RIDE_FILES);

/** The film: which shot belongs to this moment. The game view is not in here. */
function shotOf(s: Saga, tall: boolean): Shot {
  const { chapter: c, beat: b, line: l } = s, who = tale.speaker, set = setOf(s), T = roll.z, box = boxAt(tall), f = frameOf(s), key = (k: string) => `${c}${b}${k}`;
  const B: P3 = f.turn ? [f.at[0] - box[2], f.at[1] + box[1], f.at[2] + box[0]] : [f.at[0] + box[0], f.at[1] + box[1], f.at[2] + box[2]];
  const close = (k = "box", dx = -0.42, dy = 0.5, dz = 0.95): Shot => ({ key: key(k), pos: f.turn ? [B[0] - dz, B[1] + dy, B[2] + dx] : [B[0] + dx, B[1] + dy, B[2] + dz], at: [B[0], B[1] + 0.07, B[2]], fov: 34 });
  if (b === "title") return c === 0 ? { key: "t0", pos: [-6.1, 2.05, 11.5], at: [-2.2, 2.75, -2], fov: 42, push: 0.55 } : c === 4 ? { key: "t4", pos: [-7.7, 2.5, D + 12], at: [-2.4, 2.9, D - 4], fov: 44, push: 0.6 } : { key: `t${c}`, pos: [3.05, 0.36, 1.35], at: [0.85, 0.5, -1.9], fov: 46, push: 0.12 }; // down by the wheels, where the brakes bite
  if (b === "over" && tall) return s.ending === "passenger" ? { key: "o", pos: [0.95, 1.65, 2.2], at: [-0.7, 0.75, 0.2], fov: 50, push: 0.12 } : { key: "o", pos: [-8, TOP + 1.8, D + 3.4], at: [-4, TOP + 0.1, D + 0.9], fov: 50, push: 0.2 }; // on a phone the people stand above the last page
  if (b === "over") return s.ending === "passenger" ? { key: "o", pos: [0.95, 1.65, 2.2], at: [0.35, 1.25, -1.5], fov: 50, push: 0.12 } : s.ending === "alone" ? { key: "o", pos: [-7.4, TOP + 1.7, D + 3.6], at: [-2.2, TOP + 1.3, D + 0.1], fov: 46, push: 0.2 } : { key: "o", pos: [-8, TOP + 1.8, D + 3.4], at: [-1.2, TOP + 1.35, D + 0.6], fov: 50, push: 0.2 }; // the people stand on the left, the last page is on the right
  if (s.ending) {
    if (s.ending === "passenger") return l === 0 ? { key: "e0", pos: [0.55, 1.45, 1.7], at: [-0.95, 1.25, 0.2], fov: 42 } : l < 3 ? close("e1") : { key: "e3", pos: [0, 1.8, 2.7], at: [0, 1.1, -4], fov: 56 };
    if (l === (s.ending === "secret" ? 4 : 3) || (s.ending === "alone" && l === 4)) return { key: "clock", pos: [-4.3, TOP + 1.7, D - 1.9], at: [-3.6, TOP + 2.85, D - 4.6], fov: 40, push: 0.22 };
    if (s.ending === "secret" && l === 0) return close("e0");
    if (who === "bunty" && s.ending !== "alone") return { key: `e${l}`, pos: [-4.4, TOP + 1.62, D - 0.55], at: [-3.5, TOP + 1.5, D + 1.45], fov: 40 }; // over Aunty's shoulder
    return l % 2 ? { key: `e${l}`, pos: [-5.5, TOP + 1.55, D + 2.5], at: [-3.4, TOP + 1.4, D + 0.8], fov: 40 } : { key: `e${l}`, pos: [-7.9, TOP + 1.9, D + 2.9], at: [-3.2, TOP + 1.25, D - 0.4], fov: 46, push: 0.3 };
  }
  if (set === "platform" && c === 0) {
    if (who === "aunty") return { key: key("aunty"), pos: [-3.15, 2.72, T - 1.1], at: [-1.12, 2.55, T - 2.4], fov: 38 };
    if (who === "conductor") return { key: key("con"), pos: [-3.5, 2.6, T - 8.7], at: [-1.05, 2.5, T - 7.05], fov: 40 };
    if (who === "voice" || (l === 1 && b !== "after")) return who === "voice" ? { key: key("phone"), pos: [B[0] + (tall ? 0.3 : 0.1), B[1] + 0.34, B[2] + (tall ? 0.8 : 0.66)], at: [B[0] + (tall ? 0.29 : 0.24), B[1] + 0.05, B[2] + 0.06], fov: 30 } : close();
    const x = f.at[0] - (tall ? 0.7 : 1.45); return b === "after" && s.pick === 1 && l === 0 ? { key: key("go"), pos: [-6.2, 2.5, 6.5], at: [-2, 2.3, -4], fov: 48, push: 0.5 } : { key: key("cat"), pos: b === "after" ? [x + 0.9, TOP + 0.62, 2.2] : [x + 0.85, TOP + 0.42, 1.75], at: b === "after" ? [x + 0.25, TOP + 0.4, 0.95] : [x + 0.08, TOP + 0.24, 0.5], fov: 36 };
  }
  if (set === "platform") {
    if (who === "bunty" || (c === 3 && b === "hook")) return { key: key(`b${l}`), pos: c === 3 && l === 0 ? [-7.6, TOP + 1.9, D + 4.6] : [-4.9, TOP + 1.62, D + 2.35], at: [-2.8, TOP + 1.45, D + 1.65], fov: 40 };
    if (who === "aunty") return { key: key("aunty"), pos: b === "after" && s.flags.door ? [-5.1, TOP + 1.6, D + 1.5] : [-3.1, TOP + 1.62, D + 0.55], at: b === "after" && s.flags.door ? [-3.4, TOP + 1.42, D + 0.45] : [-0.8, TOP + 1.5, D - 0.4], fov: 40 };
    if (who === "tc") return { key: key("tc"), pos: [-4.3, TOP + 1.6, D - 0.9], at: [-2.5, TOP + 1.5, D - 1.75], fov: 40 };
    return b === "hook" && l === 1 ? { key: key("clock"), pos: [-4.3, TOP + 1.7, D - 1.9], at: [-3.6, TOP + 2.85, D - 4.6], fov: 40 } : { key: key("door"), pos: [-6.7, TOP + 1.65, D + 2.6], at: [-1.7, TOP + 1.15, D], fov: 44 };
  }
  const side = tall ? 0.72 : 0.92, deep = tall ? -0.5 : 0.3, left: Shot = { key: key("left"), pos: [0.12, 1.6, deep + 1.45], at: [-side, 1.5, deep], fov: 38 };
  if (c === 0) return l === 0 ? { key: key("sign"), pos: [0.35, 1.72, 0.7], at: [0, 2.24, -2.3], fov: 36 } : left;
  if (c === 1) {
    if (who === "aunty") return b === "scene" && l === 1 && !tall ? { ...left, key: key("seat"), pos: [0.55, 1.5, 1.9], at: [-1.1, 1.0, 0.1], fov: 46 } : left;
    if (who === "conductor") return { key: key("crowd"), pos: [0.15, 1.8, 2.3], at: [0, 1.15, -4], fov: 50 };
    return b === "hook" ? (l === 0 ? { key: key("man"), pos: [0.35, 1.35, -1.35], at: [-1.2, 1.0, -2.5], fov: 40 } : { key: key("all"), pos: [0, 1.95, 2.8], at: [0, 1.0, -4.5], fov: 54 }) : close();
  }
  if (c === 2) {
    if (who === "tc" && b === "hook") return left; if (who === "tc") return left;
    if (b === "scene") return who === "text" && l === (s.flags.cat || s.flags.ran ? 1 : 0) ? { key: key("walk"), pos: [0.42, 1.35, -2.4], at: [-0.05, 1.35, -8], fov: 42 } : { key: key("cat"), pos: [B[0] - 0.3, B[1] + 0.55, B[2] + (tall ? 1.75 : 1.45)], at: [B[0] + 0.03, B[1] + 0.17, B[2] - 0.15], fov: 36 };
    return b === "hook" ? { key: key("dark"), pos: [0, 1.55, 0.7], at: [0, 1.1, -5], fov: 54, push: 0.4 } : who === "you" ? { key: key("you"), pos: [0.35, 1.55, 2.6], at: [0, 1.4, 0.9], fov: 40 } : close();
  }
  if (who === "conductor") return left;
  if (who === "aunty") return { key: key("aunty"), pos: [-0.15, 1.55, 0.15], at: [0.62, 1.48, -1.35], fov: 38 };
  if (who === "chai") return { key: key("chai"), pos: [-0.25, 1.55, -0.7], at: [0.5, 1.45, -2.1], fov: 40 };
  return { key: key(`in${who === "voice" ? "v" : l}`), pos: [who === "voice" ? 0.45 : 0, 1.6, who === "voice" ? -1.2 : 1], at: [who === "voice" ? -1.2 : 0, 1.05, who === "voice" ? -2.9 : -4.5], fov: who === "voice" ? 42 : 54 };
}

const v = new THREE.Vector3(), aim = new THREE.Vector3(), turnQ = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), e = new THREE.Euler();
function Director({ out, inn, frame }: { out: React.RefObject<THREE.Group>; inn: React.RefObject<THREE.Group>; frame: React.RefObject<THREE.Group> }) {
  const { camera, size, scene } = useThree(), was = useRef({ key: "", t: 0, fast: 0 });
  useFrame(({ clock }, dt) => {
    const s = tale.s; if (!s) return; const set = setOf(s), tall = size.width < size.height * 0.9, t = clock.elapsedTime, k = live.reduced ? 0 : Math.min(2.2, live.speed);
    // The train: how fast, and how hard it pulls at everything inside.
    const go = trainSpeed(s), old = was.current.fast; live.travel += live.speed * dt * 11; tale.brake = damp(tale.brake, 0, 0.75, dt); tale.pull = damp(tale.pull, Math.max(-4, Math.min(6, (old - live.speed) / Math.max(dt, 0.001) * 3)) + tale.brake * 4.5, 5, dt); was.current.fast = live.speed; void go;
    if (s.chapter === 0 && s.beat === "work" && s.pick === 1) tale.run += live.speed * 0 + dt * (0.6 + (s.g.counter.phase === "out" ? 3.4 : 1.5)); // the platform passes in steps
    out.current.visible = set === "platform"; inn.current.visible = set === "coach" && lens.inside;
    const f = frameOf(s); frame.current.position.fromArray(f.at); frame.current.rotation.y = f.turn;
    const cam = camera as THREE.PerspectiveCamera; let fov = tall ? 60 : 54;
    if (playing(s)) { // the player's own picture is on top now, so this view never moves by itself
      v.set(Math.sin(t * 2.3) * 0.005 * k, HEIGHT + Math.sin(t * 11) * 0.002 * k, 4.15).applyAxisAngle(UP, f.turn).add(aim.fromArray(f.at)); cam.position.copy(v);
      cam.quaternion.setFromAxisAngle(UP, f.turn).multiply(turnQ.setFromEuler(e.set(tall ? -0.05 : -0.085, 0, Math.sin(t * 1.9) * 0.002 * k))); was.current.key = "";
      lens.focus = 3.4; lens.blur = 0.45;
    } else {
      const shot = shotOf(s, tall); if (was.current.key !== shot.key) { was.current.key = shot.key; was.current.t = 0; } was.current.t += dt;
      aim.fromArray(shot.at); v.fromArray(shot.pos); const move = live.reduced ? 0 : (shot.push ?? 0.09) * Math.min(6, was.current.t); v.addScaledVector(aim.clone().sub(v).normalize(), move);
      const shake = live.reduced ? 0 : 0.004 + tale.brake * 0.02; cam.position.set(v.x + Math.sin(t * 1.3) * shake, v.y + Math.sin(t * 1.7 + 2) * shake + (Math.random() - 0.5) * tale.brake * 0.012, v.z); cam.lookAt(aim);
      fov = (shot.fov ?? 44) * (tall ? 1.35 : 1); lens.focus = cam.position.distanceTo(aim); lens.blur = 0.9;
    }
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    lens.warm = set === "coach" ? 1 : lookOf(s) === 4 ? 1 : 0.25; lens.shafts = set === "coach" ? 0.35 : lookOf(s) === 4 ? 0.5 : s.beat === "title" ? 0.25 : 0.06; if (set === "coach") lens.light.set(0, 2.3, -7); else lens.light.set(-1.5, 3, s.chapter === 0 ? 3 : D - 14);
    scene.environmentIntensity = damp(scene.environmentIntensity, set === "coach" ? 0.6 * mood(s) : 0.42, 7, dt);
    if (!tale.sample || !playing(s)) { if (!tale.sample) live.sampleStand = null; return; }
    const at = (x: number, y: number) => v.set(x, y, HERO_Z).applyAxisAngle(UP, f.turn).add(aim.fromArray(f.at)).project(cam), y = (h: number) => (1 - at(0, h).y) / 2, a = size.width / size.height, px = (x: number, h: number) => ((at(x, h).x + 1) / 2) * a;
    const foot = y(0.04), hip = y(-RIG.hipY), sho = y(-RIG.shoY - 0.02), hw = px(RIG.hipW / 2, 0.8) - px(-RIG.hipW / 2, 0.8);
    live.sampleStand = { cx: px(0, 0.8), footY: foot, kneeY: (foot + hip) / 2, hipY: hip, shoY: sho, noseY: y(1.575), hipW: hw, shoW: px(RIG.shoW / 2, 1.3) - px(-RIG.shoW / 2, 1.3), leg: foot - hip, torso: hip - sho, arm: (hip - sho) * 1.08, stance: hw / 2 };
  });
  return null;
}

/** How bright the coach is. In the tunnel it is the player's work that brings the light back. */
function mood(s: Saga): number {
  if (s.ending) return 0.75;
  if (s.chapter === 2 && s.beat === "hook" && s.line > 0) return s.ms > 0 && s.lineMs < 900 ? (Math.random() > 0.5 ? 0.7 : 0.1) : 0.05;
  if (s.chapter !== 3) return s.chapter === 0 && s.lineMs < 300 ? 0.6 : 1;
  if (s.beat === "after" || s.beat === "hook") return s.flags.woke ? 1.1 : 0.5;
  return s.beat === "work" ? 0.17 + workOf(s) * (s.pick === 0 ? 0.87 : 0.3) : 0.17;
}
function CoachLight({ of }: { of: React.RefObject<THREE.Group> }) {
  const list = useRef<{ set: (k: number) => void }[]>([]), now = useRef(1), seen = useRef(-1), first = useRef(true);
  useFrame((_, dt) => {
    const s = tale.s; if (!s || !of.current.visible) return;
    if (seen.current !== of.current.children.length || !list.current.length) { // once everything has loaded: every lamp and every glowing tube
      seen.current = of.current.children.length; list.current = [];
      of.current.traverse((o) => { const l = o as THREE.Light; if (l.isLight) { const b = l.intensity * (l.position.x === -1.6 ? 0.3 : 1); /* the blue lamp by the left window burns a hole in the close-ups */ list.current.push({ set: (k) => { l.intensity = b * (k < 0.2 ? k * 0.9 : k); } }); } const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial && m.emissiveIntensity > 3) { const b = m.emissiveIntensity; list.current.push({ set: (k) => { m.emissiveIntensity = b * Math.max(0.01, k); } }); } });
    }
    const want = mood(s); if (Math.abs(want - now.current) < 0.002 && !first.current) return; first.current = false; now.current = damp(now.current, want, want < now.current ? 22 : 3, dt); for (const x of list.current) x.set(now.current);
  });
  return null;
}

/** The same prepared-in-advance trick as the landing page: the platform first, the coach while the first scene plays. */
function InsideHere() { useEffect(() => { lens.asked = true; return () => { lens.asked = false; }; }, []); return null; }
function Reflect() {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene);
  useEffect(() => { const pm = new THREE.PMREMGenerator(gl), made = coachLight(pm); lens.envIn = lens.envOut = made.texture; scene.environment = made.texture; scene.environmentIntensity = 0.45; return () => { lens.envIn = lens.envOut = null; scene.environment = null; made.dispose(); pm.dispose(); }; }, [gl, scene]);
  return null;
}
const nothing = () => {};
/** The story starts once both sets are ready, so no cut ever waits for the graphics card. */
function Curtain({ open }: { open: () => void }) {
  const at = useRef(0), done = useRef(false);
  useFrame((_, dt) => { if (done.current || !lens.ready) return; at.current += Math.min(dt, 0.2); if (lens.inside || at.current > 9) { done.current = true; open(); } });
  return null;
}
/** A small graphics card draws 30 pictures a second, because the body tracker needs it too. */
function Beat({ level }: { level: number }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => { let raf = 0, last = 0; const gap = level > 1 ? 0 : 30, tick = (now: number) => { raf = requestAnimationFrame(tick); if (now - last >= gap) { last = now; invalidate(); } }; raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf); }, [invalidate, level]);
  return null;
}
class Safe extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err: unknown) { console.warn("3D is off", err); this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

function Things() {
  const tall = useTall(), box = boxAt(tall);
  const cat = () => {
    const s = tale.s; if (!s || s.beat === "title") return null; const c = s.chapter, set = setOf(s), angry = !!s.flags.ran, x = tall ? -0.7 : -1.45;
    if (c === 0 && set === "platform") { const free = s.beat === "after"; return { at: (free ? [x + 0.35, 0, 1] : [x + 0.12, 0, 0.62]) as P3, face: free ? 0.35 : 0.55, angry: free && s.pick === 1, trapped: !free }; }
    if (!s.flags.cat && !s.flags.ran) return null;
    if (set === "coach") { const guard = tall || (c === 2 && !angry); return { at: (guard ? [box[0] + 0.05, box[1], box[2] - 0.36] : [box[0] + 0.05, 0, box[2] + 0.42]) as P3, face: angry ? -0.5 : 0.1, angry, trapped: false }; } // on guard it looks over the lid; on a phone always, so it never sits on the player's feet
    return { at: [-1.2, 0, 1.5] as P3, face: 0.2, angry: false, trapped: false };
  };
  return <><LadooBox hidden={() => tale.s!.beat === "title"} /><Cat place={cat} /></>;
}

/** Memoised: the HUD updates ten times a second and must not re-render the film. */
export default memo(function StoryScene({ chapter, look, onReady }: { chapter: number; look: number; onReady: () => void }) {
  const out = useRef<THREE.Group>(null!), inn = useRef<THREE.Group>(null!), frame = useRef<THREE.Group>(null!), cart = useRef<THREE.Group>(null!);
  const [first] = useState(guess), [level, setLevel] = useState(first.level), [ready, setReady] = useState(false), up = useCallback(() => { setReady(true); onReady(); }, [onReady, setReady]), x = typeof innerWidth !== "undefined" && innerWidth < innerHeight * 0.9 ? -0.7 : -1.45;
  return (
    <div aria-hidden className="absolute inset-0 bg-[#04080c]">
      <Safe onFail={onReady}>
        <Canvas className={`transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`} shadows={{ type: THREE.PCFShadowMap }} dpr={sharpness(level)} frameloop="demand" camera={{ fov: 44, near: 0.1, far: 260, position: [-6.1, 2.05, 11.5] }} gl={{ antialias: false, powerPreference: "high-performance", toneMapping: THREE.NoToneMapping }} onCreated={({ gl }) => { gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production"; }}>
          <color attach="background" args={["#04080c"]} />
          <Reflect />
          <Suspense fallback={null}>
            <group ref={out}><Platform chapter={chapter === 0 ? 0 : 4} level={level} /><group ref={cart} position={[-3.4, TOP, 0]}><Cart at={[x, 0, 0.35]} /></group><Hills look={look} level={level} /></group>
            <group ref={inn} visible={false}><Room next={`00:58   ${["DADAR", "DADAR", "BANDRA", "ANDHERI", "BORIVALI"][chapter]}`} level={level} outside={<group position={[0, -1.05, 0]}><Hills look={look} level={level} /></group>} /><InsideHere /></group>
            <Company level={level} />
            <group ref={frame}><Things /></group>
            <Sparkle level={level} />
            <Director out={out} inn={inn} frame={frame} /><CoachLight of={inn} />
            <Effects level={level} out={out} inn={inn} />
            <Pace level={level} fixed={first.fixed} setLevel={setLevel} onReady={nothing} slow={level > 1 ? 32 : 21} /><Curtain open={up} />
          </Suspense>
          <Beat level={level} />
        </Canvas>
      </Safe>
    </div>
  );
});
