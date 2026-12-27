// Shared GLSL and small textures drawn in code for the landing scene.
import * as THREE from "three";

export const NOISE = `
float hash(vec2 v){ v = fract(v * vec2(123.34, 456.21)); v += dot(v, v + 45.32); return fract(v.x * v.y); }
float noise(vec2 v){ vec2 i = floor(v), f = fract(v); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float soft(vec2 v){ return noise(v) * .66 + noise(v * 2.3 + 7.3) * .34; }
float fbm(vec2 v){ return noise(v) * .5 + noise(v * 2.1 + 7.3) * .28 + noise(v * 4.3 + 1.7) * .15 + noise(v * 9.1 + 4.1) * .07; }`;

/** Rings from rain falling on water, as a slope to bend the reflection with. */
export const RINGS = `
vec2 rings(vec2 p, float t){ vec2 sum = vec2(0.); for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? 2.2 : 3.7) + float(k) * 5.3, id = floor(q); float r = hash(id + float(k) * 17.), a = fract(t * (.7 + r * .5) + r * 7.);
  vec2 c = fract(q) - .5 - (vec2(hash(id + 3.1), hash(id + 9.7)) - .5) * .4; float d = length(c), w = sin((d - a * .42) * 60.) * smoothstep(.07, 0., abs(d - a * .42)) * (1. - a); sum += c / max(d, .01) * w; } return sum; }`;

let drops: THREE.CanvasTexture | null = null;
/** Raindrops on a window, as a normal map. */
export function dropsNormal() {
  if (drops) return drops;
  const n = 256, el = document.createElement("canvas"); el.width = el.height = n; const c = el.getContext("2d")!, h = new Float32Array(n * n); let s = 9; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const blob = (x: number, y: number, r: number) => { for (let j = -r - 1; j <= r + 1; j++) for (let i = -r - 1; i <= r + 1; i++) { const d = (i * i + j * j) / (r * r); if (d < 1) { const k = ((Math.floor(y + j) + n) % n) * n + ((Math.floor(x + i) + n) % n); h[k] = Math.max(h[k], Math.sqrt(1 - d) * r); } } };
  for (let i = 0; i < 420; i++) blob(rnd() * n, rnd() * n, 1.5 + rnd() ** 3 * 5);
  for (let i = 0; i < 9; i++) { let x = rnd() * n; const y0 = rnd() * n, l = 40 + rnd() * 90; for (let y = 0; y < l; y += 1.5) { x += (rnd() - 0.5) * 1.1; blob(x, y0 + y, 1.6); } blob(x, y0 + l, 4.5); }
  const im = c.createImageData(n, n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const at = (a: number, b: number) => h[((b + n) % n) * n + ((a + n) % n)], i = (y * n + x) * 4; im.data[i] = 128 - (at(x + 1, y) - at(x - 1, y)) * 40; im.data[i + 1] = 128 + (at(x, y + 1) - at(x, y - 1)) * 40; im.data[i + 2] = 255; im.data[i + 3] = 255; }
  c.putImageData(im, 0, 0); drops = new THREE.CanvasTexture(el); drops.wrapS = drops.wrapT = THREE.RepeatWrapping; return drops;
}
let soft: THREE.CanvasTexture | null = null;
/** One soft puff, for mist and spray. */
export function puff() {
  if (soft) return soft;
  const el = document.createElement("canvas"); el.width = el.height = 128; const c = el.getContext("2d")!; const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,.8)"); g.addColorStop(0.4, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  return (soft = new THREE.CanvasTexture(el));
}
