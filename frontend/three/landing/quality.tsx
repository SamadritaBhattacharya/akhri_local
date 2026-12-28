"use client";
// How much this device can draw, and what the coach's shiny parts reflect. Shared by the landing page and the ride.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { lens } from "./Effects";

/** Tube lights and dark windows, as seen by steel, glass and wet floor. */
export function coachLight(pm: THREE.PMREMGenerator) {
  const room = new THREE.Scene(), box = new THREE.BoxGeometry(), mats: THREE.Material[] = [];
  const put = (c: THREE.ColorRepresentation, k: number, p: [number, number, number], s: [number, number, number], side: THREE.Side = THREE.FrontSide) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side })); mats.push(m.material); m.position.set(...p); m.scale.set(...s); room.add(m); };
  put("#8d8370", 0.55, [0, 0, 0], [6, 4, 20], THREE.BackSide); put("#101417", 1, [0, -1.95, 0], [6, 0.1, 20]);
  for (const x of [-1.6, 1.6]) put("#fff0d6", 9, [x, 1.9, 0], [0.25, 0.1, 18]); for (const x of [-2.95, 2.95]) for (const z of [-7, -3.5, 0, 3.5, 7]) put("#31475c", 1, [x, 0.3, z], [0.1, 1.1, 2.4]);
  const made = pm.fromScene(room, 0.015); box.dispose(); mats.forEach((m) => m.dispose());
  return made;
}

/** A first guess at what this device can draw smoothly. `?q=0` to `?q=3` fixes the level, for testing.
    Give it the canvas's own `card` when there is one: opening a second one only to read its name takes a third of a second on a slow laptop. */
export function guess(card?: WebGL2RenderingContext): { level: number; fixed: boolean } {
  const q = new URLSearchParams(location.search).get("q"); if (q && "0123".includes(q)) return { level: +q, fixed: true };
  if (matchMedia("(pointer: coarse)").matches) return { level: 0, fixed: false };
  const gl = card ?? document.createElement("canvas").getContext("webgl2"), info = gl?.getExtension("WEBGL_debug_renderer_info"), name = info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  if (!card) gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return { level: /swiftshader|llvmpipe|basic render/i.test(name) ? 0 : /intel(?!.*arc)/i.test(name) ? 1 : /radeon\(tm\) graphics|vega/i.test(name) ? 2 : 3, fixed: false };
}
/** Pixels drawn per screen pixel. */
export const sharpness = (level: number) => Math.min(devicePixelRatio, [0.75, 0.85, 1, 1.5][level]);
/** Steps the quality down until the picture moves smoothly. */
export function Pace({ level, fixed, setLevel, onReady, onSettled, slow = 32, waits = true }: { level: number; fixed: boolean; setLevel: (n: number) => void; onReady: () => void; onSettled?: () => void; /** Below this many pictures a second the quality steps down. */ slow?: number; /** Wait for the interior before judging the speed. */ waits?: boolean }) {
  const setDpr = useThree((s) => s.setDpr), run = useRef({ n: 0, sum: 0, skip: 0, seen: 0 });
  useEffect(() => { setDpr(sharpness(level)); run.current = { ...run.current, n: 0, sum: 0, skip: 20 }; }, [level, setDpr]);
  useFrame((_, dt) => {
    if (!lens.ready) return;
    const r = run.current; if (++r.seen === 3) onReady(); if (r.seen === 24) onSettled?.(); // the fade has finished
    if (waits && (!lens.inside || lens.hold)) { r.skip = 20; return; } // still loading the interior, so this is not the real speed
    if (fixed || r.skip-- > 0 || dt > 0.4) return; // loading and tab changes are not slowness
    r.sum += dt; r.n++; if (r.sum < 1.2) return;
    if (r.n / r.sum < slow && level > 0) setLevel(level - 1);
    r.n = r.sum = 0;
  });
  return null;
}
