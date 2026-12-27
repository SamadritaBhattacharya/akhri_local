// The 2D layer over the 3D train: the player's cut-out and the chalk outline to fill.
import type { Body, Shape, Joint, Stand } from "@/core/body";
import type { View } from "@/core/frame";
import type { PoseTracker } from "./pose";

const YELLOW = "#ffc61a", GREEN = "#7df0c0";
const LIMBS: [string, Joint, Joint, number][] = [
  ["legs", "lHip", "lKne", 0.17], ["legs", "lKne", "lAnk", 0.13], ["legs", "rHip", "rKne", 0.17], ["legs", "rKne", "rAnk", 0.13], ["legs", "lHee", "lToe", 0.12], ["legs", "rHee", "rToe", 0.12],
  ["armLu", "lSho", "lElb", 0.115], ["armLf", "lElb", "lWri", 0.095], ["armRu", "rSho", "rElb", 0.115], ["armRf", "rElb", "rWri", 0.095],
];

const BONES: [Joint, Joint][] = [["lSho", "rSho"], ["lHip", "rHip"], ["lSho", "lHip"], ["rSho", "rHip"], ["lSho", "lElb"], ["lElb", "lWri"], ["rSho", "rElb"], ["rElb", "rWri"],
  ["lHip", "lKne"], ["lKne", "lAnk"], ["lAnk", "lHee"], ["lHee", "lToe"], ["lAnk", "lToe"], ["rHip", "rKne"], ["rKne", "rAnk"], ["rAnk", "rHee"], ["rHee", "rToe"], ["rAnk", "rToe"]];

export class Stage {
  private person = document.createElement("canvas"); private line = document.createElement("canvas"); private tint = document.createElement("canvas");
  /** Which part of the screen the camera picture fills. The loop moves it, so the player is never behind the station board or a panel. */
  view: View = { z: 1, y: 0 };
  private bits: { x: number; y: number; vx: number; vy: number; r: number; age: number }[] = []; private ring = 1;
  constructor(private el: HTMLCanvasElement) {}

  begin() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1), w = Math.round(this.el.clientWidth * dpr), h = Math.round(this.el.clientHeight * dpr);
    if (this.el.width !== w || this.el.height !== h) { this.el.width = w; this.el.height = h; }
    this.el.getContext("2d")!.clearRect(0, 0, w, h);
  }
  /** Image units to pixels: the camera picture is centred, and as tall as the view says. */
  private map(aspect: number) { const k = this.el.height * this.view.z; return { k, x: (this.el.width - aspect * k) / 2 + (this.view.x ?? 0) * this.el.height, y: this.el.height * this.view.y }; }

  /** A soft shadow, so the player stands on the floor of the train instead of floating in front of it. */
  ground(s: Stand, aspect: number) {
    if (s.footY > 0.99) return;
    const c = this.el.getContext("2d")!, { k, x, y } = this.map(aspect), rx = Math.max(s.shoW * 0.95, s.stance * 1.5) * k, px = x + s.cx * k, py = y + (s.footY + s.leg * 0.07) * k;
    c.save(); c.translate(px, py); c.scale(1, 0.2);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, "rgba(6,20,24,.6)"); g.addColorStop(0.6, "rgba(6,20,24,.35)"); g.addColorStop(1, "rgba(6,20,24,0)");
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, 7); c.fill(); c.restore();
  }

  /** A clean rep throws coins off the player. A combo throws more. */
  burst(combo: number) {
    this.ring = 0;
    for (let i = 0, n = 10 + Math.min(14, combo * 2); i < n && this.bits.length < 60; i++) { const a = Math.PI * (1 + Math.random()), v = 0.5 + Math.random() * 0.6; this.bits.push({ x: 0, y: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.25, r: 0.007 + Math.random() * 0.007, age: 0 }); }
  }
  sparks(s: Stand, aspect: number, dt: number) {
    if (!this.bits.length && this.ring >= 1) return;
    const c = this.el.getContext("2d")!, { k, x, y } = this.map(aspect), px = x + s.cx * k, py = y + (s.shoY + s.torso * 0.5) * k, d = dt / 1000;
    c.save();
    if (this.ring < 1) { this.ring = Math.min(1, this.ring + dt / 420); c.globalAlpha = 1 - this.ring; c.strokeStyle = YELLOW; c.lineWidth = k * 0.014 * (1 - this.ring) + 1; c.beginPath(); c.arc(px, py, k * (0.12 + 0.3 * this.ring), 0, 7); c.stroke(); }
    this.bits = this.bits.filter((b) => (b.age += d) < 0.8);
    for (const b of this.bits) {
      b.vy += 1.9 * d; b.x += b.vx * d; b.y += b.vy * d;
      c.globalAlpha = Math.min(1, (0.8 - b.age) * 4); c.fillStyle = YELLOW; c.strokeStyle = "#10262b"; c.lineWidth = Math.max(1, k * 0.002);
      c.beginPath(); c.ellipse(px + b.x * k, py + b.y * k, b.r * k * (0.25 + 0.75 * Math.abs(Math.cos(b.age * 14 + b.vx * 9))), b.r * k, 0, 0, 7); c.fill(); c.stroke();
    }
    c.restore();
  }

  player(t: PoseTracker, cutout: boolean) {
    const c = this.el.getContext("2d")!, { k, x, y } = this.map(t.aspect), w = Math.round(t.aspect * k);
    if (!t.frame) return;
    if (!cutout || !t.mask) {
      c.save(); c.globalAlpha = 0.92; c.translate(x + w, y); c.scale(-1, 1); c.drawImage(t.frame, 0, 0, w, k); c.restore(); return;
    }
    const W = Math.round(t.aspect * 720), H = 720;
    for (const e of [this.person, this.tint]) if (e.width !== W) { e.width = W; e.height = H; }
    const p = this.person.getContext("2d")!, q = this.tint.getContext("2d")!;
    p.save(); p.clearRect(0, 0, W, H); p.translate(W, 0); p.scale(-1, 1); p.filter = "blur(1.5px)"; p.drawImage(t.mask, 0, 0, W, H); p.filter = "none"; p.globalCompositeOperation = "source-in"; p.drawImage(t.frame, 0, 0, W, H); p.restore();
    // a paper-sticker edge so the player reads clearly against the busy train
    q.globalCompositeOperation = "source-over"; q.clearRect(0, 0, W, H); q.drawImage(this.person, 0, 0); q.globalCompositeOperation = "source-in"; q.fillStyle = "#fbf4e6"; q.fillRect(0, 0, W, H);
    const o = k * 0.006;
    for (let i = 0; i < 8; i++) c.drawImage(this.tint, x + Math.cos((i * Math.PI) / 4) * o, y + Math.sin((i * Math.PI) / 4) * o, w, k);
    c.drawImage(this.person, x, y, w, k);
  }

  /** Every point the tracker has found, so the player can see what the game sees. Hollow red means it is not sure. */
  points(b: Body, aspect: number, small: boolean, bad = false) {
    const c = this.el.getContext("2d")!, { k, x, y } = this.map(aspect), r = Math.max(3, k * (small ? 0.006 : 0.009));
    const at = (j: Joint) => [x + b[j].x * k, y + b[j].y * k] as const;
    c.save(); c.lineCap = "round"; c.beginPath();
    for (const [p, q] of BONES) if (b[p].v >= 0.5 && b[q].v >= 0.5) { c.moveTo(...at(p)); c.lineTo(...at(q)); }
    for (const [colour, width] of [["rgba(16,38,43,.75)", r * 1.9], [bad ? "#ff6b57" : GREEN, r * 0.9]] as const) { c.strokeStyle = colour; c.lineWidth = width; c.stroke(); } // a dark edge keeps the lines clear on any shirt
    for (const j of Object.keys(b) as Joint[]) {
      const sure = b[j].v >= 0.5; if (small && !sure) continue;
      c.beginPath(); c.arc(...at(j), r, 0, 7); c.fillStyle = "#10262b"; c.fill();
      c.lineWidth = r * 0.7; c.strokeStyle = sure ? GREEN : "#ff6b57"; if (sure) { c.fillStyle = GREEN; c.fill(); } c.stroke();
    }
    c.restore();
  }

  /** Degrees beside the joints that matter now. Green is a full rep, yellow is on the way, red is form that can hurt. */
  angles(b: Body, aspect: number, list: { joint: Joint; deg: number; ok: boolean }[], risky: boolean) {
    const c = this.el.getContext("2d")!, { k, x, y } = this.map(aspect), size = Math.max(18, k * 0.036), mid = (b.lHip.x + b.rHip.x) / 2;
    c.save(); c.font = `700 ${size}px ${getComputedStyle(this.el).fontFamily}`; c.textAlign = "center"; c.textBaseline = "middle";
    for (const { joint, deg, ok } of list) {
      const px = x + b[joint].x * k, py = y + b[joint].y * k, out = b[joint].x < mid ? -1 : 1, text = `${deg}°`, w = c.measureText(text).width + size * 0.8, h = size * 1.35, cx = Math.max(w / 2 + 4, Math.min(this.el.width - w / 2 - 4, px + out * (w / 2 + k * 0.035)));
      c.fillStyle = risky ? "#c5301f" : ok ? GREEN : YELLOW; c.strokeStyle = "#10262b"; c.lineWidth = Math.max(2, k * 0.004);
      c.beginPath(); c.roundRect(cx - w / 2, py - h / 2, w, h, h / 2); c.fill(); c.stroke();
      c.fillStyle = risky ? "#fff" : "#10262b"; c.fillText(text, cx, py + size * 0.06);
      c.beginPath(); c.arc(px, py, Math.max(5, k * 0.012), 0, 7); c.lineWidth = Math.max(3, k * 0.006); c.strokeStyle = risky ? "#ff6b57" : ok ? GREEN : YELLOW; c.stroke();
    }
    c.restore();
  }

  outline(s: Shape, aspect: number, opts: { ok: Record<string, boolean>; fill: number; dim?: boolean }) {
    const c = this.el.getContext("2d")!, { k, x, y: y0 } = this.map(aspect), L = this.line;
    if (L.width !== this.el.width || L.height !== this.el.height) { L.width = this.el.width; L.height = this.el.height; }
    const g = L.getContext("2d")!; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, L.width, L.height);
    const X = (v: number) => x + v * k, Y = (v: number) => y0 + v * k;
    const tor = Math.abs(s.lHip.y - s.lSho.y) * k, edge = Math.max(5, k * 0.011);
    g.lineCap = "round"; g.lineJoin = "round";
    const col = (name: string) => (opts.ok[name === "legs" || name === "torso" ? "hips" : name] ? GREEN : YELLOW);
    const paint = (grow: number, solid?: string) => {
      const set = (n: string) => { g.strokeStyle = g.fillStyle = solid ?? col(n); };
      for (const [n, a, b, w] of LIMBS) { set(n); g.lineWidth = tor * w * 2 + grow; g.beginPath(); g.moveTo(X(s[a].x), Y(s[a].y)); g.lineTo(X(s[b].x), Y(s[b].y)); g.stroke(); }
      set("torso"); g.lineWidth = tor * 0.26 + grow;
      g.beginPath(); g.moveTo(X(s.lSho.x), Y(s.lSho.y)); g.lineTo(X(s.rSho.x), Y(s.rSho.y)); g.lineTo(X(s.rHip.x), Y(s.rHip.y)); g.lineTo(X(s.lHip.x), Y(s.lHip.y)); g.closePath(); g.stroke(); g.fill();
      const headR = (s.lSho.y - s.nose.y) * k * 0.72; g.beginPath(); g.ellipse(X(s.nose.x), Y(s.nose.y) - headR * 0.12, headR * 0.86 + grow / 2, headR * 1.12 + grow / 2, 0, 0, 7); g.fill();
    };
    paint(edge * 2.9, "#10262b"); paint(edge * 2); g.globalCompositeOperation = "destination-out"; paint(0, "#000");
    c.save(); c.globalAlpha = opts.dim ? 0.45 : 1; c.drawImage(L, 0, 0); c.restore();
    if (opts.fill > 0) { // the shape fills from the feet up while the pose is held
      g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, L.width, L.height); paint(0, GREEN);
      const top = Y(s.nose.y) - tor * 0.5, bottom = Y(Math.max(s.lToe.y, s.rToe.y)) + tor * 0.12, y = bottom - (bottom - top) * Math.min(1, opts.fill);
      c.save(); c.globalAlpha = 0.5; c.beginPath(); c.rect(0, y, L.width, L.height); c.clip(); c.drawImage(L, 0, 0); c.restore();
    }
  }
}
