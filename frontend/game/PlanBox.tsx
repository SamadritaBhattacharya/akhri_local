"use client";
// "My own workout": say it, type it or paste a favourite video, and Aunty turns it into moves the camera can count.
import { Mic as MicIcon, Square, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MOVES, POSES, type MoveId, type PoseId } from "@/core/config";
import type { Plan } from "@/core/engine";
import { formal, t, translated } from "@/core/i18n";
import { makePlan, type Said } from "./api";
import { Mic, type Recording } from "./voice";

const nameOf = (use: string) => (use in MOVES ? MOVES[use as MoveId].name : POSES[use as PoseId].name);

export function PlanBox({ plan, onPlan, quiet }: { plan: Plan; onPlan: (p: Plan | null) => void; quiet: boolean }) {
  const [text, setText] = useState(""), [url, setUrl] = useState(""), [state, setState] = useState<"" | "mic" | "busy" | "fail" | "link" | "empty" | "pain">("");
  const [line, setLine] = useState("");
  const mic = useRef<Mic | null>(null), rec = useRef<Recording | null>(null), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; rec.current?.cancel(); mic.current?.close(); }; }, []);

  const make = async (said: Said) => {
    setState("busy"); setLine("");
    try {
      const r = await makePlan(said, url.trim()); if (!alive.current) return;
      if (r.pain !== "none") return setState("pain");
      if (r.heard) setText(r.heard);
      if (!r.items.length) return setState("empty");
      onPlan({ name: r.name || t("My own workout"), items: r.items }); setLine(r.line ?? ""); setState("");
    } catch (e) { if (alive.current) setState(String(e).includes("422") ? "link" : "fail"); }
  };
  const speak = async () => {
    if (state === "mic") return rec.current?.stop();
    const m = new Mic(); mic.current = m;
    try { await m.open(); } catch { return setState("fail"); }
    if (!alive.current) return m.close();
    setState("mic"); rec.current = m.record(() => {});
    const clip = await rec.current.done; m.close();
    if (!alive.current) return;
    if (clip) await make(clip); else setState("empty");
  };
  const busy = state === "busy", field = "w-full rounded-lg border-3 border-ink bg-white px-4 py-3 text-lg";
  return (
    <fieldset>
      <legend className="khand mb-3 text-3xl font-bold">{t("Want your own workout?")}</legend>
      <div className="grid gap-3">
        <div><label htmlFor="plan" className="mb-1 block font-bold">{t("Your exercises, in any language")}</label><textarea id="plan" rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder="20 squats, 30 high knees, boxing…" className={field} /></div>
        <div><label htmlFor="yt" className="mb-1 block font-bold">{t("Favourite YouTube workout (optional)")}</label><input id="yt" type="url" inputMode="url" maxLength={300} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://youtu.be/…" className={field} /></div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-go !min-h-12 !text-xl" disabled={busy || state === "mic" || (!text.trim() && !url.trim())} onClick={() => void make(text)}>{busy ? t("Making your plan") : t("Make my plan")}</button>
          {!quiet && <button type="button" className={`btn !min-h-12 !text-xl ${state === "mic" ? "btn-stop" : "btn-paper"}`} disabled={busy} onClick={() => void speak()}>{state === "mic" ? <Square aria-hidden className="size-5" fill="currentColor" /> : <MicIcon aria-hidden className="size-6" />}{state === "mic" ? t("Listening. Tap when done") : t("Say it instead")}</button>}
        </div>
      </div>
      <p role="status" className={state && state !== "busy" && state !== "mic" ? "mt-3 rounded-lg bg-signal px-4 py-2 font-bold" : "mt-3"}>
        {state === "pain" ? <>{formal("If something hurts now, rest today. If your knees, back or shoulders are often sore, choose them above and you will get gentler exercises.")}{translated() && <span lang="en" className="mt-1 block text-base font-normal">If something hurts now, rest today. If your knees, back or shoulders are often sore, choose them above and you will get gentler exercises.</span>}</> : state === "link" ? t("I couldn't read that video. Check that it is a YouTube link, or type the exercises.") : state === "empty" ? t("I couldn't find an exercise in that. Try something like: 20 squats, 30 high knees.") : state === "fail" ? t("That didn't work. Try again in a minute, or type it.") : t("The camera can count five moves and five poses, so the rest become the closest one. We read a video's title, we don't watch it.")}
      </p>
      {plan.items.length > 0 && <div className="mt-4 rounded-xl border-3 border-ink bg-paper p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="khand text-3xl font-bold">{plan.name}</h2><button type="button" className="min-h-11 font-bold underline underline-offset-4" onClick={() => { onPlan(null); setLine(""); }}>{t("Use the normal ride")}</button></div>
        {line && <p className="mt-1 text-lg">“{line}”</p>}
        <ol className="mt-3 grid gap-2">{plan.items.map((i, n) => (
          <li key={n} className="flex items-center gap-3 border-t-2 border-ink/15 pt-2 text-lg"><span className="khand w-12 shrink-0 text-3xl font-bold tabular-nums">{i.use in MOVES ? i.reps : "2 s"}</span><span className="min-w-0 flex-1"><b>{i.asked || t(nameOf(i.use))}</b><span className="block text-base">{t(nameOf(i.use))}</span></span>
            <button type="button" aria-label={`${t("Remove")} ${i.asked}`} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-signal" onClick={() => { const items = plan.items.filter((_, m) => m !== n); onPlan(items.length ? { ...plan, items } : null); }}><X aria-hidden className="size-6" strokeWidth={2.5} /></button></li>))}</ol>
      </div>}
    </fieldset>
  );
}
