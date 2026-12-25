import { lang } from "@/core/i18n";
import type { LineId } from "@/core/lines";

export type Reply = { text: string; audio: string | null };
export type Pain = "none" | "possible" | "urgent";
export type ArgueResult = { heard: string; pain: Pain; verdict?: "convinced" | "unsure" | "rejected"; trust?: number; reply?: Reply };
export type Claim = { topic: string; claim: string };
export type QuestionResult = { heard: string; pain: Pain; result?: "consistent" | "contradiction" | "unclear"; claim?: Claim | null; reply?: Reply };
export type Said = Blob | string;
export type ShoutResult = { heard: string; pain: Pain; score: number; ok: boolean };
export type AnnounceResult = { heard: string; pain: Pain; grade?: "great" | "okay" | "weak"; reply?: Reply };
export type Action = "chai" | "express" | "easier" | "harder" | "pause" | "stop" | "none";
export type CommandResult = { heard: string; pain: Pain; action: Action };
export type Ticket = { from: string; to: string };

async function send<T>(path: string, said: Said, fields: Record<string, string>): Promise<T> {
  const f = new FormData(); f.set("lang", lang());
  if (typeof said === "string") f.set("text", said); else f.set("audio", said, "reply");
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  const r = await fetch(path, { method: "POST", body: f, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${path} ${r.status}`);
  return r.json() as Promise<T>;
}
export const argue = (said: Said, history: { who: string; said: string }[], gentle: boolean) => send<ArgueResult>("/api/argue", said, { history: JSON.stringify(history), gentle: String(gentle) });
export const question = (said: Said, claims: Claim[], asked: string, last: boolean) => send<QuestionResult>("/api/question", said, { claims: JSON.stringify(claims), asked, last: String(last) });
export const shout = (said: Said, line: LineId) => send<ShoutResult>("/api/shout", said, { line });
export const announce = (said: Said, station: string) => send<AnnounceResult>("/api/announce", said, { station });
export const command = (said: Said) => send<CommandResult>("/api/command", said, {});
export const english = (text: string) => send<{ text: string }>("/api/english", text, {});

/** Shrinks the photo first. That keeps it small and drops the location a phone hides inside pictures. */
export async function readTicket(photo: File): Promise<Ticket> {
  const pic = await createImageBitmap(photo), k = Math.min(1, 1600 / Math.max(pic.width, pic.height)), cv = document.createElement("canvas");
  cv.width = Math.round(pic.width * k); cv.height = Math.round(pic.height * k); cv.getContext("2d")!.drawImage(pic, 0, 0, cv.width, cv.height);
  const small = await new Promise<Blob>((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("photo"))), "image/jpeg", 0.85));
  const f = new FormData(); f.set("photo", small, "ticket.jpg");
  const r = await fetch("/api/ticket", { method: "POST", body: f, signal: AbortSignal.timeout(55000) });
  if (!r.ok) throw new Error(`ticket ${r.status}`);
  return r.json() as Promise<Ticket>;
}
