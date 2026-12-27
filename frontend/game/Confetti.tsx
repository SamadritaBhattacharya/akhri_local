"use client";
import { useEffect, useRef } from "react";

const COLOURS = ["#ffc61a", "#ee6c4d", "#7df0c0", "#a3487f", "#fbf4e6"];
/** Two bursts from the bottom corners, drawn on one canvas so it stays smooth. It clears itself, and never runs for anyone who asked for less motion. */
export function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const cv = ref.current!, c = cv.getContext("2d")!, w = innerWidth, h = innerHeight, k = Math.min(2, devicePixelRatio), many = w < 700 ? 90 : 170;
    cv.width = w * k; cv.height = h * k; c.scale(k, k);
    const bits = Array.from({ length: many }, (_, i) => {
      const left = i % 2 === 0, up = (0.75 + Math.random() * 0.65) * Math.sqrt(h) * 48, out = (0.15 + Math.random() * 0.85) * Math.min(w, 1500) * 0.62;
      return { x: left ? -10 : w + 10, y: h * 0.92, vx: left ? out : -out, vy: -up, size: 6 + Math.random() * 7, turn: Math.random() * 7, spin: (Math.random() - 0.5) * 14, flip: 5 + Math.random() * 8, colour: COLOURS[i % COLOURS.length], wait: Math.floor(i / 2) % 3 * 0.22 };
    });
    let id = 0, last = performance.now(), t = 0;
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt; c.clearRect(0, 0, w, h); let alive = false;
      for (const b of bits) {
        if (t < b.wait) { alive = true; continue; }
        b.vy = Math.min(230, b.vy + 1500 * dt); b.vx *= 1 - 0.9 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.turn += b.spin * dt; // it shoots up, then flutters down
        if (b.y > h + 20) continue;
        alive = true; c.save(); c.translate(b.x, b.y); c.rotate(b.turn); c.scale(1, Math.cos(t * b.flip)); c.fillStyle = b.colour; c.fillRect(-b.size / 2, -b.size * 0.8, b.size, b.size * 1.6); c.restore();
      }
      if (alive && t < 9) id = requestAnimationFrame(draw); else c.clearRect(0, 0, w, h);
    };
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-20 size-full" />;
}
