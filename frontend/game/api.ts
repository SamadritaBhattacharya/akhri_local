import { lang } from "@/core/i18n";
import type { Plan, PlanItem } from "@/core/engine";
import type { LineId } from "@/core/lines";
import { signal } from "@/core/signal";
import type { Facts } from "./facts";

export type Reply = { text: string; audio: string | null };
export type Pain = "none" | "possible" | "urgent";
export type ArgueResult = { heard: string; pain: Pain; verdict?: "convinced" | "unsure" | "rejected"; trust?: number; reply?: Reply };
export type Claim = { topic: string; claim: string };
export type QuestionResult = { heard: string; pain: Pain; result?: "consistent" | "contradiction" | "unclear"; claim?: Claim | null; reply?: Reply };
export type Said = Blob | string;
export type ShoutResult = { heard: string; pain: Pain; score: number; ok: boolean };
export type ActResult = { heard: string; pain: Pain; grade?: "great" | "okay" | "weak"; reply?: Reply };
export type Act = "announce" | "hawker" | "flatter" | "excuse" | "dialogue";
export type Action = "chai" | "water" | "express" | "easier" | "harder" | "pause" | "stop" | "change" | "ignore" | "none";
export type CommandResult = { heard: string; pain: Pain; action: Action };
export type TalkResult = CommandResult & { reply?: Reply; lang?: string };
/** Something Aunty was not sure about. `said` is in the player's words, `n` is what she chose. */
export type PlanNote = { kind: "unclear" | "how_many" | "how_long" | "as_seconds" | "most" | "longest" | "sets" | "rounds" | "two_numbers" | "distance" | "reps_not_time" | "unsure" | "too_long" | "gear" | "video" | "title" | "style" | "swap" | "not_workout"; said: string; n?: number };
export type PlanResult = { notes?: PlanNote[]; changed?: boolean; heard: string; pain: Pain; video?: string; name?: string; items: PlanItem[]; rounds?: number; coach?: { minutes: number; gear: string } };
export type Turn = { who: string; said: string };
export type Ticket = { from: string; to: string };

/** Told which language was spoken, for people who chose "Auto". */
export const heard = { language: null as ((lang: string) => void) | null };
/** These cannot work without Sarvam. The others also read taps and typed text by themselves. */
const NEEDS_AI = new Set(["/api/argue", "/api/question", "/api/perform", "/api/talk", "/api/roast", "/api/english"]);
/** Free: the server only tells us whether Sarvam refused it lately. */
export async function checkSignal() {
  try { const r = await fetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout(4000) }); if (r.ok && (await r.json() as { ai?: boolean }).ai === false) signal.failed(402); } catch { /* a sleeping server is not an outage, and a real call will tell */ }
}
async function send<T>(path: string, said: Said, fields: Record<string, string>, patience = 15000): Promise<T> {
  if (NEEDS_AI.has(path) && signal.isDown()) throw new Error(`${path} skipped, the AI is offline`);
  const f = new FormData(); f.set("lang", lang());
  if (typeof said === "string") f.set("text", said); else f.set("audio", said, "reply");
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  const r = await fetch(path, { method: "POST", body: f, signal: AbortSignal.timeout(patience) }).catch((e) => { if (path !== "/api/plan") signal.failed(0); throw e; });
  if (!r.ok) {
    const why = await r.json().catch(() => null) as { sarvam_status?: number } | null;
    if (why?.sarvam_status !== undefined) signal.failed(why.sarvam_status); // our own rate limit is not an outage
    throw new Error(`${path} ${r.status}`);
  }
  const out = await r.json() as T & { lang?: string; reply?: Reply };
  if (NEEDS_AI.has(path) && out.reply) signal.ok();
  if (out.lang) heard.language?.(out.lang);
  return out;
}
export const argue = (said: Said, history: { who: string; said: string }[], gentle: boolean, squat: boolean) => send<ArgueResult>("/api/argue", said, { history: JSON.stringify(history), gentle: String(gentle), squat: String(squat) });
export const question = (said: Said, claims: Claim[], asked: string, last: boolean) => send<QuestionResult>("/api/question", said, { claims: JSON.stringify(claims), asked, last: String(last) });
export const shout = (said: Said, line: LineId) => send<ShoutResult>("/api/shout", said, { line });
export const perform = (said: Said, act: Act, station: string, gentle: boolean) => send<ActResult>("/api/perform", said, { act, station, gentle: String(gentle) });
/** Anything, in any language. `overheard` means nobody pressed a button, so it may not be meant for us. */
export const talk = (said: Said, ride: Facts, history: Turn[], overheard: boolean, gentle: boolean) => send<TalkResult>("/api/talk", said, { ride: JSON.stringify(ride), history: JSON.stringify(history), overheard: String(overheard), gentle: String(gentle) });
export const roast = (moment: "station" | "end", ride: Facts, history: Turn[], gentle: boolean) => send<{ reply: Reply }>("/api/roast", "", { moment, ride: JSON.stringify(ride), history: JSON.stringify(history), gentle: String(gentle) });
/** The workout builder. None of these use Sarvam. A video can take up to a minute. */
export const makePlan = (said: string, url: string, level: string) => send<PlanResult>("/api/plan", said, { url, level }, 75000);
/** "Plank hata do, 10 squats karo": the old list with that change. */
export const editPlan = (said: string, now: Plan | null) => send<PlanResult>("/api/plan", said, { current: JSON.stringify(now?.items.map(({ asked, use, reps, seconds, sets, rest }) => ({ asked, use, reps, seconds, sets, rest })) ?? []) });
/** Time and equipment in, a workout in sets out. */
export const coachMe = (said: string, minutes: number, gear: string, level: string) => send<PlanResult>("/api/plan", said, { coach: "true", minutes: String(minutes), gear, level });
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
