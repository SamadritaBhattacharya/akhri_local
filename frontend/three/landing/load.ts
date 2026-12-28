"use client";
// Loads pictures without holding up the page: the browser unpacks them on another thread, and the scene is built while they are
// still on their way. Nothing is drawn before `arrived()` says they are all here.
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";

/** Older Safari and Firefox cannot flip a picture while unpacking it, so they use the normal way. */
function modern() {
  if (typeof createImageBitmap === "undefined") return false;
  const ua = navigator.userAgent, safari = /^((?!chrome|android).)*safari/i.test(ua) ? Number(ua.match(/Version\/(\d+)/)?.[1] ?? 0) : 99, fox = Number(ua.match(/Firefox\/(\d+)/)?.[1] ?? 999);
  return safari >= 17 && fox >= 98;
}
/** One download and one unpacking per file, shared by everything that uses it. */
const bitmaps = new Map<string, Promise<ImageBitmap>>();
function bitmap(url: string) {
  let b = bitmaps.get(url);
  if (!b) {
    const l = new THREE.ImageBitmapLoader(); l.setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" });
    b = l.loadAsync(url); bitmaps.set(url, b); b.catch(() => bitmaps.delete(url)); // a failed download may be tried again
  }
  return b;
}
/** How many of the scene's files are here, for the loading bar. */
const here = new Set<string>(), end = THREE.DefaultLoadingManager.itemEnd;
THREE.DefaultLoadingManager.itemEnd = (url) => { if (url.includes("/landing/")) here.add(url); end(url); };
export const filesHere = () => here.size;
const coming = new Set<Promise<unknown>>();
/** Resolves when every picture asked for so far is in its texture. */
export const arrived = () => Promise.all(coming);
export class Picture extends THREE.Loader<THREE.Texture> {
  load(url: string, done: (t: THREE.Texture) => void, progress?: (e: ProgressEvent) => void, fail?: (e: unknown) => void) {
    if (!modern()) { new THREE.TextureLoader(this.manager).load(url, done, progress, fail); return; }
    const t = new THREE.Texture(), job = bitmap(url).then((img) => { t.image = img; t.needsUpdate = true; }).catch((e) => console.warn("picture", url, e)).finally(() => coming.delete(job));
    coming.add(job); done(t);
  }
}
/** Ask for everything at once, instead of one file after another. */
export function fetchAll({ models, pictures }: { models: string[]; pictures: string[] }) {
  for (const m of models) useGLTF.preload(m);
  if (modern()) for (const p of pictures) void bitmap(p).catch(() => {});
}
