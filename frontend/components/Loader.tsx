"use client";
import { useEffect, useRef, useState } from "react";
import { Logo } from "./Logo";

const STEPS: [number, string][] = [[0.3, "Laying the tracks"], [0.6, "Starting the rain"], [0.8, "Coupling the coaches"], [1, "Switching on the lamps"]];
const HURRY = 4500, LIMIT = 12000; // offer the way in, then open anyway: the still picture stands in until the scene is there

/** Frosted glass over the scene. The bar follows real work, and opens the moment the train can be drawn.
    Building the train keeps the page busy, so the bar only gets a target here and the graphics card does the moving. */
export function Loader({ progress, ready, broken, onOpen }: { progress: () => number; ready: boolean; broken: boolean; onOpen: () => void }) {
  const fill = useRef<HTMLSpanElement>(null), train = useRef<HTMLSpanElement>(null), number = useRef<HTMLSpanElement>(null), bar = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(STEPS[0][1]), [late, setLate] = useState(false), [state, setState] = useState<"wait" | "full" | "leaving" | "gone">("wait");
  const now = useRef({ ready, broken, skip: false }); useEffect(() => { now.current.ready = ready; now.current.broken = broken; }, [ready, broken]);
  useEffect(() => {
    if (!fill.current) return; // already opened and gone: a hot reload runs this again
    let frame = 0, shown = 0, goal = -1, last = performance.now(); const start = last, waits: ReturnType<typeof setTimeout>[] = []; document.documentElement.classList.add("loading");
    const tick = (t: number) => {
      if (!fill.current || !train.current || !number.current || !bar.current) return; // the page was left mid-load
      const dt = Math.min(0.5, (t - last) / 1000), n = now.current, over = n.ready || n.skip || n.broken || t - start > LIMIT, next = over ? 1 : Math.max(goal, Math.min(0.97, progress())); last = t;
      if (next !== goal) { goal = next; fill.current.style.transform = `scaleX(${goal})`; train.current.style.transform = `translateX(${goal * 100}%)`; }
      shown += (goal - shown) * (1 - Math.exp(-dt * (over ? 14 : 4))); if (over && shown > 0.985) shown = 1;
      const p = `${Math.round(shown * 100)}%`; if (number.current.textContent !== p) { number.current.textContent = p; bar.current.setAttribute("aria-valuenow", p.slice(0, -1)); bar.current.querySelectorAll("i").forEach((s, i) => s.classList.toggle("on", shown >= i / 4 - 0.004)); }
      setStep(STEPS.find(([k]) => shown < k)?.[1] ?? "All aboard"); if (t - start > HURRY) setLate(true); if (over) setState("full");
      if (shown < 1) { frame = requestAnimationFrame(tick); return; }
      document.documentElement.classList.remove("loading"); setState("leaving"); onOpen(); waits.push(setTimeout(() => setState("gone"), 700));
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); waits.forEach(clearTimeout); document.documentElement.classList.remove("loading"); };
  }, [progress, onOpen]);
  if (state === "gone") return null;
  return (
    <div data-loader className={`loader ${state === "leaving" ? "full leaving" : state}`}>
      <noscript><style>{".loader{display:none!important}.home .ln>span,.home .hero-in{transform:none!important;opacity:1!important}"}</style></noscript>
      <span className="loader-veil" />
      <div className="loader-glass">
        <Logo className="text-2xl md:text-3xl" />
        <div ref={bar} role="progressbar" aria-label="Loading the train" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} className="loader-line">
          <span className="loader-track" /><span ref={fill} className="loader-fill" /><span className="loader-shine" />
          {[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ left: `${i * 25}%` }} />)}
          <span ref={train} className="loader-run"><span className="loader-train" /></span>
        </div>
        <div className="flex items-baseline justify-between gap-4"><p aria-live="polite">{step}</p><span ref={number} className="loader-number">0%</span></div>
      </div>
      {late && state === "wait" && <button type="button" className="loader-skip" onClick={() => { now.current.skip = true; }}>Enter now</button>}
    </div>
  );
}
