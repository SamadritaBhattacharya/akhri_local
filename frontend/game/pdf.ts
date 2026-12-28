// The scorecard as a one-page PDF, made in the browser. The page is drawn on a canvas so every Indian script comes out right.
export type Card = {
  title: string; big: string; line: string; reps: number; repsLabel: string; stats: [string, string][]; badges: { text: string; color: string; ink?: string }[];
  excuse: string; excuseLabel: string; english: string; verdict: string; verdictLabel: string; foot: string;
  form: { clean: number; label: string; next: string; fixes: [fix: string, wrong: string, n: number][] } | null;
  today: { label: string; facts: [string, string][]; did: [string, string][] } | null;
};
const W = 1754, H = 1240, INK = "#10262b", YELLOW = "#ffc61a", PAPER = "#fbf4e6", DEEP = "#0c1c21", CREAM = "#f6ead6", GREEN = "#7df0c0", MAUVE = "#a3487f";

/** Wrap a JPEG in the smallest valid PDF: one A4 page holding one picture. */
export function pdfFromJpeg(jpg: Uint8Array, w: number, h: number): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], at: number[] = []; let size = 0;
  const add = (p: string | Uint8Array) => { const b = typeof p === "string" ? enc.encode(p) : p; parts.push(b); size += b.length; };
  const obj = (body: string) => { at.push(size); add(`${at.length} 0 obj\n${body}\nendobj\n`); };
  const page = w > h ? "841.89 595.28" : "595.28 841.89", draw = `q ${page.replace(" ", " 0 0 ")} 0 0 cm /P Do Q`; // A4, lying down for a wide picture
  add("%PDF-1.4\n");
  obj("<< /Type /Catalog /Pages 2 0 R >>");
  obj("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page}] /Resources << /XObject << /P 5 0 R >> >> /Contents 4 0 R >>`);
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

const picture = (src: string) => new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

/** The results page without its buttons: the train behind, the paper ticket on the left, the dark cards on the right. Always one page: a long card is drawn a little smaller. */
export async function scorecardPdf(d: Card): Promise<File> {
  const [train, logo] = await Promise.all([picture("/landing/still-lobby.webp"), picture("/logo.svg"), document.fonts.ready]);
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
  const box = (x: number, y: number, w: number, h: number, r: number, fill: string, edge = "") => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); if (edge) { c.strokeStyle = edge; c.lineWidth = 2; c.stroke(); } };
  const rows = (text: string, font: string, max: number, lines: number) => { c.font = font; return text ? wrap(c, text, max, lines) : []; };
  /** Rounded labels in a row, going on to the next row when full. Returns where the last one ends. */
  const pills = (list: { text: string; color: string; ink?: string }[], x: number, y: number, max: number, px: number) => {
    let at = x, top = y; const h = px * 1.75; c.font = `700 ${px}px ${khand}`;
    for (const b of list) { c.font = `700 ${px}px ${khand}`; const w = Math.min(max, c.measureText(b.text).width + px * 1.4); if (at > x && at + w > x + max) { at = x; top += h + 12; } box(at, top, w, h, h / 2, b.color); put(b.text, at + w / 2, top + h * 0.68, px, khand, b.ink ?? INK, w - px, "center"); at += w + 12; }
    return list.length ? top + h : y;
  };
  const X = 90, FULL = W - X * 2, GAP = 24, PAD = 48, DARK = "rgba(14,32,37,.88)", EDGE = "rgba(246,234,214,.2)";
  const right = d.form || d.today ? 640 : 0, left = FULL - (right ? right + GAP : 0), wide = left - PAD * 2, inner = right - 72;

  // How tall everything is, before anything is drawn.
  const quote = rows(d.excuse && `“${d.excuse}”`, `700 32px ${body}`, wide, 3), plain = rows(d.english, `400 25px ${body}`, wide, 2), said = rows(d.verdict, `700 32px ${body}`, wide, 3), lines = Math.ceil(d.stats.length / 4);
  const inside = 200 + 34 + lines * 122 + (quote.length ? 66 + quote.length * 43 + plain.length * 34 : 0), ticket = inside + PAD * 2 - 20, speech = said.length ? 76 + said.length * 43 : 0;
  const fixes = d.form?.fixes ?? [], formH = d.form ? 132 + (fixes.length ? 40 + fixes.length * 100 : 0) : 0;
  let chips = 0; if (d.today) { c.font = `700 30px ${khand}`; let at = 0; for (const [a, b] of d.today.did) { const w = Math.min(inner, c.measureText(`${a} ${b}`).width + 42); if (!chips || at + w > inner) { at = 0; chips++; } at += w + 12; } }
  const todayH = d.today ? 200 + chips * 64.5 : 0, tall = Math.max(ticket + (speech && speech + GAP), formH + todayH + (formH && todayH && GAP));

  const draw = (): number => {
    if (logo) c.drawImage(logo, X, 0, 96, 66); put("Akhri Local", X + 112, 50, 46, khand, CREAM, 500);
    put(d.big, X, 182, 108, modak, YELLOW, FULL / 2, "left", 400); put(d.title, X, 244, 48, khand, CREAM, FULL / 2);
    const top = Math.max(276, pills(d.badges, X + FULL / 2 + 40, 116, FULL / 2 - 40, 30) + 26);

    // The ticket, as tall as the cards beside it, with its notches
    const th = tall - (speech && speech + GAP), mid = top + th / 2;
    c.save(); c.beginPath(); c.rect(X - 2, top - 2, left + 4, th + 4); for (const x of [X, X + left]) { c.moveTo(x + 18, mid); c.arc(x, mid, 18, 0, Math.PI * 2); } c.clip("evenodd"); box(X, top, left, th, 34, PAPER); c.restore();
    let y = top + (th - inside) / 2; const digits = String(d.reps).padStart(2, "0").split("");
    digits.forEach((n, i) => { const bx = X + PAD + i * 138; box(bx, y, 126, 190, 14, "#14262a"); c.fillStyle = "#26383c"; c.beginPath(); c.roundRect(bx, y, 126, 95, [14, 14, 0, 0]); c.fill(); put(n, bx + 63, y + 153, 172, khand, PAPER, 118, "center"); c.fillStyle = "#050c0e"; c.fillRect(bx, y + 94, 126, 3); });
    put(d.repsLabel, X + PAD + digits.length * 138 + 18, y + 180, 58, khand, INK, wide - digits.length * 138 - 18);
    y += 234;
    d.stats.forEach(([v, l], i) => { const sx = X + PAD + (i % 4) * (wide / 4), sy = y + Math.floor(i / 4) * 122; put(v, sx, sy + 56, 66, khand, INK, wide / 4 - 16); put(l, sx, sy + 92, 32, khand, "#3d5156", wide / 4 - 16); });
    y += lines * 122;
    if (quote.length) {
      c.strokeStyle = "rgba(16,38,43,.35)"; c.lineWidth = 3; c.setLineDash([14, 12]); c.beginPath(); c.moveTo(X + PAD, y); c.lineTo(X + left - PAD, y); c.stroke(); c.setLineDash([]);
      put(d.excuseLabel, X + PAD, y + 42, 30, khand, MAUVE, wide); y += 84; c.textAlign = "left";
      c.font = `700 32px ${body}`; c.fillStyle = INK; for (const l of quote) { c.fillText(l, X + PAD, y); y += 43; }
      c.font = `400 25px ${body}`; c.fillStyle = "#444"; for (const l of plain) { c.fillText(l, X + PAD, y - 4); y += 34; }
    }
    if (speech) { const sy = top + th + GAP; box(X, sy, left, speech, 28, PAPER); put(d.verdictLabel, X + PAD, sy + 44, 30, khand, MAUVE, wide); c.font = `700 32px ${body}`; c.fillStyle = INK; c.textAlign = "left"; said.forEach((l, i) => c.fillText(l, X + PAD, sy + 86 + i * 43)); }

    // The cards on the right share any spare height
    const cx = X + left + GAP, x = cx + 36, spare = (tall - formH - todayH - (formH && todayH && GAP)) / (formH && todayH ? 2 : 1); let cy = top;
    if (d.form) {
      const f = d.form; box(cx, cy, right, formH + spare, 28, DARK, EDGE); put(`${f.clean}%`, x, cy + 64, 52, khand, YELLOW, 130); const pw = c.measureText(`${f.clean}%`).width; put(f.label, x + pw + 14, cy + 62, 44, khand, CREAM, inner - pw - 14);
      box(x, cy + 88, inner, 10, 5, "rgba(246,234,214,.18)"); if (f.clean) box(x, cy + 88, Math.max(10, (inner * f.clean) / 100), 10, 5, YELLOW);
      if (fixes.length) put(f.next, x, cy + 138, 26, body, "#c9c3b4", inner, "left", 400);
      fixes.forEach(([fix, wrong, n], i) => { const fy = cy + 158 + i * 100; box(x, fy, inner, 88, 16, "rgba(246,234,214,.09)"); put(fix, x + 22, fy + 40, 36, khand, GREEN, inner - 120); put(wrong, x + 22, fy + 70, 25, body, CREAM, inner - 120, "left", 400); put(`× ${n}`, x + inner - 22, fy + 56, 36, khand, YELLOW, 80, "right"); });
      cy += formH + spare + GAP;
    }
    if (d.today) {
      box(cx, cy, right, todayH + spare, 28, DARK, EDGE); put(d.today.label, x, cy + 60, 44, khand, CREAM, inner);
      d.today.facts.forEach(([v, l], i) => { const fx = x + (i * inner) / 3; put(v, fx, cy + 124, 56, khand, CREAM, inner / 3 - 12); put(l, fx, cy + 158, 29, khand, "#c9c3b4", inner / 3 - 12); });
      pills(d.today.did.map(([a, b]) => ({ text: `${a} ${b}`, color: "rgba(246,234,214,.13)", ink: CREAM })), x, cy + 184, inner, 30);
    }
    return top + tall;
  };

  const end = draw(), room = H - 140, k = Math.min(1, room / end), down = Math.max(0, Math.min(90, (room - end) / 2)); // once to measure, once for real
  c.fillStyle = DEEP; c.fillRect(0, 0, W, H);
  if (train) { const z = Math.max(W / train.width, H / train.height); c.drawImage(train, (W - train.width * z) / 2, (H - train.height * z) / 2, train.width * z, train.height * z); }
  const shade = c.createLinearGradient(0, 0, 0, H); shade.addColorStop(0, "rgba(8,20,24,.62)"); shade.addColorStop(1, "rgba(8,20,24,.88)"); c.fillStyle = shade; c.fillRect(0, 0, W, H);
  c.save(); c.translate((W * (1 - k)) / 2, 24 + down); c.scale(k, k); draw(); c.restore();
  put(d.line, W / 2, H - 62, 34, khand, YELLOW, W - 160, "center"); put(d.foot, W / 2, H - 24, 26, khand, CREAM, W - 160, "center");
  const jpg = await new Promise<Blob>((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("canvas"))), "image/jpeg", 0.92));
  // The time in the name keeps a new card from being mistaken for an older download.
  return new File([pdfFromJpeg(new Uint8Array(await jpg.arrayBuffer()), W, H)], `akhri-local-${new Date().toLocaleString("sv-SE").replace(/[ :]/g, "-")}.pdf`, { type: "application/pdf" });
}
