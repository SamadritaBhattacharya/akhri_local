"use client";
import { TELL } from "@/core/fix";
import type { Fault } from "@/core/form";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Game } from "@/core/engine";
import { LEGS, pointsOf } from "@/core/engine";
import { POINTS, STATIONS } from "@/core/config";
import { formal, lang, t, translated } from "@/core/i18n";
import { challengeDone, rankOf, today, type Progress } from "@/core/save";
import { SplitFlap } from "@/components/SplitFlap";
import { english, roast } from "./api";
import { facts } from "./facts";
import { scorecardPdf } from "./pdf";
import { Today, time } from "./Records";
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
  return <Modal title={t("The train is waiting")}><p className="mt-3 text-xl">{t("No fare while you are paused. Take as long as you need.")}</p>{facts && <dl className="khand mt-5 grid grid-cols-3 gap-3 text-base font-bold [&_dd]:text-4xl [&_dd]:tabular-nums max-md:[&_dd]:text-2xl">{facts.map(([v, l]) => <div key={l} className="rounded-2xl bg-ink/6 px-4 py-3"><dd>{v}</dd><dt className="mt-1 opacity-75">{l}</dt></div>)}</dl>}<div className="mt-6 grid gap-3"><button autoFocus className="btn btn-go" onClick={onResume}>{t("Keep going")}</button><button className="btn btn-paper" onClick={onUnwell}>{formal("I don't feel well")}</button><button className="btn btn-stop" onClick={onEnd}>{t("Stop the ride")}</button></div></Modal>;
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
  const dare = !sample && challengeDone(g) && before.challengeDay !== today(), points = pointsOf(g) + (dare ? POINTS.challenge : 0), record = !sample && before.bestPoints > 0 && points > before.bestPoints, rank = rankOf(progress.points), up = !sample && rank.label !== rankOf(before.points).label;
  const big = won ? "घर आ गया!" : lost ? "उतरो!" : "फिर मिलेंगे!";
  const title = won ? t("Home! Ride time: {time}", { time: time(s.rideMs) }) : lost ? t("Out of money near {name}", { name: where }) : t("You got off near {name}", { name: where });
  const stats: [string, string][] = [[`${points}`, t("points")], [`₹${Math.round(s.earned)}`, t("earned")], [`₹${Math.round(s.spent)}`, t("spent on comfort")], [`${s.argumentsWon}`, t("arguments won")], [`${s.voiceWins}`, t("voice tasks won")], [`${s.poses}`, t("outlines filled")], [`${g.bestCombo}`, t("best combo")], ...(sample ? [] : [[`${progress.streak}`, t("day streak")] as [string, string]])];
  const squat = s.deg.squat;
  if (squat) stats.push([`${Math.round(squat.sum / squat.n)}°`, t("average knee angle")], [`${squat.best}°`, t("deepest squat")]);
  const said = s.bestExcuse, judged = s.cleanReps + s.badReps, slips = (Object.entries(s.slips) as [Fault, number][]).sort((a, b) => b[1] - a[1]).slice(0, 3);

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
  // Phones only open the share sheet straight after a tap, so the PDF is made before anyone asks for it.
  useEffect(() => {
    let on = true;
    scorecardPdf({ big, title, reps: s.cleanReps, repsLabel: t("clean reps"), stats, excuse: said, excuseLabel: t("Best excuse"), english: meaning, line: t("Your daily commute is your workout."), foot: `${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}  ·  ${location.host}`, sample: sample ? t("Sample ride: not saved to your progress") : "" })
      .then((f) => { if (on) setPdf(f); }).catch((e) => { console.warn(e); if (on) setNote(t("The PDF could not be made. Take a screenshot instead.")); });
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the ride is over, so only the translation can still change
  }, [meaning]);

  const download = () => {
    if (!pdf) return;
    const a = document.createElement("a"), url = URL.createObjectURL(pdf); a.href = url; a.download = pdf.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    setNote(t("Saved. Send the PDF to anyone."));
  };
  const share = async () => {
    if (!pdf) return;
    if (!navigator.canShare?.({ files: [pdf] })) return download(); // most laptops cannot share files
    try { await navigator.share({ files: [pdf], title: "Akhri Local" }); } catch (e) { if (!(e instanceof DOMException && e.name === "AbortError")) download(); }
  };
  return (
    <main className="play setup min-h-[100svh] px-4 py-7 text-cream md:px-10 md:py-12">
      {(won || record) && <div aria-hidden className="party">{Array.from({ length: 60 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, background: ["#ffc61a", "#ee6c4d", "#7df0c0", "#a3487f", "#fbf4e6"][i % 5], animationDelay: `${(i * 0.13) % 1.8}s`, "--x": `${((i * 53) % 30) - 15}vw`, "--r": `${(i * 97) % 900}deg` } as CSSProperties} />)}</div>}
      <div className="mx-auto max-w-5xl">
        {sample && <p className="khand mb-8 w-fit rounded-md bg-mauve px-4 py-2 text-xl font-bold text-white">{t("Sample ride: not saved to your progress")}</p>}
        <p className="modak text-[clamp(3rem,10vw,7.5rem)] text-signal">{big}</p>
        <h1 className="khand text-2xl font-bold md:text-5xl">{title}</h1>
        {(record || up || dare) && <ul className="khand mt-4 flex flex-wrap gap-3 text-2xl font-bold text-ink">{record && <li className="rounded-md bg-signal px-4 py-2">{t("New points record!")}</li>}{up && <li className="rounded-md bg-coral px-4 py-2">{t("New title: {name}", { name: t(rank.label) })}</li>}{dare && <li className="rounded-md bg-[#8ecdc3] px-4 py-2">{t("Today's dare is done")} +{POINTS.challenge}</li>}</ul>}
        {verdict && <div aria-live="polite" className="say pop mt-6 max-w-3xl"><p className="khand text-xl font-bold text-mauve">{t("Aunty's verdict")}</p><p className="mt-1 text-3xl font-bold leading-tight max-md:text-lg">{verdict}</p></div>}
        <div className="ticket mt-8 grid gap-8 rounded-3xl p-6 max-md:mt-5 max-md:gap-5 md:grid-cols-[1.1fr_1fr] md:p-10">
          <div><SplitFlap value={s.cleanReps} pad={3} label={t("clean reps")} className="text-7xl md:text-9xl" /><p className="khand mt-3 text-3xl font-bold">{t("clean reps")}</p></div>
          <dl className="khand grid grid-cols-2 content-start gap-x-6 gap-y-5 text-xl font-bold [&_dd]:text-5xl max-md:gap-y-3 max-md:text-base max-md:[&_dd]:text-3xl">{stats.map(([v, l]) => <div key={l}><dd>{v}</dd><dt>{l}</dt></div>)}</dl>
          {squat && <p className="text-lg md:col-span-2">{t("180° is standing straight and 90° is a chair-deep squat. One camera can only estimate this, so expect it to be a few degrees off.")}</p>}
          {said && <p className="border-t-2 border-dashed border-ink/40 pt-6 text-2xl max-md:text-lg font-bold md:col-span-2"><span className="khand block text-xl text-mauve">{t("Best excuse")}</span>“{said}”{meaning && <span lang="en" className="mt-2 block text-xl font-normal">{meaning}</span>}</p>}
        </div>
        {judged > 0 && <section aria-labelledby="form" className="mt-6 rounded-3xl border border-cream/12 bg-ink/75 p-5 md:p-7">
          <h2 id="form" className="khand text-4xl font-bold max-md:text-2xl"><span className="tabular-nums text-signal">{Math.round((s.cleanReps / judged) * 100)}%</span> {t("of your reps were clean")}</h2>
          {slips.length > 0 ? <><p className="mt-1 text-lg">{t("Work on this next time:")}</p>
            <ol className="mt-3 grid gap-3 md:grid-cols-3">{slips.map(([f, n]) => <li key={f} className="rounded-xl bg-cream/10 p-4"><p className="text-lg leading-snug">{t(TELL[f].wrong)} <b className="tabular-nums text-signal">× {n}</b></p><p className="khand mt-1 text-2xl font-bold leading-tight text-[#7df0c0] max-md:text-xl">{t(TELL[f].fix)}</p></li>)}</ol></> : <p className="mt-1 text-lg">{t("Every rep counted. Aunty is speechless.")}</p>}
        </section>}
        {!sample && <Today p={progress} />}
        <div className="mt-8 flex flex-wrap gap-3"><button className="btn btn-go" onClick={onAgain}>{won ? t("Ride again") : t("Catch the next one")}</button><button className="btn btn-paper" disabled={!pdf} onClick={() => void share()}>{t("Share PDF")}</button><button className="btn btn-paper" disabled={!pdf} onClick={download}>{t("Download PDF")}</button></div>
        <p role="status" className="mt-4 min-h-8 text-xl">{note}</p>
      </div>
    </main>
  );
}
