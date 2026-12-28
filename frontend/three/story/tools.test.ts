import { describe, expect, it } from "vitest";
import { COACH, DOOR_Z, PLATFORM, makeWalkers, type Ground } from "./nav";
import { TRAY, TRUNK, makeTray } from "./tray";

const inside = (g: Ground, x: number, z: number, room = 0.1) => g.blocks.some(([bx, bz, hx, hz]) => Math.abs(x - bx) < hx + room && Math.abs(z - bz) < hz + room);
describe("the tools of story mode", () => {
  it("jolt: ladoos rest, slide when the train brakes, and never leave the box", async () => {
    const t = await makeTray(), o = new Float32Array(7);
    for (let i = 0; i < 120; i++) t.step(1 / 60, 0, 0); t.read(12, o); expect(Math.abs(o[0])).toBeLessThan(0.02); expect(o[1]).toBeCloseTo(0, 1);
    const rest = o[2]; for (let i = 0; i < 40; i++) t.step(1 / 60, 0, 6); t.read(12, o); expect(o[2]).toBeLessThan(rest - 0.02);
    for (let k = 0; k < 12; k++) { t.knock(1.4); for (let i = 0; i < 50; i++) t.step(1 / 60, Math.sin(i) * 6, Math.cos(k) * 6); }
    for (let i = 0; i < 180; i++) t.step(1 / 60, 0, 0);
    t.read(12, o); const [x, y, z] = o; expect(Math.abs(x)).toBeLessThan(TRUNK.x); expect(y).toBeLessThan(0.1);
    for (let i = 0; i < 12; i++) { t.read(i, o); expect(Math.hypot(o[0] - x, o[2] - z), `ladoo ${i}`).toBeLessThan(Math.hypot(TRAY.x, TRAY.z) + 0.08); }
    t.drop(3); t.back(3); t.drop(5); t.step(1 / 60, 0, 0); t.dispose();
  });
  it("jolt: a wedged box stays put", async () => {
    const t = await makeTray(), o = new Float32Array(7); t.grip(true); for (let i = 0; i < 30; i++) t.step(1 / 60, 0, 0); t.read(12, o); const z = o[2];
    for (let i = 0; i < 60; i++) t.step(1 / 60, 0, 6); t.read(12, o); expect(Math.abs(o[2] - z)).toBeLessThan(0.03); t.dispose();
  });
  it("recast: people reach their places without walking through benches or the player", async () => {
    const w = await makeWalkers(COACH), to = [[-0.62, 0.1], [0.7, 0.35], [0.5, -2.75], [-0.75, -1.3], [0.2, -5]], ids = to.map((_, i) => w.add((i % 2 ? 0.4 : -0.4), -10 + i * 0.6, 1.3));
    ids.forEach((id, i) => w.go(id, to[i][0], to[i][1]));
    for (let i = 0; i < 60 * 14; i++) { w.step(1 / 60); for (const id of ids) { const p = w.at(id); expect(inside(COACH, p.x, p.z, 0.08), `walker ${id} at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`).toBe(false); } }
    ids.forEach((id, i) => { const p = w.at(id); expect(Math.hypot(p.x - to[i][0], p.z - to[i][1]), `walker ${id}`).toBeLessThan(0.45); }); w.dispose();
  });
  it("recast: people leave the train through the door", async () => {
    const w = await makeWalkers(PLATFORM), id = w.add(-0.6, DOOR_Z - 2.5, 1.3); w.go(id, -4, DOOR_Z + 3); let crossed = 0;
    for (let i = 0; i < 60 * 12; i++) { const a = w.at(id); w.step(1 / 60); const b = w.at(id); if (a.x > -1.5 && b.x <= -1.5) { crossed++; expect(Math.abs(b.z - DOOR_Z)).toBeLessThan(0.65); } }
    expect(crossed).toBe(1); const p = w.at(id); expect(Math.hypot(p.x + 4, p.z - DOOR_Z - 3)).toBeLessThan(0.4); w.dispose();
  });
});
