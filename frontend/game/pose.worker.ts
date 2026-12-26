// Pose tracking off the main thread, so the train keeps moving smoothly. Frames stay in this browser.
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import type { World } from "@/core/angles";
import { IDX, type Joint, mid, pickPlayer, toBody, type Body, type XY } from "@/core/body";

export type ToWorker = { type: "open"; origin: string } | { type: "frame"; frame: ImageBitmap; now: number; locked: boolean };
export type FromWorker = { type: "ready" } | { type: "failed"; why: string } | { type: "result"; body: Body | null; world: World | null; frame: ImageBitmap; mask: ImageBitmap | null };

const scope = self as unknown as { postMessage(m: FromWorker, t?: Transferable[]): void; onmessage: ((e: MessageEvent<ToWorker>) => void) | null };
const sheet = new OffscreenCanvas(1, 1);
let lm: PoseLandmarker | null = null, where: XY | null = null, seen = 0;

async function open(origin: string) {
  const files = await FilesetResolver.forVisionTasks(`${origin}/mediapipe`);
  lm = await PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: `${origin}/models/pose_landmarker_lite.task`, delegate: "CPU" }, runningMode: "VIDEO", numPoses: 2, outputSegmentationMasks: true, minPoseDetectionConfidence: 0.55, minTrackingConfidence: 0.55 });
}

function read(frame: ImageBitmap, now: number, locked: boolean) {
  const aspect = frame.width / frame.height; let body: Body | null = null, mask: ImageBitmap | null = null, world: World | null = null;
  lm!.detectForVideo(frame, now, (r) => {
    if (!locked || now - seen > 3000) where = null;
    const people = r.landmarks.map((p) => toBody(p, aspect)), i = pickPlayer(people, aspect, where);
    if (i < 0) return;
    body = people[i]; where = mid(people[i].lHip, people[i].rHip); seen = now;
    const m3 = r.worldLandmarks?.[i]; // the same points in metres, with depth, for the joint angles
    if (m3) { world = {} as World; for (const j of Object.keys(IDX) as Joint[]) { const q = m3[IDX[j]]; world[j] = { x: -q.x, y: q.y, z: q.z, v: people[i][j].v }; } }
    const m = r.segmentationMasks?.[i]; if (!m) return;
    const a = m.getAsFloat32Array(), w = m.width, h = m.height, img = new ImageData(w, h);
    for (let k = 0; k < a.length; k++) img.data[k * 4 + 3] = a[k] < 0.35 ? 0 : a[k] > 0.75 ? 255 : (a[k] - 0.35) * 637;
    sheet.width = w; sheet.height = h; sheet.getContext("2d")!.putImageData(img, 0, 0); mask = sheet.transferToImageBitmap();
  });
  scope.postMessage({ type: "result", body, world, frame, mask }, mask ? [frame, mask] : [frame]);
}

scope.onmessage = ({ data }) => {
  if (data.type === "frame") return read(data.frame, data.now, data.locked);
  open(data.origin).then(() => scope.postMessage({ type: "ready" }), (e) => scope.postMessage({ type: "failed", why: String(e) }));
};
