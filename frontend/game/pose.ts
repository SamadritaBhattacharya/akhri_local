// MediaPipe pose tracking. Everything runs in this browser: the video never leaves the device.
import type { PoseLandmarker, PoseLandmarkerResult } from "@mediapipe/tasks-vision";
import { smooth, toBody, visible, type Body } from "@/core/body";

export class PoseTracker {
  readonly video = document.createElement("video");
  readonly mask = document.createElement("canvas");
  hasMask = false; body: Body | null = null; aspect = 4 / 3;
  private lm: PoseLandmarker | null = null; private stream: MediaStream | null = null; private last = -1; private img: ImageData | null = null; private closed = false;

  async open(onStep: (s: string) => void) {
    onStep("Asking for the camera");
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }, audio: false });
    if (this.closed) { this.close(); return; }
    this.video.srcObject = this.stream; this.video.muted = true; this.video.playsInline = true;
    await this.video.play();
    this.aspect = this.video.videoWidth / this.video.videoHeight;
    onStep("Loading the pose tracker");
    const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks("/mediapipe");
    const make = (delegate: "GPU" | "CPU") => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: "/models/pose_landmarker_lite.task", delegate }, runningMode: "VIDEO", numPoses: 1, outputSegmentationMasks: true, minPoseDetectionConfidence: 0.55, minTrackingConfidence: 0.55 });
    this.lm = await make("GPU").catch(() => make("CPU"));
    if (this.closed) this.close();
  }

  /** Read the newest frame. Returns the smoothed body, or null when nobody is there. */
  read(now: number): Body | null {
    if (!this.lm || this.video.readyState < 2 || this.video.currentTime === this.last) return this.body;
    this.last = this.video.currentTime; this.aspect = this.video.videoWidth / this.video.videoHeight;
    this.lm.detectForVideo(this.video, now, (r: PoseLandmarkerResult) => {
      const p = r.landmarks[0];
      if (!p) { this.body = null; this.hasMask = false; return; }
      const next = toBody(p, this.aspect);
      this.body = visible(next, ["lSho", "rSho", "lHip", "rHip"]) ? smooth(this.body, next) : null;
      const m = r.segmentationMasks?.[0];
      if (!m) return;
      const a = m.getAsFloat32Array(), w = m.width, h = m.height, c = this.mask.getContext("2d")!;
      if (!this.img || this.img.width !== w || this.img.height !== h) { this.mask.width = w; this.mask.height = h; this.img = c.createImageData(w, h); }
      const d = this.img.data;
      for (let i = 0; i < a.length; i++) d[i * 4 + 3] = a[i] < 0.35 ? 0 : a[i] > 0.75 ? 255 : (a[i] - 0.35) * 637;
      c.putImageData(this.img, 0, 0); this.hasMask = true;
    });
    return this.body;
  }
  close() { this.closed = true; this.stream?.getTracks().forEach((t) => t.stop()); this.lm?.close(); this.lm = null; }
}
