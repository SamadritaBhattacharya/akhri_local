import { describe, expect, it } from "vitest";
import { TOUR, arrowPath, placeCard, shotAt, stepsFor, type Box, type Mode, type StepId } from "./tour";

const over = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
describe("how to play", () => {
  it("starts and ends the same way, keeps every text short, and skips what is known", () => {
    for (const m of ["ride", "story", "duo"] as Mode[]) {
      expect(TOUR[m][0].id).toBe("hello"); expect(TOUR[m].at(-1)!.id).toBe("ready"); expect(TOUR[m].length).toBeLessThanOrEqual(11);
      for (const s of TOUR[m]) expect(s.text.split(" ").length, s.id).toBeLessThanOrEqual(30);
      expect(stepsFor(m, true).some((s) => s.basics)).toBe(false); expect(stepsFor(m, true).length).toBeLessThan(TOUR[m].length);
    }
  });
  it("shows the mistake at once, then the fixed rep that counts", () => {
    const bad = shotAt("wrong", 100, "normal"), good = shotAt("wrong", 6600, "normal"); expect(bad.wrong).toBe("low"); expect(good.wrong).toBeNull();
    expect(bad.game.task).toMatchObject({ done: 3 }); expect(good.game.task).toMatchObject({ done: 4 });
  });
  it("turns the shape green one arm at a time", () => {
    const ok = (ms: number) => Object.values(shotAt("shape", ms, "normal").game.ok); expect(ok(0).every(Boolean)).toBe(false); expect(ok(2000).some((v, i) => v !== ok(0)[i])).toBe(true); expect(ok(4000).every(Boolean)).toBe(true);
  });
  it("lets the player do the practice rep", () => { expect(shotAt("cue", 0, "normal", 0.5).game.depth).toBe(0.5); expect(shotAt("cue", 0, "normal", 1, 2).game.counter.hit).toBe(true); });
  it("has a film for every step at any time", () => { for (const s of [...TOUR.ride, ...TOUR.story, ...TOUR.duo]) for (let ms = 0; ms < 20000; ms += 370) expect(shotAt(s.id as StepId, ms, "beast").spec).toBeTruthy(); });
  it("keeps the card on the screen, and off the part it explains when there is room", () => {
    for (const screen of [{ w: 1440, h: 810 }, { w: 1024, h: 768 }, { w: 390, h: 844 }, { w: 360, h: 640 }, { w: 844, h: 390 }]) {
      const card = { w: Math.min(384, screen.w - 32), h: 230 };
      for (const hole of [null, { x: 10, y: 10, w: 200, h: 80 }, { x: screen.w - 230, y: screen.h - 160, w: 220, h: 150 }, { x: screen.w * 0.3, y: screen.h * 0.15, w: screen.w * 0.4, h: screen.h * 0.8 }]) {
        const p = placeCard(hole, card, screen), box = { ...p, ...card }; expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x + card.w).toBeLessThanOrEqual(screen.w); expect(p.y).toBeGreaterThanOrEqual(0);
        if (hole && p.side !== "over") { expect(over(box, hole)).toBe(false); expect(arrowPath(hole, p, card)).toMatch(/^M/); }
      }
    }
  });
});
