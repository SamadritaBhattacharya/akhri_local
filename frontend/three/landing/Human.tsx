"use client";
// Realistic people for the landing page and the ride: Microsoft Rocketbox characters (MIT licence), recoloured and dressed for a Mumbai local.
// They play recorded body movements, or copy the same Spec the rep counter uses.
import { useGLTF } from "@react-three/drei";
import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { buildShape, type Spec } from "@/core/body";
import type { Who } from "@/core/lines";
import { damp, live } from "../live";
import { RIG } from "../Person";
import { Picture } from "./load";

const DIR = "/landing/people/";
export type Cast = "aunty" | "hero" | "tc" | "man1" | "man2" | "man3" | "woman1" | "woman2";
export type Clip = "walkm" | "walkf" | "aidle" | "scold" | "idle" | "look" | "ask" | "msit" | "fsit" | "phone";
const STARS: Cast[] = ["aunty", "hero", "tc"], NO_HAIR: Cast[] = ["hero", "man2"];

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const [d0, d1, t0, t1, tmp] = [V(), V(), V(), V(), V()], [q0, q1] = [Q(), Q()];
type Bones = Record<string, THREE.Bone>;
const BRIGHT = new THREE.Color(1.5, 1.46, 1.42); // the scans are dark for an evening scene

/** Turn one bone so that it points along `dir` (in the character's own space), then keep its children in place. */
function aim(bone: THREE.Bone, child: THREE.Bone, dir: THREE.Vector3, root: THREE.Object3D) {
  bone.updateWorldMatrix(true, false); child.updateWorldMatrix(false, false);
  d0.setFromMatrixPosition(child.matrixWorld).sub(tmp.setFromMatrixPosition(bone.matrixWorld)).normalize();
  d1.copy(dir).transformDirection(root.matrixWorld);
  q0.setFromUnitVectors(d0, d1).multiply(bone.getWorldQuaternion(q1));
  bone.parent!.getWorldQuaternion(q1).invert();
  bone.quaternion.copy(q1.multiply(q0)); bone.updateMatrixWorld(true);
}
/** Two-bone knee: which way the thigh and the shin point when hip and ankle are fixed. */
function knee(hip: THREE.Vector3, ank: THREE.Vector3, pole: THREE.Vector3, l = 0.4) {
  d0.subVectors(ank, hip); const D = Math.min(2 * l - 0.004, d0.length()); d0.normalize();
  t1.copy(pole).addScaledVector(d0, -pole.dot(d0)).normalize();
  t0.copy(hip).addScaledVector(d0, D / 2).addScaledVector(t1, Math.sqrt(Math.max(0, l * l - (D * D) / 4)));
  return t0;
}

/** Story Mode only: `act` picks the movement while the scene runs, `strike` takes over with a pose, and `walker` loads the two walks. */
export function Human({ cast, clip = "idle", talk, who, act, strike, walker = false, spec, mood = 0, lean = 0, akimbo = false, fps = 60, shadow = true, seed = 0, onClick, ...group }: {
  cast: Cast; clip?: Clip; talk?: Clip; who?: Who; act?: () => Clip; strike?: () => Spec | null; walker?: boolean; spec?: () => Spec; mood?: number | (() => number); lean?: number; akimbo?: boolean; fps?: number; shadow?: boolean; seed?: number;
  position?: [number, number, number]; rotation?: [number, number, number]; scale?: number; onClick?: () => void;
}) {
  const star = STARS.includes(cast), hairy = !NO_HAIR.includes(cast);
  const { scene } = useGLTF(`${DIR}${cast}.glb`), moves = useGLTF(`${DIR}moves.glb`), more = useGLTF(`${DIR}${walker ? "walk" : "moves"}.glb`);
  const maps = useLoader(Picture, ["head", "body", ...(hairy ? ["hair"] : []), ...(star ? ["head_n", "body_n"] : [])].map((n) => `${DIR}${cast}_${n}.webp`));
  const me = useMemo(() => {
    const body = clone(scene), bones: Bones = {}, rest = new Map<THREE.Bone, THREE.Quaternion>(); let face: THREE.SkinnedMesh | null = null;
    const map = Object.fromEntries(["head", "body", ...(hairy ? ["hair"] : []), ...(star ? ["head_n", "body_n"] : [])].map((n, i) => [n, maps[i]]));
    for (const [n, t] of Object.entries(map)) { t.flipY = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = star ? 8 : 2; t.colorSpace = n.endsWith("_n") ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.needsUpdate = true; }
    body.traverse((o) => {
      const b = o as THREE.Bone; if (b.name.startsWith("Bip01")) { bones[b.name.replace("Bip01_", "")] = b; rest.set(b, b.quaternion.clone()); }
      const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh) return;
      const part = m.name.replace(/_\d+$/, ""); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = star;
      if (part === "head" && m.morphTargetDictionary) face = m;
      if (part === "cloth") m.material = silk();
      else if (part === "hair") m.material = new THREE.MeshStandardMaterial({ map: map.hair, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.55 });
      else m.material = new THREE.MeshStandardMaterial({ color: BRIGHT, map: map[part], normalMap: map[`${part}_n`] ?? null, roughness: part === "head" ? 0.56 : 0.78, normalScale: new THREE.Vector2(0.9, -0.9), envMapIntensity: 0.9 });
    });
    const mixer = new THREE.AnimationMixer(body), act = Object.fromEntries([...moves.animations, ...(walker ? more.animations : [])].map((a) => [a.name, mixer.clipAction(a)])) as Record<Clip, THREE.AnimationAction>;
    return { body, bones, rest, face: face as THREE.SkinnedMesh | null, mixer, act };
  }, [scene, moves, more, walker, maps, hairy, star, shadow]);

  useEffect(() => { if (spec) return; const a = me.act[clip]; a.reset().play(); a.time = (seed * 1.37) % a.getClip().duration; return () => { me.mixer.stopAllAction(); }; }, [me, clip, spec, seed]);

  const speaking = useRef(false), wait = useRef(0), hips = useRef(1), doing = useRef<Clip>(clip), struck = useRef(false);
  useFrame(({ clock }, dt) => {
    let seen = true; me.body.traverseAncestors((o) => { seen &&= o.visible; }); if (!seen) return;
    const t = clock.elapsedTime + seed * 1.7, talking = who !== undefined && live.speaking === who, b = me.bones;
    const want = act?.(); // from one movement into the next
    if (want && want !== doing.current) { me.act[doing.current].fadeOut(0.3); me.act[want].reset().setEffectiveWeight(1).fadeIn(0.3).play(); doing.current = want; }
    if (talk && !act && !spec && talking !== speaking.current) { me.act[talking ? clip : talk].fadeOut(0.35); me.act[talking ? talk : clip].reset().fadeIn(0.35).play(); }
    speaking.current = talking;
    wait.current += Math.min(dt, 0.1);
    if (wait.current >= 1 / fps - 0.004) { // people at the back move at a lower rate, which nobody can see
      const now = strike?.() ?? null;
      if (struck.current && !now) { me.mixer.stopAllAction(); me.act[doing.current].reset().play(); } struck.current = !!now;
      if (spec) pose(me.body, b, me.rest, spec(), t); else if (now) pose(me.body, b, me.rest, now, t); else me.mixer.update(live.reduced ? wait.current * 0.3 : wait.current);
      if (akimbo) { hips.current = damp(hips.current, talking ? 0 : 1, 5, wait.current); if (hips.current > 0.01) handsOnHips(me.body, b, hips.current); }
      wait.current = 0;
    }
    const f = me.face, k = f?.morphTargetInfluences, id = f?.morphTargetDictionary;
    if (k && id) {
      const set = (n: string, v: number, s = 0.35) => { const i = id[n]; if (i !== undefined) k[i] += (v - k[i]) * s; };
      const blink = (t + seed) % 3.9 < 0.13 ? 1 : 0; set("blinkL", blink, 0.6); set("blinkR", blink, 0.6);
      const syl = talking ? Math.abs(Math.sin(t * 11.3) * Math.sin(t * 4.1 + 1)) : 0;
      set("jaw", syl * 0.42); set("aa", talking ? Math.max(0, Math.sin(t * 8.7)) * 0.5 : 0); set("oh", talking ? Math.max(0, Math.sin(t * 6.1 + 2)) * 0.55 : 0); set("ee", talking ? Math.max(0, Math.sin(t * 7.3 + 4)) * 0.4 : 0);
      const feel = typeof mood === "function" ? mood() : mood; set("frown", feel < 0 ? -feel : 0, 0.05); set("smileL", feel > 0 ? feel : 0, 0.05); set("smileR", feel > 0 ? feel * 0.8 : 0, 0.05);
    }
  });
  return <group {...group} onClick={onClick} onPointerOver={onClick && (() => { document.body.style.cursor = "pointer"; })} onPointerOut={onClick && (() => { document.body.style.cursor = ""; })}><primitive object={me.body} scale={0.01} rotation={[0, 0, lean]} /></group>;
}

const UP = new THREE.Vector3(0, 1, 0), hip = V(), ank = V(), kne = V(), sho = V(), elb = V(), wri = V(), pole = V(), dir = V(), foot = Q(), inv = Q();
/** Put a real skeleton into the same pose the game asks the player for. */
function pose(root: THREE.Object3D, b: Bones, rest: Map<THREE.Bone, THREE.Quaternion>, s: Spec, t: number) {
  for (const [bone, q] of rest) bone.quaternion.copy(q);
  const shape = buildShape(s, RIG), down = Math.max(0, s.drop ?? 0), breathe = Math.sin(t * 2.1) * 0.004;
  const hx = (shape.lHip.x + shape.rHip.x) / 2, hy = -(shape.lHip.y + shape.rHip.y) / 2;
  b.Bip01.position.set(hx * 100, (hy + 0.065 + breathe) * 100, -down * 62); // hips go back in a squat
  root.updateMatrixWorld(true);
  const fold = down * 1.5; // and the chest comes forward to balance
  for (const [n, k] of [["Spine", 0.45], ["Spine1", 0.35], ["Spine2", 0.2]] as const) { dir.set((((shape.lSho.x + shape.rSho.x) / 2 - hx) / 0.5) * 1, 1, Math.tan(Math.min(0.9, fold * (k + (n === "Spine" ? 0.35 : 0.62)))) + (n === "Spine2" ? breathe * 3 : 0)).normalize(); aim(b[n], b[n === "Spine" ? "Spine1" : n === "Spine1" ? "Spine2" : "Neck"], dir, root); }
  dir.set(0, 1, 0.12).normalize(); aim(b.Neck, b.Head, dir, root);
  for (const [S, k, side] of [["R", "l", -1], ["L", "r", 1]] as const) {
    const lift = (side < 0 ? s.liftL : s.liftR) ?? 0;
    hip.set(hx + side * 0.09, hy + 0.065 + breathe, -down * 0.62); ank.set(-0 + shape[`${k}Ank`].x, -shape[`${k}Ank`].y + 0.1, 0.02 + 0.3 * lift - 0.02);
    b[`${S}_Foot`].getWorldQuaternion(foot);
    pole.set(side * (0.12 + (s.feet?.[0] ?? 0) * 1.3), 0, 1); kne.copy(knee(hip, ank, pole));
    aim(b[`${S}_Thigh`], b[`${S}_Calf`], dir.subVectors(kne, hip).normalize(), root); aim(b[`${S}_Calf`], b[`${S}_Foot`], dir.subVectors(ank, kne).normalize(), root);
    b[`${S}_Foot`].quaternion.copy(b[`${S}_Calf`].getWorldQuaternion(inv).invert().multiply(foot)); // soles stay flat
    const P = (j: "Sho" | "Elb" | "Wri") => shape[`${k}${j}`], folded = P("Wri").y > P("Sho").y + 0.02 && Math.abs(P("Wri").x - shape.nose.x) < 0.2;
    sho.set(P("Sho").x, -P("Sho").y, 0); elb.set(P("Elb").x, -P("Elb").y, folded ? 0.17 : 0.03); wri.set(P("Wri").x + (folded ? side * 0.05 : 0), -P("Wri").y, folded ? 0.34 : 0.07);
    aim(b[`${S}_UpperArm`], b[`${S}_Forearm`], dir.subVectors(elb, sho).normalize(), root); aim(b[`${S}_Forearm`], b[`${S}_Hand`], dir.subVectors(wri, elb).normalize(), root);
  }
  b.Head.rotateOnAxis(UP, Math.sin(t * 0.7) * 0.05);
}

const kept = [Q(), Q()];
/** Aunty's normal state. Blends over whatever the recorded movement is doing with her arms. */
function handsOnHips(root: THREE.Object3D, b: Bones, k: number) {
  root.updateMatrixWorld(true);
  for (const [S, x] of [["R", -1], ["L", 1]] as const) {
    const up = b[`${S}_UpperArm`], low = b[`${S}_Forearm`], hand = b[`${S}_Hand`]; kept[0].copy(up.quaternion); kept[1].copy(low.quaternion);
    aim(up, low, dir.set(x * 0.66, -0.68, -0.3).normalize(), root); aim(low, hand, dir.set(-x * 0.6, -0.6, 0.52).normalize(), root);
    up.quaternion.slerpQuaternions(kept[0], up.quaternion.clone(), k); low.quaternion.slerpQuaternions(kept[1], low.quaternion.clone(), k); up.updateMatrixWorld(true);
  }
}

/** Aunty's dupatta: silk with a woven gold border. */
function silk() {
  const m = new THREE.MeshPhysicalMaterial({ color: "#e09a12", side: THREE.DoubleSide, roughness: 0.46, sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color("#ffd27a"), envMapIntensity: 0.9 });
  m.defines = { ...m.defines, USE_UV: "" };
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      float edge = min(vUv.x, 1. - vUv.x), end = min(vUv.y, 1. - vUv.y); float zari = max(step(edge, .11) * step(.02, edge), step(end, .05) * step(.008, end));
      vec2 g = vec2(vUv.x * 9., vUv.y * 46.); vec2 c = fract(g + vec2(0., .5 * step(1., mod(g.x, 2.)))) - .5; float buti = 1. - smoothstep(.09, .14, length(c * vec2(1., 1.)) + .03 * cos(atan(c.y, c.x) * 5.));
      float teeth = step(.5, fract(vUv.y * 120.)) * step(edge, .13) * step(.11, edge);
      diffuseColor.rgb = mix(diffuseColor.rgb * (.92 + .08 * sin(vUv.x * 900.)), vec3(.42, .02, .1), max(zari, teeth)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55, .05, .12), buti * (1. - zari));`);
  };
  return m;
}
