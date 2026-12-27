import { describe, expect, it } from "vitest";
import { EXAMPLES } from "./example";
import { LINES } from "./lines";
import { Signal } from "./signal";

describe("when the AI is offline", () => {
  it("no credits or a wrong key is an outage at once, and it is tried again later", () => { for (const s of [401, 402, 403]) { const x = new Signal(); x.failed(s, 0); expect(x.isDown(1)).toBe(true); expect(x.isDown(Signal.LONG + 1)).toBe(false); } });
  it("one slow answer is not an outage, two in a row are", () => { const x = new Signal(); x.failed(504, 0); expect(x.isDown(1)).toBe(false); x.failed(0, 10); expect(x.isDown(11)).toBe(true); expect(x.isDown(10 + Signal.SHORT)).toBe(false); });
  it("a good answer clears it", () => { const x = new Signal(); x.failed(503, 0); x.ok(); x.failed(503, 1); expect(x.isDown(2)).toBe(false); x.failed(402, 3); x.ok(); expect(x.isDown(4)).toBe(false); });
  it("the recordings open with a saved clip, take turns and end with the verdict", () => {
    for (const [name, beats] of Object.entries(EXAMPLES)) {
      expect("line" in beats[0] && !LINES[beats[0].line].device).toBe(true);
      beats.forEach((b, i) => expect(b.who === "player").toBe(i % 2 === 1));
      expect(beats.at(-1)).toHaveProperty("verdict", name === "seat" ? "Seat won!" : "Lie caught!");
    }
  });
});
