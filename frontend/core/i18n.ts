// Screen text and ready-made lines in the player's language. Text falls back to English, lines to Hinglish.
import { LINES, type LineId } from "./lines";

export const LANGS = [
  ["hinglish", "Hinglish"], ["hi-IN", "हिन्दी"], ["en-IN", "English"], ["mr-IN", "मराठी"], ["ta-IN", "தமிழ்"], ["te-IN", "తెలుగు"],
  ["bn-IN", "বাংলা"], ["gu-IN", "ગુજરાતી"], ["kn-IN", "ಕನ್ನಡ"], ["ml-IN", "മലയാളം"], ["pa-IN", "ਪੰਜਾਬੀ"], ["od-IN", "ଓଡ଼ିଆ"],
  ["as-IN", "অসমীয়া"], ["ur-IN", "اردو"], ["ne-IN", "नेपाली"], ["kok-IN", "कोंकणी"], ["mai-IN", "मैथिली"], ["doi-IN", "डोगरी"], ["sd-IN", "सिन्धी"], ["ks-IN", "کٲشُر"],
  ["sa-IN", "संस्कृतम्"], ["sat-IN", "ᱥᱟᱱᱛᱟᱲᱤ"], ["mni-IN", "ꯃꯩꯇꯩꯂꯣꯟ"], ["brx-IN", "बर'"],
] as const;
export type Lang = (typeof LANGS)[number][0];
/** The same names in English letters, for anyone who cannot read that script. */
export const ENGLISH: Partial<Record<Lang, string>> = {
  "hi-IN": "Hindi", "mr-IN": "Marathi", "ta-IN": "Tamil", "te-IN": "Telugu", "bn-IN": "Bengali", "gu-IN": "Gujarati", "kn-IN": "Kannada", "ml-IN": "Malayalam", "pa-IN": "Punjabi", "od-IN": "Odia",
  "as-IN": "Assamese", "ur-IN": "Urdu", "ne-IN": "Nepali", "kok-IN": "Konkani", "mai-IN": "Maithili", "doi-IN": "Dogri", "sd-IN": "Sindhi", "ks-IN": "Kashmiri", "sa-IN": "Sanskrit", "sat-IN": "Santali", "mni-IN": "Manipuri", "brx-IN": "Bodo",
};
/** Bulbul has no voice of its own for these, so the closest language reads them. */
export const borrowedVoice = (l: Lang) => LANGS.findIndex(([x]) => x === l) >= 12;
/** "Auto" starts from what the browser is set to. English stays Hinglish, because most Indian browsers are in English anyway. */
export function browserLang(list: readonly string[] = typeof navigator === "undefined" ? [] : navigator.languages): Lang {
  for (const x of list) { const code = x.toLowerCase().split("-")[0].replace(/^or$/, "od"); if (code === "en") continue; const hit = LANGS.find(([l]) => l.split("-")[0] === code); if (hit) return hit[0]; }
  return "hinglish";
}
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
