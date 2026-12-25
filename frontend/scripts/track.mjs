// Dev tool: runs the pose tracker over a film made by camera.mjs and saves the landmarks as JSON.
import puppeteer from "puppeteer-core"; import { readFileSync, writeFileSync } from "node:fs";
const dir = process.argv[2], URL = process.env.URL ?? "http://localhost:3100", d = readFileSync(`${dir}/cam.mjpeg`), at = [];
for (let i = 0; i < d.length - 2; i++) if (d[i] === 255 && d[i + 1] === 216 && d[i + 2] === 255) at.push(i);
const film = []; for (let k = 0; k < at.length; k += 2) film.push(d.subarray(at[k], at[k + 1] ?? d.length).toString("base64"));
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true }), p = await b.newPage(); await p.goto(`${URL}/status`);
await p.setRequestInterception(true); p.on("request", (r) => (r.url().endsWith("/__v.mjs") ? r.respond({ contentType: "text/javascript", body: readFileSync("node_modules/@mediapipe/tasks-vision/vision_bundle.mjs") }) : r.continue()));
const out = await p.evaluate(async (film) => {
  const { FilesetResolver, PoseLandmarker } = await import("/__v.mjs"), files = await FilesetResolver.forVisionTasks("/mediapipe"), all = []; let t = 0;
  const lm = await PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: "/models/pose_landmarker_lite.task", delegate: "CPU" }, runningMode: "VIDEO", numPoses: 2, minPoseDetectionConfidence: 0.55, minTrackingConfidence: 0.55 });
  for (const x of film) { const i = new Image(); i.src = "data:image/jpeg;base64," + x; await i.decode(); all.push(lm.detectForVideo(i, (t += 66)).landmarks); }
  return all;
}, film);
writeFileSync(`${dir}/track.json`, JSON.stringify(out)); console.log(out.length, "frames,", out.filter((x) => x.length).length, "with people"); await b.close();
