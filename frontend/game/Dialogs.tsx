"use client";
import { TELL } from "@/core/fix";
import type { Fault } from "@/core/form";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Download, House, Share2, Trophy } from "lucide-react";
import type { Game } from "@/core/engine";
import { LEGS, pointsOf } from "@/core/engine";
import { POINTS, STATIONS } from "@/core/config";
import { formal, lang, t, translated } from "@/core/i18n";
import { challengeDone, rankOf, recordsOf, today, type Progress } from "@/core/save";
import { Confetti } from "./Confetti";
import { Legend } from "./Legend";
import { SplitFlap } from "@/components/SplitFlap";
import { english, roast } from "./api";
import { facts } from "./facts";
import { scorecardPdf } from "./pdf";
import { Today, time, todayFacts } from "./Records";
import { hush, sayReply } from "./voice";

/** With `onClose`, the Escape key closes it. Without, the player has to choose. */
export function Modal({ title, wide = false, onClose, children }: { title: string; wide?: boolean; onClose?: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), calm = !!onClose; // start at the title, not on the first button
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); if (calm) d.querySelector("h2")!.focus(); return () => d.close(); }, [calm]);
  return (
    <dialog ref={ref} aria-labelledby="dlg" onCancel={(e) => { e.preventDefault(); onClose?.(); }} className={`m-auto ${wide ? "w-[min(48rem,96vw)]" : "w-[min(36rem,92vw)]"} play rounded-3xl bg-paper p-6 text-ink shadow-2xl backdrop:bg-ink/70 md:p-9`}>
      <h2 id="dlg" tabIndex={-1} className="khand text-5xl font-bold !shadow-none !outline-none max-md:text-3xl">{title}</h2>{children}
    </dialog>
  );
}
/** Safety text: the player's language first, then the English original, because a translation can be wrong. */
const Both = ({ text }: { text: string }) => <>{formal(text)}{translated() && formal(text) !== text && <span lang="en" className="mt-1 block text-[.8em] font-normal">{text}</span>}</>;

export function PauseDialog({ facts, onResume, onUnwell, onEnd }: { facts: [string, string][] | null; onResume: () => void; onUnwell: () => void; onEnd: () => void }) {
  return <Modal title={t("The train is waiting")}><p className="mt-3 text-xl">{t("No fare while you are paused. Take as long as you need.")}</p>{facts && <dl className="khand mt-5 grid grid-cols-3 gap-3 text-base font-bold [&_dd]:text-4xl [&_dd]:tabular-nums max-md:[&_dd]:text-2xl">{facts.map(([v, l]) => <div key={l} className="rounded-2xl bg-ink/6 px-4 py-3"><dd>{v}</dd><dt className="mt-1 opacity-75">{l}</dt></div>)}</dl>}<div className="mt-6 grid gap-3"><button autoFocus className="btn btn-go" onClick={onResume}>{t("Keep going")}</button><button className="btn btn-paper" onClick={onUnwell}>{formal("I don't feel well")}</button><button className="btn btn-stop" onClick={onEnd}>{t("Stop the ride")}</button></div><details className="mt-4"><summary className="flex min-h-11 cursor-pointer items-center text-lg font-bold underline underline-offset-4">{t("What do the colours mean?")}</summary><div className="mt-2 text-base"><Legend of={["yellow", "green", "you", "red", "going", "full", "careful"]} /></div></details></Modal>;
}
export function PainDialog({ heard, onExcuse, onReal }: { heard: string; onExcuse: () => void; onReal: () => void }) {
  return <Modal title={formal("Is that real pain?")}><p className="mt-3 text-xl">“{heard}”</p><p className="mt-3 text-xl"><Both text="Stand still for a moment. Which one is it?" /></p><div className="mt-6 grid gap-4"><button className="btn btn-stop !min-h-20" onClick={onReal}><span><Both text="Real pain" /></span></button><button className="btn btn-paper !min-h-20" onClick={onExcuse}><span><Both text="Just an excuse" /></span></button></div></Modal>;
}
export function UnwellScreen({ urgent, onHome }: { urgent: boolean; onHome: () => void }) {
  return (
    <main className="play paper grid min-h-[100svh] place-items-center p-6">
      <div className="max-w-2xl text-xl leading-relaxed">
        <h1 className="khand text-6xl font-bold md:text-7xl"><Both text={urgent ? "Get medical help now" : "The workout is over. Rest now."} /></h1>
        <p className="mt-5"><Both text={urgent ? "Chest pain, fainting or trouble breathing needs urgent care. Stop moving, sit down, and call an ambulance or get someone near you to help." : "Stop exercising, sit down and rest. If the pain continues or gets worse, see a doctor."} /></p>
        {!urgent && <p className="mt-4 font-bold"><Both text="If you have chest pain, feel faint or can't breathe normally, get urgent medical help now." /></p>}
        <p className="mt-6"><a className="btn btn-stop" href="tel:112">{t("Call 112 (India)")}</a></p>
        <button className="mt-8 min-h-11 text-lg font-bold underline underline-offset-4" onClick={onHome}>{t("Back to start")}</button>
      </div>
    </main>
  );
}

export function Scorecard({ g, progress, before, sample, gentle, onAgain }: { g: Game; progress: Progress; before: Progress; sample: boolean; gentle: boolean; onAgain: () => void }) {
  const won = g.phase === "won", lost = g.phase === "lost", s = g.stats, where = STATIONS[Math.min(LEGS, g.leg)].name;
  const [meaning, setMeaning] = useState(""), [pdf, setPdf] = useState<File | null>(null), [note, setNote] = useState(""), [verdict, setVerdict] = useState("");
  const dare = !sample && challengeDone(g) && before.challengeDay !== today(), points = pointsOf(g) + (dare ? POINTS.challenge : 0), records = sample ? [] : recordsOf(before, g, points), rank = rankOf(progress.points), up = !sample && rank.label !== rankOf(before.points).label;
  const big = won ? "घर आ गया!" : lost ? "उतरो!" : "फिर मिलेंगे!";
  const title = won ? t("Home! Ride time: {time}", { time: time(s.rideMs) }) : lost ? t("Out of money near {name}", { name: where }) : t("You got off near {name}", { name: where });
  const stats: [string, string][] = [[`${points}`, t("points")], [`₹${Math.round(s.earned)}`, t("earned")], [`₹${Math.round(s.spent)}`, t("spent on comfort")], [`${s.argumentsWon}`, t("arguments won")], [`${s.voiceWins}`, t("voice tasks won")], [`${s.poses}`, t("outlines filled")], [`${g.bestCombo}`, t("best combo")], ...(sample ? [] : [[`${progress.streak}`, t("day streak")] as [string, string]])];
  const squat = s.deg.squat;
  if (squat) stats.push([`${Math.round(squat.sum / squat.n)}°`, t("average knee angle")], [`${squat.best}°`, t("deepest squat")]);
  const said = s.bestExcuse, judged = s.cleanReps + s.badReps, slips = (Object.entries(s.slips) as [Fault, number][]).sort((a, b) => b[1] - a[1]).slice(0, 3), clean = judged ? Math.round((s.cleanReps / judged) * 100) : 0;

  const badge = { points: t("New points record!"), reps: `${t("clean reps")}: ${s.cleanReps}`, combo: `${t("best combo")}: ${g.bestCombo}`, time: `${t("best time")}: ${time(s.rideMs)}` };

  // Aunty's last word, written from this ride's real numbers.
  useEffect(() => {
    if (!s.cleanReps && !s.argumentsWon && !said) return;
    let on = true; roast("end", facts(g, before), [], gentle).then(({ reply }) => { if (!on) return; setVerdict(reply.text); void sayReply("aunty", reply); }).catch(() => {});
    return () => { on = false; hush(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per finished ride
  }, []);
  // Mayura puts the best excuse in English, so friends from anywhere get the joke.
  useEffect(() => {
    if (!said || lang() === "en-IN") return;
    let on = true; english(said).then((r) => { if (on && r.text.toLowerCase() !== said.toLowerCase()) setMeaning(r.text); }).catch(() => {});
    return () => { on = false; };
  }, [said]);
  const makePdf = () => {
    const badges = [...(sample ? [{ text: t("Sample ride: not saved to your progress"), color: "#a3487f", ink: "#fff" }] : []), ...records.map((r) => ({ text: badge[r], color: "#ffc61a" })), ...(up ? [{ text: t("New title: {name}", { name: t(rank.label) }), color: "#ee6c4d" }] : []), ...(dare ? [{ text: `${t("Today's dare is done")} +${POINTS.challenge}`, color: "#8ecdc3" }] : [])];
    return scorecardPdf({ big, title, badges, reps: s.cleanReps, repsLabel: t("clean reps"), stats, excuse: said, excuseLabel: t("Best excuse"), english: meaning, verdict, verdictLabel: t("Aunty's verdict"), line: t("Your daily commute is your workout."), foot: `${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}  ·  ${location.host}`,
      form: judged ? { clean, label: t("of your reps were clean"), next: t("Work on this next time:"), fixes: slips.map(([f, n]) => [t(TELL[f].fix), t(TELL[f].wrong), n]) } : null, today: sample ? null : todayFacts(progress) });
  };
  const failed = (e: unknown) => { console.warn(e); setNote(t("The PDF could not be made. Take a screenshot instead.")); };
  // Phones only open the share sheet straight after a tap, so the PDF is made before anyone asks for it.
  useEffect(() => {
    let on = true;
    makePdf().then((f) => { if (on) setPdf(f); }).catch((e) => { if (on) failed(e); });
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the ride is over, so only the translation and Aunty's verdict can still change
  }, [meaning, verdict]);

  const download = async () => {
    try { // made again on every click, so it always shows what the page shows
      const f = await makePdf(), a = document.createElement("a"), url = URL.createObjectURL(f); a.href = url; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
      setNote(t("Saved. Send the PDF to anyone."));
    } catch (e) { failed(e); }
  };
  const share = async () => {
    if (!pdf) return;
    if (!navigator.canShare?.({ files: [pdf] })) return download(); // most laptops cannot share files
    try { await navigator.share({ files: [pdf], title: "Akhri Local" }); } catch (e) { if (!(e instanceof DOMException && e.name === "AbortError")) download(); }
  };
  return (
    <main className="play setup results text-cream">
      {(won || records.length > 0) && <Confetti />}
      <div className="res-page">
        <header className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="min-w-0"><p className="modak text-[clamp(2.2rem,5.4vh,3.6rem)] leading-none text-signal">{big}</p><h1 className="khand mt-1 text-[clamp(1.15rem,2.8vh,1.7rem)] font-bold leading-tight">{title}</h1></div>
          <ul className="khand flex flex-wrap gap-2 text-base font-bold text-ink md:ml-auto [&>li]:flex [&>li]:min-h-9 [&>li]:items-center [&>li]:gap-1.5 [&>li]:rounded-full [&>li]:px-3.5">
            {sample && <li className="bg-mauve text-white">{t("Sample ride: not saved to your progress")}</li>}
            {records.map((r) => <li key={r} className="pop bg-signal"><Trophy aria-hidden className="size-4" strokeWidth={2.6} />{badge[r]}</li>)}
            {up && <li className="bg-coral">{t("New title: {name}", { name: t(rank.label) })}</li>}{dare && <li className="bg-[#8ecdc3]">{t("Today's dare is done")} +{POINTS.challenge}</li>}
          </ul>
        </header>
        <div className="res-grid">
          <div className="res-col">
            <section aria-label={t("clean reps")} className="ticket res-ticket">
              <div className="flex items-end gap-4"><SplitFlap value={s.cleanReps} pad={2} label={t("clean reps")} className="text-[clamp(3.6rem,11vh,6rem)]" /><p className="khand pb-1 text-2xl font-bold leading-none">{t("clean reps")}</p></div>
              <dl className="res-stats">{stats.map(([v, l]) => <div key={l}><dd>{v}</dd><dt>{l}</dt></div>)}</dl>
              {squat && <p className="text-xs leading-snug opacity-75">{t("180° is standing straight and 90° is a chair-deep squat. One camera can only estimate this, so expect it to be a few degrees off.")}</p>}
              {said && <p className="border-t-2 border-dashed border-ink/30 pt-3 text-lg font-bold leading-snug"><span className="khand block text-base text-mauve">{t("Best excuse")}</span>“{said}”{meaning && <span lang="en" className="mt-0.5 block text-sm font-normal">{meaning}</span>}</p>}
            </section>
            {verdict && <div aria-live="polite" className="say pop !max-w-none"><p className="khand text-base font-bold text-mauve">{t("Aunty's verdict")}</p><p className="text-lg font-bold leading-snug">{verdict}</p></div>}
          </div>
          <div className="res-col">
            {judged > 0 && <section aria-labelledby="form" className="res-card">
              <h2 id="form" className="res-h"><span className="tabular-nums text-signal">{clean}%</span> {t("of your reps were clean")}</h2>
              <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-cream/15"><div className="h-full rounded-full bg-signal" style={{ width: `${clean}%` }} /></div>
              {slips.length > 0 ? <><p className="mt-3 text-sm opacity-80">{t("Work on this next time:")}</p>
                <ol className="mt-2 grid gap-2">{slips.map(([f, n]) => <li key={f} className="flex items-center gap-3 rounded-xl bg-cream/8 px-3.5 py-2.5"><div className="min-w-0 flex-1"><p className="khand text-lg font-bold leading-tight text-[#7df0c0]">{t(TELL[f].fix)}</p><p className="text-sm leading-snug opacity-85">{t(TELL[f].wrong)}</p></div><b className="khand text-lg tabular-nums text-signal">× {n}</b></li>)}</ol></> : <p className="mt-3 text-base">{t("Every rep counted. Aunty is speechless.")}</p>}
            </section>}
            {!sample && <Today p={progress} small />}
          </div>
        </div>
        <footer className="res-go"><button className="btn btn-go" onClick={onAgain}>{won ? t("Ride again") : t("Catch the next one")}</button>
          <button className="btn btn-paper" aria-label={t("Share PDF")} disabled={!pdf} onClick={() => void share()}><Share2 aria-hidden className="size-5" /><span>{t("Share PDF")}</span></button><button className="btn btn-paper" aria-label={t("Download PDF")} disabled={!pdf} onClick={() => void download()}><Download aria-hidden className="size-5" /><span>{t("Download PDF")}</span></button>
          <Link href="/" className="btn res-home" aria-label={t("Home")}><House aria-hidden className="size-5" /><span>{t("Home")}</span></Link><p role="status" className="text-sm font-semibold empty:hidden">{note}</p></footer>
      </div>
    </main>
  );
}
