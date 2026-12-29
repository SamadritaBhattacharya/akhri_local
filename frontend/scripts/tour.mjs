// Dev tool: walks through "How to play" in real Chrome and takes a picture of every step. node scripts/tour.mjs <outDir> <width> <height> <ride|story|duo>
import puppeteer from "puppeteer-core";
const [out, w = "1440", h = "810", mode = "ride"] = process.argv.slice(2), base = process.env.URL ?? "http://localhost:3100", wait = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, protocolTimeout: 60000, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const p = await b.newPage(); await p.setViewport({ width: +w, height: +h }); p.on("pageerror", (e) => console.log(`PAGEERROR ${String(e).slice(0, 400)}`)); p.on("console", (m) => { if (m.type() === "error") console.log(m.text().slice(0, 300)); });
await p.setRequestInterception(true); p.on("request", (r) => (r.url().includes("/api/") ? r.respond({ status: 200, contentType: "application/json", body: "{}" }) : r.continue()));
await p.goto(`${base}/play?tour=${mode}`, { waitUntil: "load" }); await p.waitForSelector(".tour-card", { timeout: 40000 }); await wait(5000);
for (let i = 0; i < 12; i++) {
  await wait(1500); const s = await p.evaluate(() => { const r = (q) => { const e = document.querySelector(q); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round).join(","); }, c = document.querySelector(".tour-card"); return { title: document.querySelector("#tour-title")?.textContent, card: r(".tour-card"), light: r(".tour-light:not(.off)"), arrow: !!document.querySelector(".tour-arrow"), scrolls: c.scrollHeight > c.clientHeight + 1 }; });
  await p.screenshot({ path: `${out}/tour-${mode}-${w}-${String(i).padStart(2, "0")}.png` }); console.log(i, JSON.stringify(s));
  await p.click("[data-tour-next]"); await wait(100); if (!(await p.$(".tour-card"))) break;
}
await b.close();
