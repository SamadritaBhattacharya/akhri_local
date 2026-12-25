// Dev tool: films the 3D hero, then plays the film to the real camera mode as a fake webcam.
import puppeteer from "puppeteer-core"; import { writeFileSync } from "node:fs";
const [out] = process.argv.slice(2), URL = process.env.URL ?? "http://localhost:3100";
const opts = (extra = []) => ({ executablePath: process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio", ...extra] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let b = await puppeteer.launch(opts()), p = await b.newPage(); await p.setViewport({ width: 640, height: 480 });
await p.goto(`${URL}/play?sample=1&leg=${process.env.LEG ?? 0}`); await p.waitForSelector("canvas"); await p.addStyleTag({ content: "main>*:not(:first-child){display:none!important}" });
const shots = [], c = await p.createCDPSession(); c.on("Page.screencastFrame", (f) => { shots.push([f.metadata.timestamp, Buffer.from(f.data, "base64")]); void c.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
await c.send("Page.startScreencast", { format: "jpeg", quality: 85 }); await wait(14000); await c.send("Page.stopScreencast"); await b.close();
const film = []; const t0 = shots[0][0], n = Math.floor((shots.at(-1)[0] - t0) * 30); for (let i = 0, k = 0; i < n; i++) { while (k + 1 < shots.length && shots[k + 1][0] - t0 <= i / 30) k++; film.push(shots[k][1]); }
writeFileSync(`${out}/cam.mjpeg`, Buffer.concat(film)); writeFileSync(`${out}/cam.jpg`, film[60]); console.log("filmed", shots.length, "frames,", (n / 30).toFixed(1), "s");
b = await puppeteer.launch(opts(["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${out}/cam.mjpeg`])); p = await b.newPage(); await p.setViewport({ width: 1440, height: 810 });
const hosts = new Set(), errs = new Set(); p.on("request", (r) => { if (/^http/.test(r.url())) hosts.add(new globalThis.URL(r.url()).host); }); p.on("pageerror", (e) => errs.add(String(e))); p.on("console", (m) => { if (m.type() === "error") errs.add(m.text().slice(0, 200)); });
await p.goto(`${URL}/play`); await p.evaluate(() => localStorage.setItem("akhri.prefs", JSON.stringify({ level: "normal", sore: [], quiet: true, gentle: false, cleared: "yes", doctorOk: false }))); await p.reload(); await wait(800);
await p.evaluate(() => [...document.querySelectorAll("button")].find((x) => x.textContent === "Board the train").click());
for (let i = 0; i < 9; i++) { await wait(3000); await p.screenshot({ path: `${out}/cam-${i}.png` }); console.log(await p.evaluate(() => (document.querySelector("[role=status]")?.textContent ?? "") + " | " + [...document.querySelectorAll("[role=img]")].map((x) => x.getAttribute("aria-label")).join(", "))); }
console.log("fps", await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t > 2000) r(Math.round(n / 2)); else requestAnimationFrame(f); }; f(); })), "hosts contacted:", [...hosts].join(" "), "errors:", [...errs].join(" / ") || "none");
await b.close();
