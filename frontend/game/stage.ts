// The 2D layer over the 3D train: the player's cut-out and the dotted outline to fill.
import type { Body, Shape, Joint, Stand } from "@/core/body";
import { contour, smooth, spaced } from "@/core/contour";
import type { Mark } from "@/core/fix";
import type { View } from "@/core/frame";
import type { PoseTracker } from "./pose";

const YELLOW = "#ffc61a", LIGHT = "#ffe07a", GREEN = "#7df0c0", PARTS = ["legs", "armLu", "armLf", "armRu", "armRf", "torso"];
const LIMBS: [string, Joint, Joint, number][] = [
  ["legs", "lHip", "lKne", 0.17], ["legs", "lKne", "lAnk", 0.13], ["legs", "rHip", "rKne", 0.17], ["legs", "rKne", "rAnk", 0.13], ["legs", "lHee", "lToe", 0.12], ["legs", "rHee", "rToe", 0.12],
  ["armLu", "lSho", "lElb", 0.115], ["armLf", "lElb", "lWri", 0.095], ["armRu", "rSho", "rElb", 0.115], ["armRf", "rElb", "rWri", 0.095],
];

const BONES: [Joint, Joint][] = [["lSho", "rSho"], ["lHip", "rHip"], ["lSho", "lHip"], ["rSho", "rHip"], ["lSho", "lElb"], ["lElb", "lWri"], ["rSho", "rElb"], ["rElb", "rWri"],
  ["lHip", "lKne"], ["lKne", "lAnk"], ["lAnk", "lHee"], ["lHee", "lToe"], ["lAnk", "lToe"], ["rHip", "rKne"], ["rKne", "rAnk"], ["rAnk", "rHee"], ["rHee", "rToe"], ["rAnk", "rToe"]];

/** What the lines on the player look like: `line` between the joints, `good` for joints and for anything that is right. */
const GREENS = { line: "rgba(160,245,212,.85)", good: GREEN, wide: 0.6 };
/** The sample ride shows the body in blue, so it reads as blue for you, yellow to copy, red for a mistake. */
export const BLUES: typeof GREENS = { line: "rgba(96,176,255,.95)", good: "#4aa8ff", wide: 1.1 };

export class Stage {
  colours = GREENS;
  private person = document.createElement("canvas"); private line = document.createElement("canvas"); private tint = document.createElement("canvas");
  private rough = document.createElement("canvas");
  private made: ImageBitmap | null = null; private faded = false;
  /** The cut-out made for the newest camera picture, and the same shape in white. */
  get cutout() { return this.made && { person: this.person, white: this.tint }; }
  /** Which part of the screen the camera picture fills. The same for the whole ride. */
  view: View = { z: 1, y: 0 };
  constructor(private el: HTMLCanvasElement) {}

  begin() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1), w = Math.round(this.el.clientWidth * dpr), h = Math.round(this.el.clientHeight * dpr);
    if (this.el.width !== w || this.el.height !== h) { this.el.width = w; this.el.height = h; }
    this.el.getContext("2d")!.clearRect(0, 0, w, h);
  }
  /** Image units to pixels: the camera picture is centred, and as tall as the view says. */
  private map(aspect: number) { const k = this.el.height * this.view.z; return { k, x: (this.el.width - aspect * k) / 2, y: this.el.height * this.view.y }; }

  /** A soft shadow, so the player stands on the floor of the train instead of floating in front of it. */
  ground(s: Stand, aspect: number) {
    if (s.footY > 0.99) return;
    const c = this.el.getContext("2d")!, { k, x, y } = this.map(aspect), rx = Math.max(s.shoW * 0.95, s.stance * 1.5) * k, px = x + s.cx * k, py = y + (s.footY + s.leg * 0.07) * k;
    c.save(); c.translate(px, py); c.scale(1, 0.2);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, "rgba(6,20,24,.6)"); g.addColorStop(0.6, "rgba(6,20,24,.35)"); g.addColorStop(1, "rgba(6,20,24,0)");
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, 7); c.fill(); c.restore();
  }

  /** `cut` means the camera cuts the feet off: then the picture fades out instead of ending in a hard line. */
  player(t: PoseTracker, cut = false) {
    const c = this.el.getContext("2d")!, { k, x, y } = this.map(t.aspect), w = Math.round(t.aspect * k);
    if (!t.frame) return;
    if (!t.mask) {
      this.made = null;
      c.save(); c.globalAlpha = 0.92; c.translate(x + w, y); c.scale(-1, 1); c.drawImage(t.frame, 0, 0, w, k); c.restore(); return;
    }
    if (this.made !== t.frame || this.faded !== cut) { this.compose(t, cut); this.made = t.frame; this.faded = cut; } // the screen is faster than the camera, so each picture is cut out only once
    const o = k * 0.0028; c.globalAlpha = 0.55;
    for (let i = 0; i < 6; i++) c.drawImage(this.tint, x + Math.cos((i * Math.PI) / 3) * o, y + Math.sin((i * Math.PI) / 3) * o, w, k);
    c.globalAlpha = 1;
    c.drawImage(this.person, x, y, w, k);
  }
  private compose(t: PoseTracker, cut: boolean) {
    const W = Math.round(t.aspect * 720), H = 720;
    for (const e of [this.person, this.tint]) if (e.width !== W) { e.width = W; e.height = H; }
    const p = this.person.getContext("2d")!, q = this.tint.getContext("2d")!;
    p.save(); p.clearRect(0, 0, W, H); p.translate(W, 0); p.scale(-1, 1); p.filter = "blur(1.5px)"; p.drawImage(t.mask!, 0, 0, W, H); p.filter = "none"; p.globalCompositeOperation = "source-in"; p.drawImage(t.frame!, 0, 0, W, H); p.restore();
    if (cut) { const g = p.createLinearGradient(0, H * 0.94, 0, H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "#000"); p.save(); p.globalCompositeOperation = "destination-out"; p.fillStyle = g; p.fillRect(0, H * 0.94, W, H * 0.06); p.restore(); }
    // a thin light rim so the player reads clearly against the busy train
    q.globalCompositeOperation = "source-over"; q.clearRect(0, 0, W, H); q.drawImage(this.person, 0, 0); q.globalCompositeOperation = "source-in"; q.fillStyle = "#fbf4e6"; q.fillRect(0, 0, W, H);
  }

  /** Every point the tracker has found, so the player can see what the game sees. Hollow red means it is not sure. */
  points(b: Body, aspect: number, small: boolean) {
    const c = this.el.getContext("2d")!, { k, x, y } = this.map(aspect), r = Math.max(2, k * (small ? 0.0042 : 0.007));
    const at = (j: Joint) => [x + b[j].x * k, y + b[j].y * k] as const;
    c.save(); c.lineCap = "round"; c.beginPath();
    for (const [p, q] of BONES) if (b[p].v >= 0.5 && b[q].v >= 0.5) { c.moveTo(...at(p)); c.lineTo(...at(q)); }
    for (const [colour, width] of [["rgba(16,38,43,.4)", r * (this.colours.wide + 0.9)], [this.colours.line, r * this.colours.wide]] as const) { c.strokeStyle = colour; c.lineWidth = width; c.stroke(); } // a dark edge keeps the lines clear on any shirt
    for (const j of Object.keys(b) as Joint[]) {
      const sure = b[j].v >= 0.5; if (small && !sure) continue;
      c.beginPath(); c.arc(...at(j), r, 0, 7); c.fillStyle = "#10262b"; c.fill();
      c.lineWidth = r * 0.5; c.strokeStyle = sure ? this.colours.good : "#ff6b57"; if (sure) { c.fillStyle = this.colours.good; c.fill(); } c.stroke();
    }
    c.restore();
  }

  /** Where the mistake is, in red, and an arrow for the way that part should move. */
  mark(m: Mark, b: Body, aspect: number, now: number) {
    const c = this.el.getContext("2d")!, { k, x, y } = this.map(aspect), w = Math.max(5, k * 0.013), beat = 0.5 + 0.5 * Math.sin(now / 170);
    const at = (p: { x: number; y: number }) => [x + p.x * k, y + p.y * k] as const, seen = m.bones.filter(([p, q]) => b[p].v >= 0.4 && b[q].v >= 0.4);
    c.save(); c.lineCap = c.lineJoin = "round"; c.beginPath(); for (const [p, q] of seen) { c.moveTo(...at(b[p])); c.lineTo(...at(b[q])); }
    c.strokeStyle = `rgba(255,70,48,${0.22 + beat * 0.2})`; c.lineWidth = w * 2.6; c.stroke(); c.strokeStyle = "#ff4630"; c.lineWidth = w; c.stroke();
    const long = k * 0.075, head = k * 0.026;
    for (const { at: p, to } of m.arrows) { // starts a little away from the joint and slides the way to go
      const [px, py] = at(p), gap = k * (0.022 + beat * 0.012), ax = px + to.x * gap, ay = py + to.y * gap, ex = ax + to.x * long, ey = ay + to.y * long;
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(ex, ey); c.moveTo(ex - to.x * head - to.y * head, ey - to.y * head + to.x * head); c.lineTo(ex, ey); c.lineTo(ex - to.x * head + to.y * head, ey - to.y * head - to.x * head);
      c.strokeStyle = "rgba(16,38,43,.85)"; c.lineWidth = w * 1.9; c.stroke(); c.strokeStyle = "#ffc61a"; c.lineWidth = w; c.stroke();
    }
    c.restore();
  }

  /** Degrees beside the joints that matter now. Green is a full rep, yellow is on the way, red is form that can hurt. */
  angles(b: Body, aspect: number, list: { joint: Joint; deg: number; ok: boolean }[], risky: boolean) {
    const c = this.el.getContext("2d")!, { k, x, y } = this.map(aspect), size = Math.max(14, k * 0.027), mid = (b.lHip.x + b.rHip.x) / 2;
    c.save(); c.font = `700 ${size}px ${getComputedStyle(this.el).fontFamily}`; c.textAlign = "center"; c.textBaseline = "middle";
    for (const { joint, deg, ok } of list) {
      const px = x + b[joint].x * k, py = y + b[joint].y * k, out = b[joint].x < mid ? -1 : 1, text = `${deg}°`, w = c.measureText(text).width + size * 0.8, h = size * 1.35, cx = Math.max(w / 2 + 4, Math.min(this.el.width - w / 2 - 4, px + out * (w / 2 + k * 0.035)));
      c.fillStyle = risky ? "#c5301f" : ok ? this.colours.good : "rgba(12,28,33,.86)";
      c.beginPath(); c.roundRect(cx - w / 2, py - h / 2, w, h, h / 2); c.fill();
      c.fillStyle = risky ? "#fff" : ok ? "#10262b" : YELLOW; c.fillText(text, cx, py + size * 0.06);
      c.beginPath(); c.arc(px, py, Math.max(4, k * 0.009), 0, 7); c.lineWidth = Math.max(1.5, k * 0.003); c.strokeStyle = risky ? "#ff6b57" : ok ? this.colours.good : YELLOW; c.stroke();
    }
    c.restore();
  }

  /** A light row of dots around the shape to copy. Dots turn green where the player already matches. */
  outline(s: Shape, aspect: number, opts: { ok: Record<string, boolean>; fill: number }) {
    const c = this.el.getContext("2d")!, { k, x, y } = this.map(aspect), tor = Math.abs(s.lHip.y - s.lSho.y);
    const paint = (g: CanvasRenderingContext2D, X: (v: number) => number, Y: (v: number) => number, u: number, grow: number, colour: (part: string) => string) => {
      g.lineCap = "round"; g.lineJoin = "round"; const set = (n: string) => { g.strokeStyle = g.fillStyle = colour(n); };
      for (const [n, a, b, w] of LIMBS) { set(n); g.lineWidth = (tor * w * 2 + grow) * u; g.beginPath(); g.moveTo(X(s[a].x), Y(s[a].y)); g.lineTo(X(s[b].x), Y(s[b].y)); g.stroke(); }
      set("torso"); g.lineWidth = (tor * 0.26 + grow) * u;
      g.beginPath(); g.moveTo(X(s.lSho.x), Y(s.lSho.y)); g.lineTo(X(s.rSho.x), Y(s.rSho.y)); g.lineTo(X(s.rHip.x), Y(s.rHip.y)); g.lineTo(X(s.lHip.x), Y(s.lHip.y)); g.closePath(); g.stroke(); g.fill();
      const r = (s.lSho.y - s.nose.y) * 0.72; g.beginPath(); g.ellipse(X(s.nose.x), Y(s.nose.y - r * 0.12), (r * 0.86 + grow / 2) * u, (r * 1.12 + grow / 2) * u, 0, 0, 7); g.fill();
    };
    // Drawn very small first, only to find its edge. The red channel remembers which part of the body each piece is.
    const S = 170, x0 = s.nose.x - 0.85, y0 = Math.min(s.nose.y, s.lWri.y, s.rWri.y) - 0.2, W = Math.round(1.7 * S), H = Math.round((Math.max(s.lToe.y, s.rToe.y, s.lAnk.y) - y0 + 0.15) * S), R = this.rough;
    if (H < 8 || H > 600) return;
    if (R.width !== W || R.height < H) { R.width = W; R.height = H; }
    const g = R.getContext("2d", { willReadFrequently: true })!; g.clearRect(0, 0, W, R.height);
    paint(g, (v) => (v - x0) * S, (v) => (v - y0) * S, S, 0.018, (n) => `rgb(${(PARTS.indexOf(n) + 1) * 40},0,0)`);
    const px = g.getImageData(0, 0, W, H).data, on = (i: number, j: number) => px[(j * W + i) * 4 + 3] > 127, path = contour(on, W, H), dots = spaced(smooth(path), 0.0195 * S);
    const green = (i: number) => { const p = path[i], n = PARTS[Math.round(px[(p.y * W + p.x) * 4] / 40) - 1] ?? "torso"; return !!opts.ok[n === "legs" || n === "torso" ? "hips" : n]; };
    if (opts.fill > 0) { // the shape fills from the feet up while the pose is held
      const L = this.line, h = this.el.height; if (L.width !== this.el.width || L.height !== h) { L.width = this.el.width; L.height = h; }
      const f = L.getContext("2d")!; f.clearRect(0, 0, L.width, h); paint(f, (v) => x + v * k, (v) => y + v * k, k, 0, () => this.colours.good);
      const top = y + (s.nose.y - tor * 0.5) * k, bottom = y + (Math.max(s.lToe.y, s.rToe.y) + tor * 0.12) * k, line = bottom - (bottom - top) * Math.min(1, opts.fill);
      c.save(); c.globalAlpha = 0.32; c.beginPath(); c.rect(0, line, L.width, h); c.clip(); c.drawImage(L, 0, 0); c.restore();
    }
    c.save();
    for (const [size, alpha] of [[0.0085, 0.16], [0.0036, 0.95]]) for (const good of [false, true]) { // a soft glow, then the dots
      c.globalAlpha = alpha; c.fillStyle = good ? this.colours.good : LIGHT; c.beginPath(); const r = Math.max(1.4, k * size);
      for (const d of dots) if (green(d.at) === good) { const a = x + (d.x / S + x0) * k, b = y + (d.y / S + y0) * k; c.moveTo(a + r, b); c.arc(a, b, r, 0, 7); }
      c.fill();
    }
    c.restore();
  }
}
