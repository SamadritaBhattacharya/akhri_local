"use client";
import { useEffect, useRef } from "react";
import type { Game } from "@/core/engine";
import { LEGS } from "@/core/engine";
import { STATIONS } from "@/core/config";
import type { Progress } from "@/core/save";
import { SplitFlap } from "@/components/SplitFlap";
import { time } from "./Setup";

function Modal({ title, children }: { title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} aria-labelledby="dlg" onCancel={(e) => e.preventDefault()} className="m-auto w-[min(36rem,92vw)] rounded-2xl border-3 border-ink bg-paper p-7 text-ink backdrop:bg-ink/75 md:p-9">
      <h2 id="dlg" className="khand text-5xl font-bold">{title}</h2>{children}
    </dialog>
  );
}
export function PauseDialog({ onResume, onUnwell, onEnd }: { onResume: () => void; onUnwell: () => void; onEnd: () => void }) {
  return <Modal title="Train on hold"><p className="mt-3 text-xl">No fare while you are paused. Take as long as you need.</p><div className="mt-6 grid gap-4"><button autoFocus className="btn btn-go" onClick={onResume}>Keep going</button><button className="btn btn-paper" onClick={onUnwell}>I don&apos;t feel well</button><button className="btn btn-stop" onClick={onEnd}>Stop the ride</button></div></Modal>;
}
export function PainDialog({ heard, onExcuse, onReal }: { heard: string; onExcuse: () => void; onReal: () => void }) {
  return <Modal title="Is that real pain?"><p className="mt-3 text-xl">We heard “{heard}”. Stand still for a moment. Which one is it?</p><div className="mt-6 grid gap-4"><button className="btn btn-stop !min-h-20" onClick={onReal}>Real pain</button><button className="btn btn-paper !min-h-20" onClick={onExcuse}>Just an excuse</button></div></Modal>;
}
export function UnwellScreen({ urgent, onHome }: { urgent: boolean; onHome: () => void }) {
  return (
    <main className="paper grid min-h-[100svh] place-items-center p-6">
      <div className="max-w-2xl text-xl leading-relaxed">
        <h1 className="khand text-6xl font-bold md:text-7xl">{urgent ? "Get medical help now" : "Ride over. Rest now."}</h1>
        {urgent ? <p className="mt-5">Chest pain, fainting or trouble breathing needs urgent care. Stop moving, sit down, and call an ambulance or get someone near you to help.</p> : <p className="mt-5">Stop exercising, sit down and rest. If the pain continues or gets worse, see a doctor.</p>}
        {!urgent && <p className="mt-4 font-bold">If you have chest pain, feel faint or can&apos;t breathe normally, get urgent medical help now.</p>}
        <p className="mt-6"><a className="btn btn-stop" href="tel:112">Call 112 (India)</a></p>
        <button className="mt-8 min-h-11 text-lg font-bold underline underline-offset-4" onClick={onHome}>Back to start</button>
      </div>
    </main>
  );
}
export function Scorecard({ g, progress, sample, onAgain }: { g: Game; progress: Progress; sample: boolean; onAgain: () => void }) {
  const won = g.phase === "won", lost = g.phase === "lost", s = g.stats, where = STATIONS[Math.min(LEGS, g.leg)].name;
  const share = async () => {
    const text = `${won ? "I made it to Borivali" : lost ? `I was thrown off near ${where}` : `I rode as far as ${where}`} on Akhri Local. ${s.cleanReps} clean reps, ₹${Math.round(s.earned)} earned, ${s.argumentsWon} arguments won.`;
    try { if (navigator.share) await navigator.share({ text, url: location.origin }); else { await navigator.clipboard.writeText(`${text} ${location.origin}`); alert("Copied. Paste it anywhere."); } } catch { /* the player closed the share sheet */ }
  };
  return (
    <main className="min-h-[100svh] bg-deep px-4 py-8 text-cream md:px-10 md:py-12">
      <div className="mx-auto max-w-5xl">
        {sample && <p className="khand mb-4 w-fit rounded-md bg-mauve px-4 py-2 text-xl font-bold text-white">Sample ride: not saved to your progress</p>}
        <p className="modak text-[clamp(3.500rem,11vw,8rem)] text-signal">{won ? "घर आ गया!" : lost ? "उतरो!" : "फिर मिलेंगे!"}</p>
        <h1 className="khand text-4xl font-bold md:text-5xl">{won ? `Home in ${time(s.rideMs)}` : lost ? `Out of money near ${where}` : `You got off near ${where}`}</h1>
        <div className="ticket mt-8 grid gap-8 p-7 md:grid-cols-[1.1fr_1fr] md:p-10">
          <div><SplitFlap value={s.cleanReps} pad={3} label="Clean reps" className="text-8xl md:text-9xl" /><p className="khand mt-3 text-3xl font-bold">clean reps</p></div>
          <dl className="khand grid grid-cols-2 content-start gap-x-6 gap-y-5 text-xl font-bold [&_dd]:text-5xl">
            <div><dd>₹{Math.round(s.earned)}</dd><dt>earned</dt></div><div><dd>₹{Math.round(s.spent)}</dd><dt>spent on comfort</dt></div>
            <div><dd>{s.argumentsWon}</dd><dt>arguments won</dt></div><div><dd>{s.poses}</dd><dt>outlines filled</dt></div>
            <div><dd>{g.bestCombo}</dd><dt>best combo</dt></div>{!sample && <div><dd>{progress.streak}</dd><dt>ride streak</dt></div>}
          </dl>
          {s.bestExcuse && <p className="border-t-3 border-dashed border-ink pt-6 text-2xl font-bold md:col-span-2"><span className="khand block text-xl text-mauve">Best excuse</span>“{s.bestExcuse}”</p>}
        </div>
        <div className="mt-9 flex flex-wrap gap-4"><button className="btn btn-go" onClick={onAgain}>{won ? "Ride again" : "Catch the next one"}</button><button className="btn btn-paper" onClick={share}>Share scorecard</button></div>
      </div>
    </main>
  );
}
