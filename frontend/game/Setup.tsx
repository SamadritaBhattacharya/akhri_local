"use client";
import Link from "next/link";
import { LEVELS, type Level } from "@/core/config";
import type { Sore } from "@/core/engine";
import type { Prefs, Progress } from "@/core/save";

const SORE: [Sore, string][] = [["knees", "Knees"], ["back", "Back"], ["shoulders", "Shoulders"]];
export const time = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

export function Setup({ prefs, set, progress, onStart, error }: { prefs: Prefs; set: (p: Partial<Prefs>) => void; progress: Progress; onStart: (sample: boolean) => void; error: string }) {
  const locked = prefs.cleared === "" || (prefs.cleared === "no" && !prefs.doctorOk);
  const chip = (on: boolean) => `min-h-12 rounded-lg border-3 border-ink px-4 py-2 text-lg font-bold transition-colors ${on ? "bg-ink text-signal" : "hover:bg-signal/60"}`;
  const flip = (s: Sore) => set({ sore: prefs.sore.includes(s) ? prefs.sore.filter((x) => x !== s) : [...prefs.sore, s] });
  return (
    <main className="paper min-h-[100svh] px-4 py-6 md:px-10 md:py-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="board khand px-5 py-3 text-2xl font-bold">आख़री लोकल</Link>
          {progress.rides > 0 && <p className="khand text-xl font-bold">Streak {progress.streak} · Best {progress.bestMs === null ? "none yet" : time(progress.bestMs)}</p>}
        </div>
        <h1 className="khand mt-8 text-6xl font-bold md:text-8xl">Get your ticket</h1>
        <form className="mt-8 grid items-start gap-8 lg:grid-cols-[1.35fr_1fr]" onSubmit={(e) => { e.preventDefault(); if (!locked) onStart(false); }}>
          <div className="space-y-8">
            <fieldset>
              <legend className="khand mb-3 text-3xl font-bold">How fast is your train?</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                {(Object.keys(LEVELS) as Level[]).map((l) => (
                  <label key={l} className={`cursor-pointer rounded-xl border-3 border-ink p-4 transition-colors has-focus-visible:outline-4 has-focus-visible:outline-mauve ${prefs.level === l ? "bg-signal" : "bg-paper hover:bg-signal/30"}`}>
                    <input type="radio" name="level" className="sr-only" checked={prefs.level === l} onChange={() => set({ level: l })} />
                    <span className="khand block text-3xl font-bold">{LEVELS[l].label}</span>
                    <span className="mt-1 block leading-snug">{LEVELS[l].blurb}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="khand mb-3 text-3xl font-bold">Anything sore today?</legend>
              <div className="flex flex-wrap gap-3">{SORE.map(([s, n]) => <button type="button" key={s} aria-pressed={prefs.sore.includes(s)} className={chip(prefs.sore.includes(s))} onClick={() => flip(s)}>{n}</button>)}</div>
              <p className="mt-3">We swap in gentler moves for those areas.</p>
            </fieldset>
            <fieldset>
              <legend className="khand mb-3 text-3xl font-bold">How will you argue?</legend>
              <div className="flex flex-wrap gap-3">
                <button type="button" aria-pressed={!prefs.quiet} className={chip(!prefs.quiet)} onClick={() => set({ quiet: false })}>Out loud</button>
                <button type="button" aria-pressed={prefs.quiet} className={chip(prefs.quiet)} onClick={() => set({ quiet: true })}>Quietly, by tapping</button>
                <button type="button" aria-pressed={prefs.gentle} className={chip(prefs.gentle)} onClick={() => set({ gentle: !prefs.gentle })}>Gentle Aunty, no roasting</button>
              </div>
              <p className="mt-3">Voice clips go to Sarvam through our server and are not stored by us. The mic listens only while its light is on.</p>
            </fieldset>
          </div>
          <div className="ticket p-7 md:p-8">
            <fieldset>
              <legend className="khand text-3xl font-bold">Health check</legend>
              <p className="mt-3 leading-relaxed">Fill in the official <a className="font-bold text-teal underline underline-offset-4" href="https://eparmedx.com/" target="_blank" rel="noreferrer">PAR-Q+ form</a> first. Did it clear you to exercise?</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" aria-pressed={prefs.cleared === "yes"} className={chip(prefs.cleared === "yes")} onClick={() => set({ cleared: "yes" })}>Yes, cleared</button>
                <button type="button" aria-pressed={prefs.cleared === "no"} className={chip(prefs.cleared === "no")} onClick={() => set({ cleared: "no", doctorOk: false })}>No, or not sure</button>
              </div>
              {prefs.cleared === "no" && <label className="mt-4 flex cursor-pointer gap-3 leading-snug"><input type="checkbox" className="mt-1 size-6 shrink-0 accent-teal" checked={prefs.doctorOk} onChange={(e) => set({ doctorOk: e.target.checked })} />A doctor or qualified exercise professional has said I can do this workout.</label>}
              <p className="mt-4 text-base">This answer stays in this browser.</p>
            </fieldset>
            <button type="submit" disabled={locked} className="btn btn-go mt-7 w-full !text-3xl">Board the train</button>
            {locked && <p className="mt-3">Answer the health check to board.</p>}
            <button type="button" className="mt-5 min-h-11 w-full text-lg font-bold underline underline-offset-4" onClick={() => onStart(true)}>No camera? Watch a sample ride</button>
            {error && <p role="alert" className="mt-4 rounded-lg bg-stop p-4 font-bold text-white">{error}</p>}
          </div>
        </form>
      </div>
    </main>
  );
}
