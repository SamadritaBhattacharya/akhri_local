import { describe, expect, it } from "vitest";
import { SAMPLE_STAND as S, SPECS, buildShape, mix, shapeToBody, type Stand } from "./body";
import { FLOOR, HandPick, frameFor, glide, panFor, sceneFor, wholePicture } from "./frame";

const headOf = (s: Stand) => s.noseY - (s.shoY - s.noseY);
const scaled = (k: number, footY = S.footY): Stand => { const f = (y: number) => footY + (y - S.footY) * k; return { ...S, footY, kneeY: f(S.kneeY), hipY: f(S.hipY), shoY: f(S.shoY), noseY: f(S.noseY), leg: S.leg * k, torso: S.torso * k, arm: S.arm * k }; };

describe("the player stays between the station board and the panel", () => {
  it.each([["laptop", 0.17, FLOOR], ["two rows of messages", 0.32, FLOOR], ["talk panel open", 0.17, 0.52], ["small window", 0.3, 0.5]])("%s", (_, top, bottom) => {
    for (const s of [S, scaled(1.1, 0.95), scaled(0.6), scaled(0.45, 0.8)]) for (const arms of [false, true]) {
      const v = frameFor(s, top, bottom, arms);
      expect(v.y + headOf(s) * v.z).toBeGreaterThanOrEqual(top - 0.001); expect(v.y + s.footY * v.z).toBeLessThanOrEqual((bottom === FLOOR ? 0.99 : bottom) + 0.001); // with nothing at the bottom, feet at the very edge of the camera go to the edge of the screen
      expect(v.z).toBeGreaterThan(0.15); expect(v.z).toBeLessThanOrEqual(1.3);
    }
  });
  it("puts the camera's bottom edge at the bottom of the screen when the feet are cut off", () => { const s = scaled(1.2, 1.1), v = frameFor(s, 0.17, FLOOR); expect(v.y + v.z).toBeCloseTo(1); expect(v.y + headOf(s) * v.z).toBeGreaterThanOrEqual(0.169); });
  it("survives a panel that covers everything and a player who is much too close", () => { for (const v of [frameFor(S, 0.9, 0.1), frameFor(scaled(3, 2), 0.2, 0.5), frameFor(scaled(0.02), 0.2, FLOOR)]) { expect(Number.isFinite(v.z + v.y)).toBe(true); expect(v.z).toBeGreaterThan(0.15); } });
  it("shows the whole picture before measuring, and leaves the train alone without a panel", () => { const v = wholePicture(0.2); expect(v.y + v.z).toBeCloseTo(1); expect(sceneFor(0.17, FLOOR)).toEqual({ z: 1, y: 0 }); expect(sceneFor(0.17, 0.55).z).toBeLessThan(1); });
  it("follows a player who stands to one side on a narrow phone, and leaves a laptop alone", () => {
    expect(panFor({ ...S, cx: 0.9 }, 1.333, 0.75, 2)).toBeCloseTo(0);
    for (const cx of [0.2, 0.667, 1.1]) { const x = panFor({ ...S, cx }, 1.333, 0.62, 0.46), at = (cx - 1.333 / 2) * 0.62 + x; expect(Math.abs(at) + (S.shoW / 2) * 0.62).toBeLessThanOrEqual(0.23); }
    expect(panFor({ ...S, cx: 1 }, 1.333, 1.2, 0.3)).toBeCloseTo(-(1 - 1.333 / 2) * 1.2); // no room at all: right in the middle
  });
  it("moves smoothly and arrives", () => { let v = { z: 1, y: 0 }; const to = { z: 0.5, y: 0.2 }; const first = glide(v, to, 16); expect(first.z).toBeGreaterThan(0.9); for (let i = 0; i < 200; i++) v = glide(v, to, 16); expect(v.z).toBeCloseTo(0.5); });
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
