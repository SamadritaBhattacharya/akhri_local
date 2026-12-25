// Screen text and ready-made lines in the player's language. Text falls back to English, lines to Hinglish.
import { LINES, type LineId } from "./lines";

export const LANGS = [
  ["hinglish", "Hinglish"], ["hi-IN", "हिन्दी"], ["en-IN", "English"], ["mr-IN", "मराठी"], ["ta-IN", "தமிழ்"], ["te-IN", "తెలుగు"],
  ["bn-IN", "বাংলা"], ["gu-IN", "ગુજરાતી"], ["kn-IN", "ಕನ್ನಡ"], ["ml-IN", "മലയാളം"], ["pa-IN", "ਪੰਜਾਬੀ"], ["od-IN", "ଓଡ଼ିଆ"],
] as const;
export type Lang = (typeof LANGS)[number][0];
type Words = { lines: Partial<Record<LineId, string>>; ui: Record<string, string> };

const EMPTY: Words = { lines: {}, ui: {} };
let words = EMPTY, now: Lang = "hinglish";
export const lang = () => now;
export function setWords(l: Lang, w: Words = EMPTY) {
  now = l; words = w;
  if (typeof document !== "undefined") document.documentElement.lang = l === "hinglish" ? "en" : l; // screen readers pick the voice from this
}

let asked = 0;
export async function loadLang(l: Lang): Promise<void> {
  const mine = ++asked;
  let w = EMPTY;
  if (l !== "hinglish") try { const r = await fetch(`/api/lang/${l}`); if (r.ok) w = await r.json() as Words; } catch { /* no network: English text still works */ }
  if (mine === asked) setWords(l, w);
}

/** Screen text. The English sentence is the key, and {name} is filled in after translation. */
export function t(text: string, vars: Record<string, string | number> = {}): string {
  return (words.ui[text] ?? text).replace(/\{(\w+)\}/g, (all, k: string) => String(vars[k] ?? all));
}
/** Health and safety text. The same lookup, but make_lang.py sends these to Sarvam Translate for exact, formal wording. */
export const formal = t;
/** Is the health text on screen a translation? Then its English original is shown too. */
export const translated = () => now !== "hinglish" && now !== "en-IN" && Object.keys(words.ui).length > 0;
/** What a character says, as shown on screen. */
export const lineText = (id: LineId) => words.lines[id] ?? LINES[id].text;
/** The same line as the voice reads it. */
export const lineSpeech = (id: LineId) => words.lines[id] ?? LINES[id].speech;
