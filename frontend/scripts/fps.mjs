// Dev tool: where does a frame's time go? node scripts/fps.mjs
import puppeteer from "puppeteer-core";
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const p = await b.newPage(); await p.setViewport({ width: 1440, height: 810 });
await p.goto(`${process.env.URL ?? "http://localhost:3000"}/play?sample=1`); await new Promise((r) => setTimeout(r, 9000));
const fps = (hide) => p.evaluate((hide) => new Promise((r) => { document.querySelectorAll("canvas").forEach((c, i) => { c.style.display = i === hide ? "none" : ""; }); let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t > 2500) r(Math.round(n / 2.5)); else requestAnimationFrame(f); }; f(); }), hide);
const c = await p.createCDPSession(); await c.send("Profiler.enable"); await c.send("Profiler.start");
console.log("fps all", await fps(-1));
const { profile } = await c.send("Profiler.stop"); const self = new Map(); const dt = profile.timeDeltas; profile.samples.forEach((s, i) => self.set(s, (self.get(s) ?? 0) + dt[i]));
const by = new Map(); for (const n of profile.nodes) { const k = `${n.callFrame.functionName || "(anon)"} ${n.callFrame.url.split("/").pop().slice(0, 40)}:${n.callFrame.lineNumber}`; by.set(k, (by.get(k) ?? 0) + (self.get(n.id) ?? 0)); }
console.log([...by].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${Math.round(v / 1000)}ms ${k}`).join("\n"));
console.log("fps without overlay", await fps(1), "| gpu", await p.evaluate(() => { const g = document.createElement("canvas").getContext("webgl2"); return g.getParameter(g.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL); }));
await b.close();
