// Which mic and speaker the game uses. The choice is kept in this browser and followed by every sound and every recording.
import { load, save } from "../core/save";

export type Device = { id: string; name: string; headphones: boolean };
export type Sound = { mic: string; speaker: string; volume: number; muted: boolean };
export const BASE: Sound = { mic: "", speaker: "", volume: 1, muted: false }; // "" follows the computer's own setting
let now: Sound | null = null;
const watchers = new Set<(s: Sound, changed: Partial<Sound>) => void>();

export const sound = (): Sound => (now ??= typeof window === "undefined" ? BASE : { ...load("sound", BASE), muted: false }); // a new visit never starts silent
export function setSound(p: Partial<Sound>) { now = { ...sound(), ...p }; save("sound", now); for (const w of watchers) w(now, p); }
export function onSound(w: (s: Sound, changed: Partial<Sound>) => void) { watchers.add(w); return () => { watchers.delete(w); }; }

/** Safari and most phones choose the speaker themselves. */
export const canPickSpeaker = () => typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;
export const isHeadphones = (name: string) => /head(phone|set)|ear(phone|bud|pod|piece)|airpod|\bbuds\b|hands-?free|neckband|हेडफ़?ोन/i.test(name);

/** Turn the browser's list into ours: its "default" and "communications" copies become one "same as the computer" choice. */
export function tidy(all: Pick<MediaDeviceInfo, "deviceId" | "kind" | "label">[], kind: "audioinput" | "audiooutput"): Device[] {
  const mine = all.filter((d) => d.kind === kind), base = mine.find((d) => d.deviceId === "default");
  const real = mine.filter((d) => d.deviceId && d.label && d.deviceId !== "default" && d.deviceId !== "communications").map((d) => ({ id: d.deviceId, name: d.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, ""), headphones: isHeadphones(d.label) }));
  const same = (base?.label ?? "").replace(/^[^-]*-\s*/, "").replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, "");
  return [{ id: "", name: same, headphones: isHeadphones(same) }, ...real];
}
export async function listDevices(): Promise<{ mics: Device[]; speakers: Device[]; named: boolean }> {
  const all = (await navigator.mediaDevices?.enumerateDevices().catch(() => [])) ?? [];
  return { mics: tidy(all, "audioinput"), speakers: tidy(all, "audiooutput"), named: all.some((d) => d.kind === "audioinput" && d.label) };
}
/** Send an audio element or a sound engine to the chosen speaker. A speaker that is gone falls back to the usual one. */
export async function route(to: object | null, id = sound().speaker): Promise<void> {
  const x = to as { setSinkId?: (id: string) => Promise<void>; sinkId?: string } | null;
  if (!x?.setSinkId || (x.sinkId ?? "") === id) return;
  await x.setSinkId(id).catch(() => x.setSinkId!("").catch(() => {}));
}
