// Dev tool: screenshots of the landing page. node scripts/shots.mjs <outDir> [width] [height] [shots,comma]
import puppeteer from "puppeteer-core";
const [out, w = "1440", h = "810", list = "0,1,2,3,4,s,5"] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const p = await b.newPage(); await p.setViewport({ width: +w, height: +h });
p.on("console", (m) => { if (m.type() === "error" || m.type() === "warn") console.log(m.type(), m.text().slice(0, 300)); }); p.on("pageerror", (e) => console.log("PAGEERROR", String(e).slice(0, 400)));
await p.goto((process.env.URL ?? "http://localhost:3100") + "/", { waitUntil: "load", timeout: 60000 }); await new Promise((r) => setTimeout(r, 4500));
for (const s of list.split(",")) {
  await p.evaluate((s) => { const el = document.querySelector(s === "s" ? "#sarvam" : `[data-shot="${s}"]`); const r = el.getBoundingClientRect(); window.scrollTo(0, s === "0" ? 0 : scrollY + r.top + (r.height - innerHeight) / 2); }, s);
  await new Promise((r) => setTimeout(r, 1500)); await p.screenshot({ path: `${out}/land-${w}-${s}.png` });
}
console.log("fps", await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t > 2000) r(Math.round(n / 2)); else requestAnimationFrame(f); }; f(); })), "overflow-x", await p.evaluate(() => document.documentElement.scrollWidth > innerWidth));
await b.close();
