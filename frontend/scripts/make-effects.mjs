// Writes our own Effekseer effects for Story Mode: node scripts/make-effects.mjs. Sizes are metres, times are frames at 60 a second.
// The layout follows version 7 of the .efk format, read from Effekseer's open source loader (MIT).
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
const OUT = "public/effekseer/";

/** A tiny grey-to-alpha picture, so there is nothing to download from anywhere. */
function png(name, n, alpha) {
  const raw = Buffer.alloc(n * (n * 4 + 1)); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * (n * 4 + 1) + 1 + x * 4; raw[i] = raw[i + 1] = raw[i + 2] = 255; raw[i + 3] = Math.round(255 * Math.max(0, Math.min(1, alpha((x + 0.5) / n * 2 - 1, (y + 0.5) / n * 2 - 1)))); }
  const table = Array.from({ length: 256 }, (_, k) => { for (let i = 0; i < 8; i++) k = k & 1 ? 0xedb88320 ^ (k >>> 1) : k >>> 1; return k >>> 0; });
  const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]); let c = ~0; for (const v of b) c = table[(c ^ v) & 255] ^ (c >>> 8); const o = Buffer.alloc(b.length + 8); o.writeUInt32BE(data.length); b.copy(o, 4); o.writeUInt32BE(~c >>> 0, b.length + 4); return o; };
  const head = Buffer.alloc(13); head.writeUInt32BE(n); head.writeUInt32BE(n, 4); head[8] = 8; head[9] = 6;
  writeFileSync(OUT + name, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
}

const int = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeInt32LE(x, i * 4)); return b; };
const flt = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeFloatLE(x, i * 4)); return b; };
const text = (s) => Buffer.concat([int(s.length + 1), Buffer.from(s + "\0", "utf16le")]);
const range = ([min, max]) => flt(max, min), box = ([min, max]) => flt(...max, ...min), ZERO = [[0, 0, 0], [0, 0, 0]];
const colour = ([min, max], hsv) => Buffer.from([hsv ? 1 : 0, 0, ...max, ...min]);

/** One emitter of flat pictures. `at`, `speed` and `pull` are [min, max] corners. */
function sprites({ n, life, every, after = 0, at = ZERO, speed = ZERO, pull = ZERO, spin, size = [1, 1], grow = [0, 0], w, h, from, to, hsv = false, add = true, face = 0, picture = 0, fadeIn = 0 }) {
  return Buffer.concat([
    int(2), int(44, n, 1, 1, 1, 1, 0, 0, life[1], life[0]), flt(every, after),
    int(1, 72), box(at), box(speed), box(pull), int(0, 0), // moves, with nothing pulling from outside
    spin ? Buffer.concat([int(1, 72), box(spin.at), box(spin.speed), box(ZERO)]) : Buffer.concat([int(0, 12), flt(0, 0, 0)]),
    int(3, 24), range(size), range(grow), range([0, 0]),
    int(0, 0), box(ZERO),
    int(picture, add ? 2 : 1, 1, 0, 1, 0), // tested against the coach, so sparks go behind things
    fadeIn ? Buffer.concat([int(1), flt(fadeIn, 0, 0, 1)]) : int(0), int(0), int(0),
    int(2, 0, face), int(2), colour(from, hsv), colour(to, hsv), flt(0, 0, 1), int(0),
    int(1), flt(-w / 2, -h / 2, w / 2, -h / 2, -w / 2, h / 2, w / 2, h / 2),
    int(0), int(0),
  ]);
}
function effect(name, pictures, nodes) {
  const file = Buffer.concat([Buffer.from("SKFE"), int(7, pictures.length), ...pictures.map(text), int(0, 0), flt(1), int(-1, nodes.length), ...nodes.map(sprites)]);
  writeFileSync(OUT + name, file); console.log(name, file.length, "bytes");
}

mkdirSync(OUT, { recursive: true });
png("dot.png", 32, (x, y) => (1 - Math.hypot(x, y)) ** 1.6); png("puff.png", 64, (x, y) => (1 - Math.hypot(x, y)) ** 1.2 * (0.75 + 0.25 * Math.sin(x * 9 + Math.sin(y * 7) * 2))); png("petal.png", 32, (x, y) => (Math.abs(x) < 0.75 * (1 - y * y * 0.7) && Math.abs(y) < 0.92 ? 1 : 0));

// Steel on steel: long hot streaks that fall and bounce light, a flicker at the wheel, thin smoke.
effect("sparks.efk", ["dot.png", "puff.png"], [
  { n: 420, life: [14, 36], every: 0.2, at: [[-0.05, 0, -0.05], [0.05, 0.03, 0.05]], speed: [[-0.03, 0.012, 0.05], [0.03, 0.085, 0.24]], pull: [[0, -0.0042, 0], [0, -0.003, 0]], size: [0.6, 1.3], w: 0.026, h: 0.26, from: [[255, 210, 120, 255], [255, 250, 215, 255]], to: [[255, 60, 5, 0], [255, 120, 20, 0]], face: 4 },
  { n: 90, life: [2, 4], every: 1, size: [0.5, 1.4], w: 0.5, h: 0.5, from: [[255, 150, 50, 120], [255, 200, 110, 200]], to: [[255, 90, 10, 0], [255, 120, 20, 0]] },
  { n: 26, life: [40, 70], every: 3.4, speed: [[-0.004, 0.006, 0.01], [0.004, 0.014, 0.035]], size: [0.5, 0.9], grow: [0.012, 0.022], w: 0.4, h: 0.4, from: [[120, 115, 110, 22], [150, 145, 140, 40]], to: [[90, 90, 90, 0], [110, 110, 110, 0]], add: false, picture: 1, fadeIn: 8 },
]);
// Platform dust pushed up when the train stops.
effect("dust.efk", ["puff.png", "dot.png"], [
  { n: 46, life: [70, 130], every: 1.6, at: [[-1.5, 0, -3], [1.5, 0.1, 3]], speed: [[-0.007, 0.0015, -0.004], [0.007, 0.007, 0.004]], size: [0.5, 1.1], grow: [0.004, 0.011], w: 0.7, h: 0.5, from: [[150, 128, 98, 26], [205, 180, 140, 58]], to: [[150, 130, 100, 0], [190, 170, 140, 0]], add: false, fadeIn: 14 },
  { n: 70, life: [60, 120], every: 1, at: [[-1.4, 0.2, -3], [1.4, 1.8, 3]], speed: [[-0.003, -0.001, -0.003], [0.003, 0.002, 0.003]], size: [0.5, 1.2], w: 0.02, h: 0.02, from: [[255, 210, 140, 60], [255, 235, 190, 150]], to: [[255, 200, 130, 0], [255, 200, 130, 0]], picture: 1, fadeIn: 14 },
]);
// Marigold petals and paper from the ceiling, and warm sparkles. It starts above and behind the player, never on them.
effect("cheer.efk", ["petal.png", "dot.png"], [
  { n: 220, life: [130, 210], every: 0.55, at: [[-1.6, 2.35, -4.5], [1.6, 2.5, -0.4]], speed: [[-0.006, -0.012, -0.004], [0.006, -0.002, 0.004]], pull: [[0, -0.00012, 0], [0, -0.00004, 0]], spin: { at: [[0, 0, 0], [6, 6, 6]], speed: [[-0.09, -0.09, -0.06], [0.09, 0.09, 0.06]] }, size: [0.7, 1.4], w: 0.045, h: 0.06, from: [[8, 215, 230, 255], [32, 255, 255, 255]], to: [[8, 215, 230, 200], [32, 255, 255, 200]], hsv: true, add: false, face: 2 },
  { n: 90, life: [110, 180], every: 1.4, at: [[-1.6, 2.35, -4.5], [1.6, 2.5, -0.4]], speed: [[-0.008, -0.012, -0.004], [0.008, -0.004, 0.004]], spin: { at: [[0, 0, 0], [6, 6, 6]], speed: [[-0.14, -0.14, -0.1], [0.14, 0.14, 0.1]] }, w: 0.03, h: 0.07, from: [[0, 160, 235, 255], [255, 220, 255, 255]], to: [[0, 160, 235, 220], [255, 220, 255, 220]], hsv: true, add: false, face: 2 },
  { n: 120, life: [24, 54], every: 1.1, at: [[-1.6, 0.6, -4.5], [1.6, 2.4, -0.6]], speed: [[-0.002, 0.001, -0.002], [0.002, 0.005, 0.002]], size: [0.5, 1.5], w: 0.05, h: 0.05, from: [[255, 205, 90, 230], [255, 240, 180, 255]], to: [[255, 140, 30, 0], [255, 180, 60, 0]], picture: 1, fadeIn: 6 },
]);
