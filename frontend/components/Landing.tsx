"use client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { Music, VolumeX } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { preload } from "react-dom";
import { Component, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { MOVES, RIDE, type MoveId } from "@/core/config";
import { LINES, type LineId } from "@/core/lines";
import { Radio, sfx } from "@/game/sound";
import { hush, sayLine } from "@/game/voice";
import { FIRST, SKY } from "@/three/landing/files";
import { live } from "@/three/live";
import { SplitFlap } from "./SplitFlap";

const scene3d = () => import("@/three/LandingScene");
if (typeof window !== "undefined") void scene3d(); // start now, not after the page has settled
const LandingScene = dynamic(scene3d, { ssr: false });
const POKES: LineId[] = ["aunty_welcome", "aunty_slow", "aunty_half", "aunty_stop", "aunty_slow2", "aunty_streak2"];
const MOVE_IDS: MoveId[] = ["squat", "march", "reach", "lunge", "punch"];

const STOPS = [
  { p: "Saaras", hi: "सुनता है", job: "Hears your excuse", text: "Your voice becomes text, in Hindi, English or the mix you really speak." },
  { p: "Sarvam Prism", hi: "तौलता है", job: "Judges it", text: "Weighs your argument, and catches you when the story changes." },
  { p: "Sarvam 105B", hi: "सोचता है", job: "Writes the comeback", text: "One line, built from what you just said." },
  { p: "Bulbul", hi: "बोलता है", job: "Says it to your face", text: "Aunty, the conductor and the ticket checker each get their own voice." },
];

/** If the device cannot draw 3D, the still picture behind it stays and the page keeps working. */
class Safe extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function Landing() {
  // Written into the page itself, so the browser starts on these files before any code has run.
  for (const f of [SKY, ...FIRST.models]) preload(f, { as: "fetch", crossOrigin: "anonymous" }); // not the pictures: they would hold up the code
  const root = useRef<HTMLDivElement>(null), cover = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(true);
  const [ready, setReady] = useState(false);
  const [poke, setPoke] = useState<LineId | null>(null);
  const [move, setMove] = useState<MoveId>("squat");
  const [demo, setDemo] = useState(0);
  const pokes = useRef(0);
  const onReady = useCallback(() => setReady(true), []);
  // Off until somebody asks for it: a page that starts singing on its own is rude, and browsers block it anyway.
  const [music, setMusic] = useState(false), radio = useRef<Radio | null>(null);
  const toggleMusic = () => { const r = (radio.current ??= new Radio()); setMusic(!music); if (music) r.stop(); else void r.start().then((ok) => { if (!ok) setMusic(false); }); };
  useEffect(() => {
    const hide = () => { if (document.hidden) radio.current?.stop(); else if (music) void radio.current?.start(); };
    document.addEventListener("visibilitychange", hide); return () => document.removeEventListener("visibilitychange", hide);
  }, [music]);
  useEffect(() => () => radio.current?.stop(), []);

  useEffect(() => {
    let alive = true, frame = 0; let clean = () => {};
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    live.reduced = reduced; live.broke = false; live.speed = 1;
    void Promise.all([import("@/three/LandingScene"), document.fonts.ready]).then(([{ view }]) => {
      if (!alive) return;
      view.cover = cover.current; view.shot = 0;
      gsap.registerPlugin(ScrollTrigger);
      const lenis = reduced ? null : new Lenis({ lerp: 0.11 });
      lenis?.on("scroll", ScrollTrigger.update);
      const raf = (t: number) => { lenis?.raf(t); frame = requestAnimationFrame(raf); };
      frame = requestAnimationFrame(raf);
      const move = (e: PointerEvent) => { view.px = (e.clientX / innerWidth) * 2 - 1; view.py = (e.clientY / innerHeight) * 2 - 1; };
      addEventListener("pointermove", move);
      const ctx = gsap.context(() => {
        gsap.utils.toArray<HTMLElement>("[data-shot]").forEach((el) => {
          const n = Number(el.dataset.shot);
          if (n > 0) gsap.fromTo(view, { shot: n - 1 }, { shot: n, ease: "none", immediateRender: false, scrollTrigger: { trigger: el, start: "top bottom", end: "top 15%", scrub: reduced ? true : 0.5 } });
        });
        if (!reduced) gsap.utils.toArray<HTMLElement>("[data-in]").forEach((el) => gsap.from(el, { y: 46, opacity: 0, duration: 0.7, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 86%" } }));
        ScrollTrigger.create({ trigger: "#sarvam", start: "top top", end: "bottom bottom", onToggle: (s) => setActive(!s.isActive) });
      }, root);
      clean = () => { ctx.revert(); lenis?.destroy(); removeEventListener("pointermove", move); };
    });
    return () => { alive = false; cancelAnimationFrame(frame); clean(); hush(); };
  }, []);

  const pokeAunty = useCallback(() => {
    const id = POKES[pokes.current++ % POKES.length];
    setPoke(id); void sayLine(id);
  }, []);
  const horn = () => { sfx.horn(); void import("@/three/LandingScene").then(({ view }) => { view.boost = 1; }); };
  const pick = (m: MoveId) => { setMove(m); setDemo((d) => d + 1); sfx.coin(demo); void import("@/three/LandingScene").then(({ view }) => { view.move = m; }); };

  return (
    <div ref={root}>
      <a href="#main" className="btn btn-go fixed left-3 top-3 z-50 -translate-y-24 focus:translate-y-0">Skip to content</a>
      <div aria-hidden className="fixed inset-0 bg-ink bg-[url(/landing/still-tall.webp)] bg-cover bg-center landscape:bg-[url(/landing/still-wide.webp)]">
        <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}><Safe><LandingScene active={active} onAunty={pokeAunty} onReady={onReady} /></Safe></div>
        <div ref={cover} className="pointer-events-none absolute inset-0 bg-ink opacity-0" />
      </div>

      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between p-4 md:px-10 md:py-6">
        <Link href="/" className="board khand pointer-events-auto px-5 py-3 text-2xl font-bold">आख़री लोकल</Link>
        <div className="pointer-events-auto flex gap-3">
          <button type="button" aria-pressed={music} aria-label={music ? "Turn the music off" : "Turn the music on"} className={`btn !min-h-12 !text-xl ${music ? "btn-teal" : "btn-paper"}`} onClick={toggleMusic}>{music ? <Music aria-hidden className="size-6" strokeWidth={2.4} /> : <VolumeX aria-hidden className="size-6" strokeWidth={2.4} />}<span className="max-sm:hidden">{music ? "Music on" : "Music off"}</span></button>
          <Link href="/play" className="btn btn-go !min-h-12 !text-xl">Play</Link>
        </div>
      </header>

      <main id="main" className="relative z-10">
        <section data-shot="0" className="pointer-events-none flex min-h-[100svh] flex-col justify-center px-5 pb-10 pt-28 max-md:justify-between md:px-10">
          <div className="max-w-3xl text-cream [text-shadow:0_2px_24px_rgba(8,28,32,.55)]">
            <h1 className="khand text-[clamp(3.6rem,9.2vw,9rem)] font-bold !leading-[.82]">
              <span className="rise block">The last train</span>
              <span className="rise block text-signal" style={{ animationDelay: ".12s" }}>runs on your sweat</span>
            </h1>
            <p className="rise mt-6 max-w-lg rounded-xl bg-ink/75 px-4 py-3 text-xl leading-snug md:text-2xl" style={{ animationDelay: ".24s" }}>People quit their New Year workout because it is boring and nobody holds them to it. Aunty does. And if you lie to the ticket checker, he catches you and you pay in lunges.</p>
          </div>
          <div className="rise pointer-events-auto mt-9 flex flex-wrap gap-4" style={{ animationDelay: ".36s" }}>
            <Link href="/play" className="btn btn-go">Catch the train</Link>
            <Link href="/play?try=1" className="btn btn-stop">Argue with Aunty now</Link>
            <Link href="/play?sample=1" className="btn btn-paper">Watch a sample ride</Link>
            <p className="basis-full text-lg font-semibold text-cream [text-shadow:0_2px_12px_rgba(8,28,32,.9)]">No camera needed for the last two. Arguing takes about 90 seconds, by voice or by tapping.</p>
          </div>
        </section>

        <section data-shot="1" className="pointer-events-none flex min-h-[125svh] items-center px-5 md:px-10">
          <div className="ml-auto w-full max-w-xl max-md:mt-[52svh]">
            {poke && <div key={poke} aria-live="polite" className="bubble pop mb-6 p-5 text-2xl font-bold leading-tight md:text-3xl">{LINES[poke].text}</div>}
            <div data-in className="ticket pointer-events-auto p-7 md:p-9">
              <h2 className="khand text-5xl font-bold md:text-7xl">She has your seat</h2>
              <p className="mt-4 text-lg leading-relaxed md:text-xl">Aunty has been on this train since before you were tired. Hold a squat and argue for the seat out loud. A good reason wins it. A bad one gets you more squats.</p>
              <div className="mt-6 flex flex-wrap gap-3"><button className="btn btn-paper" onClick={pokeAunty}>Ask Aunty nicely</button><Link href="/play?try=1" className="btn btn-go">Argue with her now</Link></div>
              <button className="mt-4 min-h-11 font-bold underline underline-offset-4" onClick={horn}>Blow the horn</button>
            </div>
          </div>
        </section>

        <section data-shot="2" className="pointer-events-none flex min-h-[130svh] items-center px-5 md:px-10">
          <div data-in className="pointer-events-auto w-full max-w-md max-md:mt-[62svh]">
            <div className="ticket p-7 md:p-9">
              <h2 className="khand text-5xl font-bold md:text-7xl">Fill the outline</h2>
              <p className="mt-4 text-lg leading-relaxed">Your camera lifts you out of your room and into the compartment. A chalk outline shows where your body goes. Fit inside it and the train moves.</p>
              <div className="mt-6 grid grid-cols-2 gap-3" role="group" aria-label="Choose a move to preview">
                {MOVE_IDS.map((m) => <button key={m} aria-pressed={move === m} onClick={() => pick(m)} className={`khand min-h-13 rounded-lg border-3 border-ink px-3 py-3 text-xl font-bold transition-colors ${move === m ? "bg-ink text-signal" : "bg-transparent hover:bg-signal"}`}>{MOVES[m].name}</button>)}
              </div>
              <p className="mt-4 min-h-14 text-lg" aria-live="polite">{MOVES[move].hint}.</p>
            </div>
          </div>
        </section>

        <section data-shot="3" className="flex min-h-[130svh] items-center px-5 md:px-10">
          <div className="w-full">
            <h2 data-in className="khand max-w-2xl text-6xl font-bold text-cream [text-shadow:0_3px_24px_rgba(8,28,32,.8)] md:text-8xl">No sweat, no fare</h2>
            <div className="mt-8 grid max-w-4xl gap-5 md:grid-cols-[1.25fr_1fr]">
              <div data-in className="ticket row-span-2 flex flex-col justify-between gap-8 p-7 md:p-9">
                <p className="text-xl leading-relaxed">Every clean rep pays. The fare never stops ticking. Five clean reps in a row and each one pays half as much again.</p>
                <div>
                  <SplitFlap value={MOVES.squat.pay * 10 + RIDE.taskBonus} pad={3} label="Rupees for ten squats" className="text-8xl md:text-9xl" />
                  <p className="khand mt-3 text-2xl font-bold">rupees for ten seat squats</p>
                </div>
              </div>
              <div data-in className="rounded-xl border-3 border-ink bg-coral p-6 text-ink"><p className="khand text-3xl font-bold">₹{RIDE.express.price} Express</p><p className="mt-2 text-lg leading-snug">Pay the conductor and the train flies for {RIDE.express.seconds} seconds.</p></div>
              <div data-in className="rounded-xl border-3 border-ink bg-[#8ecdc3] p-6 text-ink"><p className="khand text-3xl font-bold">₹{RIDE.chai.price} Chai break</p><p className="mt-2 text-lg leading-snug">Rest for {RIDE.chai.seconds} seconds, fare on hold. Aunty will have opinions. The Pause button is always free.</p></div>
            </div>
          </div>
        </section>

        <section data-shot="4" className="flex min-h-[125svh] items-center px-5 md:px-10">
          <div data-in className="ml-auto w-full max-w-lg max-md:mt-[50svh]">
            <div className="ticket p-7 md:p-9">
              <h2 className="khand text-5xl font-bold md:text-7xl">He remembers everything</h2>
              <p className="mt-4 text-lg leading-relaxed">The ticket checker asks simple questions between your lunges. Then he asks them again. Change your story and you owe three more.</p>
              <dl className="mt-6 space-y-3 text-lg">
                <div className="rounded-lg bg-ink/8 p-4"><dt className="font-bold">You, Bandra</dt><dd>“Andheri se chadha, sir.”</dd></div>
                <div className="rounded-lg bg-ink/8 p-4"><dt className="font-bold">You, two minutes later</dt><dd>“Dadar se, sir.”</dd></div>
                <div className="rounded-lg bg-stop p-4 text-white"><dt className="font-bold">Ticket checker</dt><dd>“Pehle Andheri, ab Dadar. Teen lunge.”</dd></div>
              </dl>
            </div>
          </div>
        </section>

        <section id="sarvam" className="paper relative z-10 px-5 py-24 md:px-10 md:py-36">
          <div className="mx-auto max-w-6xl">
            <h2 data-in className="khand max-w-3xl text-6xl font-bold md:text-8xl">What you say changes the workout</h2>
            <p data-in className="mt-5 max-w-3xl text-xl leading-relaxed">A good excuse wins the seat. A bad one adds squats. A lie adds lunges. Every argument makes four Sarvam stops.</p>
            <ol className="relative mt-16 grid gap-10 md:grid-cols-4 md:gap-6">
              <span aria-hidden className="absolute bottom-6 left-[17px] top-4 w-2 bg-mauve md:bottom-auto md:left-4 md:right-[18%] md:top-[15px] md:h-2 md:w-auto" />
              {STOPS.map((s) => (
                <li key={s.p} data-in className="relative pl-16 md:pl-0 md:pt-16">
                  <span aria-hidden className="absolute left-0 top-0 size-10 rounded-full border-8 border-mauve bg-paper" />
                  <p className="modak text-3xl text-mauve">{s.hi}</p>
                  <h3 className="khand mt-2 text-4xl font-bold">{s.p}</h3>
                  <p className="mt-2 text-lg font-bold">{s.job}</p>
                  <p className="mt-1 text-lg leading-relaxed">{s.text}</p>
                </li>
              ))}
            </ol>
            <div data-in className="mt-20 grid gap-x-14 gap-y-8 border-t-3 border-ink pt-10 text-lg leading-relaxed md:grid-cols-2">
              <p><strong className="khand mb-2 block text-3xl">Argue in your own language</strong>Speak any of the 22 official Indian languages, English or Hinglish. Saaras works out which one it is, and Aunty answers in it. Sarvam Translate puts the screens in your language too.</p>
              <p><strong className="khand mb-2 block text-3xl">Just talk, any time</strong>Ask “আমার কতটা progress হয়েছে?” in the middle of a squat and Aunty answers in Bengali, with your real numbers. Say “ek chai do” and the chaiwala turns up. Show Document AI a real train ticket, and the checker knows where you got on.</p>
              <p><strong className="khand mb-2 block text-3xl">Bring your own workout</strong>Say “4 march, 20 second seat squat, 10 second plank” and that is exactly what you get. Or say your time and equipment, and Aunty coaches you set by set.</p>
              <p><strong className="khand mb-2 block text-3xl">Someone keeps count</strong>Daily streak, points, titles and a new dare every day. The camera estimates your joint angles in degrees, and Aunty warns you when your form could hurt you.</p>
              <p><strong className="khand mb-2 block text-3xl">Your video stays with you</strong>The camera picture is processed on your own device and never uploaded or recorded. Voice clips go to Sarvam through our server, and we do not store them.</p>
              <p><strong className="khand mb-2 block text-3xl">Pain ends the joke</strong>Say something hurts and everything stops, roasting included. No jumping is needed, and marching always counts.</p>
            </div>
          </div>
        </section>

        <section data-shot="5" className="flex min-h-[115svh] flex-col items-center justify-center px-5 text-center">
          <p data-in className="modak text-[clamp(3.4rem,13vw,11rem)] text-signal [text-shadow:0_6px_0_#10262b]">चलो, चढ़ो!</p>
          <p data-in className="mt-4 max-w-xl rounded-xl bg-ink/75 px-5 py-3 text-2xl font-semibold leading-snug text-cream">Churchgate to Borivali, about six minutes. You need two metres of floor and an excuse.</p>
          <div data-in className="mt-9 flex flex-wrap justify-center gap-4">
            <Link href="/play" className="btn btn-go !px-10 !text-3xl">Catch the train</Link>
            <Link href="/play?sample=1" className="btn btn-paper">Watch a sample ride</Link>
          </div>
          <a className="mt-12 text-[10px] text-cream/60 hover:underline" href="https://github.com/SamadritaBhattacharya/akhri_local#credits">Credits</a>
        </section>
      </main>
    </div>
  );
}
