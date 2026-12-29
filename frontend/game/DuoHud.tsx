"use client";
// Everything written on the screen when two friends play: the name card, the call, the score bar, Aunty's bubble and the result.
import { Camera, CameraOff, Check, Copy, Dices, DoorOpen, House, MessageCircle, Pause, RotateCcw, Share2, Trophy, Volume2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { STATIONS } from "@/core/config";
import { DUO, cleanName, funnyName, moveName, ropeOf, rudeName, totalOf, winnerOf, wordsOf, type Duel, type Match, type Play, type Say, type Seat, type Who } from "@/core/duo";
import type { Sore } from "@/core/engine";
import { t } from "@/core/i18n";
import { Confetti } from "./Confetti";
import { Cue, type Form, type Miss, type Snap } from "./Hud";

export const COLOUR = ["#ffc61a", "#7df0c0"] as const;
export type DuoView = { seat: Seat; names: [string, string]; m: Match; left: number; plays: [Play, Play]; road: number; hud: Snap; form: Form; miss: Miss; theirMiss: boolean; say: { to: Who; text: string } | null; theirCam: boolean; reach: "live" | "wait" | "none" };
const Dot = ({ s }: { s: Seat }) => <i aria-hidden className="inline-block size-[.62em] shrink-0 rounded-full" style={{ background: COLOUR[s] }} />;
export const Named = ({ s, name }: { s: Seat; name: string }) => <span className="inline-flex min-w-0 items-center gap-[.35em]"><Dot s={s} /><span className="truncate">{name}</span></span>;
const clock = (ms: number) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export function NameCard({ host, first, note, onHear, onGo, onHome }: { host: boolean; first: string; note: string; onHear: (name: string) => void; onGo: (name: string) => void; onHome: () => void }) {
  const [name, setName] = useState(first), clean = cleanName(name).trim(), rude = rudeName(name), ok = clean.length > 0 && !rude;
  return (
    <form className="duo-card glass" onSubmit={(e) => { e.preventDefault(); if (ok) onGo(clean); }}>
      <h1 className="khand text-4xl font-bold leading-none max-md:text-3xl">{t("Aunty tumhe kya bulaye?")}</h1>
      <p className="mt-2 text-base text-cream/80">{host ? t("Aunty will call you this, loudly. Your friend picks one too.") : t("Your friend is on the train. Pick what Aunty will call you.")}</p>
      <label htmlFor="duo-name" className="mt-4 block text-sm font-bold">{t("Your name on the train")}</label>
      <div className="mt-1.5 flex gap-2">
        <input id="duo-name" autoComplete="off" maxLength={24} enterKeyHint="done" value={name} onChange={(e) => setName(cleanName(e.target.value))} aria-invalid={!ok} aria-describedby="duo-name-help" className="khand min-h-14 min-w-0 flex-1 rounded-xl border border-cream/30 bg-ink/60 px-4 text-2xl font-bold text-signal" />
        <button type="button" className="btn btn-paper shrink-0" onClick={() => setName((n) => funnyName([n]))}><Dices aria-hidden className="size-6" />{t("Another")}</button>
      </div>
      <p id="duo-name-help" role="status" className={`mt-1.5 text-sm ${ok ? "text-cream/70" : "font-bold text-signal"}`}>{rude ? t("Aunty does not say such words. Try another.") : !clean ? t("Type a name, or press Another.") : t("Up to {n} letters. A nickname is fine.", { n: DUO.nameMax })}</p>
      <button type="button" disabled={!ok} className="mt-2 inline-flex min-h-11 items-center gap-2 font-bold text-signal" onClick={() => onHear(clean)}><Volume2 aria-hidden className="size-5" />{t("Hear Aunty say it")}</button>
      <div className="mt-3 rounded-xl bg-cream/8 px-4 py-3 text-sm leading-snug">
        <p><b>{t("Your friend will see and hear you.")}</b> {t("Only your cut-out is sent, never your room. It goes straight from your device to theirs and nothing is saved. Play with somebody you know.")}</p>
        <p className="mt-1.5 text-cream/75">{t("A name you type goes to Sarvam, so Aunty can say it.")} {t("Earphones make the call much clearer.")}</p>
      </div>
      {note && <p role="alert" className="mt-3 rounded-lg bg-stop px-3 py-2 text-sm font-bold text-white">{t(note)}</p>}
      <div className="mt-4 flex gap-2"><button type="submit" disabled={!ok} className="btn btn-go flex-1">{t("Turn on camera and mic")}</button><button type="button" className="btn btn-paper" aria-label={t("Home")} onClick={onHome}><House aria-hidden className="size-5" /></button></div>
    </form>
  );
}

export function Invite({ link, local }: { link: string; local: boolean }) {
  const [copied, setCopied] = useState(false), text = t("Race me on Akhri Local! Aunty is the referee.");
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { document.querySelector<HTMLInputElement>("#duo-link")?.select(); } };
  return (
    <div className="duo-card duo-invite glass">
      <h2 className="khand text-3xl font-bold leading-none max-md:text-2xl">{t("Send this link to one friend")}</h2>
      <input id="duo-link" readOnly aria-label={t("Invite link")} value={link} onFocus={(e) => e.target.select()} className="mt-3 min-h-11 w-full rounded-xl border border-cream/25 bg-ink/60 px-3 text-base" />
      <div className="mt-3 flex flex-wrap gap-2">
        <a className="btn btn-go flex-1" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`} target="_blank" rel="noreferrer"><MessageCircle aria-hidden className="size-5" />WhatsApp</a>
        <button type="button" className="btn btn-paper flex-1" onClick={() => void copy()}>{copied ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}{copied ? t("Copied") : t("Copy")}</button>
        {typeof navigator !== "undefined" && "share" in navigator && <button type="button" className="btn btn-paper" aria-label={t("Share")} onClick={() => void navigator.share({ title: "Akhri Local", text, url: link }).catch(() => {})}><Share2 aria-hidden className="size-5" /></button>}
      </div>
      <p role="status" className="mt-3 flex items-center gap-2.5 text-base"><i aria-hidden className="duo-pulse size-2.5 rounded-full bg-signal" />{t("Waiting for your friend…")}</p>
      {local && <p className="mt-2 text-sm text-signal">{t("This link works only on this computer. Use the live site to play with a friend far away.")}</p>}
    </div>
  );
}

/** "Can you see and hear each other?" Nothing starts until both have said yes. */
export function CallCheck({ v, ready, theirs, level, talk, onReady }: { v: DuoView; ready: boolean; theirs: boolean; level: string; talk: [number, number]; onReady: (on: boolean) => void }) {
  const other = v.names[1 - v.seat];
  return (
    <div className="duo-card duo-check glass">
      <h2 className="khand text-3xl font-bold leading-none max-md:text-2xl">{v.reach === "none" ? t("No picture on this network") : t("Can you see and hear each other?")}</h2>
      <p className="mt-2 text-base leading-snug text-cream/85">{v.reach === "wait" ? t("Connecting you two…") : v.reach === "none" ? t("One of your networks blocks video calls. You can still race: you will see a moving figure, the live score and Aunty. For video, try Wi-Fi on both sides.") : t("Say hello. The bars move when somebody talks.")}</p>
      <div className="mt-3 grid grid-cols-2 gap-3">{([v.seat, (1 - v.seat) as Seat] as Seat[]).map((s, i) => <div key={s} className="min-w-0 rounded-xl bg-cream/8 px-3 py-2"><p className="khand text-lg font-bold"><Named s={s} name={v.names[s]} /></p><span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-cream/15"><i className="block h-full origin-left rounded-full transition-transform duration-100" style={{ background: COLOUR[s], transform: `scaleX(${Math.min(1, talk[i])})` }} /></span><p className="mt-1.5 text-sm">{(i ? theirs : ready) ? <b className="text-[#7df0c0]">{t("Ready")}</b> : t("Not ready yet")}</p></div>)}</div>
      <p className="mt-3 text-sm text-cream/75">{t("3 rounds: squats, march, handle grab. Level for both: {level}.", { level })}</p>
      <button type="button" className={`btn mt-3 w-full ${ready ? "btn-paper" : "btn-go"}`} aria-pressed={ready} onClick={() => onReady(!ready)}>{ready ? t("Waiting for {name}…", { name: other }) : t("I'm ready")}</button>
    </div>
  );
}

function Side({ s, v }: { s: Seat; v: DuoView }) {
  const p = v.plays[s];
  return <div className={`duo-side ${s === v.seat ? "" : "them"}`}><p className="khand text-2xl font-bold leading-none max-md:text-base"><Named s={s} name={v.names[s]} /></p><p className="mt-1 flex items-center gap-2 leading-none"><b className="khand text-3xl tabular-nums max-md:text-xl" style={{ color: COLOUR[s] }}>{totalOf(p).pts}</b><span className="flex gap-1" role="img" aria-label={t("{n} rounds won", { n: v.m.wins.filter((w) => w === s).length })}>{DUO.rounds.map((r, i) => <i key={r} className="size-2.5 rounded-full border border-cream/50 max-md:size-2" style={v.m.wins[i] === s ? { background: COLOUR[s], borderColor: COLOUR[s] } : undefined} />)}</span></p></div>;
}
function Top({ v, sore }: { v: DuoView; sore: Sore[] }) {
  const me = v.seat, them = (1 - me) as Seat, a = v.plays[me].rounds[v.m.no].pts, b = v.plays[them].rounds[v.m.no].pts, total = v.plays.map((p) => totalOf(p).pts), far = Math.max(...total) + 30, last = v.left < 10500 && v.m.phase === "round";
  return (
    <header className="duo-top glass" data-tour="score">
      <Side s={me} v={v} />
      <div className="min-w-0">
        <p className="khand flex items-baseline justify-center gap-3 text-xl font-bold leading-none max-md:text-sm"><span className="max-md:hidden">{t("Round {n} of {of}", { n: v.m.no + 1, of: DUO.rounds.length })}</span><span className="truncate text-cream/80 max-md:hidden">{t(moveName(v.m.no, sore).name)}</span><b className={`text-3xl tabular-nums max-md:text-2xl ${last ? "duo-last text-coral" : "text-signal"}`}>{clock(v.m.phase === "round" ? v.left : v.m.phase === "settle" || v.m.phase === "verdict" ? 0 : DUO.roundS * 1000)}</b></p>
        <div aria-hidden className="duo-rope" style={{ background: COLOUR[them] }}><i style={{ background: COLOUR[me], transform: `scaleX(${ropeOf(a, b)})` }} /><b style={{ transform: `translateX(${ropeOf(a, b) * 100}%)` }} /></div>
        <div aria-hidden className="duo-road"><i className="line" />{STATIONS.map((st, i) => <i key={st.name} className="stop" style={{ left: `${i * 25}%` }} />)}{([them, me] as Seat[]).map((s) => <i key={s} className="who" style={{ background: COLOUR[s], left: `${v.road * 100 * ((total[s] + 30) / far)}%` }} />)}<span className="left-0">{STATIONS[0].name}</span><span className="right-0">{STATIONS[4].name}</span></div>
      </div>
      <Side s={them} v={v} />
    </header>
  );
}

function Count({ s, v, sore }: { s: Seat; v: DuoView; sore: Sore[] }) {
  const p = v.plays[s], r = p.rounds[v.m.no], mine = s === v.seat;
  return <div data-tour={mine ? "count" : undefined} className={`duo-count ${mine ? "" : "them"}`}><b className="khand tabular-nums" key={r.reps} style={{ color: COLOUR[s] }}>{r.reps}</b><p className="khand">{mine ? t(moveName(v.m.no, sore).name) : <span className="duo-who"><Named s={s} name={v.names[s]} /></span>}</p>{p.combo >= 3 && <p className="duo-combo">{t("{n} in a row", { n: p.combo })}</p>}</div>;
}

export function Bubble({ v }: { v: DuoView }) {
  if (!v.say) return null; const { to, text } = v.say;
  return <div role="status" data-tour="aunty" className="duo-say say pop" key={text}><p className="khand font-bold leading-[1.3]">{to !== 2 && <span className="mr-1 whitespace-nowrap rounded px-1.5" style={{ background: COLOUR[to] }}>{v.names[to]}!</span>}{text}</p></div>;
}

export function DuoHud({ v, sore }: { v: DuoView; sore: Sore[] }) {
  const { m } = v, them = (1 - v.seat) as Seat, move = moveName(m.no, sore), r = v.plays.map((p) => p.rounds[m.no]), w = m.wins[m.no];
  return (
    <div className="hud text-cream">
      <Top v={v} sore={sore} />
      {(m.phase === "round" || m.phase === "settle") && <><Count s={v.seat} v={v} sore={sore} /><Count s={them} v={v} sore={sore} /></>}
      <Bubble v={v} />
      {m.phase === "round" && <div className="duo-cue" data-tour="cue">{v.plays[v.seat].away ? <div role="alert" className="cue bg-coral text-ink"><p className="khand">{t("Step back into the picture")}</p></div> : <Cue s={v.hud} form={v.form} miss={v.miss} />}</div>}
      {m.phase === "round" && (v.plays[them].away || v.theirMiss) && <div className="duo-cue them"><div className="cue bg-ink/85"><p className="khand">{v.plays[them].away ? t("Out of the picture") : t("Not counted")}</p></div></div>}
      {m.phase === "break" && <div className="duo-mid low" key={m.no}><div className="glass px-9 py-6 text-center max-md:px-5 max-md:py-4"><p className="text-lg font-bold text-signal max-md:text-base">{t("Round {n} of {of}", { n: m.no + 1, of: DUO.rounds.length })}</p><h2 className="khand text-6xl font-bold leading-none max-md:text-4xl">{t(move.name)}</h2><p className="mx-auto mt-2 max-w-md text-xl leading-snug max-md:text-base">{t(move.hint)}</p></div></div>}
      {m.phase === "count" && <div className="duo-mid"><b key={Math.ceil(v.left / 1000)} className="duo-three khand">{Math.max(1, Math.ceil(v.left / 1000))}</b></div>}
      {m.phase === "verdict" && <div className="duo-mid low"><div className="glass px-9 py-6 text-center max-md:px-5 max-md:py-4"><p className="text-lg font-bold max-md:text-base">{t("Round {n} of {of}", { n: m.no + 1, of: DUO.rounds.length })}</p><h2 className="khand text-5xl font-bold leading-none max-md:text-3xl">{w === 2 || w === undefined ? t("A tie!") : t("{name} wins it", { name: v.names[w] })}</h2><p className="khand mt-3 flex justify-center gap-6 text-3xl font-bold tabular-nums max-md:text-2xl">{([v.seat, them] as Seat[]).map((s) => <span key={s} style={{ color: COLOUR[s] }}>{r[s].reps}</span>)}</p><p className="text-base opacity-80">{t("clean reps")}</p></div></div>}
    </div>
  );
}

export function Result({ v, roast, duel, sore, again, theirs, onAgain, onHome }: { v: DuoView; roast: Say[]; duel: Duel | null; sore: Sore[]; again: boolean; theirs: boolean; onAgain: () => void; onHome: () => void }) {
  const w = winnerOf(v.m, ...v.plays), them = (1 - v.seat) as Seat, order: Seat[] = w === 1 ? [1, 0] : [0, 1], all = v.plays.map(totalOf), rows: [string, (s: Seat) => number][] = [["points", (s) => all[s].pts], ["clean reps", (s) => all[s].reps], ["best streak", (s) => v.plays[s].best], ["mistakes", (s) => all[s].bad]];
  return (
    <div className="duo-result">
      {w === v.seat && <Confetti />}
      <div className="glass w-full p-6 text-cream max-md:p-4">
        <p className="text-base font-bold text-signal">{t("Aunty ka faisla")}</p>
        <h1 className="khand text-5xl font-bold leading-none max-md:text-3xl">{w === 2 ? t("Nobody gets the seat") : t("{name} gets the seat!", { name: v.names[w] })}</h1>
        {roast.length > 0 && <div role="status" className="duo-roast"><b className="khand">{t("Aunty")}</b>{roast.map((s) => <p key={s.id} className={v.say && v.say.text !== wordsOf(s.id)!.text ? "opacity-60" : ""}>{s.to !== 2 && <b className="mr-1.5 whitespace-nowrap rounded px-1" style={{ background: COLOUR[s.to] }}>{v.names[s.to]}!</b>}{wordsOf(s.id)!.text}</p>)}</div>}
        <ol className="duo-rounds">{DUO.rounds.map((r, i) => { const x = v.m.wins[i] ?? 2; return <li key={r} style={{ borderColor: x === 2 ? undefined : COLOUR[x] }}><span className="block truncate text-sm text-cream/75">{t(moveName(i, sore).name)}</span><span className="khand text-xl font-bold leading-tight tabular-nums">{order.map((s, k) => <span key={s}>{k > 0 && <span className="mx-1 opacity-50">:</span>}<span style={{ color: COLOUR[s] }}>{v.plays[s].rounds[i].pts}</span></span>)}</span><span className="block truncate text-xs">{x === 2 ? t("A tie!") : v.names[x]}</span></li>; })}</ol>
        <table className="mt-3 w-full border-collapse text-left"><thead><tr className="text-sm text-cream/75"><th scope="col"><span className="sr-only">{t("Player")}</span></th>{rows.map(([l]) => <th key={l} scope="col" className="pb-1 pl-2 text-right align-bottom font-semibold leading-tight max-md:text-xs">{t(l)}</th>)}</tr></thead>
          <tbody>{order.map((s, i) => <tr key={s} className="border-t border-cream/15"><th scope="row" className="khand max-w-[9.5rem] py-2.5 pr-2 text-2xl font-bold max-md:max-w-[6.5rem] max-md:text-lg"><span className="flex items-center gap-1.5">{i === 0 && w !== 2 && <Trophy aria-label={t("Winner")} className="size-5 shrink-0 text-signal" />}<Named s={s} name={v.names[s]} /></span></th>{rows.map(([l, f]) => <td key={l} className="khand py-2.5 text-right text-2xl font-bold tabular-nums max-md:text-lg">{f(s)}</td>)}</tr>)}</tbody></table>
        {duel && <p className="duo-duel"><Trophy aria-hidden className="size-4 shrink-0 text-signal" /><span className="font-semibold">{t("All your races")}</span><b className="khand ml-auto flex max-md:ml-0 max-md:w-full max-md:order-last max-md:justify-between min-w-0 items-center gap-2 text-lg"><Named s={v.seat} name={duel.me} /><span className="shrink-0 tabular-nums">{duel.won} : {duel.lost}</span><Named s={them} name={duel.them} /></b>{duel.tied > 0 && <span className="shrink-0 text-cream/75">{t("{n} tied", { n: duel.tied })}</span>}</p>}
        {theirs && !again && <p role="status" className="mt-3 font-bold text-signal">{t("{name} wants a rematch", { name: v.names[them] })}</p>}
        <div className="duo-foot mt-4 flex flex-wrap gap-2"><button type="button" autoFocus disabled={again} className="btn btn-go flex-1" onClick={onAgain}><RotateCcw aria-hidden className="size-5" />{again ? t("Waiting for {name}…", { name: v.names[them] }) : t("Rematch")}</button><button type="button" className="btn btn-paper" onClick={onHome}><House aria-hidden className="size-5" />{t("Home")}</button></div>
      </div>
    </div>
  );
}

export function Controls({ sound, cam, canPause, onCam, onPause, onLeave }: { sound: ReactNode; cam: boolean; canPause: boolean; onCam: () => void; onPause: () => void; onLeave: (() => void) | null }) {
  return (
    <nav aria-label={t("Call controls")} className="duo-controls hud"><div data-tour="call" className="duo-sound">{sound}</div>
      <button type="button" data-tour="call" className={`btn duo-icon ${cam ? "btn-paper" : "btn-stop"}`} aria-pressed={!cam} aria-label={cam ? t("Hide my picture") : t("Show my picture")} title={cam ? t("Hide my picture") : t("Show my picture")} onClick={onCam}>{cam ? <Camera aria-hidden className="size-6" /> : <CameraOff aria-hidden className="size-6" />}</button>
      {canPause && <button type="button" data-tour="pause" className="btn btn-paper duo-icon wide" onClick={onPause}><Pause aria-hidden className="size-5" fill="currentColor" strokeWidth={0} />{t("Pause")}</button>}
      {onLeave && <button type="button" className="btn btn-stop duo-icon wide" onClick={onLeave}><DoorOpen aria-hidden className="size-5" />{t("Leave")}</button>}
    </nav>
  );
}
