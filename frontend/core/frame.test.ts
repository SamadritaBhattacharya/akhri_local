import { describe, expect, it } from "vitest";
import { SAMPLE_STAND as S, SPECS, buildShape, mix, shapeToBody } from "./body";
import { HandPick, viewFor } from "./frame";

describe("the player keeps one size", () => {
  it("depends on the screen only, and always fits inside it", () => { for (const [w, h] of [[1440, 900], [1280, 720], [390, 844], [820, 1180]]) { const v = viewFor(w, h); expect(v).toEqual(viewFor(w, h)); expect(v.y).toBeGreaterThan(0.05); expect(v.y + v.z).toBeLessThanOrEqual(1); expect(v.z).toBeGreaterThanOrEqual(0.8); } });
});

describe("answering with a raised hand", () => {
  const pose = (l: boolean, r: boolean) => shapeToBody(buildShape({ ...SPECS.stand, armL: l ? [168, 176] : [12, 6], armR: r ? [168, 176] : [12, 6] }, S));
  const feed = (h: HandPick, l: boolean, r: boolean, ms: number) => { for (let t = 0; t < ms; t += 33) { const x = h.next(pose(l, r), 33); if (x !== null) return x; } return null; };
  it("picks left and right after a short hold", () => { const h = new HandPick(); expect(feed(h, false, false, 200)).toBeNull(); expect(feed(h, true, false, 900)).toBeNull(); expect(h.now?.side).toBe(0); expect(feed(h, true, false, 900)).toBe(0); feed(h, false, false, 100); expect(feed(h, false, true, 1500)).toBe(1); });
  it("ignores a hand that was already up when the question came, and both hands together", () => { const h = new HandPick(); expect(feed(h, true, false, 4000)).toBeNull(); feed(h, false, false, 100); expect(feed(h, true, true, 4000)).toBeNull(); });
  it("does not answer twice with one hand", () => { const h = new HandPick(); feed(h, false, false, 100); expect(feed(h, true, false, 1500)).toBe(0); expect(feed(h, true, false, 4000)).toBeNull(); });
  it("ignores hidden hands, no player, and hands held at the chest in a squat", () => {
    const h = new HandPick(), b = pose(true, false); b.lWri.v = 0.2; feed(h, false, false, 100); for (let i = 0; i < 90; i++) expect(h.next(b, 33)).toBeNull(); expect(h.next(null, 33)).toBeNull();
    for (let i = 0; i < 90; i++) expect(h.next(shapeToBody(buildShape(mix(SPECS.stand, SPECS.squatB, 1), S)), 33)).toBeNull();
  });
});
