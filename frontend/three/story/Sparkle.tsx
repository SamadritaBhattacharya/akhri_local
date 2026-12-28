"use client";
// Effekseer: sparks at the wheels, dust on the platform, petals at the end. Loaded only when Story Mode starts, and drawn only while something burns.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { live } from "../live";
import { tale, type Fx } from "./state";

const DIR = "/effekseer/", LONGEST: Record<Fx, number> = { sparks: 150, dust: 220, cheer: 360 }; // frames at 60 a second
type Tool = typeof effekseer;
let asked: Promise<Tool> | null = null;
function runtime(): Promise<Tool> {
  return (asked ??= new Promise<Tool>((ok, no) => {
    const el = document.createElement("script"), fail = () => { asked = null; no(new Error("effekseer")); };
    el.src = `${DIR}effekseer.min.js`; el.async = true; el.onerror = fail;
    el.onload = () => { const tool = (window as unknown as { effekseer?: Tool }).effekseer; if (tool) tool.initRuntime(`${DIR}effekseer.wasm`, () => ok(tool), fail); else fail(); };
    document.head.append(el);
  }));
}

export function Sparkle({ level }: { level: number }) {
  const gl = useThree((s) => s.gl), camera = useThree((s) => s.camera), ready = useRef<{ ctx: effekseer.EffekseerContext; fx: Record<Fx, effekseer.EffekseerEffect> } | null>(null), left = useRef(0), small = useRef(!level); // chosen once: building the tool again in the middle of the story breaks it
  const last = useMemo(() => { // drawn after everything see-through, inside the same picture, so sparks glow and hide behind things
    const m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)), new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: false, depthTest: false }));
    m.frustumCulled = false; m.renderOrder = 9999; m.visible = false; return m;
  }, []);
  useEffect(() => {
    let on = true, made: { tool: Tool; ctx: effekseer.EffekseerContext } | null = null;
    void runtime().then(async (tool) => {
      if (!on) return;
      const ctx = tool.createContext(); made = { tool, ctx }; ctx.init(gl.getContext() as WebGL2RenderingContext, { instanceMaxCount: small.current ? 600 : 1200, squareMaxCount: small.current ? 800 : 1600 }); ctx.setRestorationOfStatesFlag(false);
      const get = (name: Fx) => new Promise<effekseer.EffekseerEffect>((ok, no) => { const e: effekseer.EffekseerEffect = ctx.loadEffect(`${DIR}${name}.efk`, 1, () => setTimeout(() => ok(e)), () => no(new Error(name))); });
      const fx = { sparks: await get("sparks"), dust: await get("dust"), cheer: await get("cheer") }; gl.resetState();
      if (on) { ready.current = { ctx, fx }; tale.tools.effekseer = "on"; }
    }).catch((e) => { console.warn("Effekseer is off", e); tale.tools.effekseer = "off"; });
    return () => { on = false; ready.current = null; if (made) made.tool.releaseContext(made.ctx); };
  }, [gl]);
  useEffect(() => () => { last.geometry.dispose(); (last.material as THREE.Material).dispose(); }, [last]);
  useEffect(() => {
    last.onAfterRender = (r, _s, cam) => {
      const now = ready.current; if (!now || cam !== camera) return;
      const g = r.getContext() as WebGL2RenderingContext, target = r.getRenderTarget();
      now.ctx.setProjectionMatrix(new Float32Array(cam.projectionMatrix.elements)); now.ctx.setCameraMatrix(new Float32Array(cam.matrixWorldInverse.elements));
      g.colorMask(true, true, true, true); g.bindVertexArray(null); g.useProgram(null); g.activeTexture(g.TEXTURE0); for (let i = 0; i < 8; i++) g.bindSampler(i, null);
      now.ctx.draw();
      r.resetState(); r.setRenderTarget(target); // the reset also forgets which picture we draw into: without it the sparks never reach the screen
    };
  }, [last, camera]);
  useFrame((_, dt) => {
    const now = ready.current; if (!now) { if (tale.tools.effekseer === "off") tale.fx.length = 0; return; }
    for (const { name, at } of tale.fx.splice(0)) if (!live.reduced || name === "cheer") { now.ctx.play(now.fx[name], ...at); left.current = Math.max(left.current, LONGEST[name]); }
    last.visible = left.current > 0; if (!last.visible) return; // costs nothing while nothing burns
    const frames = Math.min(6, dt * 60); left.current -= frames; now.ctx.update(frames); if (left.current <= 0) now.ctx.stopAll();
  });
  return <primitive object={last} />;
}
