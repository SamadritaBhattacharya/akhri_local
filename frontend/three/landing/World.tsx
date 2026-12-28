"use client";
// Outside: a monsoon evening in the ghats. The train stands still and the wet world slides past it.
import { useGLTF } from "@react-three/drei";
import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { live } from "../live";
import * as T from "../textures";
import { lens } from "./Effects";
import { NOISE, RINGS, puff } from "./shaders";
import { FLOOR, Train } from "./Train";
import { Picture } from "./load";

const DIR = "/landing/world/";
export const FOG = "#5a6d80";
/** Things on this layer are left out of the reflection, to keep it cheap. */
export const EXTRA = 1;
const extra = (o: THREE.Object3D | null) => { o?.traverse((c) => c.layers.set(EXTRA)); };
const flat = (n: string) => ({ url: DIR + n });
const TRACKS = [0, 4.9];

/** Height of the ground. `z` moves with the train, so the puddles do too. */
const GROUND = `${NOISE}
float land(vec2 p){ float x = p.x; float h = -.17 + .30 * (fbm(p * .42) - .42) + .05 * (noise(p * 2.7) - .5);
  float a = abs(x) , b = abs(x - 4.9); h = mix(h, .175 + .035 * noise(p * 6.), smoothstep(2.5, 1.75, min(a, b))); h = max(h, mix(-1., .06, smoothstep(3.1, 2.5, abs(x - 2.45))));
  h += smoothstep(8., 20., x) * 2.6 * (.7 + .6 * noise(p * .11)); h += smoothstep(-9.5, -20., x) * 1.7 * (.6 + .8 * noise(p * .13)); return h; }`;

function Ground() {
  const [g, gn, m, mn] = useLoader(Picture, ["gravel", "gravel_n", "mud", "mud_n"].map((n) => flat(n + ".webp").url));
  const { mat, travel, geo } = useMemo(() => {
    for (const t of [g, gn, m, mn]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; } g.colorSpace = m.colorSpace = THREE.SRGBColorSpace;
    const travel = { value: 0 }, mat = new THREE.MeshStandardMaterial({ map: g, normalMap: gn, roughness: 1 }); mat.userData.pics = [m, mn];
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uGo: travel, uMud: { value: m }, uMudN: { value: mn } });
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nuniform float uGo; varying vec3 vG; ${GROUND}`)
        .replace("#include <beginnormal_vertex>", `vec2 gp = vec2(position.x, position.z - uGo); float gh = land(gp); vec3 objectNormal = normalize(vec3(gh - land(gp + vec2(.12, 0.)), .12, gh - land(gp + vec2(0., .12))));\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif`)
        .replace("#include <begin_vertex>", "vec3 transformed = vec3(position.x, gh, position.z); vG = vec3(gp, gh);").replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vNormalMapUv = vec2(position.x, position.z - uGo) * .42;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform sampler2D uMud, uMudN; varying vec3 vG; ${NOISE}`)
        .replace("#include <map_fragment>", `float near = min(abs(vG.x), abs(vG.x - 4.9)); float mud = smoothstep(2.1, 3., near + (noise(vG.xy * 3.) - .5) * .9); mud = max(mud, 0.) * (1. - smoothstep(3.1, 2.5, abs(vG.x - 2.45)) * .8);
          vec3 c = mix(texture2D(map, vMapUv).rgb * vec3(.95, .88, .82), texture2D(uMud, vMapUv * .8).rgb * vec3(.55, .56, .45), mud); c = mix(c, c * vec3(.55, .95, .42), smoothstep(.45, .75, soft(vG.xy * .5 + 9.)) * mud);
          float wet = smoothstep(.2, -.02, vG.z); c *= mix(.8, .34, wet); diffuseColor.rgb *= c;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(.78, .16, wet);")
        .replace("vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;", "vec3 mapN = mix(texture2D(normalMap, vNormalMapUv).xyz, texture2D(uMudN, vNormalMapUv * .8).xyz, mud) * 2.0 - 1.0; mapN.xy *= mix(1.3, .5, wet);");
    };
    const geo = new THREE.PlaneGeometry(1, 1, 110, 170).rotateX(-Math.PI / 2), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) * 2, z = p.getZ(i) + 0.5; p.setX(i, x * 12 + x ** 3 * 34); p.setZ(i, 19 - z * 22 - z ** 3 * 130); } // fine near the camera, coarse far away
    geo.computeBoundingSphere(); return { mat, travel, geo };
  }, [g, gn, m, mn]);
  useFrame(() => { travel.value = live.travel % 4096; });
  return <mesh geometry={geo} material={mat} receiveShadow frustumCulled={false} />;
}

/** Standing water that mirrors the train. `slow` draws the mirror every second frame. */
export function Mirror({ size, position, tint, strength, ripples, res, slow, fog = true }: { size: [number, number]; position: [number, number, number]; tint: string; strength: number; ripples: number; res: number; slow: boolean; fog?: boolean }) {
  const slowly = useRef(slow); useEffect(() => { slowly.current = slow; }, [slow]);
  const made = useMemo(() => {
    const r = new Reflector(new THREE.PlaneGeometry(...size), {
      textureWidth: res, textureHeight: Math.round(res * 0.6), clipBias: 0.002, multisample: 0,
      shader: {
        name: "Wet", uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uT: { value: 0 }, uGo: { value: 0 }, uTint: { value: new THREE.Color(tint) }, uFog: { value: new THREE.Color(FOG) }, uK: { value: new THREE.Vector3(strength, ripples, fog ? 1 : 0) } },
        vertexShader: "uniform mat4 textureMatrix; varying vec4 vR; varying vec3 vW; void main(){ vR = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
        fragmentShader: `uniform sampler2D tDiffuse; uniform float uT, uGo; uniform vec3 uTint, uFog, uK; varying vec4 vR; varying vec3 vW; ${NOISE} ${RINGS}
          void main(){ vec2 p = vec2(vW.x, vW.z - uGo); float d = length(cameraPosition - vW); vec2 n = (vec2(noise(p * 5. + uT * .7), noise(p * 5.3 - uT * .6 + 9.)) - .5) * .5; if (d < 16.) n += rings(p, uT) * .55 * smoothstep(16., 5., d);
            n *= uK.y; vec3 V = normalize(cameraPosition - vW); vec2 uv = vR.xy / vR.w + n * vec2(.035, .06); vec3 r = vec3(0.); float b = .0016 + .0016 * (1. - uK.y);
            for (int i = -2; i <= 2; i++) r += texture2D(tDiffuse, uv + vec2(0., float(i) * b * 2.4)).rgb * .2; // wet ground smears a reflection up and down
            float f = .04 + .96 * pow(1. - max(0., V.y - n.x * .2), 5.); f = mix(f, 1., .28) * uK.x; vec3 c = mix(uTint, min(r, vec3(6.)), clamp(f, 0., 1.));
            float fg = (1. - exp(-pow(d * .0125, 2.))) * uK.z; gl_FragColor = vec4(mix(c, uFog, fg), ${fog ? "1." : "clamp(f, 0., 1.)"}); }`,
      },
    });
    r.rotation.x = -Math.PI / 2; r.layers.set(EXTRA); const m = r.material as THREE.ShaderMaterial; if (!fog) { m.transparent = true; m.depthWrite = false; }
    const draw = r.onBeforeRender as unknown as (gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) => void; r.onBeforeRender = () => {};
    return { r, m, draw: draw.bind(r) };
  }, [size, tint, strength, ripples, res, fog]);
  useEffect(() => () => { made.r.dispose(); made.r.geometry.dispose(); }, [made]);
  useFrame(({ clock }) => { const u = made.m.uniforms; u.uT.value = live.reduced ? 0 : clock.elapsedTime; u.uGo.value = fog ? live.travel % 4096 : 0; });
  // Drawn before the picture and not in the middle of it: three.js would check every material's program again, twice in each frame.
  const turn = useRef(0);
  useFrame(({ gl, scene, camera }) => {
    if (!lens.ready || (slowly.current && turn.current++ % 2)) return;
    let seen = true; made.r.traverseAncestors((o) => { seen &&= o.visible; }); if (!seen) return;
    camera.updateMatrixWorld(); made.r.updateWorldMatrix(true, false); made.draw(gl, scene, camera);
  }, 0.5);
  return <primitive object={made.r} position={position} />;
}

/** Copies along the track, recycled as the world moves. All of them are one draw call per part. */
function Row({ parts, count, span, at, layer = 0, shadow = false }: { parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[]; count: number; span: number; at: (i: number, r: () => number) => [number, number, number, number, number]; layer?: number; shadow?: boolean }) {
  const ref = useRef<THREE.Group>(null!);
  const spots = useMemo(() => { let s = 77 + count; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; return Array.from({ length: count }, (_, i) => at(i, r)); }, [count]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { const o = new THREE.Object3D(); spots.forEach(([x, y, , ry, s], i) => { o.position.set(x, y, 0); o.rotation.y = ry; o.scale.setScalar(s); o.updateMatrix(); for (const k of ref.current.children as THREE.InstancedMesh[]) k.setMatrixAt(i, o.matrix); }); }, [spots, parts]);
  useFrame(() => { // only the place along the track changes, so only that number is written
    for (const k of ref.current.children as THREE.InstancedMesh[]) { const a = k.instanceMatrix.array; for (let i = 0; i < spots.length; i++) a[i * 16 + 14] = 22 - span + ((((spots[i][2] - live.travel) % span) + span) % span); k.instanceMatrix.needsUpdate = true; }
  });
  return <group ref={ref}>{parts.map((p, i) => <instancedMesh key={i} args={[p.geo, p.mat, count]} frustumCulled={false} layers={layer} castShadow={shadow} receiveShadow />)}</group>;
}

function Tracks() {
  const [rust, gn] = useLoader(Picture, [flat("rust.webp").url, flat("gravel_n.webp").url]);
  const p = useMemo(() => {
    rust.colorSpace = THREE.SRGBColorSpace; rust.wrapS = rust.wrapT = THREE.RepeatWrapping;
    const s = new THREE.Shape(); s.moveTo(-1.35, 0); s.lineTo(1.35, 0); s.lineTo(1.3, 0.2); s.lineTo(0.55, 0.22); s.lineTo(0.4, 0.17); s.lineTo(-0.4, 0.17); s.lineTo(-0.55, 0.22); s.lineTo(-1.3, 0.2); s.closePath();
    const sleeper = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 });
    const r = new THREE.Shape(); for (const [i, [x, y]] of ([[-0.07, 0], [0.07, 0], [0.07, 0.015], [0.012, 0.04], [0.012, 0.11], [0.036, 0.125], [0.036, 0.16], [-0.036, 0.16], [-0.036, 0.125], [-0.012, 0.11], [-0.012, 0.04], [-0.07, 0.015]] as const).entries()) if (i) r.lineTo(x, y); else r.moveTo(x, y);
    return { sleeper: [{ geo: sleeper, mat: new THREE.MeshStandardMaterial({ color: "#77736b", roughness: 0.55, normalMap: gn, normalScale: new THREE.Vector2(0.25, 0.25) }) }], clip: [{ geo: new THREE.BoxGeometry(0.2, 0.05, 0.13), mat: new THREE.MeshStandardMaterial({ color: "#3a2519", roughness: 0.6, metalness: 0.6 }) }], rail: new THREE.ExtrudeGeometry(r, { depth: 170, bevelEnabled: false }) };
  }, [rust, gn]);
  const N = 120, gap = 0.62;
  return <group>
    <Row parts={p.sleeper} count={N * 2} span={N * gap} at={(i) => [TRACKS[i % 2], 0.02, Math.floor(i / 2) * gap, 0, 1]} />
    <Row parts={p.clip} count={260} span={65 * gap} at={(i) => [(i % 2 ? 1 : -1) * 0.8 + TRACKS[(i >> 1) % 2], 0.25, Math.floor(i / 4) * gap + 0.11, 0, 1]} layer={EXTRA} />
    {TRACKS.flatMap((x) => [-0.8, 0.8].map((d) => <group key={`${x}${d}`} position={[x + d, 0.23, -150]}>
      <mesh geometry={p.rail} receiveShadow><meshStandardMaterial map={rust} color="#8a6b58" metalness={0.5} roughness={0.62} /></mesh>
      <mesh position={[0, 0.1625, 85]}><boxGeometry args={[0.052, 0.005, 170]} /><meshStandardMaterial color="#dfe5e8" metalness={1} roughness={0.14} /></mesh>
    </group>))}
  </group>;
}

/** Trees and hills that were rendered once from scanned plants, with water moving down the rock. */
function Hills() {
  const [hill, falls, sky] = useLoader(Picture, ["ghats", "falls", "sky"].map((n) => flat(n + ".webp").url));
  const m = useMemo(() => {
    hill.colorSpace = sky.colorSpace = THREE.SRGBColorSpace; sky.wrapS = THREE.RepeatWrapping; hill.anisotropy = 4;
    const T0 = { value: 0 }, Z = { value: 0 }, vertexShader = "varying vec2 vUv; varying vec3 vD; void main(){ vUv = uv; vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }";
    return { T0, Z,
      hill: new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { a: { value: hill }, b: { value: falls }, t: T0, uZap: Z, f: { value: new THREE.Color(FOG) } }, vertexShader, fragmentShader: `uniform sampler2D a, b; uniform float t, uZap; uniform vec3 f; varying vec2 vUv; ${NOISE}
        void main(){ vec4 c = texture2D(a, vUv); vec4 w = texture2D(b, vUv); vec3 col = c.rgb * vec3(.60, .74, .88) * .72; float l = dot(col, vec3(.33)); col = mix(vec3(l), col, 1.05); col = pow(max(col, 0.) * 1.5, vec3(1.35));
          float k = smoothstep(.35, .8, w.r); float s = noise(vec2(vUv.x * 520., vUv.y * 60. + t * 5.)) * .6 + noise(vec2(vUv.x * 1100., vUv.y * 130. + t * 9.)) * .4; col = mix(col, vec3(.62, .74, .86) * (.45 + .75 * s), k * .92);
          float cloud = soft(vec2(vUv.x * 5. - t * .012, vUv.y * 7. + t * .004)); float low = smoothstep(.62, .05, vUv.y); col = mix(col, f * 1.05, clamp(low * (.3 + .9 * cloud) + smoothstep(.55, .85, cloud) * .45, 0., 1.)); col = mix(col, f, smoothstep(.16, .02, vUv.y));
          float side = smoothstep(0., .05, vUv.x) * smoothstep(1., .95, vUv.x); col *= 1. + uZap * .9; gl_FragColor = vec4(col, c.a * side); }` }),
      sky: new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { s: { value: sky }, f: { value: new THREE.Color(FOG) }, t: T0, uZap: Z }, vertexShader, fragmentShader: `uniform sampler2D s; uniform vec3 f; uniform float t, uZap; varying vec3 vD; ${NOISE}
        void main(){ vec3 d = normalize(vD); float v = asin(clamp(d.y, -1., 1.)) / 1.5708; vec2 uv = vec2(fract(atan(d.z, d.x) / 6.2832 + .46), .04 + max(v, 0.) * .96); vec3 c = pow(textureLod(s, uv, 0.).rgb, vec3(1.25)) * vec3(.62, .78, 1.) * .8;
          vec2 q = d.xz / max(d.y + .18, .05); float cl = soft(q * 1.3 + t * .008) * .65 + soft(q * 5.1 - t * .006) * .35; c = mix(c * .55, c * 1.25 + vec3(.05, .035, .02), smoothstep(.32, .68, cl));
          c += vec3(.55, .66, .95) * uZap * (.25 + 1.3 * smoothstep(.35, .7, cl)) * smoothstep(-.05, .3, d.y); c = mix(c, f, smoothstep(.12, -.01, d.y)); gl_FragColor = vec4(c, 1.); }` }) };
  }, [hill, falls, sky]);
  useFrame(({ clock }) => {
    m.T0.value = live.reduced ? 0 : clock.elapsedTime;
    const z = (clock.elapsedTime + 5) % 13; m.Z.value = live.reduced ? 0 : Math.exp(-z * 3.4) * Math.min(1, z * 14); // soft lightning far behind the clouds, once in 13 seconds
  });
  return <group>
    <mesh material={m.sky} scale={290} renderOrder={2}><sphereGeometry args={[1, 32, 20]} /></mesh>
    <mesh material={m.hill} position={[26, 62, -205]} rotation={[0, -0.1, 0]} renderOrder={-2}><planeGeometry args={[330, 148.5]} /></mesh>
  </group>;
}

/** A coconut palm: every leaf is a bent strip with leaflets drawn on it. */
function palmParts() {
  const tex = T.canvasTex("palm-frond", 1024, 256, (c, w, h) => {
    for (let i = 0; i < 88; i++) for (const s of [-1, 1]) { // each leaflet is a thin blade that starts at the stem and points forward
      const k = i / 88, x = 40 + k * (w - 90), l = (h / 2 - 6) * Math.min(1, 0.35 + k * 5) * (1 - k ** 3 * 0.75) * (0.86 + ((i * 37) % 13) / 90), lean = 46 + k * 40, y = h / 2 + s * l, sun = s < 0 ? 1.22 : 1;
      c.fillStyle = `rgb(${(46 + ((i * 37) % 24)) * sun},${(74 + ((i * 53) % 30)) * sun},${(36 + ((i * 29) % 14)) * sun})`;
      c.beginPath(); c.moveTo(x - 4.2, h / 2); c.quadraticCurveTo(x + lean * 0.35, h / 2 + s * l * 0.62, x + lean, y); c.quadraticCurveTo(x + lean * 0.62, h / 2 + s * l * 0.5, x + 4.2, h / 2); c.fill();
    }
    c.strokeStyle = "#8a8450"; c.lineWidth = 6; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w - 14, h / 2); c.stroke();
  });
  const pos: number[] = [], uv: number[] = [], ix: number[] = [], n = 9, v = new THREE.Vector3(), e = new THREE.Euler();
  for (let k = 0; k < 24; k++) { const up = 0.95 - (k % 5) * 0.4, a = k * 2.4, base = pos.length / 3; e.set(0, a, 0);
    for (let i = 0; i <= n; i++) { const t = i / n, x = t * (2.7 + (k % 3) * 0.35) * Math.cos(up * 0.6), y = Math.sin(up) * 2.2 * t - (1.35 + (k % 3) * 0.3) * t * t; for (const s of [-1, 0, 1]) { v.set(x, y - Math.abs(s) * 0.34 * Math.sin(Math.PI * t * 0.9 + 0.2), s * 0.46).applyEuler(e); pos.push(v.x + 1.05, v.y + 6.6, v.z); uv.push(t, s / 2 + 0.5); } if (i < n) { const b = base + i * 3; ix.push(b, b + 1, b + 3, b + 1, b + 4, b + 3, b + 1, b + 2, b + 4, b + 2, b + 5, b + 4); } } }
  const leaf = new THREE.BufferGeometry(); leaf.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); leaf.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); leaf.setIndex(ix); leaf.computeVertexNormals();
  const trunk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -0.6, 0], [0.12, 2, 0], [0.45, 4.4, 0], [1.05, 6.65, 0]].map((q) => new THREE.Vector3(...(q as [number, number, number])))), 14, 0.13, 8);
  return [{ geo: trunk, mat: new THREE.MeshStandardMaterial({ color: "#4a4238", roughness: 0.9 }) }, { geo: leaf, mat: new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.5, color: "#c4d0b0" }) }];
}
/** The files store small whole numbers. Turn them back into metres before moving points around. */
function plain(g: THREE.BufferGeometry) {
  const out = new THREE.BufferGeometry(); out.setIndex(g.index);
  for (const k of ["position", "normal", "uv"]) { const a = g.getAttribute(k); const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); out.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); }
  return out;
}
const size = (g: THREE.BufferGeometry) => g.index?.count ?? g.attributes.position.count;
function useParts(file: string, tint: string) {
  const { scene } = useGLTF(`${DIR}${file}.glb`);
  return useMemo(() => { const out: { geo: THREE.BufferGeometry; mat: THREE.Material }[][] = []; scene.updateMatrixWorld(true); scene.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const src = m.material as THREE.MeshStandardMaterial, geo = plain(m.geometry).applyMatrix4(m.matrixWorld); geo.computeBoundingBox(); const c = geo.boundingBox!.getCenter(new THREE.Vector3()); geo.translate(-c.x, -geo.boundingBox!.min.y, -c.z); out.push([{ geo, mat: new THREE.MeshStandardMaterial({ map: src.map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.5, color: tint }) }]); }); return out.sort((a, b) => size(a[0].geo) - size(b[0].geo)); }, [scene, tint]);
}
function Plants({ rich }: { rich: number }) {
  const fern = useParts("fern", "#9fb07c"), grass = useParts("grass", "#8fa468");
  const [bush, wood] = useLoader(Picture, [flat("bush.webp").url, flat("jungle.webp").url]);
  const p = useMemo(() => {
    bush.colorSpace = wood.colorSpace = THREE.SRGBColorSpace; wood.wrapS = THREE.RepeatWrapping;
    const card = (u: number) => { const a = new THREE.PlaneGeometry(1.7, 1.7).translate(0, 0.72, 0), uv = a.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, u + uv.getX(i) * 0.5); const n = a.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.8, 0.6); return a; };
    const mat = new THREE.MeshStandardMaterial({ map: bush, alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.7, color: "#aab894" });
    const far = new THREE.MeshStandardMaterial({ map: wood, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9, color: "#94a488" });
    return { a: [{ geo: card(0), mat }], b: [{ geo: card(0.5), mat }], palm: palmParts(), far };
  }, [bush, wood]);
  const strips = useRef<THREE.Group>(null!);
  useFrame(() => { p.far.map!.offset.x = -(live.travel / 60) % 1; });
  const n = (k: number) => Math.round(k * rich);
  return <group>
    {/* the edge of the forest on both sides */}
    <group ref={strips}>{([[17, 5.4, 1], [-23, 4, -1]] as const).map(([x, y, s]) => <mesh key={x} position={[x, y, -58]} rotation={[0, s * -Math.PI / 2, 0]} material={p.far}><planeGeometry args={[170, 11]} onUpdate={(g: THREE.PlaneGeometry) => { const u = g.attributes.uv; if (!g.userData.done) { for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * 3 * s); g.userData.done = true; } }} /></mesh>)}</group>
    <Row parts={p.a} count={n(44)} span={150} at={(i, r) => [i % 5 ? 9 + r() * 7 : -13 - r() * 7, 0.1 + r() * 0.5, r() * 150, (r() - 0.5) * 0.9, 1.6 + r() * 2.8]} />
    <Row parts={p.b} count={n(44)} span={150} at={(i, r) => [i % 5 ? 9.5 + r() * 8 : -13 - r() * 8, 0.1 + r() * 0.5, r() * 150, (r() - 0.5) * 0.9, 1.7 + r() * 3.2]} />
    <Row parts={p.palm} count={n(15)} span={150} at={(i, r) => [i % 4 ? 11 + r() * 6 : -15 - r() * 5, 0.4, (i / 15) * 150 + r() * 6, r() * 6.3, 0.95 + r() * 0.6]} />
    {fern.slice(0, 2).map((f, k) => <Row key={k} parts={f} count={n(26)} span={52} at={(_, r) => [(r() < 0.45 ? -8.6 - r() * 4 : 7.4 + r() * 3), -0.12, r() * 52, r() * 6.3, 0.9 + r() * 1.1]} layer={EXTRA} />)}
    {grass.filter((q) => size(q[0].geo) > 750).slice(0, 3).map((f, k) => <Row key={k} parts={f} count={n(70)} span={44} at={(_, r) => [(r() < 0.6 ? -3.4 - r() ** 0.7 * 7 : 7.2 + r() * 3), -0.1, r() * 44, r() * 6.3, 0.7 + r() * 1.1]} layer={EXTRA} />)}
  </group>;
}

function Masts() {
  const p = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#5a6467", metalness: 0.6, roughness: 0.5 }), box = (w: number, h: number, d: number, x: number, y: number, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, 0);
    const parts = [box(0.09, 7.4, 0.09, 7.0, 3.6), box(0.09, 7.4, 0.09, 7.4, 3.6), box(8.6, 0.08, 0.08, 3.1, 7.0), box(8.6, 0.08, 0.08, 3.1, 7.5)];
    for (let i = 0; i < 10; i++) parts.push(box(0.045, 0.98, 0.045, -0.75 + i * 0.86, 7.25, i % 2 ? 1.05 : -1.05)); for (let i = 0; i < 9; i++) parts.push(box(0.04, 0.86, 0.04, 7.2, 0.6 + i * 0.75, i % 2 ? 0.5 : -0.5));
    for (const x of TRACKS) parts.push(box(0.05, 1.3, 0.05, x, 6.4));
    return parts.map((geo) => ({ geo, mat: m }));
  }, []);
  const merged = useMemo(() => { const pos: number[] = [], nor: number[] = []; for (const { geo } of p) { const g = geo.toNonIndexed(); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); return [{ geo: g, mat: p[0].mat }]; }, [p]);
  return <group>
    <Row parts={merged} count={6} span={168} at={(i) => [0, 0, i * 28, 0, 1]} />
    {TRACKS.flatMap((x) => [5.45, 5.95].map((y) => <mesh key={`${x}${y}`} position={[x, y, -60]} ref={extra}><boxGeometry args={[0.018, 0.018, 180]} /><meshBasicMaterial color="#12181c" /></mesh>))}
  </group>;
}

/** Rain as thin streaks that stay around the camera. One draw call. */
function Rain({ count }: { count: number }) {
  const { geo, mat } = useMemo(() => {
    const geo = new THREE.InstancedBufferGeometry(); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); const a = new Float32Array(count * 4); let s = 31; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < a.length; i++) a[i] = r(); geo.setAttribute("seed", new THREE.InstancedBufferAttribute(a, 4)); geo.instanceCount = count;
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, g: { value: 1 } },
      vertexShader: `attribute vec4 seed; uniform float t, g; varying float a; void main(){ vec3 box = vec3(22., 13., 24.); vec3 p = seed.xyz * box; p.y -= t * (13. + seed.w * 6.); p.z -= t * g * 7.; p = mod(p - cameraPosition + box * .5, box) - box * .5 + cameraPosition; vec3 dir = normalize(vec3(.05, 1., .28 * g)); vec3 v = normalize(p - cameraPosition); vec3 side = normalize(cross(dir, v)); float d = length(p - cameraPosition);
        p += dir * position.y * (.35 + seed.w * .4) + side * position.x * .0022 * (1. + d * .16); a = smoothstep(.8, 3., d) * smoothstep(15., 6., d) * (.35 + .65 * seed.w) * (1. - abs(position.y - .5) * 1.2); vec3 lamp = p - vec3(0., 1.6, 5.); a *= .5 + 3.2 * exp(-dot(lamp, lamp) * .035); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: "varying float a; void main(){ gl_FragColor = vec4(vec3(.72, .82, .95) * a * .30, 1.); }" });
    return { geo, mat };
  }, [count]);
  useFrame(({ clock }) => { mat.uniforms.t.value = clock.elapsedTime; mat.uniforms.g.value = live.speed; });
  return <mesh geometry={geo} material={mat} frustumCulled={false} ref={extra} visible={!live.reduced} renderOrder={5} />;
}

/** Mist lying in the valley, and spray thrown up by the wheels. Soft puffs that always face the camera, in one draw call. */
function Mist({ puffs }: { puffs: number }) {
  const { geo, mat } = useMemo(() => {
    const geo = new THREE.InstancedBufferGeometry(); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    const a = new Float32Array(puffs * 4); for (let i = 0; i < puffs; i++) a.set([i < puffs * 0.6 ? 1 : 0, (i * 0.618) % 1, (i * 0.377) % 1, i % 2 ? 1 : -1], i * 4); geo.setAttribute("seed", new THREE.InstancedBufferAttribute(a, 4)); geo.instanceCount = puffs;
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, g: { value: 1 }, a: { value: puff() }, c: { value: new THREE.Color("#a3b6c8") } },
      vertexShader: `attribute vec4 seed; uniform float t, g; varying vec2 v; varying float o; void main(){ v = position.xy + .5; vec3 p; vec2 s; float r = seed.y, q = seed.z;
        if (seed.x > .5) { float k = fract(t * (.55 + q * .3) + r * 3.); p = vec3(seed.w * (1.55 + k * 1.2 + q * .3), .2 + k * .75, 1.6 - r * 30. - k * 3.4 * g); s = vec2(.35 + k * 1.9); o = sin(k * 3.1416) * .15 * min(1.6, g); }
        else { float z = mod(r * 90. + t * 1.6, 90.); p = vec3(seed.w * (7. + q * 16.), 1.2 + q * 4.5, -14. - z); s = vec2(26. + q * 18., 7. + r * 5.); o = .2 * min(1., distance(cameraPosition, p) / 22.) * sqrt(max(0., sin(z / 90. * 3.1416))); }
        vec4 e = viewMatrix * vec4(p, 1.); e.xy += position.xy * s; gl_Position = projectionMatrix * e; }`,
      fragmentShader: "uniform sampler2D a; uniform vec3 c; varying vec2 v; varying float o; void main(){ gl_FragColor = vec4(c, texture2D(a, v).a * o); }" });
    return { geo, mat };
  }, [puffs]);
  useFrame(({ clock }) => { mat.uniforms.t.value = clock.elapsedTime * (live.reduced ? 0.1 : 1); mat.uniforms.g.value = live.speed; });
  return <mesh geometry={geo} material={mat} frustumCulled={false} ref={extra} renderOrder={3} />;
}

/** Headlight beams you can see because the air is full of water. */
function Beams() {
  const m = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new THREE.Color("#ffe6bd") } },
    vertexShader: "varying vec3 p, n, v; void main(){ p = position; vec4 w = modelMatrix * vec4(position, 1.); n = normalize(mat3(modelMatrix) * normal); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `varying vec3 p, n, v; uniform float t; uniform vec3 c; ${NOISE} void main(){ float k = 1. - (p.y + 9.) / 18.; float e = pow(abs(dot(normalize(n), normalize(v))), 2.2); float f = .55 + .75 * soft(vec2(p.x * .8 + p.z, p.y * .7 + t * 1.6)); gl_FragColor = vec4(c * e * f * pow(1. - k, 2.4) * .20, 1.); }` }), []);
  const geo = useMemo(() => new THREE.CylinderGeometry(0.12, 2.6, 18, 28, 1, true), []);
  useFrame(({ clock }) => { m.uniforms.t.value = clock.elapsedTime; });
  return <group>{[-0.93, 0.93].map((x) => <mesh key={x} geometry={geo} material={m} position={[x * 1.35, FLOOR + 0.05, 11.1]} rotation={[-Math.PI / 2 + 0.055, 0, x * -0.05]} ref={extra} renderOrder={4} />)}</group>;
}

function Sign() {
  const ref = useRef<THREE.Group>(null!);
  useFrame(() => { ref.current.position.z = 20 - ((live.travel + 70) % 190); });
  return <group ref={ref} position={[8.4, 0, 0]} rotation={[0, -0.6, 0]}>
    <mesh position={[0, 2.7, 0]} castShadow><boxGeometry args={[3.3, 1.24, 0.08]} /><meshStandardMaterial color="#c99a12" roughness={0.4} /></mesh>
    <mesh position={[0, 2.7, 0.045]}><planeGeometry args={[3.2, 1.15]} /><meshStandardMaterial map={T.stationSign("Dadar", "दादर")} roughness={0.35} /></mesh>
    {[-1.3, 1.3].map((x) => <mesh key={x} position={[x, 1.2, -0.05]}><cylinderGeometry args={[0.06, 0.06, 3, 10]} /><meshStandardMaterial color="#2c3335" metalness={0.6} roughness={0.5} /></mesh>)}
  </group>;
}

/** For phones: water that takes the colour of the sky and a streak from the headlights, with no second drawing of the scene. */
function Puddles() {
  const m = useMemo(() => new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, go: { value: 0 }, f: { value: new THREE.Color(FOG) } }, vertexShader: "varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
    fragmentShader: `uniform float t, go; uniform vec3 f; varying vec3 w; ${NOISE} void main(){ vec3 d = cameraPosition - w; float l = length(d); float n = noise(vec2(w.x * 5., (w.z - go) * 5. + t)) - .5; float k = pow(1. - clamp(d.y / l + n * .05, 0., 1.), 5.); vec3 c = mix(vec3(.012, .02, .026), f * .8, clamp(k + .12, 0., 1.)); float x = w.x + n * .5 - mix(0., cameraPosition.x, clamp((w.z - 2.4) / max(1., cameraPosition.z - 2.4), 0., 1.)); c += vec3(1., .78, .45) * exp(-x * x * 5.) * smoothstep(1.5, 4., w.z) * .45; gl_FragColor = vec4(mix(c, f, 1. - exp(-pow(l * .0125, 2.))), 1.); }` }), []);
  useFrame(({ clock }) => { m.uniforms.t.value = clock.elapsedTime; m.uniforms.go.value = live.travel % 4096; });
  return <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -66]} material={m}><planeGeometry args={WATER} /></mesh>;
}

const WATER: [number, number] = [60, 170];
export function World({ dest, onAunty, level }: { dest: string; onAunty: () => void; level: number }) {
  const spot = useRef<THREE.SpotLight>(null!), aim = useMemo(() => { const o = new THREE.Object3D(); o.position.set(-1, 0, 16); return o; }, []);
  return (
    <group>
      <Hills />
      <Ground />
      {level > 0 && <Mirror size={WATER} position={[0, 0, -66]} tint="#0c1216" strength={1} ripples={1} res={level > 1 ? 1024 : 640} slow={level < 3} />}
      {level === 0 && <Puddles />}
      <Tracks /><Masts /><Sign />
      <Plants rich={level > 1 ? 1 : level ? 0.75 : 0.5} />
      <Train dest={dest} onAunty={onAunty} clear={level > 2} />
      <Beams /><Mist puffs={level > 0 ? 34 : 18} /><Rain count={level > 1 ? 1500 : level ? 900 : 450} />
      <hemisphereLight args={["#8fabd0", "#161b18", 0.42]} />
      {/* the last light in the sky, behind the camera's right shoulder, with soft shadows */}
      <directionalLight position={[-14, 15, 12]} intensity={0.92} color="#b4cbea" castShadow shadow-mapSize={level > 1 ? [1536, 1536] : [1024, 1024]} shadow-radius={5} shadow-camera-left={-13} shadow-camera-right={13} shadow-camera-top={11} shadow-camera-bottom={-9} shadow-camera-far={50} shadow-bias={-0.0008} shadow-normalBias={0.05} />
      <directionalLight position={[12, 7, -30]} intensity={1.5} color="#ffa56e" />
      <primitive object={aim} />
      <spotLight ref={spot} target={aim} position={[0, FLOOR + 0.8, 2.6]} angle={0.62} penumbra={0.8} intensity={120} distance={32} decay={1.6} color="#ffe3b4" />
    </group>
  );
}
