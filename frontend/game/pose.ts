// The camera and its tracker. Everything runs in this browser: the video never leaves the device.
import type { Body } from "@/core/body";
import type { World } from "@/core/angles";
import { SteadyBody } from "@/core/steady";
import type { FromWorker, ToWorker } from "./pose.worker";

export class TrackerError extends Error {}

export class PoseTracker {
  /** The newest tracked frame and the player's mask for exactly that frame. */
  frame: ImageBitmap | null = null; mask: ImageBitmap | null = null; body: Body | null = null; world: World | null = null; aspect = 4 / 3;
  /** Once measured, stay with this player even if somebody walks past. */
  locked = false;
  /** Going down into a plank moves the hips a long way, so then the nearest-to-last rule must not lose the player. */
  loose = false;
  private video = document.createElement("video"); private worker: Worker | null = null; private stream: MediaStream | null = null;
  private steady = new SteadyBody(); private last = -1; private at = 0; private busy = false; private closed = false; private sharp = false; private big: ImageBitmap | null = null;

  /** `sharp` keeps a bigger picture for the cut-out. The tracker still gets a small copy, so counting is just as fast. */
  async open(onStep: (s: string) => void, sharp = false) {
    this.sharp = sharp;
    onStep("Asking for the camera");
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: sharp ? 960 : 640 }, height: { ideal: sharp ? 720 : 480 }, frameRate: { ideal: 30 } }, audio: false });
    if (this.closed) { this.close(); return; }
    this.video.srcObject = this.stream; this.video.muted = true; this.video.playsInline = true;
    await this.video.play();
    this.aspect = this.video.videoWidth / this.video.videoHeight;
    onStep("Loading the pose tracker");
    const w = (this.worker = new Worker(new URL("./pose.worker.ts", import.meta.url)));
    await new Promise<void>((ok, no) => {
      w.onerror = (e) => no(new TrackerError(e.message));
      w.onmessage = ({ data }: MessageEvent<FromWorker>) => { if (data.type === "ready") ok(); else if (data.type === "failed") no(new TrackerError(data.why)); else this.take(data); };
      this.send({ type: "open", origin: location.origin });
    });
    if (this.closed) this.close();
  }
  private send(m: ToWorker, t: Transferable[] = []) { this.worker?.postMessage(m, t); }
  private take(r: Extract<FromWorker, { type: "result" }>) {
    this.busy = false; this.frame?.close(); this.mask?.close();
    if (this.big) { r.frame.close(); this.frame = this.big; this.big = null; } else this.frame = r.frame; this.mask = r.mask; this.aspect = this.frame.width / this.frame.height;
    const now = performance.now(), dt = now - this.at;
    this.world = r.world;
    if (r.body) this.at = now; // the time since the last picture with a player in it
    this.body = r.body && this.steady.next(r.body, dt); // same feel on fast and slow devices
  }

  /** Hand over the newest camera frame if the worker is free, and return the latest smoothed body. */
  read(now: number): Body | null {
    if (!this.worker || this.busy || this.video.readyState < 2 || this.video.currentTime === this.last) return this.body;
    this.last = this.video.currentTime; this.busy = true;
    const v = this.video, small = this.sharp && Math.max(v.videoWidth, v.videoHeight) > 640 ? 640 / Math.max(v.videoWidth, v.videoHeight) : 0;
    (small ? Promise.all([createImageBitmap(v, { resizeWidth: Math.round(v.videoWidth * small), resizeHeight: Math.round(v.videoHeight * small) }), createImageBitmap(v)]).then(([frame, big]) => { if (this.closed) big.close(); else this.big = big; return frame; }) : createImageBitmap(v)).then((frame) => { if (this.closed) frame.close(); else this.send({ type: "frame", frame, now, locked: this.locked && !this.loose }, [frame]); }, () => { this.busy = false; });
    return this.body;
  }
  close() { this.closed = true; this.stream?.getTracks().forEach((t) => t.stop()); this.worker?.terminate(); this.worker = null; this.frame?.close(); this.mask?.close(); this.big?.close(); this.frame = this.mask = this.big = null; }
}

/** Why the camera did not start, in words the player can act on. */
export function cameraProblem(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  return e instanceof TrackerError ? "The pose tracker did not load. Refresh the page, or watch the sample ride." : name === "NotAllowedError" ? "The camera is blocked. Allow it in your browser's address bar, then try again." : name === "NotFoundError" ? "No camera found. Plug one in, or watch the sample ride." : "The camera could not start. Close other apps using it, then try again.";
}
