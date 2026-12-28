// Dev tool: plays the sample story in real Chrome and takes a picture of every scene. node scripts/story.mjs <outDir> <width> <height> <chapter> <picks, like 01> [block, like jolt|recast|effekseer]
import puppeteer from "puppeteer-core";
const [out, w = "1440", h = "810", ch = "0", picks = "0", block = "", secs = "75", q = ""] = process.argv.slice(2), base = process.env.URL ?? "http://localhost:3100";
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, protocolTimeout: 60000, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const p = await b.newPage(); await p.setViewport({ width: +w, height: +h }); const seen = new Set(), log = (s) => { if (!seen.has(s)) { seen.add(s); console.log(s); } };
p.on("console", (m) => { if (m.type() !== "log" && m.type() !== "info") log(`${m.type()} ${m.text().slice(0, 300)}`); }); p.on("pageerror", (e) => log(`PAGEERROR ${String(e).slice(0, 500)}`));
await p.setRequestInterception(true);
p.on("request", (r) => { const u = r.url(); if (u.includes("/api/")) { log(`API ${u}`); return void r.respond({ status: 200, contentType: "application/json", body: "{}" }); } if (block && new RegExp(block, "i").test(u)) { log(`blocked ${u}`); return void r.abort(); } void r.continue(); });
const t0 = Date.now(); await p.goto(`${base}/play?story=1&ch=${ch}${q ? `&q=${q}` : ""}`, { waitUntil: "load", timeout: 90000 });
let last = "", n = 0, choices = 0, still = 0; const end = Date.now() + secs * 1000;
while (Date.now() < end) {
  const s = await p.evaluate(() => { const t = document.querySelector(".tale"), g = (x) => t?.querySelector(x)?.textContent ?? ""; return { key: document.querySelector(".tale-end") ? "END" : t ? g(".tale-title h1") || g(".sub") || (t.querySelector(".reply") ? "CHOICE" : t.querySelector(".count") ? "WORK" : "READY") : "WAIT", n: t?.querySelector(".count")?.textContent ?? "" }; });
  if (s.key !== last || (s.key === "WORK" && ++still % 9 === 0)) { last = s.key; await new Promise((r) => setTimeout(r, s.key === "WORK" ? 100 : 1100)); const name = `${w}-${ch}${picks}-${String(n++).padStart(2, "0")}`; await p.screenshot({ path: `${out}/${name}.png` }); console.log(((Date.now() - t0) / 1000).toFixed(1), name, s.key.slice(0, 70), s.n); }
  if (s.key === "CHOICE") { const i = +(picks[Math.min(choices++, picks.length - 1)]); await p.evaluate((i) => document.querySelectorAll(".tale .reply")[i]?.click(), i); }
  if (process.env.SKIP) await p.evaluate(() => document.querySelector(".tale [data-skip-job]")?.click()); // SKIP=1 walks past every job, to reach the "passenger" ending
  if (s.key === "END") break; await new Promise((r) => setTimeout(r, 350));
}
console.log("fps", await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(), f = () => { n++; if (performance.now() - t > 2000) r(Math.round(n / 2)); else requestAnimationFrame(f); }; f(); })));
await b.close();
