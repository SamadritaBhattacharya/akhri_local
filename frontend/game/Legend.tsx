"use client";
// What the colours on the player mean. The same words in "How to play" and on the pause page.
import { t } from "@/core/i18n";

export type Swatch = "yellow" | "green" | "you" | "red" | "going" | "full" | "careful";
const WORDS: Record<Swatch, [string, string]> = {
  yellow: ["Yellow dots", "the shape to copy"], green: ["Green dots", "that part is right"], you: ["Thin green lines", "your body, as the camera sees it"], red: ["Red line, yellow arrow", "the mistake, and which way to move"],
  going: ["Yellow number", "keep going"], full: ["Green number", "far enough, it counts"], careful: ["Red number", "slow down, fix your form"],
};
function Picture({ of }: { of: Swatch }) {
  if (of === "going" || of === "full" || of === "careful") return <b className={`rounded-full px-1.5 py-0.5 text-center text-xs tabular-nums ${of === "going" ? "bg-ink text-signal ring-1 ring-signal/60" : of === "full" ? "bg-[#7df0c0] text-ink" : "bg-stop text-white"}`}>{of === "going" ? "128°" : of === "full" ? "92°" : "70°"}</b>;
  return <svg viewBox="0 0 44 18" className="h-[18px] w-11">
    {of === "red" ? <><path d="M3 13 20 5" stroke="#ff4630" strokeWidth="4.5" strokeLinecap="round" /><path d="M26 9h13m-5-5 5 5-5 5" fill="none" stroke="#e0a800" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></>
      : of === "you" ? <><path d="M5 13 22 5l17 8" fill="none" stroke="#3fcf9b" strokeWidth="2.2" />{[[5, 13], [22, 5], [39, 13]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3" fill="#3fcf9b" />)}</>
      : [4, 13, 22, 31, 40].map((x) => <circle key={x} cx={x} cy="9" r="2.7" fill={of === "yellow" ? "#ffc61a" : "#3fcf9b"} stroke={of === "yellow" ? "#b98a00" : "none"} strokeWidth=".7" />)}
  </svg>;
}
/** One short row for the sample ride. The part that matters now is lit. */
export function SampleKey({ wrong }: { wrong: boolean }) {
  const all = [["#4aa8ff", "Blue: the body"], ["#ffc61a", "Yellow: copy this"], ["#ff4630", "Red: a mistake"]] as const;
  return <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 rounded-full bg-ink/85 px-3.5 py-1 text-sm [@media(max-height:500px)]:hidden font-semibold max-md:px-2.5 max-md:text-[11px]">{all.map(([c, words], i) => <li key={c} className={`flex items-center gap-1.5 whitespace-nowrap rounded-full transition-colors ${i === 2 && wrong ? "bg-stop px-2 text-white" : ""}`}><span aria-hidden className={i === 1 ? "w-4 border-t-4 border-dotted" : "h-1 w-4 rounded-full"} style={i === 1 ? { borderColor: c } : { background: i === 2 && wrong ? "#fff" : c }} />{t(words)}</li>)}</ul>;
}
export function Legend({ of }: { of: Swatch[] }) {
  return <ul className="grid gap-2 text-left">{of.map((k) => <li key={k} className="grid grid-cols-[3rem_1fr] items-center gap-3 leading-snug"><span aria-hidden className="grid justify-items-center"><Picture of={k} /></span><span><b>{t(WORDS[k][0])}</b>: {t(WORDS[k][1])}</span></li>)}</ul>;
}
