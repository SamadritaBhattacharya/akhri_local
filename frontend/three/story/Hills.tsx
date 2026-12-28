"use client";
// The world outside in Story Mode: hills made from three.js simplex noise, a new shape and sky for every chapter. No picture is downloaded for it.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { SimplexNoise } from "three/examples/jsm/math/SimplexNoise.js";
import { live } from "../live";
import { NOISE } from "../landing/shaders";

type Look = { high: number; rough: number; near: string; far: string; top: string; low: string; glow: string; lamps: number; lamp: string; sun: number };
/** Churchgate, Dadar, Bandra by the sea, the dark before Andheri, dawn at Borivali. */
const LOOKS: Look[] = [
  { high: 7, rough: 1.1, near: "#070b12", far: "#1b2740", top: "#03060f", low: "#24375a", glow: "#4d5f86", lamps: 420, lamp: "#ffb765", sun: 0.18 },
  { high: 10, rough: 1.7, near: "#0c0a14", far: "#33264a", top: "#080616", low: "#4a2f5c", glow: "#a3487f", lamps: 520, lamp: "#ffc98a", sun: 0.14 },
  { high: 3.4, rough: 0.7, near: "#06131a", far: "#1c4552", top: "#030b16", low: "#1c5160", glow: "#bfe3e0", lamps: 200, lamp: "#c9f1ff", sun: 0.3 },
  { high: 24, rough: 2.6, near: "#020303", far: "#070b0d", top: "#010202", low: "#060a0c", glow: "#0a1012", lamps: 0, lamp: "#000000", sun: 0 },
  { high: 15, rough: 1.4, near: "#15211f", far: "#8a5f63", top: "#2c4376", low: "#ff9d5c", glow: "#ffd9a0", lamps: 60, lamp: "#ffdfa8", sun: 0.62 },
];
const LONG = 200, N = 100, M = 12;

function hills(seed: number, l: Look) {
  let k = 1 + seed * 7919; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647, noise = new SimplexNoise({ random: rnd });
  const near = new THREE.Color(l.near), far = new THREE.Color(l.far), rim = new THREE.Color(l.glow), c = new THREE.Color();
  /** The strip closes on itself, so it can pass the window forever. */
  const up = (a: number, d: number) => { const R = 1.9 * l.rough, x = Math.cos(a) * R, z = Math.sin(a) * R; return Math.max(0, noise.noise3d(x, z, d * 0.03) * 0.55 + 0.45 + noise.noise3d(x * 2.7, z * 2.7, d * 0.08 + 9) * 0.28 + noise.noise3d(x * 7, z * 7, d * 0.2) * 0.08) * l.high * Math.min(1, (d - 7) / 26); };
  const pos: number[] = [], col: number[] = [], ix: number[] = [], lamps: number[] = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    const a = (i / N) * Math.PI * 2, t = j / M, d = 7.5 + t * t * 78, y = up(a, d), slope = (up(a + 0.03, d) - y) / l.high;
    pos.push(d, y - 0.6, (i / N - 0.5) * LONG); c.copy(near).lerp(far, t ** 0.8).lerp(rim, Math.max(0, Math.min(0.5, slope * 5 + (y / l.high - 0.55) * 0.35 * t))); col.push(c.r, c.g, c.b);
    if (i < N && j < M) { const n = i * (M + 1) + j; ix.push(n, n + 1, n + M + 1, n + 1, n + M + 2, n + M + 1); }
  }
  for (let i = 0; i < l.lamps; i++) { const t = rnd() ** 1.4, d = 9 + t * 60, a = rnd() * Math.PI * 2; lamps.push(d, up(a, d) + 0.1 + rnd() * rnd() * 5, (a / (Math.PI * 2) - 0.5) * LONG); }
  const land = new THREE.BufferGeometry(); land.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); land.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); land.setIndex(ix);
  const dots = new THREE.BufferGeometry(); dots.setAttribute("position", new THREE.Float32BufferAttribute(lamps, 3));
  return { land, dots };
}

export function Hills({ look, level }: { look: number; level: number }) {
  const l = LOOKS[look], made = useMemo(() => hills(look + 1, l), [look, l]), strips = useRef<THREE.Group>(null!), poles = useRef<THREE.InstancedMesh>(null!), o = useMemo(() => new THREE.Object3D(), []);
  const m = useMemo(() => ({
    land: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }),
    dots: new THREE.PointsMaterial({ size: 0.34, sizeAttenuation: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }),
    sky: new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, sun: { value: 0 }, t: { value: 0 } }, vertexShader: "varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `uniform vec3 top, low, glow; uniform float sun, t; varying vec3 d; ${NOISE} void main(){ vec3 n = normalize(d); float y = max(n.y, 0.); vec3 c = mix(low, top, pow(smoothstep(0., .62, y), .6)); vec2 q = n.xz / (y + .16); float cl = ${level ? "fbm" : "soft"}(q * 1.1 + t * .01); c = mix(c, mix(low, glow, .55), smoothstep(.5, .8, cl) * .45 * smoothstep(0., .12, y));
        float s = dot(n, normalize(vec3(-.55, .16, -1.))); c += glow * (smoothstep(.9985, .9992, s) * 2.6 + pow(max(s, 0.), 24.) * .5) * sun; c += step(.9972, hash(floor(n.xy * 260.) + floor(n.z * 40.))) * smoothstep(.12, .5, y) * (1. - sun) * .5; gl_FragColor = vec4(c, 1.); }` }),
    pole: new THREE.MeshBasicMaterial({ color: "#05080a", fog: false }),
  }), [level]);
  useEffect(() => { m.dots.color.set(l.lamp).multiplyScalar(1.9); m.sky.uniforms.top.value.set(l.top); m.sky.uniforms.low.value.set(l.low); m.sky.uniforms.glow.value.set(l.glow); m.sky.uniforms.sun.value = l.sun; }, [l, m]);
  useEffect(() => () => { made.land.dispose(); made.dots.dispose(); }, [made]); useEffect(() => () => Object.values(m).forEach((x) => x.dispose()), [m]);
  useFrame(({ clock }) => {
    const go = live.travel % LONG; strips.current.position.z = go; m.sky.uniforms.t.value = live.reduced ? 0 : clock.elapsedTime;
    for (let i = 0; i < 16; i++) { o.position.set(i % 2 ? 4.4 : -10.4, 2.4, ((Math.floor(i / 2) * 14 + live.travel) % 112) - 90); o.updateMatrix(); poles.current.setMatrixAt(i, o.matrix); } poles.current.instanceMatrix.needsUpdate = true;
  });
  return <group>
    <mesh material={m.sky} renderOrder={-10} frustumCulled={false}><sphereGeometry args={[140, 24, 16]} /></mesh>
    <group ref={strips}>{[-1, 1].flatMap((side) => [-1, 0].map((n) => <group key={`${side}${n}`} position={[side < 0 ? -2.5 : 0, 0, n * LONG]} scale={[side, 1, 1]}><mesh geometry={made.land} material={m.land} frustumCulled={false} />{l.lamps > 0 && <points geometry={made.dots} material={m.dots} frustumCulled={false} />}</group>))}</group>
    <instancedMesh ref={poles} args={[undefined, m.pole, 16]} frustumCulled={false}><boxGeometry args={[0.14, 7, 0.14]} /></instancedMesh>
  </group>;
}
