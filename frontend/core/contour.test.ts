import { describe, expect, it } from "vitest";
import { contour, smooth, spaced } from "./contour";

describe("the dotted outline", () => {
  const disc = (x: number, y: number) => Math.hypot(x - 50, y - 50) < 30;
  it("walks once around a shape", () => { const p = contour(disc, 100, 100); expect(p.length).toBeGreaterThan(150); expect(p.length).toBeLessThan(200); for (const q of p) expect(Math.abs(Math.hypot(q.x - 50, q.y - 50) - 29.5)).toBeLessThan(1.5); });
  it("goes in between two legs", () => { const p = contour((x, y) => y >= 10 && y < 90 && x >= 20 && x < 80 && !(y > 40 && x > 40 && x < 60), 100, 100); expect(p.some((q) => q.x === 40 && q.y === 60)).toBe(true); expect(p.some((q) => q.x === 60 && q.y === 60)).toBe(true); });
  it("handles nothing at all, one pixel, and a shape that leaves the picture", () => { expect(contour(() => false, 20, 20)).toEqual([]); expect(contour((x, y) => x === 3 && y === 3, 20, 20)).toHaveLength(1); expect(contour(() => true, 20, 20)).toHaveLength(76); expect(spaced([], 5)).toEqual([]); });
  it("puts dots at equal distances", () => { const d = spaced(smooth(contour(disc, 100, 100)), 8); const gaps = d.map((q, i) => Math.hypot(q.x - d[(i + 1) % d.length].x, q.y - d[(i + 1) % d.length].y)); expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1.2); });
});
