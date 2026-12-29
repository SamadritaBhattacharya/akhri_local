// Story Mode in Hinglish: what the screen shows, what the voice says and how it feels. The English line in saga.lines.ts is the key.
// backend/make_story.py records these lines once with Bulbul. The game only plays the saved files, so a ride never calls Sarvam.
import { lang, t } from "./i18n";
import data from "./saga.hinglish.json";
import recorded from "./saga.recorded.json";
import type { SagaLines, Speaker } from "./saga.lines";

export type Feel = "warm" | "tender" | "sad" | "urgent" | "comic" | "eerie" | "stern" | "joy";
export type Hing = { id: string; who: Speaker; feel: Feel; en: string; text: string; speech: string };
const HING = new Map(Object.entries(data.lines).map(([id, l]) => [l.en, { id, ...l } as Hing])), LABELS = data.labels as Record<string, string>, SAVED = new Set<string>(recorded);

/** Hinglish for everybody, except somebody who picked English. */
export const inHinglish = () => lang() !== "en-IN";
export const hingOf = (en: string): Hing | null => (inHinglish() ? HING.get(en) ?? null : null);
/** Story words for the screen. */
export const st = (en: string) => (inHinglish() ? HING.get(en)?.text ?? LABELS[en] : undefined) ?? t(en);
/** The small line under a Hinglish subtitle. */
export const meaning = (en: string) => (hingOf(en) ? t(en) : null);
export const clipOf = (l: Hing) => (SAVED.has(l.id) ? `/story/${l.id}.mp3` : null);

/** pause: silence after the line, so it can sink in. face: Aunty's, -1 angry to 1 smiling. rate and pitch: only for the browser's voice, when there is no recording. */
export const FEEL: Record<Feel, { pause: number; face: number; rate: number; pitch: number }> = {
  warm: { pause: 350, face: 0.6, rate: 0.98, pitch: 1.05 }, tender: { pause: 800, face: 0.35, rate: 0.86, pitch: 1 }, sad: { pause: 1000, face: -0.25, rate: 0.8, pitch: 0.9 }, urgent: { pause: 80, face: -0.2, rate: 1.2, pitch: 1.15 },
  comic: { pause: 300, face: 0.4, rate: 1.05, pitch: 1.15 }, eerie: { pause: 700, face: -0.1, rate: 0.82, pitch: 0.75 }, stern: { pause: 450, face: -0.6, rate: 0.9, pitch: 0.8 }, joy: { pause: 300, face: 0.95, rate: 1.1, pitch: 1.2 },
};
/** Everything one chapter may say, so its voices are ready before they are needed. */
export function clipsOf(s: SagaLines, chapter: number): string[] {
  const c = s.chapters[chapter], last = chapter === s.chapters.length - 1;
  const all = [...[...c.scene, ...c.left.after, ...c.right.after, ...c.skipped, ...c.hook, ...(last ? Object.values(s.endings).flatMap((e) => e.lines) : [])].map((l) => l.text), ...c.left.doing, ...c.right.doing, ...(chapter ? [] : [...s.intro.map((l) => l.text), ...s.crush, ...s.rest, ...s.brake])];
  return [...new Set(all.flatMap((x) => { const h = hingOf(x), u = h && clipOf(h); return u ? [u] : []; }))];
}
