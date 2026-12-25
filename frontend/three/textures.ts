// All artwork is drawn in code: signs, posters, city lights. Nothing is downloaded.
import * as THREE from "three";

export const C = { ink: "#10262b", teal: "#1f8a83", deep: "#0f3f45", cream: "#f6ead6", yellow: "#ffc61a", mauve: "#a3487f", coral: "#ee6c4d", steel: "#b9c4c4" };

const cache = new Map<string, THREE.CanvasTexture>();
export function canvasTex(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const hit = cache.get(key);
  if (hit) return hit;
  const el = document.createElement("canvas"); el.width = w; el.height = h;
  draw(el.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  cache.set(key, t);
  return t;
}
let s = 11;
const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
/** Next.js renames fonts, so read the real names from the CSS variables. */
export const font = (name: "khand" | "modak" | "mukta") => getComputedStyle(document.body).getPropertyValue(`--font-${name}`) || "sans-serif";

export const stationSign = (en: string, hi: string) => canvasTex(`sign-${en}`, 1024, 384, (c, w, h) => {
  c.fillStyle = C.yellow; c.fillRect(0, 0, w, h);
  c.strokeStyle = "#111"; c.lineWidth = 14; c.strokeRect(20, 20, w - 40, h - 40);
  c.fillStyle = "#111"; c.textAlign = "center";
  c.font = `700 150px ${font("khand")}`; c.fillText(hi, w / 2, 170, w - 100);
  c.font = `700 130px ${font("khand")}`; c.fillText(en.toUpperCase(), w / 2, 315, w - 100);
});

export const led = (text: string, wide = 1024) => canvasTex(`led-${text}-${wide}`, wide, 128, (c, w, h) => {
  c.fillStyle = "#0a0d0c"; c.fillRect(0, 0, w, h);
  c.fillStyle = "#ffa51f"; c.font = `600 92px ${font("khand")}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, w / 2, h / 2 + 8, w - 40);
  c.fillStyle = "rgba(0,0,0,.5)"; for (let x = 0; x < w; x += 5) c.fillRect(x, 0, 1.4, h); for (let y = 0; y < h; y += 5) c.fillRect(0, y, w, 1.4);
});

const POSTERS: [string, string, string, string][] = [
  [C.coral, C.cream, "SHARMA CLASSES", "Unke bete ne kiya. Tum?"],
  [C.yellow, "#111", "VADA PAV ₹20", "10 squat ke baad free feeling"],
  [C.teal, C.cream, "THAKELA?", "Chai piyo. Phir march karo."],
  [C.mauve, C.cream, "SEAT CHAHIYE?", "Pehle ghutne modo."],
];
export const poster = (i: number) => canvasTex(`poster-${i}`, 768, 320, (c, w, h) => {
  const [bg, fg, a, b] = POSTERS[i % POSTERS.length];
  c.fillStyle = bg; c.fillRect(0, 0, w, h);
  c.globalAlpha = 0.16; c.fillStyle = fg;
  for (let k = 0; k < 24; k++) { c.beginPath(); c.moveTo(w * 0.86, h * 0.5); c.arc(w * 0.86, h * 0.5, w, (k / 24) * 6.283, ((k + 0.5) / 24) * 6.283); c.fill(); }
  c.globalAlpha = 1; c.fillStyle = fg;
  c.font = `400 92px ${font("modak")}`; c.fillText(a, 36, 140, w - 72);
  c.font = `600 50px ${font("khand")}`; c.fillText(b, 40, 235, w - 80);
});

/** Night city seen from the window. Tiles sideways. */
export const cityStrip = () => {
  const t = canvasTex("city", 2048, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#0c2c38"); g.addColorStop(0.6, "#1d5a63"); g.addColorStop(1, "#ee8a5d");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (const [col, base, vary, bw] of [["#174750", 230, 120, 90], ["#0f333c", 150, 130, 120], ["#0a242b", 80, 90, 150]] as const) {
      for (let x = 0; x < w; x += bw) {
        const bh = base + rnd() * vary, ww = bw * (0.7 + rnd() * 0.25);
        c.fillStyle = col; c.fillRect(x, h - bh, ww, bh);
        for (let y = h - bh + 14; y < h - 10; y += 22) for (let q = x + 8; q < x + ww - 10; q += 17) if (rnd() > 0.55) { c.fillStyle = ["#ffd27a", "#ffb24d", "#bfeee3", "#f58f7b"][Math.floor(rnd() * 4)]; c.globalAlpha = 0.5 + rnd() * 0.5; c.fillRect(q, y, 8, 11); c.globalAlpha = 1; }
      }
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
};

export const floorTex = () => {
  const t = canvasTex("floor", 512, 512, (c, w, h) => {
    c.fillStyle = "#2c6a72"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { c.fillStyle = rnd() > 0.5 ? "rgba(246,234,214,.22)" : "rgba(6,28,32,.32)"; c.fillRect(rnd() * w, rnd() * h, 2, 2); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 12);
  return t;
};

/** Coach side: cream body, mauve band, lit windows with passengers. `glow` is the same layout for the emissive map. */
export const COACH = { len: 14, doors: [0.17, 0.5, 0.83], win: 9 };
export const coachSide = (glow: boolean) => canvasTex(`coach-${glow}`, 2048, 440, (c, w, h) => {
  c.fillStyle = glow ? "#000" : C.cream; c.fillRect(0, 0, w, h);
  if (!glow) {
    c.fillStyle = C.mauve; c.fillRect(0, h * 0.6, w, h * 0.24); c.fillStyle = "#7d3361"; c.fillRect(0, h * 0.84, w, h * 0.16);
    c.fillStyle = C.yellow; c.fillRect(0, h * 0.575, w, 8);
    c.fillStyle = C.mauve; c.fillRect(0, 0, w, h * 0.1);
  }
  const dw = w * 0.085;
  const slots: number[] = [];
  const edges = [0, ...COACH.doors.flatMap((d) => [d * w - dw / 2, d * w + dw / 2]), w];
  for (let i = 0; i < edges.length; i += 2) { const a = edges[i] + 16, b = edges[i + 1] - 16, n = Math.max(1, Math.round((b - a) / 125)); for (let k = 0; k < n; k++) slots.push(a + ((k + 0.5) * (b - a)) / n); }
  for (const x of slots) {
    const ww = 96, wh = h * 0.34, y = h * 0.17;
    c.fillStyle = glow ? "#ffce7a" : "#ffdf9e"; c.beginPath(); c.roundRect(x - ww / 2, y, ww, wh, 14); c.fill();
    c.save(); c.clip(); c.fillStyle = glow ? "#2b1408" : "#4b2a24";
    const px = x + (rnd() - 0.5) * 30; c.beginPath(); c.arc(px, y + wh * 0.5, 19, 0, 7); c.fill(); c.beginPath(); c.ellipse(px, y + wh * 1.05, 36, 48, 0, 0, 7); c.fill();
    c.restore();
    c.strokeStyle = glow ? "#000" : "#51626a"; c.lineWidth = 4; for (let b = 1; b < 4; b++) { c.beginPath(); c.moveTo(x - ww / 2, y + (wh * b) / 4); c.lineTo(x + ww / 2, y + (wh * b) / 4); c.stroke(); }
  }
  for (const d of COACH.doors) { c.fillStyle = glow ? "#e79a3f" : "#e8b56a"; c.fillRect(d * w - dw / 2, h * 0.12, dw, h * 0.88); }
});
