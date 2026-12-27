// The browser's own speech-to-text, for saying a workout list. It is free. Chrome and Safari have it, Firefox does not.
import { lang } from "@/core/i18n";
import { listening } from "./sound";

type Heard = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type Recognizer = { lang: string; interimResults: boolean; continuous: boolean; onresult: ((e: Heard) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; start: () => void; stop: () => void };
const maker = () => { const w = window as unknown as Record<string, (new () => Recognizer) | undefined>; return w.SpeechRecognition ?? w.webkitSpeechRecognition; };
export const canDictate = () => typeof window !== "undefined" && !!maker();

export function dictate(): { stop: () => void; done: Promise<string> } {
  const r = new (maker()!)(); let words = "";
  r.lang = lang() === "hinglish" ? "hi-IN" : lang(); r.interimResults = false; r.continuous = false;
  const done = new Promise<string>((ok) => { r.onresult = (e) => { words = Array.from(e.results, (x) => x[0].transcript).join(" ").trim(); }; r.onend = r.onerror = () => { listening(false); ok(words); }; });
  listening(true); // the music goes quiet, so it is not mistaken for the player
  try { r.start(); } catch { listening(false); return { stop: () => {}, done: Promise.resolve("") }; }
  return { stop: () => r.stop(), done };
}
