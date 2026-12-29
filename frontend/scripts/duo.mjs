// Dev tool: two friends play a whole match in two real Chrome windows. node scripts/duo.mjs film <outDir> <port> | node scripts/duo.mjs play <outDir> <port> [seconds] [block, to forbid the direct line]
import puppeteer from "puppeteer-core"; import { existsSync, writeFileSync } from "node:fs";
const [what, out, port = "8123", secs = "60", block = ""] = process.argv.slice(2), URL = `http://localhost:${port}`, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const open = (extra = []) => puppeteer.launch({ executablePath: process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, protocolTimeout: 90000, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio", "--autoplay-policy=no-user-gesture-required", ...extra] });
const prefs = { level: "normal", sore: [], quiet: false, gentle: false, cleared: "yes", doctorOk: false, skipWarmup: true };
if (what === "film") { // the 3D hero does squats, a march and handle grabs, filmed as if by a webcam
  const film = async (use) => {
    const b = await open(), p = await b.newPage(); await p.setViewport({ width: 640, height: 480 }); await p.evaluateOnNewDocument((s, use) => { localStorage.setItem("akhri.prefs", s); localStorage.setItem("akhri.tour", JSON.stringify({ duo: true })); localStorage.setItem("akhri.plan", JSON.stringify({ name: "x", items: [{ asked: use, use, reps: 60 }] })); }, JSON.stringify(prefs), use);
    await p.goto(`${URL}/play?sample=1`); await p.addStyleTag({ content: "main>*:not(:first-child){display:none!important}" }); await wait(34000);
    const shots = [], c = await p.createCDPSession(); c.on("Page.screencastFrame", (f) => { shots.push([f.metadata.timestamp, Buffer.from(f.data, "base64")]); void c.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
    await c.send("Page.startScreencast", { format: "jpeg", quality: 85 }); await wait(13500); await c.send("Page.stopScreencast"); await b.close();
    const t0 = shots[0][0], n = Math.floor((shots.at(-1)[0] - t0) * 30), all = []; for (let i = 0, k = 0; i < n; i++) { while (k + 1 < shots.length && shots[k + 1][0] - t0 <= i / 30) k++; all.push(shots[k][1]); } console.log(use, shots.length, "pictures"); writeFileSync(`${out}/${use}.jpg`, all[40]); return all;
  };
  const parts = await Promise.all(["squat", "march", "reach"].map(film)); writeFileSync(`${out}/friend.mjpeg`, Buffer.concat(parts.flat())); process.exit(0);
}
const cam = existsSync(`${out}/friend.mjpeg`) ? [`--use-file-for-fake-video-capture=${out}/friend.mjpeg`] : [], logs = new Set(), log = (s) => { if (!logs.has(s)) { logs.add(s); console.log(s); } };
const player = async (name, w, h, phone, path) => {
  const b = await open(["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", ...cam]), p = await b.newPage(); await p.setViewport({ width: w, height: h, hasTouch: phone, isMobile: phone, deviceScaleFactor: phone ? 2 : 1 });
  p.on("console", (m) => { if (m.type() === "error" || m.type() === "warn") log(`${name} ${m.type()} ${m.text().slice(0, 260)}`); }); p.on("pageerror", (e) => log(`${name} PAGEERROR ${String(e).slice(0, 400)}`)); p.on("request", (r) => { const u = r.url(); if (u.includes("/api/") && !/line\/|\/api\/health/.test(u)) log(`${name} asked ${u.replace(URL, "")}`); });
  await p.evaluateOnNewDocument((s, block) => { localStorage.setItem("akhri.prefs", s); localStorage.setItem("akhri.tour", JSON.stringify({ duo: true })); if (block) { const R = RTCPeerConnection; window.RTCPeerConnection = function (c) { return new R({ ...c, iceTransportPolicy: "relay" }); }; } }, JSON.stringify(prefs), block);
  await p.goto(`${URL}${path}`, { waitUntil: "load" }); return { name, b, p };
};
const press = (p, text) => p.waitForFunction((x) => { const el = [...document.querySelectorAll("button, a")].find((y) => y.textContent.trim().startsWith(x) && !y.disabled); el?.click(); return !!el; }, { timeout: 20000 }, text);
const A = await player("host", 1440, 810, false, "/play?ride=duo"); await press(A.p, "Invite a friend"); await A.p.waitForSelector("#duo-name"); await A.p.screenshot({ path: `${out}/1-name.png` }); await press(A.p, "Turn on camera"); await A.p.waitForSelector("#duo-link", { timeout: 20000 });
await wait(5000); await A.p.screenshot({ path: `${out}/2-invite.png` }); const link = await A.p.$eval("#duo-link", (x) => x.value); console.log(link);
const B = await player("guest", 390, 844, true, link.replace(URL, "")); await press(B.p, "Join your friend"); await B.p.waitForSelector("#duo-name"); await B.p.screenshot({ path: `${out}/3-guest-name.png` }); await press(B.p, "Turn on camera");
const both = [A, B], shot = (n) => Promise.all(both.map(({ p, name }) => p.screenshot({ path: `${out}/${n}-${name}.png` })));
await Promise.all(both.map(({ p }) => p.waitForSelector(".duo-check", { timeout: 30000 }))); await wait(9000); await shot("4-call"); await Promise.all(both.map(({ p }) => press(p, "I'm ready"))); console.log("both ready");
const see = () => Promise.all(both.map(({ p }) => p.evaluate(() => { const x = (q) => document.querySelector(q)?.textContent ?? ""; return [x(".duo-mid") || x("[role=status].glass"), x(".duo-count:not(.them) b") && `me ${x(".duo-count:not(.them) b")} friend ${x(".duo-count.them b")}`, x(".duo-say") && `AUNTY: ${x(".duo-say")}`, x(".duo-result h1"), x(".cue")].filter(Boolean).join(" | "); })));
const fps = () => Promise.all(both.map(({ p }) => p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(), f = () => { n++; if (performance.now() - t > 2000) r(Math.round(n / 2)); else requestAnimationFrame(f); }; f(); }))));
let last = "", n = 0; const t0 = Date.now(), seen = new Set(); let measured = false;
while (Date.now() - t0 < +secs * 1000) { const s = await see(), line = `${s[0]}   ||   ${s[1]}`; if (line !== last) { last = line; console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4), line.slice(0, 330)); }
  const key = /AUNTY/.test(s[0]) && /me \d/.test(s[0]) ? "roast" : /me \d/.test(s[0]) ? "round" : /gets the seat|Nobody/.test(s[0]) ? "over" : /Round/.test(s[0]) ? "card" : ""; if (key && !seen.has(key + (key === "roast" ? s[0].match(/AUNTY.{12}/) : ""))) { seen.add(key + (key === "roast" ? s[0].match(/AUNTY.{12}/) : "")); await wait(500); await shot(`5-${String(n++).padStart(2, "0")}-${key}`); }
  if (!measured && /me \d/.test(s[0])) { measured = true; console.log("fps host, guest", await fps()); } if (key === "over") break; await wait(700); }
const stats = await Promise.all(both.map(({ p }) => p.evaluate(() => { const v = document.querySelector("video"), c = document.querySelector(".duo-them canvas"); return { video: `${v?.videoWidth}x${v?.videoHeight}`, shown: `${c?.width}x${c?.height}`, sound: v?.srcObject?.getAudioTracks().length }; }))); console.log(JSON.stringify(stats));
if (/gets the seat|Nobody/.test(last)) { await B.p.setViewport({ width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await wait(1500); await shot("6-over-sideways"); await Promise.all(both.map(({ p }) => press(p, "Rematch"))); for (let i = 0; i < 6; i++) { await wait(5000); console.log("again", (await see()).join("   ||   ").slice(0, 260)); } await shot("7-rematch-sideways"); }
await Promise.all(both.map(({ b }) => b.close())); process.exit(0);
