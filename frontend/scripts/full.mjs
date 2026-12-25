// Dev tool: plays the whole sample ride to the scorecard and logs every AI round. node scripts/full.mjs <outDir> [leg]. PLAY_LANG=ta-IN picks a language, STOP=120 ends early.
import puppeteer from "puppeteer-core";
const out = process.argv[2], b = await puppeteer.launch({ executablePath: process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const p = await b.newPage(); await p.setViewport({ width: 1440, height: 810 });
const t0 = Date.now(), at = new Map(), say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + "s", ...a);
p.on("pageerror", (e) => say("PAGEERROR", String(e).slice(0, 300)));
p.on("request", (r) => at.set(r, Date.now()));
p.on("response", async (r) => { if (r.status() >= 400) say(r.status(), r.url()); if (/api\/(argue|question|shout|perform|talk|roast|command|english)/.test(r.url())) { const j = await r.json().catch(() => ({})); if (j.reply) j.reply.audio = j.reply.audio ? "yes" : "no"; say(Date.now() - at.get(r.request()) + " ms", JSON.stringify(j)); await p.screenshot({ path: `${out}/full-ai-${Math.round((Date.now() - t0) / 1000)}.png` }); } });
if (process.env.PLAY_LANG) await p.evaluateOnNewDocument((lang) => localStorage.setItem("akhri.prefs", JSON.stringify({ lang })), process.env.PLAY_LANG);
await p.goto((process.env.URL ?? "http://localhost:3100") + "/play?sample=1&leg=" + (process.argv[3] ?? 0));
let last = ""; for (let i = 0; Date.now() - t0 < 560000; i++) {
  await new Promise((r) => setTimeout(r, 2000));
  const s = await p.evaluate(() => ({ canvas: !!document.querySelector("canvas"), text: document.body.innerText.replace(/\s+/g, " ").slice(0, 260) }));
  if (!s.canvas && i > 3) { say("END", s.text); await new Promise((r) => setTimeout(r, 1500)); await p.screenshot({ path: `${out}/full-card.png`, fullPage: true });
    const c = await p.createCDPSession(); await c.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: out.replaceAll("/", "\\") });
    await p.evaluate(() => [...document.querySelectorAll(".btn-paper")].at(-1).click()); await new Promise((r) => setTimeout(r, 2500)); say("PDF asked for"); break; }
  if (process.env.STOP && Date.now() - t0 > process.env.STOP * 1000) break;
  if (i % 12 === 0 && s.text !== last) { last = s.text; say(s.text); await p.screenshot({ path: `${out}/full-${i}.png` }); }
}
await b.close();
