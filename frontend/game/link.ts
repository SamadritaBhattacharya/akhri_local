// The line between two friends. Picture and voice go straight from one browser to the other (WebRTC). Our server only introduces them
// and carries small notes. When a network blocks the straight line, the scores, the race and Aunty still work through the server.
import type { Body, Joint } from "@/core/body";
import { audio } from "./sound";

const STUN = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }, { urls: "stun:stun.cloudflare.com:3478" }];
const LOST_MS = 5000, FAST = { maxBitrate: 1_800_000, maxFramerate: 30 }, HALF = 0.9; // HALF: width of the sent picture, as a share of its height
export type Why = "full" | "gone" | "moved" | "bad";
export type Note = { t: string } & Record<string, unknown>;
export type LinkState = { online: boolean; friend: boolean; seen: boolean; failed: boolean }; // friend: in the room. seen: the straight line works. failed: it cannot be made here

const id = () => crypto.getRandomValues(new Uint32Array(3)).reduce((s, n) => s + n.toString(36), "").slice(0, 18).padEnd(10, "x");
/** Who this tab is. The same after a refresh, so the seat is kept. */
function me(): string { try { const old = sessionStorage.getItem("akhri.duo"); if (old) return old; const now = id(); sessionStorage.setItem("akhri.duo", now); return now; } catch { return id(); } }
export async function makeRoom(): Promise<string> { const r = await fetch("/api/duo", { method: "POST" }); if (!r.ok) throw new Error(String(r.status)); return ((await r.json()) as { code: string }).code; }

export class Link {
  readonly run = id(); host = false; state: LinkState = { online: false, friend: false, seen: false, failed: false };
  /** The friend's sound and picture, for a <video>. */
  readonly stream = typeof MediaStream === "undefined" ? (null as unknown as MediaStream) : new MediaStream();
  private ws: WebSocket | null = null; private pc: RTCPeerConnection | null = null; private dc: RTCDataChannel | null = null; private other = ""; private closed = false; private tries = 0; private redo = 0; private ice: RTCIceCandidateInit[] = [];
  private mic: MediaStreamTrack | null = null; private cam: MediaStreamTrack | null = null; private timers: ReturnType<typeof setInterval>[] = []; private heard = 0; private ears: { mine: AnalyserNode | null; theirs: AnalyserNode | null } = { mine: null, theirs: null };
  private sheet = document.createElement("canvas"); private pen: CanvasRenderingContext2D;

  constructor(readonly code: string, private on: { note: (n: Note) => void; state: (s: LinkState) => void; arrived: (again: boolean) => void; end: (why: Why) => void }, high = 480) {
    this.sheet.height = high; this.sheet.width = Math.round(high * HALF / 8) * 16; this.pen = this.sheet.getContext("2d", { alpha: false })!; this.blank();
    this.dial();
    this.timers.push(setInterval(() => { if (this.ws?.readyState === 1) this.ws.send("p"); }, 20000), setInterval(() => { if (this.state.friend && performance.now() - this.heard > LOST_MS) this.set({ friend: false }); }, 1000));
  }
  private set(p: Partial<LinkState>) { const n = { ...this.state, ...p }; if ((Object.keys(p) as (keyof LinkState)[]).some((k) => this.state[k] !== n[k])) { this.state = n; this.on.state(n); } }

  // ---- The server's side of the line ----
  private dial() {
    if (this.closed) return;
    const ws = (this.ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/duo/${encodeURIComponent(this.code)}?me=${me()}&run=${this.run}`));
    ws.onmessage = ({ data }) => { this.tries = 0; let n: Note; try { n = JSON.parse(data as string) as Note; } catch { return; } this.take(n); };
    ws.onclose = ({ code }) => {
      if (this.closed || this.ws !== ws) return; this.set({ online: false });
      const why = ({ 4000: "bad", 4001: "full", 4002: "moved", 4004: "gone" } as Record<number, Why>)[code];
      if (why && !(why === "gone" && this.state.seen)) { this.on.end(why); return; } // the friends can finish without the server
      setTimeout(() => this.dial(), Math.min(5000, 600 * 2 ** this.tries++));
    };
  }
  private take(n: Note) {
    if (n.t === "hi" || n.t === "in") { this.host = !!n.host; this.set({ online: true }); if (n.friend) this.meet(n.friend as string); return; }
    if (n.t === "out") { if (this.dc?.readyState !== "open") this.set({ friend: false }); return; }
    if (n.t === "sig") { if (n.to === this.run && n.from === this.other) void this.signal(n.d as RTCSessionDescriptionInit & { ice?: RTCIceCandidateInit; redo?: boolean }).catch((e) => console.warn("signal", e)); return; }
    this.heard = performance.now(); if (this.other) this.set({ friend: true });
    if (n.t !== "hey") this.on.note(n);
  }
  /** Straight to the friend when the line is open, else through the server. */
  send(n: Note) { const s = JSON.stringify(n); if (this.dc?.readyState === "open") { try { this.dc.send(s); return; } catch { /* closing: use the server */ } } if (this.ws?.readyState === 1) this.ws.send(s); }
  private sig(d: object) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: "sig", from: this.run, to: this.other, d })); }

  // ---- The straight line ----
  private meet(run: string) {
    this.heard = performance.now(); const again = this.other !== "" && run !== this.other, first = run !== this.other;
    this.other = run; this.set({ friend: true });
    if (first || this.pc?.connectionState === "failed") { this.redo = 0; this.build(); }
    this.on.arrived(again);
  }
  /** Only the host makes offers, so the two never talk over each other. */
  private build() {
    this.pc?.close(); this.ice = []; for (const t of this.stream.getTracks()) this.stream.removeTrack(t); this.set({ seen: false, failed: false });
    if (typeof RTCPeerConnection === "undefined") { this.set({ failed: true }); return; }
    const pc = (this.pc = new RTCPeerConnection({ iceServers: STUN, bundlePolicy: "max-bundle" })), dc = (this.dc = pc.createDataChannel("notes", { negotiated: true, id: 0 }));
    dc.onmessage = ({ data }) => { try { this.take(JSON.parse(data as string) as Note); } catch { /* not ours */ } };
    pc.onicecandidate = ({ candidate }) => { if (candidate) this.sig({ ice: candidate.toJSON() }); };
    pc.ontrack = ({ track }) => { for (const t of this.stream.getTracks()) if (t.kind === track.kind) this.stream.removeTrack(t); this.stream.addTrack(track); if (track.kind === "audio") this.ears.theirs = this.ear(new MediaStream([track]), this.ears.theirs); };
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return; const s = pc.connectionState;
      if (s === "connected") { this.redo = 0; this.set({ seen: true, failed: false }); this.tune(); }
      if (s === "disconnected") setTimeout(() => { if (this.pc === pc && pc.connectionState === "disconnected") this.again(); }, 2500);
      if (s === "failed") { this.set({ seen: false }); this.again(); }
    };
    if (this.host) {
      for (const [kind, track] of [["audio", this.mic], ["video", this.cam]] as const) { const tr = pc.addTransceiver(kind, { direction: "sendrecv" }); if (track) void tr.sender.replaceTrack(track); }
      pc.onnegotiationneeded = async () => { try { await pc.setLocalDescription(); this.sig({ type: pc.localDescription!.type, sdp: pc.localDescription!.sdp }); } catch (e) { console.warn("offer", e); } };
    }
    setTimeout(() => { if (this.pc === pc && pc.connectionState !== "connected" && !this.closed) this.set({ failed: true }); }, 15000);
  }
  /** Look for another way through, up to three times. */
  private again() { if (++this.redo > 3) { this.set({ seen: false, failed: true }); return; } if (this.host) this.pc?.restartIce(); else this.sig({ redo: true }); }
  private async signal(d: RTCSessionDescriptionInit & { ice?: RTCIceCandidateInit; redo?: boolean }) {
    const pc = this.pc; if (!pc) return;
    if (d.redo) { if (this.host && pc.connectionState !== "connected") pc.restartIce(); return; }
    if (d.ice) { if (pc.remoteDescription) await pc.addIceCandidate(d.ice).catch(() => {}); else this.ice.push(d.ice); return; }
    if ((d.type === "offer") === this.host) return;
    await pc.setRemoteDescription(d); for (const c of this.ice.splice(0)) await pc.addIceCandidate(c).catch(() => {});
    if (this.host) return;
    for (const tr of pc.getTransceivers()) { tr.direction = "sendrecv"; const track = tr.receiver.track.kind === "audio" ? this.mic : this.cam; if (track) await tr.sender.replaceTrack(track); }
    await pc.setLocalDescription(); this.sig({ type: pc.localDescription!.type, sdp: pc.localDescription!.sdp });
  }
  private put(kind: "audio" | "video", track: MediaStreamTrack | null) { for (const tr of this.pc?.getTransceivers() ?? []) if (tr.receiver.track.kind === kind) void tr.sender.replaceTrack(track).catch(() => {}); }
  /** Clear at full speed. The browser lowers it by itself on a weak network. */
  private tune() { for (const s of this.pc?.getSenders() ?? []) if (s.track?.kind === "video") { const p = s.getParameters(); if (p.encodings?.[0]) { Object.assign(p.encodings[0], FAST); void s.setParameters(p).catch(() => {}); } } }

  // ---- Voice ----
  private ear(from: MediaStream, old: AnalyserNode | null): AnalyserNode | null { const c = audio(); if (!(c instanceof AudioContext)) return old; const a = c.createAnalyser(); a.fftSize = 512; c.createMediaStreamSource(from).connect(a); return a; }
  setMic(track: MediaStreamTrack | null) { this.mic = track; this.put("audio", track); this.ears.mine = track ? this.ear(new MediaStream([track]), null) : null; }
  /** How loud somebody is right now, 0 to 1. */
  loud(who: "mine" | "theirs"): number { const a = this.ears[who]; if (!a) return 0; const b = new Uint8Array(a.fftSize); a.getByteTimeDomainData(b); let s = 0; for (const v of b) s += (v - 128) ** 2; return Math.min(1, (Math.sqrt(s / b.length) / 128) * 9); }

  // ---- Picture: only the person, never the room. Left half is the person on black, right half says which pixels are the person ----
  private blank() { this.pen.fillStyle = "#000"; this.pen.fillRect(0, 0, this.sheet.width, this.sheet.height); }
  startPicture() { if (this.cam) return; this.cam = this.sheet.captureStream(30).getVideoTracks()[0] ?? null; if (this.cam) { this.cam.contentHint = "motion"; this.put("video", this.cam); this.tune(); } }
  /** `at`: the middle of the person across the picture, in picture heights. Null hides them. */
  paint(cut: { person: HTMLCanvasElement; white: HTMLCanvasElement } | null, at: number) {
    this.blank(); if (!cut) return; const { pen: c, sheet: { width: W, height: H } } = this, half = W / 2, w = (cut.person.width / cut.person.height) * H, x = half / 2 - at * H;
    for (const [img, dx] of [[cut.person, 0], [cut.white, half]] as const) { c.save(); c.beginPath(); c.rect(dx, 0, half, H); c.clip(); c.drawImage(img, dx + x, 0, w, H); c.restore(); }
  }
  close() {
    if (this.closed) return; this.send({ t: "bye" }); this.closed = true; this.timers.forEach(clearInterval); const { pc, ws } = this;
    setTimeout(() => { pc?.close(); ws?.close(); }, 150); this.cam?.stop(); for (const t of this.stream.getTracks()) t.stop();
  }
}

/** Puts the friend together again: colour from the left half, shape from the right half. */
export class Viewer {
  private gl: WebGLRenderingContext | null; private busy = false; private stop = false; private video: HTMLVideoElement | null = null; frames = 0;
  constructor(private el: HTMLCanvasElement) {
    const gl = (this.gl = el.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false })); if (!gl) return;
    const make = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; }, p = gl.createProgram()!;
    gl.attachShader(p, make(gl.VERTEX_SHADER, "attribute vec2 p; varying vec2 u; void main(){ u = vec2(.5 - p.x * .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }")); // turned round: the friend saw a mirror, we see them as they are
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, "precision mediump float; varying vec2 u; uniform sampler2D t; void main(){ vec3 c = texture2D(t, vec2(clamp(u.x * .5, .002, .498), u.y)).rgb; float a = smoothstep(.08, .86, texture2D(t, vec2(clamp(.5 + u.x * .5, .502, .998), u.y)).r); gl_FragColor = vec4(min(c, vec3(a)), a); }"));
    gl.linkProgram(p); gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, "p"); gl.vertexAttribPointer(gl.getAttribLocation(p, "p"), 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  /** Draws each new picture once, when it arrives, so a slow line costs nothing. */
  watch(video: HTMLVideoElement) {
    this.video = video; if (this.busy) return; this.busy = true; let last = -1;
    const next = () => { if (this.stop) return; const v = this.video!; if ("requestVideoFrameCallback" in v) v.requestVideoFrameCallback(step); else requestAnimationFrame(step); };
    const step = () => { const v = this.video!, gl = this.gl; if (gl && v.videoWidth && v.currentTime !== last) { last = v.currentTime; this.frames++; const h = Math.min(720, v.videoHeight), w = Math.round((v.videoWidth / 2 / v.videoHeight) * h); if (this.el.width !== w || this.el.height !== h) { this.el.width = w; this.el.height = h; gl.viewport(0, 0, w, h); } gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v); gl.drawArrays(gl.TRIANGLES, 0, 3); } next(); };
    next();
  }
  close() { this.stop = true; this.gl?.getExtension("WEBGL_lose_context")?.loseContext(); this.gl = null; }
}

// ---- No straight line, or the camera picture is off: a figure drawn from a few points ----
const DOTS: Joint[] = ["nose", "lSho", "rSho", "lElb", "rElb", "lWri", "rWri", "lHip", "rHip", "lKne", "rKne", "lAnk", "rAnk"];
export const dotsOf = (b: Body, at: number) => DOTS.flatMap((j) => [Math.round((b[j].x - at) * 500) / 500, Math.round(b[j].y * 500) / 500]);
export function figure(el: HTMLCanvasElement, p: number[], colour: string) {
  const c = el.getContext("2d")!, H = 480, W = Math.round(H * HALF); if (el.width !== W) { el.width = W; el.height = H; } c.clearRect(0, 0, W, H); if (p.length !== DOTS.length * 2 || !p.every(Number.isFinite)) return;
  const x = (i: number) => W / 2 - p[i * 2] * H, y = (i: number) => p[i * 2 + 1] * H; // turned round, like the picture
  c.lineCap = c.lineJoin = "round"; const line = (pts: number[], w: number) => { for (const [ink, more] of [["#10262b", 0.016], [colour, 0]] as const) { c.strokeStyle = c.fillStyle = ink; c.lineWidth = (w + more) * H; c.beginPath(); pts.forEach((k, n) => (n ? c.lineTo(x(k), y(k)) : c.moveTo(x(k), y(k)))); c.stroke(); } }; // a dark edge keeps crossing arms and legs apart
  line([8, 10, 12], 0.034); line([7, 9, 11], 0.034); line([1, 2, 8, 7, 1], 0.03); line([2, 4, 6], 0.026); line([1, 3, 5], 0.026);
  c.fillStyle = "#10262b"; for (let k = 1; k < DOTS.length; k++) { c.beginPath(); c.arc(x(k), y(k), 0.008 * H, 0, 7); c.fill(); }
  const r = Math.max(9, Math.min(0.06 * H, Math.abs(y(1) - y(0)) * 0.6)); c.beginPath(); c.arc(x(0), y(0), r + 4, 0, 7); c.fill(); c.fillStyle = colour; c.beginPath(); c.arc(x(0), y(0), r, 0, 7); c.fill();
}
