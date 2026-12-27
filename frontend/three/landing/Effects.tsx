"use client";
// Camera effects, drawn after the scene: depth of field, bloom, light shafts, colour grading, grain.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { arrived } from "./load";

/** Set by the camera every frame: where to focus, and where the light shafts start. */
export const lens = { focus: 9, blur: 1, warm: 0, light: new THREE.Vector3(0, 1.6, 2.6), shafts: 0, ready: false, inside: false, asked: false, envOut: null as THREE.Texture | null, envIn: null as THREE.Texture | null };

/** What the shadow pass draws: the same choices three makes, so the finished program is found and reused. */
function shadowTwin(m: THREE.MeshStandardMaterial) {
  const side = m.shadowSide ?? (m.side === THREE.FrontSide ? THREE.BackSide : m.side === THREE.BackSide ? THREE.FrontSide : THREE.DoubleSide);
  return new THREE.MeshDepthMaterial({ side, map: m.map ?? null, alphaMap: m.alphaMap ?? null, alphaTest: m.alphaTest });
}
/** `compile` only walks over things, so a plain list will do. */
const list = (things: THREE.Object3D[]) => ({ traverse: (f: (o: THREE.Object3D) => void) => things.forEach(f), traverseVisible: () => {} }) as unknown as THREE.Object3D;
const vertexShader = "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }";

/** Sends the pictures to the graphics card one by one, during the wait for the programs. */
async function upload(gl: THREE.WebGLRenderer, use: THREE.Object3D) {
  await arrived(); const all = new Set<THREE.Texture>();
  use.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && !Array.isArray(m)) for (const t of [m.map, m.normalMap, m.emissiveMap]) if (t?.image) all.add(t); });
  for (const t of all) { gl.initTexture(t); await new Promise((r) => setTimeout(r)); }
}

/** Prepares one half of the scene in the background. Done while drawing, this froze the whole page for ten seconds. */
function prepare(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, target: THREE.WebGLRenderTarget, use: THREE.Object3D, hide: THREE.Object3D, env: THREE.Texture | null, fog: THREE.Scene["fog"]) {
  const was = { target: gl.getRenderTarget(), env: scene.environment, fog: scene.fog, shown: use.visible };
  hide.removeFromParent(); use.visible = true; scene.environment = env; scene.fog = fog; gl.setRenderTarget(target);
  const jobs: Promise<unknown>[] = [gl.compileAsync(scene, camera)], casters: THREE.Object3D[] = [];
  scene.traverseVisible((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.castShadow && !Array.isArray(m.material)) { const twin = Object.create(m) as THREE.Mesh; twin.material = shadowTwin(m.material as THREE.MeshStandardMaterial); casters.push(twin); } });
  scene.environment = null; scene.fog = null; jobs.push(gl.compileAsync(list(casters), camera, scene));
  scene.add(hide); use.visible = was.shown; scene.environment = was.env; scene.fog = was.fog; gl.setRenderTarget(was.target);
  jobs.push(upload(gl, use));
  return Promise.all(jobs);
}

type Half = React.RefObject<THREE.Group>;
export function Effects({ level, out, inn }: { level: number; out: Half; inn: Half }) {
  const { gl, scene, camera, size } = useThree(), dpr = useThree((s) => s.viewport.dpr);
  const w = Math.max(2, Math.round(size.width * dpr)), h = Math.max(2, Math.round(size.height * dpr));
  const fx = useMemo(() => {
    const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
    const raw = new THREE.WebGLRenderTarget(4, 4, { ...opt, samples: level > 1 ? 4 : 2, depthTexture: new THREE.DepthTexture(4, 4) }), sharp = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: false });
    const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.6, 1.15);
    const dof = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader, uniforms: { a: { value: raw.texture }, z: { value: raw.depthTexture }, n: { value: 0.1 }, f: { value: 1 }, focus: { value: 9 }, k: { value: 1 }, px: { value: new THREE.Vector2() } },
      fragmentShader: `uniform sampler2D a, z; uniform float n, f, focus, k; uniform vec2 px; varying vec2 v;
        float far(vec2 u){ float d = texture2D(z, u).x; return n * f / (f - d * (f - n)); } float coc(float d){ return clamp((d - focus) / d * k, -.8, 1.); }
        void main(){ float d = far(v), c = coc(d), r = abs(c); vec3 s = texture2D(a, v).rgb; float t = 1.; ${level > 1 ? `
          for (int i = 1; i <= 20; i++) { float q = float(i), l = sqrt(q / 20.), an = q * 2.39996; vec2 u = v + vec2(cos(an), sin(an)) * l * px * 9.; float e = coc(far(u)); float w = smoothstep(l - .12, l + .12, max(abs(e) * step(-.05, e - c + .06), min(r, abs(e)))); s += min(texture2D(a, u).rgb, vec3(5.)) * w; t += w; }` : ""}
          gl_FragColor = vec4(s / t, 1.); }` });
    const grade = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader, uniforms: { a: { value: sharp.texture }, b: { value: bloom.renderTargetsHorizontal[0].texture }, t: { value: 0 }, sun: { value: new THREE.Vector2(0.5, 0.5) }, shafts: { value: 0 }, warm: { value: 0 }, asp: { value: 1 } },
      fragmentShader: `uniform sampler2D a, b; uniform float t, shafts, warm, asp; uniform vec2 sun; varying vec2 v;
        vec3 aces(vec3 x){ mat3 i = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), o = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x = i * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081); return clamp(o * x, 0., 1.); }
        void main(){ vec2 e = (v - .5) * dot(v - .5, v - .5) * .006; vec3 c = vec3(texture2D(a, v - e).r, texture2D(a, v).g, texture2D(a, v + e).b);
          if (shafts > .01) { vec3 g = vec3(0.); vec2 s = (sun - v) / 14. * .75; float j = fract(sin(dot(v, vec2(12.9, 78.2))) * 43758.5); for (int i = 0; i < 14; i++) g += min(texture2D(b, v + s * (float(i) + j)).rgb, vec3(2.)) * (1. - float(i) / 14.); c += g * shafts * .045; }
          c *= mix(1.32, 1.3, warm); c = aces(c); float l = dot(c, vec3(.2126, .7152, .0722));
          vec3 cool = mix(vec3(.90, 1.0, 1.10), vec3(1.07, 1.01, .92), smoothstep(.12, .7, l)); vec3 hot = mix(vec3(.94, 1., 1.05), vec3(1.05, 1.01, .94), smoothstep(.1, .6, l)); c *= mix(cool, hot, warm); c = mix(vec3(l), c, 1.12);
          c = mix(c, c * c * (3. - 2. * c), .28); vec2 q = (v - .5) * vec2(1., .9); c *= 1. - dot(q, q) * .85; c = pow(max(c, 0.), vec3(1. / 2.2));
          c += (fract(sin(dot(v * (1. + fract(t)), vec2(12.98, 78.23))) * 43758.5) - .5) * .022; gl_FragColor = vec4(c, 1.); }` });
    return { raw, sharp, bloom, dof, grade, quad: new FullScreenQuad(), plane: new THREE.PlaneGeometry(2, 2).deleteAttribute("normal") };
  }, [level]);
  const turn = useRef(0), asked = useRef(false), askedIn = useRef(false);
  useEffect(() => () => { lens.ready = lens.inside = lens.asked = false; asked.current = askedIn.current = false; }, []);
  useEffect(() => () => { fx.raw.dispose(); fx.sharp.dispose(); fx.bloom.dispose(); fx.dof.dispose(); fx.grade.dispose(); fx.quad.dispose(); fx.plane.dispose(); }, [fx]);
  useEffect(() => { fx.raw.setSize(w, h); fx.sharp.setSize(w, h); fx.bloom.setSize(w / (level > 1 ? 1 : 2), h / (level > 1 ? 1 : 2)); }, [fx, w, h, level]);
  useFrame(({ clock }) => {
    if (lens.asked && !lens.inside && lens.envIn && !askedIn.current) { // the visitor is looking at the train; get the interior ready behind the scenes
      askedIn.current = true;
      void prepare(gl, scene, camera, fx.raw, inn.current, out.current, lens.envIn, null).catch(() => {}).then(() => { if (askedIn.current) lens.inside = true; });
    }
    if (!lens.ready) {
      if (asked.current || !scene.environment) return;
      asked.current = true;
      const post = [fx.dof, fx.bloom.materialHighPassFilter, ...fx.bloom.separableBlurMaterials, fx.bloom.compositeMaterial, fx.bloom.blendMaterial].map((m) => new THREE.Mesh(fx.plane, m)), empty = new THREE.Scene(), was = gl.getRenderTarget();
      const jobs: Promise<unknown>[] = [prepare(gl, scene, camera, fx.raw, out.current, inn.current, scene.environment, scene.fog)];
      gl.setRenderTarget(fx.sharp); jobs.push(gl.compileAsync(list(post), camera, empty));
      gl.setRenderTarget(null); jobs.push(gl.compileAsync(list([new THREE.Mesh(fx.plane, fx.grade)]), camera, empty)); gl.setRenderTarget(was);
      void Promise.all(jobs).catch(() => {}).then(() => { if (asked.current) lens.ready = true; });
      return;
    }
    const cam = camera as THREE.PerspectiveCamera, d = fx.dof.uniforms, g = fx.grade.uniforms;
    if (level > 2) gl.shadowMap.autoUpdate = true; else { gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = turn.current++ % 2 === 1; } // moving shadows look the same at half the rate
    gl.setRenderTarget(fx.raw); gl.clear(); gl.render(scene, camera);
    d.n.value = cam.near; d.f.value = cam.far; d.focus.value = lens.focus; d.k.value = lens.blur; d.px.value.set(h / w / 1000, 1 / 1000);
    fx.quad.material = fx.dof; gl.setRenderTarget(fx.sharp); fx.quad.render(gl);
    fx.bloom.render(gl, fx.raw, fx.sharp, 0, false);
    const p = lens.light.clone().project(cam); g.sun.value.set(p.x / 2 + 0.5, p.y / 2 + 0.5); g.shafts.value = lens.shafts * (p.z < 1 ? Math.max(0, 1.5 - Math.hypot(p.x, p.y) * 0.6) : 0) * (level ? 1 : 0);
    g.t.value = clock.elapsedTime % 7; g.warm.value = lens.warm; g.asp.value = w / h;
    fx.quad.material = fx.grade; gl.setRenderTarget(null); fx.quad.render(gl);
  }, 1);
  return null;
}
