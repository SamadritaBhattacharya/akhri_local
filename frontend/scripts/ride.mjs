// Dev tool: plays the sample ride in real Chrome and takes pictures. node scripts/ride.mjs <outDir> <width> <height> <seconds>
import puppeteer from "puppeteer-core";
const [out, w = "1440", h = "810", secs = "40", leg = "0"] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const p = await b.newPage(); await p.setViewport({ width: +w, height: +h }); const seen = new Set();
const log = (s) => { if (!seen.has(s)) { seen.add(s); console.log(s); } };
let at = 0; p.on("request", (r) => { if (/argue|question/.test(r.url())) at = Date.now(); });
p.on("console", (m) => { if (m.type() !== "log" && m.type() !== "info") log(`${m.type()} ${m.text().slice(0, 300)}`); }); p.on("pageerror", (e) => log(`PAGEERROR ${String(e).slice(0, 400)}`));
p.on("response", (r) => { if (/argue|question/.test(r.url())) { const ms = Date.now() - at; void r.json().then((j) => { if (j.reply) j.reply.audio = j.reply.audio ? "yes" : "no"; console.log(ms + " ms", JSON.stringify(j)); }); } if (r.status() >= 400) log(`${r.status()} ${r.url()}`); });
await p.goto((process.env.URL ?? "http://localhost:3100") + "/play", { waitUntil: "load", timeout: 60000 }); await new Promise((r) => setTimeout(r, 1500));
await p.screenshot({ path: `${out}/ride-${w}-setup.png`, fullPage: true });
await p.goto((process.env.URL ?? "http://localhost:3100") + "/play?sample=1&leg=" + leg, { waitUntil: "load" });
for (let i = 0, t = Date.now(); Date.now() - t < +secs * 1000; i++) { await new Promise((r) => setTimeout(r, 4500)); await p.screenshot({ path: `${out}/ride-${w}-${leg}-${i}.png` }); }
console.log("fps", await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t > 2000) r(Math.round(n / 2)); else requestAnimationFrame(f); }; f(); })));
await b.close();
