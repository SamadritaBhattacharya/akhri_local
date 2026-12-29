"use client";
// Before chapter 1: where we are, who is on the train and what the player does, told aloud. The camera opens after it. It can be skipped at any moment.
import { ArrowRight, Camera, FastForward } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { formal, t } from "@/core/i18n";
import { hingOf, meaning, st, type Feel } from "@/core/saga.hinglish";
import { SAGA } from "@/core/saga.lines";
import { FACE } from "@/three/story/state";
import { AudioBar } from "./AudioBar";
import { COLOUR } from "./StoryHud";
import { sfx } from "./sound";
import { hush, narrate, perform } from "./voice";

const PAGES = SAGA.intro, LAST = PAGES.length - 1;
export function Intro({ sample, onFeel, onDone }: { sample: boolean; onFeel: (f: Feel) => void; onDone: () => void }) {
  const [no, setNo] = useState(0), p = PAGES[no], gone = useRef(false), go = useRef<HTMLButtonElement>(null);
  const done = useCallback(() => { if (gone.current) return; gone.current = true; hush(); sfx.tap(); onDone(); }, [onDone]);
  const next = useCallback(() => { if (no === LAST) done(); else { sfx.tap(); setNo(no + 1); } }, [no, done]);

  useEffect(() => {
    let on = true; const h = hingOf(p.text), said = h?.text ?? t(p.text); if (h) onFeel(h.feel);
    // Long enough to read, also with the sound off or no voice at all.
    void Promise.all([h ? perform(FACE[p.who], h) : narrate(FACE[p.who], said, p.who === "tc" ? 0.8 : 1, 1), new Promise((r) => setTimeout(r, 1200 + said.length * 45))]).then(() => { if (!on) return; if (no < LAST) setNo(no + 1); else if (sample) done(); });
    return () => { on = false; hush(); };
  }, [no, p, sample, onFeel, done]);
  useEffect(() => {
    go.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (document.querySelector("[popover]:popover-open")) return; if (e.key === "Escape") done(); if (e.key === "ArrowRight") next(); if (e.key === "ArrowLeft") setNo((n) => Math.max(0, n - 1)); };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  }, [next, done]);

  return (
    <section aria-label={t("The story so far")} className="hud intro absolute inset-0 z-30 overflow-hidden bg-ink text-cream">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {PAGES.map((x, i) => (Math.abs(i - no) < 2 ? <img key={x.pic} src={`/story/intro/${x.pic}.webp`} alt="" className={i === no ? "on" : ""} /> : null))}
      <div aria-hidden className="intro-shade" />
      <button type="button" tabIndex={-1} aria-label={t("Next")} className="absolute inset-0 cursor-pointer" onClick={next} />
      <div className="absolute inset-x-5 top-4 flex items-center gap-4 max-md:inset-x-3 max-md:top-3">
        <div aria-hidden className="flex flex-1 gap-1.5">{PAGES.map((x, i) => <i key={x.pic} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i <= no ? "bg-signal" : "bg-cream/25"}`} />)}</div>
        <AudioBar speakerOnly micOn={false} onMic={() => {}} />
        <button type="button" data-intro-skip className="btn btn-paper" onClick={done}><FastForward aria-hidden className="size-5" />{t("Skip")}</button>
      </div>
      <div className="intro-text pointer-events-none absolute">
        <div key={no} aria-live="polite">
          <h2 className="khand font-bold" style={{ color: p.who === "text" ? "#ffc61a" : COLOUR[p.who] }}>{st(p.title)}</h2>
          <p className="intro-line">{p.who === "text" ? st(p.text) : `“${st(p.text)}”`}</p>
          {meaning(p.text) && <p lang="en" className="intro-en">{meaning(p.text)}</p>}
        </div>
        {no === LAST && <p className="mt-4 flex items-start gap-2.5 text-lg font-medium leading-snug max-md:text-sm"><Camera aria-hidden className="mt-0.5 size-5 shrink-0 text-signal" />{sample ? t("Sample story, no real workout") : formal("Next, your browser asks for the camera. The video stays on your device.")}</p>}
        <button ref={go} type="button" data-intro-next className="btn btn-go pointer-events-auto mt-6 max-md:mt-4" onClick={next}>{no === LAST ? (sample ? t("Start the story") : t("Turn on the camera")) : t("Next")}<ArrowRight aria-hidden className="size-5" /></button>
      </div>
    </section>
  );
}
