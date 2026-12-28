"use client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { ArrowRight, Coffee, Mic, Music, Volume2, VolumeX, Zap } from "lucide-react";
import dynamic from "next/dynamic";
import { Anek_Latin } from "next/font/google";
import Link from "next/link";
import { preload } from "react-dom";
import { Component, type MouseEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { MOVES, RIDE, type MoveId } from "@/core/config";
import { LINES, type LineId } from "@/core/lines";
import { Radio, sfx } from "@/game/sound";
import { hush, sayLine } from "@/game/voice";
import { FIRST, SKY } from "@/three/landing/files";
import { live } from "@/three/live";
import { Loader } from "./Loader";
import { Logo } from "./Logo";
import { SplitFlap } from "./SplitFlap";
import "./landing.css";

// Drawn by a type studio in Mumbai. One family, stretched wide and heavy for titles and normal for reading.
const anek = Anek_Latin({ variable: "--font-anek", axes: ["wdth"], subsets: ["latin", "latin-ext"] });

const scene3d = () => import("@/three/LandingScene");
type Scene = Awaited<ReturnType<typeof scene3d>>;
let scene: Scene | null = null; if (typeof window !== "undefined") void scene3d().then((m) => { scene = m; }, () => {}); // start now, not after the page has settled
const LandingScene = dynamic(scene3d, { ssr: false });
const progress = () => scene?.progress() ?? 0;

const POKES: LineId[] = ["aunty_welcome", "aunty_slow", "aunty_half", "aunty_stop", "aunty_slow2", "aunty_streak2"];
const MOVE_IDS: MoveId[] = ["squat", "march", "reach", "lunge", "punch"];
const ROUTE = [["board", "Board"], ["seat", "Seat fight"], ["moves", "Your moves"], ["fare", "The fare"], ["check", "Ticket check"], ["story", "Story Mode"], ["voice", "Talk back"], ["go", "Last call"]] as const;
const CHAPTERS = [
  { stop: "Churchgate", name: "Don't Stop", text: "A cat is stuck under a cart, and the train is leaving." },
  { stop: "Dadar", name: "This Seat Is Taken", text: "The crowd closes in on the box you must protect." },
  { stop: "Bandra", name: "One Honest Rider", text: "The ticket checker hears your ladoos ring." },
  { stop: "Andheri", name: "Legs Only", text: "The motor dies in the dark. Now it runs on you." },
  { stop: "Borivali", name: "00:59", text: "The doors are closing with everyone still inside." },
];
const LANGUAGES = "English हिन्दी मराठी বাংলা தமிழ் తెలుగు ગુજરાતી ಕನ್ನಡ മലയാളം ਪੰਜਾਬੀ ଓଡ଼ିଆ অসমীয়া اردو नेपाली कोंकणी मैथिली डोगरी سنڌي کٲشُر संस्कृतम् ᱥᱟᱱᱛᱟᱲᱤ ꯃꯩꯇꯩꯂꯣꯟ बड़ो".split(" ");
const EXTRAS = [
  ["Only clean reps count", "Your joints are measured in degrees. A half squat pays nothing, and the screen shows you the fix."],
  ["Bring your own workout", "Type it or say it. The ride follows your list, in order."],
  ["Your video stays with you", "The camera picture is read on your device. It is never uploaded or recorded."],
  ["Pain ends the joke", "Say something hurts and the exercise and the teasing stop at once. No jumping needed."],
];

/** If the device cannot draw 3D, the still picture behind it stays and the page keeps working. */
class Safe extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}
/** A title whose lines rise from behind an edge. */
function Title({ lines, as: H = "h2", className = "" }: { lines: ReactNode[]; as?: "h1" | "h2"; className?: string }) {
  return <H data-lines={H === "h2" ? "" : undefined} className={`display ${className}`}>{lines.map((l, i) => <span key={i} className="ln"><span style={H === "h1" ? { transitionDelay: `${0.15 + i * 0.1}s` } : undefined}>{l}</span></span>)}</H>;
}

export default function Landing() {
  // Written into the page itself, so the browser starts on these files before any code has run.
  for (const f of [SKY, ...FIRST.models]) preload(f, { as: "fetch", crossOrigin: "anonymous" }); // not the pictures: they would hold up the code
  const root = useRef<HTMLDivElement>(null), cover = useRef<HTMLDivElement>(null), trail = useRef<HTMLSpanElement>(null), smooth = useRef<Lenis | null>(null);
  const [active, setActive] = useState(true), [ready, setReady] = useState(false), [broken, setBroken] = useState(false), [open, setOpen] = useState(false), [moved, setMoved] = useState(false);
  const [poke, setPoke] = useState<LineId>(POKES[0]), [move, setMove] = useState<MoveId>("squat"), [stop, setStop] = useState("board"), [chapter, setChapter] = useState(0);
  const demo = useRef(0), pokes = useRef(0);
  const early = open ? null : false; // the game is fetched ahead of time, but only once the train is here
  const onReady = useCallback(() => setReady(true), []), onFail = useCallback(() => setBroken(true), []);
  const onOpen = useCallback(() => { setOpen(true); smooth.current?.start(); if (scene) gsap.to(scene.view, { intro: 0, duration: live.reduced ? 0 : 2.6, ease: "power3.out" }); }, []);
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
    void Promise.all([scene3d(), document.fonts.ready]).then(([{ view }]) => {
      if (!alive) return;
      view.cover = cover.current; view.shot = 0; view.intro = reduced ? 0 : 1;
      gsap.registerPlugin(ScrollTrigger);
      const lenis = reduced ? null : new Lenis({ lerp: 0.09 }); smooth.current = lenis;
      if (document.documentElement.classList.contains("loading")) lenis?.stop(); else view.intro = 0;
      lenis?.on("scroll", ScrollTrigger.update);
      const raf = (t: number) => { lenis?.raf(t); frame = requestAnimationFrame(raf); };
      frame = requestAnimationFrame(raf);
      const point = (e: PointerEvent) => { view.px = (e.clientX / innerWidth) * 2 - 1; view.py = (e.clientY / innerHeight) * 2 - 1; };
      addEventListener("pointermove", point);
      const ctx = gsap.context(() => {
        const all = <T extends HTMLElement>(q: string) => gsap.utils.toArray<T>(q);
        for (const el of all("[data-shot]")) {
          const n = Number(el.dataset.shot);
          if (n > 0) gsap.fromTo(view, { shot: n - 1 }, { shot: n, ease: "none", immediateRender: false, scrollTrigger: { trigger: el, start: "top bottom", end: "top 15%", scrub: reduced ? true : 0.8 } });
        }
        for (const el of all("[data-stop]")) ScrollTrigger.create({ trigger: el, start: "top 55%", end: "bottom 55%", onToggle: (s) => { if (s.isActive) setStop(el.dataset.stop!); } });
        ScrollTrigger.create({ start: 140, end: "max", onToggle: (s) => setMoved(s.isActive) });
        gsap.fromTo(trail.current, { scaleY: 0 }, { scaleY: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: true } });
        ScrollTrigger.create({ trigger: "#deep", start: "top top", end: "bottom bottom", onToggle: (s) => setActive(!s.isActive) });
        if (reduced) return;
        for (const el of all("[data-lines]")) gsap.from(el.querySelectorAll(".ln > span"), { yPercent: 112, duration: 1.1, ease: "expo.out", stagger: 0.09, scrollTrigger: { trigger: el, start: "top 84%" } });
        for (const el of all("[data-in]")) gsap.from(el.children, { y: 26, autoAlpha: 0, duration: 0.9, ease: "power3.out", stagger: 0.08, scrollTrigger: { trigger: el, start: "top 86%" } });
        gsap.to("[data-lift]", { yPercent: -22, autoAlpha: 0, ease: "none", scrollTrigger: { trigger: "#board", start: "top top", end: "bottom 45%", scrub: true } });
      }, root);
      clean = () => { ctx.revert(); lenis?.destroy(); smooth.current = null; removeEventListener("pointermove", point); };
    }).catch(() => setBroken(true));
    return () => { alive = false; cancelAnimationFrame(frame); clean(); hush(); };
  }, []);

  const pokeAunty = useCallback(() => { const id = POKES[pokes.current++ % POKES.length]; setPoke(id); void sayLine(id); }, []);
  const horn = () => { sfx.horn(); scene?.toView({ boost: 1 }); };
  const pick = (m: MoveId) => { setMove(m); sfx.coin(demo.current++); scene?.toView({ move: m }); };
  const ride = (e: MouseEvent, id: string) => { // stops with the section in the middle of the screen
    const el = document.getElementById(id), l = smooth.current; if (!el || !l) return; e.preventDefault();
    l.scrollTo(el, { offset: el.offsetHeight > innerHeight * 2 ? 0 : (el.offsetHeight - innerHeight) / 2, duration: 1.6 }); history.replaceState(null, "", `#${id}`);
  };

  return (
    <div ref={root} className={`home ${anek.variable} ${open ? "open" : ""} ${moved ? "moved" : ""}`}>
      <a href="#main" className="btn btn-go fixed left-3 top-3 z-50 -translate-y-24 focus:translate-y-0">Skip to content</a>
      <div aria-hidden className="fixed inset-0 bg-[#060d12] bg-[url(/landing/still-tall.webp)] bg-cover bg-center landscape:bg-[url(/landing/still-wide.webp)]">
        <div className={`absolute inset-0 transition-opacity duration-1000 ${ready ? "opacity-100" : "opacity-0"}`}><Safe onFail={onFail}><LandingScene active={active} onAunty={pokeAunty} onReady={onReady} /></Safe></div>
        <div ref={cover} className="pointer-events-none absolute inset-0 bg-[#060d12] opacity-0" />
      </div>
      <Loader progress={progress} ready={ready} broken={broken} onOpen={onOpen} />

      <header className="top hero-in">
        <Link href="/" aria-label="Akhri Local" className="pointer-events-auto"><Logo className="text-lg md:text-xl" /></Link>
        <div className="pointer-events-auto flex gap-2">
          <button type="button" aria-pressed={music} aria-label={music ? "Turn the music off" : "Turn the music on"} className="btn btn-glass btn-icon" onClick={toggleMusic}>{music ? <Music aria-hidden className="size-5" /> : <VolumeX aria-hidden className="size-5" />}</button>
          <Link prefetch={early} href="/play" className="btn btn-go">Play</Link>
        </div>
      </header>
      <nav aria-label="On this page" className="route hero-in">
        <span aria-hidden className="route-line"><span ref={trail} /></span>
        {ROUTE.map(([id, name]) => <a key={id} href={`#${id}`} onClick={(e) => ride(e, id)} aria-current={stop === id ? "location" : undefined}><span>{name}</span><i aria-hidden /></a>)}
      </nav>

      <main id="main" className="relative z-10">
        <section id="board" data-shot="0" data-stop="board" className="hero">
          <div data-lift>
            <Title as="h1" className="display-xl" lines={["The last train", <span key="b" className="text-signal">runs on your legs</span>]} />
            <p className="hero-in lead mt-4 max-w-md md:mt-6" style={{ transitionDelay: ".4s" }}>A workout game on a Mumbai local. Your camera counts every rep, and Aunty hears every excuse.</p>
          </div>
          <div data-lift><div className="hero-in" style={{ transitionDelay: ".5s" }}>
            <div className="hero-go first">
              <Link prefetch={early} href="/play" className="btn btn-go btn-big">Board the train<ArrowRight aria-hidden className="size-5" /></Link>
              <Link prefetch={early} href="/play?try=1" className="btn btn-glass btn-big">Argue with Aunty</Link>
              <Link prefetch={early} href="/play?sample=1" className="link sample">Watch a sample ride</Link>
            </div>
            <p className="facts">Free in your browser. No equipment, no sign-up.</p>
          </div></div>
        </section>

        <section id="seat" data-shot="1" data-stop="seat" className="scene right">
          <div>
            <Title lines={["Aunty has", "your seat"]} />
            <div data-in>
              <p className="lead">Hold a squat and argue for it out loud. A good reason wins the seat. A bad one costs you more squats.</p>
              <blockquote key={poke} aria-live="polite" className="said"><b>Aunty</b><span lang="hi-Latn">{LINES[poke].text}</span></blockquote>
              <div className="go"><Link prefetch={early} href="/play?try=1" className="btn btn-go"><Mic aria-hidden className="size-5" />Argue with her</Link><button type="button" className="btn btn-glass" onClick={pokeAunty}><Volume2 aria-hidden className="size-5" />Poke her</button><button type="button" className="link" onClick={horn}>Blow the horn</button></div>
            </div>
          </div>
        </section>

        <section id="moves" data-shot="2" data-stop="moves" className="scene left">
          <div>
            <Title lines={["Your body is", "the engine"]} />
            <div data-in>
              <p className="lead">The camera puts you inside the train. Match the outline, and every clean rep pushes it forward.</p>
              <div className="moves" role="group" aria-label="Choose a move to see the coach do it">
                {MOVE_IDS.map((m) => <button key={m} type="button" aria-pressed={move === m} onClick={() => pick(m)}><span>{MOVES[m].name}</span><b>₹{Number.isInteger(MOVES[m].pay) ? MOVES[m].pay : MOVES[m].pay.toFixed(2)} a rep</b></button>)}
              </div>
              <p className="min-h-12 text-cream/80" aria-live="polite">{MOVES[move].hint}.</p>
            </div>
          </div>
        </section>

        <section id="fare" data-shot="3" data-stop="fare" className="scene left">
          <div>
            <Title lines={["No sweat,", "no fare"]} />
            <div data-in>
              <p className="lead">The fare drains every second. Clean reps earn it back. Reach zero and you are off the train.</p>
              <div className="flex items-end gap-4"><SplitFlap value={MOVES.squat.pay * 10 + RIDE.taskBonus} pad={3} label="Rupees for ten squats" className="text-6xl md:text-8xl" /><p className="pb-1 leading-tight">rupees for<br />ten clean squats</p></div>
              <dl className="buy">
                <div><dt><Zap aria-hidden />Express, ₹{RIDE.express.price}</dt><dd>The train flies for {RIDE.express.seconds} seconds.</dd></div>
                <div><dt><Coffee aria-hidden />Chai, ₹{RIDE.chai.price}</dt><dd>Rest for {RIDE.chai.seconds} seconds while the fare waits.</dd></div>
              </dl>
            </div>
          </div>
        </section>

        <section id="check" data-shot="4" data-stop="check" className="scene right">
          <div>
            <Title lines={["He remembers", "everything"]} />
            <div data-in>
              <p className="lead">The ticket checker asks a question. Two stops later, he asks it again.</p>
              <dl className="talk">
                <div><dt>You, at Bandra</dt><dd>I got on at Andheri, sir.</dd></div>
                <div><dt>You, two minutes later</dt><dd>At Dadar, sir.</dd></div>
                <div className="caught"><dt>Ticket checker</dt><dd>First Andheri, now Dadar? Three lunges.</dd></div>
              </dl>
            </div>
          </div>
        </section>

        <div id="deep" className="deep">
          <section id="story" data-stop="story" className="wrap">
            <div className="story-head">
              <div>
                <p data-in className="led" aria-hidden><span>00:58</span></p>
                <Title lines={["The 00:58 left in 1998.", "It never arrived."]} />
              </div>
              <div data-in>
                <p className="lead">Story Mode puts you on board with 12 ladoos and a birthday to reach. Five chapters, four endings, one of them secret. Your reps decide who gets home.</p>
                <div className="go"><Link prefetch={early} href="/play?story=1" className="btn btn-go">Watch it play</Link><Link prefetch={early} href="/play?ride=story" className="btn btn-glass">Play it yourself</Link></div>
              </div>
            </div>
            <ol className="reel" aria-label="The five chapters">
              {CHAPTERS.map((c, i) => (
                <li key={c.stop} className={chapter === i ? "on" : ""} onPointerEnter={(e) => { if (e.pointerType === "mouse") setChapter(i); }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a small ready-made picture from the game */}
                  <img src={`/landing/story-${i + 1}.webp`} alt="" width={1000} height={625} loading="lazy" decoding="async" />
                  <button type="button" aria-expanded={chapter === i} onClick={() => setChapter(i)}><small>{c.stop}</small><strong>{c.name}</strong><span>{c.text}</span></button>
                </li>
              ))}
            </ol>
          </section>

          <section id="voice" data-stop="voice" className="wrap">
            <Title lines={["Talk back.", "It changes the workout."]} />
            <div data-in><p className="lead max-w-xl">Four Sarvam AI models sit between your excuse and Aunty&apos;s answer. This is one exchange.</p></div>
            <ol data-in className="line">
              <li><h3>You make your case</h3><p className="big" lang="hi-Latn">“Aunty, Churchgate se khada hoon!”</p><p><b>Saaras</b> turns speech into text, in the mix of languages you really speak.</p></li>
              <li><h3>It gets weighed</h3><p className="meter" role="img" aria-label="Example: Aunty is mostly convinced"><span /></p><p><b>Sarvam Prism</b> decides if she is convinced, and catches you when your story changes.</p></li>
              <li><h3>She finds the words</h3><p className="big">“Fine. Sit. But only till Bandra.”</p><p><b>Sarvam 105B</b> writes a comeback from what you just said.</p></li>
              <li><h3>You hear it</h3><p className="sound" aria-hidden>{Array.from({ length: 22 }, (_, i) => <i key={i} style={{ animationDelay: `${(i * 37) % 11 * -0.09}s`, height: `${30 + ((i * 53) % 70)}%` }} />)}</p><p><b>Bulbul</b> gives Aunty, the conductor and the ticket checker a voice each.</p></li>
            </ol>
            <div data-in className="langs"><h3>Argue in English or any of the 22 official Indian languages</h3><p>{LANGUAGES.map((l) => <span key={l}>{l} </span>)}</p></div>
            <dl data-in className="extras">{EXTRAS.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
          </section>
        </div>

        <section id="go" data-shot="5" data-stop="go" className="last">
          <Title className="display-xl" lines={["The doors", <span key="b" className="text-signal">are closing</span>]} />
          <div data-in className="grid justify-items-center gap-6">
            <p className="lead">Six minutes. Two metres of floor. One good excuse.</p>
            <div className="hero-go justify-center"><Link prefetch={early} href="/play" className="btn btn-go btn-big">Board the train<ArrowRight aria-hidden className="size-5" /></Link><Link prefetch={early} href="/play?sample=1" className="btn btn-glass btn-big">Watch a sample ride</Link></div>
          </div>
          <footer><a href="https://github.com/SamadritaBhattacharya/akhri_local#credits">Credits</a></footer>
        </section>
      </main>
    </div>
  );
}
