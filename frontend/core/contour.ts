// Finds the edge of a drawn shape, so the outline can be a neat row of dots instead of a thick band.
export type Dot = { x: number; y: number };
const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1]; // clockwise, starting to the right

/** Walks once around the outside of the first shape found from the top. `on` says if a pixel belongs to the shape. */
export function contour(on: (x: number, y: number) => boolean, w: number, h: number): Dot[] {
  let sx = -1, sy = -1;
  for (let y = 0; y < h && sx < 0; y++) for (let x = 0; x < w; x++) if (on(x, y)) { sx = x; sy = y; break; }
  if (sx < 0) return [];
  const out: Dot[] = [{ x: sx, y: sy }], inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && on(x, y);
  let x = sx, y = sy, d = 0;
  for (let n = 0; n < 8 * (w + h); n++) {
    let i = 0; for (; i < 8; i++) { const q = (d + 5 + i) % 8; if (inside(x + DX[q], y + DY[q])) { x += DX[q]; y += DY[q]; d = q; break; } }
    if (i === 8 || (x === sx && y === sy)) break;
    out.push({ x, y });
  }
  return out;
}
/** Rounds off the pixel steps. */
export function smooth(p: Dot[], reach = 3): Dot[] {
  const n = p.length; if (n < reach * 4) return p;
  return p.map((_, i) => { let x = 0, y = 0; for (let k = -reach; k <= reach; k++) { const q = p[(i + k + n) % n]; x += q.x; y += q.y; } return { x: x / (reach * 2 + 1), y: y / (reach * 2 + 1) }; });
}
/** Points the same distance apart all the way round. `at` is the place on the path, for its colour. */
export function spaced(p: Dot[], gap: number): (Dot & { at: number })[] {
  const n = p.length; if (n < 3) return [];
  const len = p.map((a, i) => Math.hypot(p[(i + 1) % n].x - a.x, p[(i + 1) % n].y - a.y)), total = len.reduce((a, b) => a + b, 0), count = Math.max(3, Math.round(total / gap)), step = total / count, out: (Dot & { at: number })[] = [];
  let i = 0, gone = 0;
  for (let k = 0; k < count; k++) { const want = k * step; while (i < n - 1 && gone + len[i] < want) gone += len[i++]; const f = len[i] ? (want - gone) / len[i] : 0, a = p[i], b = p[(i + 1) % n]; out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, at: i }); }
  return out;
}
