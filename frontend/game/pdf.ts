// The scorecard as a one-page PDF, made in the browser. The page is drawn on a canvas so every Indian script comes out right.
export type Card = { title: string; big: string; line: string; reps: number; repsLabel: string; stats: [string, string][]; excuse: string; excuseLabel: string; english: string; foot: string; sample: string };
const W = 1240, H = 1754, INK = "#10262b", YELLOW = "#ffc61a", PAPER = "#fbf4e6", DEEP = "#0f3f45", MAUVE = "#a3487f";

/** Wrap a JPEG in the smallest valid PDF: one A4 page holding one picture. */
export function pdfFromJpeg(jpg: Uint8Array, w: number, h: number): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], at: number[] = []; let size = 0;
  const add = (p: string | Uint8Array) => { const b = typeof p === "string" ? enc.encode(p) : p; parts.push(b); size += b.length; };
  const obj = (body: string) => { at.push(size); add(`${at.length} 0 obj\n${body}\nendobj\n`); };
  const draw = "q 595.28 0 0 841.89 0 0 cm /P Do Q";
  add("%PDF-1.4\n");
  obj("<< /Type /Catalog /Pages 2 0 R >>");
  obj("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /P 5 0 R >> >> /Contents 4 0 R >>");
  obj(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  at.push(size); add(`5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); add(jpg); add("\nendstream\nendobj\n");
  const xref = size;
  add(`xref\n0 6\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
}

function wrap(c: CanvasRenderingContext2D, text: string, max: number, lines: number): string[] {
  const out: string[] = []; let row = "";
  for (const word of text.split(/\s+/)) { const next = row ? `${row} ${word}` : word; if (row && c.measureText(next).width > max) { out.push(row); row = word; } else row = next; }
  if (row) out.push(row);
  return out.length > lines ? [...out.slice(0, lines - 1), `${out[lines - 1]}…`] : out;
}

export async function scorecardPdf(d: Card): Promise<File> {
  await document.fonts.ready;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d")!, css = getComputedStyle(document.body);
  const probe = (cls: string) => { const e = document.createElement("span"); e.className = cls; document.body.append(e); const f = getComputedStyle(e).fontFamily; e.remove(); return f; };
  const khand = probe("khand") || css.fontFamily, modak = probe("modak") || khand, body = css.fontFamily;
  /** Shrinks to fit, so a long translation never runs off the page. */
  const put = (s: string, x: number, y: number, px: number, font: string, color: string, max: number, align: CanvasTextAlign = "left", weight = 700) => {
    c.textAlign = align; c.fillStyle = color; let n = px;
    do { c.font = `${weight} ${n}px ${font}`; n -= 2; } while (c.measureText(s).width > max && n > 16);
    c.fillText(s, x, y);
  };
  c.fillStyle = DEEP; c.fillRect(0, 0, W, H);
  c.fillStyle = INK; c.fillRect(0, 0, W, 150); put("आख़री लोकल", 80, 102, 72, khand, YELLOW, 620); put("AKHRI LOCAL", W - 80, 98, 46, khand, PAPER, 420, "right");
  put(d.big, 80, 370, 190, modak, YELLOW, W - 160, "left", 400);
  put(d.title, 80, 465, 62, khand, PAPER, W - 160);
  if (d.sample) put(d.sample, 80, 525, 36, khand, "#e9b7d3", W - 160);
  const x = 80, y = 570, w = W - 160, h = 960;
  c.fillStyle = PAPER; c.beginPath(); c.roundRect(x, y, w, h, 30); c.fill();
  c.fillStyle = DEEP; for (const cx of [x, x + w]) { c.beginPath(); c.arc(cx, y + 600, 30, 0, 7); c.fill(); }
  c.strokeStyle = INK; c.lineWidth = 4; c.setLineDash([16, 14]); c.beginPath(); c.moveTo(x + 50, y + 600); c.lineTo(x + w - 50, y + 600); c.stroke(); c.setLineDash([]);
  String(d.reps).padStart(3, "0").split("").forEach((n, i) => {
    const bx = x + 60 + i * 146; c.fillStyle = INK; c.beginPath(); c.roundRect(bx, y + 70, 134, 210, 16); c.fill();
    put(n, bx + 67, y + 240, 190, khand, YELLOW, 130, "center"); c.fillStyle = "rgba(255,255,255,.18)"; c.fillRect(bx, y + 173, 134, 4);
  });
  put(d.repsLabel, x + 60, y + 350, 54, khand, INK, 440);
  d.stats.forEach(([v, l], i) => { const sx = x + 570 + (i % 2) * 255, sy = y + 130 + Math.floor(i / 2) * 122; put(v, sx, sy, 80, khand, INK, 235); put(l, sx, sy + 40, 32, khand, INK, 235); });
  if (d.excuse) {
    put(d.excuseLabel, x + 60, y + 665, 40, khand, MAUVE, w - 120);
    c.font = `700 40px ${body}`; let ty = y + 725;
    c.textAlign = "left"; c.fillStyle = INK; for (const l of wrap(c, `“${d.excuse}”`, w - 120, 3)) { c.fillText(l, x + 60, ty); ty += 54; }
    if (d.english) { c.font = `400 32px ${body}`; c.fillStyle = "#444"; for (const l of wrap(c, d.english, w - 120, 2)) { c.fillText(l, x + 60, ty); ty += 42; } }
  } else put(d.line, x + 60, y + 750, 46, khand, INK, w - 120);
  put(d.foot, W / 2, 1640, 40, khand, PAPER, W - 160, "center");
  const jpg = await new Promise<Blob>((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("canvas"))), "image/jpeg", 0.92));
  return new File([pdfFromJpeg(new Uint8Array(await jpg.arrayBuffer()), W, H)], "akhri-local-scorecard.pdf", { type: "application/pdf" });
}
