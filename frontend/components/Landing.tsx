"use client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { Music, VolumeX } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Logo } from "./Logo";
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
    <div ref={root} className="home">
      <a href="#main" className="btn btn-go fixed left-3 top-3 z-50 -translate-y-24 focus:translate-y-0">Skip to content</a>
      <div aria-hidden className="fixed inset-0 bg-ink bg-[url(/landing/still-tall.webp)] bg-cover bg-center landscape:bg-[url(/landing/still-wide.webp)]">
        <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}><Safe><LandingScene active={active} onAunty={pokeAunty} onReady={onReady} /></Safe></div>
        <div ref={cover} className="pointer-events-none absolute inset-0 bg-ink opacity-0" />
      </div>

      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-4 py-3 md:px-10 md:py-5">
        <Link href="/" aria-label="Akhri Local" className="pointer-events-auto rounded-xl bg-ink/80 px-3 py-2"><Logo className="text-base md:text-xl" /></Link>
        <div className="pointer-events-auto flex gap-2 md:gap-3">
          <button type="button" aria-pressed={music} aria-label={music ? "Turn the music off" : "Turn the music on"} className={`btn ${music ? "btn-teal" : "btn-paper"}`} onClick={toggleMusic}>{music ? <Music aria-hidden className="size-5" strokeWidth={2.4} /> : <VolumeX aria-hidden className="size-5" strokeWidth={2.4} />}<span className="max-sm:hidden">{music ? "Music on" : "Music off"}</span></button>
          <Link href="/play" className="btn btn-go">Play</Link>
        </div>
      </header>

      <main id="main" className="relative z-10">
        <section data-shot="0" className="pointer-events-none flex min-h-[100svh] flex-col justify-center px-4 pb-6 pt-20 max-md:justify-between md:px-10 md:pb-10 portrait:justify-between md:portrait:pt-28">
          <div className="text-cream [text-shadow:0_2px_20px_rgba(8,28,32,.7)]">
            <h1 className="khand text-[clamp(2.7rem,6.4vw,6rem)] font-bold !leading-[.86]">
              <span className="rise block">Survive the</span>
              <span className="rise block text-signal" style={{ animationDelay: ".12s" }}>last train home</span>
            </h1>
            <p className="rise mt-3 text-sm font-semibold md:mt-5 md:text-xl" style={{ animationDelay: ".24s" }}>Your gym is a Mumbai local. Squat to pay the fare.</p>
          </div>
          <div className="rise pointer-events-auto grid grid-cols-2 gap-2.5 md:mt-8 md:flex md:gap-3" style={{ animationDelay: ".36s" }}>
            <Link href="/play" className="btn btn-go max-md:col-span-2">Start your ride</Link>
            <Link href="/play?try=1" className="btn btn-stop">Argue with Aunty now</Link>
            <Link href="/play?sample=1" className="btn btn-paper">Watch a sample ride</Link>
          </div>
        </section>

        <section data-shot="1" className="pointer-events-none flex min-h-[125svh] items-center px-4 md:px-10">
          <div className="ml-auto w-full max-w-md max-md:mt-[56svh]">
            {poke && <div key={poke} aria-live="polite" className="bubble pop mb-4 px-4 py-3 text-base font-bold leading-snug md:text-xl">{LINES[poke].text}</div>}
            <div data-in className="ticket card pointer-events-auto">
              <h2 className="khand title">She has your seat</h2>
              <p className="mt-2.5">Hold a squat and argue for it out loud. A good reason wins the seat. A bad one costs you more squats.</p>
              <div className="mt-4 flex flex-wrap gap-2.5"><button className="btn btn-paper" onClick={pokeAunty}>Ask Aunty nicely</button><Link href="/play?try=1" className="btn btn-go">Argue with her now</Link></div>
              <button className="mt-1.5 min-h-11 text-sm font-bold underline underline-offset-4" onClick={horn}>Blow the horn</button>
            </div>
          </div>
        </section>

        <section data-shot="2" className="pointer-events-none flex min-h-[130svh] items-center px-4 md:px-10">
          <div data-in className="pointer-events-auto w-full max-w-sm max-md:mt-[60svh] max-md:max-w-none">
            <div className="ticket card">
              <h2 className="khand title">Fill the outline</h2>
              <p className="mt-2.5">Your camera puts you inside the train. Match the dotted outline with your body and the train moves.</p>
              <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="Choose a move to preview">
                {MOVE_IDS.map((m) => <button key={m} aria-pressed={move === m} onClick={() => pick(m)} className={`khand min-h-11 rounded-lg border-2 border-ink px-1.5 py-2 text-[.95rem] font-bold md:text-base transition-colors ${move === m ? "bg-ink text-signal" : "bg-transparent hover:bg-signal"}`}>{MOVES[m].name}</button>)}
              </div>
              <p className="mt-3 min-h-11 text-[.8125rem] leading-snug md:text-sm" aria-live="polite">{MOVES[move].hint}.</p>
            </div>
          </div>
        </section>

        <section data-shot="3" className="flex min-h-[130svh] items-center px-4 md:px-10">
          <div className="w-full">
            <h2 data-in className="khand title title-lg text-cream [text-shadow:0_3px_24px_rgba(8,28,32,.8)]">No sweat, no fare</h2>
            <div className="mt-4 grid max-w-2xl grid-cols-2 gap-2.5 md:mt-6 md:grid-cols-[1.25fr_1fr] md:gap-4">
              <div data-in className="ticket card flex flex-col justify-between gap-4 max-md:col-span-2 md:row-span-2 md:gap-6">
                <p>Every clean rep pays, and the fare never stops ticking. Do five in a row and each one pays 50% more.</p>
                <div>
                  <SplitFlap value={MOVES.squat.pay * 10 + RIDE.taskBonus} pad={3} label="Rupees for ten squats" className="text-5xl md:text-7xl" />
                  <p className="khand mt-2 text-base font-bold md:text-lg">rupees for ten seat squats</p>
                </div>
              </div>
              <div data-in className="rounded-xl bg-coral p-3.5 text-ink md:p-5"><p className="khand text-lg font-bold md:text-2xl">₹{RIDE.express.price} Express</p><p className="mt-1 leading-snug">The train flies for {RIDE.express.seconds} seconds.</p></div>
              <div data-in className="rounded-xl bg-[#8ecdc3] p-3.5 text-ink md:p-5"><p className="khand text-lg font-bold md:text-2xl">₹{RIDE.chai.price} Chai break</p><p className="mt-1 leading-snug">Rest for {RIDE.chai.seconds} seconds with the fare on hold.</p></div>
            </div>
          </div>
        </section>

        <section data-shot="4" className="flex min-h-[125svh] items-center px-4 md:px-10">
          <div data-in className="ml-auto w-full max-w-md max-md:mt-[52svh] max-md:max-w-none">
            <div className="ticket card">
              <h2 className="khand title">He remembers everything</h2>
              <p className="mt-2.5">The ticket checker asks a question. Later, he asks it again. Change your story and you owe three lunges.</p>
              <dl className="mt-4 space-y-2 leading-snug">
                <div className="rounded-lg bg-ink/8 px-3.5 py-2.5"><dt className="font-bold">You, Bandra</dt><dd>“I got on at Andheri, sir.”</dd></div>
                <div className="rounded-lg bg-ink/8 px-3.5 py-2.5"><dt className="font-bold">You, two minutes later</dt><dd>“At Dadar, sir.”</dd></div>
                <div className="rounded-lg bg-stop px-3.5 py-2.5 text-white"><dt className="font-bold">Ticket checker</dt><dd>“First Andheri, now Dadar? Three lunges.”</dd></div>
              </dl>
            </div>
          </div>
        </section>

        <section id="sarvam" className="paper relative z-10 px-4 py-14 md:px-10 md:py-24">
          <div className="mx-auto max-w-5xl">
            <h2 data-in className="khand title title-lg">What you say changes the workout</h2>
            <p data-in className="mt-2.5 max-w-xl">Every argument makes four quick stops, all powered by Sarvam AI.</p>
            <ol className="relative mt-8 grid gap-6 md:mt-12 md:grid-cols-4 md:gap-6">
              <span aria-hidden className="absolute bottom-6 left-[11px] top-3 w-1.5 bg-mauve md:bottom-auto md:left-3 md:right-[18%] md:top-[11px] md:h-1.5 md:w-auto" />
              {STOPS.map((s) => (
                <li key={s.p} data-in className="relative pl-11 md:pl-0 md:pt-10">
                  <span aria-hidden className="absolute left-0 top-0 size-7 rounded-full border-[6px] border-mauve bg-paper" />
                  <p className="modak text-lg text-mauve md:text-xl">{s.hi}</p>
                  <h3 className="khand mt-0.5 text-xl font-bold md:text-2xl">{s.p}</h3>
                  <p className="mt-1 font-bold">{s.job}</p>
                  <p className="mt-0.5">{s.text}</p>
                </li>
              ))}
            </ol>
            <div data-in className="mt-10 grid gap-x-10 gap-y-5 border-t-2 border-ink/80 pt-7 sm:grid-cols-2 md:mt-14 md:gap-y-7 lg:grid-cols-3">
              <p><strong className="khand mb-1 block text-lg md:text-xl">Argue in your own language</strong>Speak English, Hinglish or any of the 22 official Indian languages. Aunty answers in the same one.</p>
              <p><strong className="khand mb-1 block text-lg md:text-xl">Just talk, any time</strong>Ask how you are doing mid-squat and hear your real numbers. Order a chai and the chaiwala turns up.</p>
              <p><strong className="khand mb-1 block text-lg md:text-xl">Bring your own workout</strong>Type or say your own list and the ride follows it, in order. Or let Aunty coach you set by set.</p>
              <p><strong className="khand mb-1 block text-lg md:text-xl">Someone keeps count</strong>Only clean reps count, and you see what to fix. Streaks, titles and a new dare keep you coming back.</p>
              <p><strong className="khand mb-1 block text-lg md:text-xl">Your video stays with you</strong>Camera video is processed on your device, never uploaded or recorded. Voice clips go to Sarvam through our server, and we do not store them.</p>
              <p><strong className="khand mb-1 block text-lg md:text-xl">Pain ends the joke</strong>Say something hurts and everything stops, jokes included. No jumping needed.</p>
            </div>
          </div>
        </section>

        <section data-shot="5" className="flex min-h-[100svh] flex-col items-center justify-center px-4 text-center">
          <p data-in className="khand text-[clamp(2.7rem,7vw,6.5rem)] font-bold text-signal [text-shadow:0_4px_20px_rgba(8,28,32,.8)]">All aboard!</p>
          <p data-in className="mt-2 text-sm font-semibold text-cream [text-shadow:0_2px_12px_rgba(8,28,32,.95)] md:text-xl">Six minutes. Two metres of floor. One good excuse.</p>
          <div data-in className="mt-6 flex flex-wrap justify-center gap-2.5 md:gap-3">
            <Link href="/play" className="btn btn-go">Start your ride</Link>
            <Link href="/play?sample=1" className="btn btn-paper">Watch a sample ride</Link>
          </div>
          <a className="mt-12 text-[10px] text-cream/60 hover:underline" href="https://github.com/SamadritaBhattacharya/akhri_local#credits">Credits</a>
        </section>
      </main>
    </div>
  );
}
