// Two friends, one Aunty. The rules of the challenge as plain functions: names, points, rounds, and whom Aunty teases.
// Every phone counts its own player. The host's phone keeps the clock and picks Aunty's lines, so both hear the same one.
import type { Deg } from "./angles";
import type { Body, Stand } from "./body";
import { MOVES, PACE, type Level, type MoveId } from "./config";
import { newGame, slip, swap, type Game, type Sore } from "./engine";
import data from "./duo.lines.json";
import recorded from "./duo.recorded.json";
import { depth, judge, type Fault } from "./form";
import { LINES, type LineId } from "./lines";

/** 0 is the friend who made the room, 1 is the one who joined, 2 is both or nobody. */
export type Seat = 0 | 1;
export type Who = Seat | 2;
export const DUO = {
  rounds: ["squat", "march", "reach"] as MoveId[],
  roundS: 45, breakMs: 7500, countMs: 3000, settleMs: 700, // settle: the last rep may still be on its way
  talkMs: { intro: [2500, 19000], verdict: [4500, 13000] } as Record<"intro" | "verdict", [number, number]>, // at least, at most
  repPoints: 10, roastGapMs: 12000, slowMs: 6500, leadBy: 25, // leadBy: points ahead before she says so
  nameMax: 14,
};

// ---- Names ----
export type NameId = keyof typeof data.names;
const NAMES = data.names as Record<NameId, { name: string; speech: string; joke: string; say: string }>;
export const NAME_IDS = Object.keys(NAMES) as NameId[];
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** The ready-made name with this text, if it is one. */
const letters = (s: string) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
/** The ready-made name this is, also when typed in small letters, without the space or in Hindi. It has a recording, so it costs nothing. */
export const nameIdOf = (name: string) => { const x = letters(name); return NAME_IDS.find((k) => letters(NAMES[k].name) === x || letters(NAMES[k].speech) === x) ?? null; };
/** Another funny name, never one of `not`. */
export function funnyName(not: string[], random = Math.random): string {
  const free = NAME_IDS.map((k) => NAMES[k].name).filter((n) => !not.some((x) => same(x, n)));
  return free[Math.floor(random() * free.length)];
}
/** Letters and numbers of any script, one line, short enough for the screen. */
export const cleanName = (raw: string) => Array.from(raw.normalize("NFC").replace(/[^\p{L}\p{M}\p{N} .'-]/gu, "").replace(/\s+/g, " ").trimStart()).slice(0, DUO.nameMax).join("");
const RUDE = /madarch|behench|bhench|bhosd|bhosad|chutiy|chutiya|gaand|harami|kutiya|fuck|bitch|cunt|pussy|nigger|nigga|faggot|whore|मादरच|बहनच|भोसड|चूतिय|गांड|लौड़|रंडी|हरामी/;
const RUDE_WORD = /^(mc|bc|bkl|chut|lund|lodu|gandu|lauda|lavda|randi|shit|bullshit|dick|slut|rape|nazi|ass|sex|porn|चूत|लंड|गांडू)$/;
export function rudeName(name: string): boolean {
  const flat = name.toLowerCase().replace(/[013457@$]/g, (c) => ({ 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s" })[c] ?? c);
  return RUDE.test(flat.replace(/[^\p{L}\p{M}]/gu, "")) || flat.split(/[^\p{L}\p{M}]+/u).some((w) => RUDE_WORD.test(w));
}
/** Two friends never share a name: the one who joined gets another. */
export const otherName = (mine: string, theirs: string) => (!same(mine, theirs) ? mine : nameIdOf(mine) ? funnyName([mine]) : `${Array.from(mine).slice(0, DUO.nameMax - 2).join("")} 2`);

// ---- One player ----
export type Round = { pts: number; reps: number; bad: number };
/** Everything the friend's screen needs. Always the whole state, so a lost note does no harm. */
export type Play = { rounds: Round[]; combo: number; best: number; idle: number; depth: number; why: Fault | null; away: boolean };
export const newPlay = (): Play => ({ rounds: DUO.rounds.map(() => ({ pts: 0, reps: 0, bad: 0 })), combo: 0, best: 0, idle: 0, depth: 0, why: null, away: false });
/** A sore knee gets punches instead of squats. They are quicker, so each one is worth less and the race stays fair. */
export const worth = (round: MoveId, done: MoveId) => Math.max(1, Math.round((DUO.repPoints * PACE[done]) / PACE[round]));
export const easier = (a: Level, b: Level): Level => (["easy", "normal", "beast"] as Level[]).find((l) => l === a || l === b)!;

/** The normal game's state, so the same counting, angles and posture advice work here. */
export function duoGame(level: Level, sore: Sore[]): Game { const g = newGame(level, sore); g.phase = "rest"; return g; }
export function openRound(g: Game, no: number) {
  const fresh = newGame(g.level, g.sore);
  Object.assign(g, { task: { kind: "reps", move: swap(DUO.rounds[no], g.sore), target: 999, done: 0 }, counter: fresh.counter, watch: fresh.watch, depth: 0, fault: null, idleMs: 0, idleN: 0, combo: 0, phase: "rest" });
}
export type Rep = { good: boolean; why: Fault | null; deg: number | null };
/** One moment of a round. Returns the rep that has just ended. */
export function play(g: Game, p: Play, no: number, dt: number, b: Body | null, s: Stand | null, deg: Deg): Rep | null {
  g.lostMs = b ? 0 : g.lostMs + dt; p.away = g.lostMs > 1200; p.idle = g.idleMs += dt;
  if (!b || !s || g.task.kind !== "reps") return null;
  const move = g.task.move, r = p.rounds[no], e = judge(move, g.counter, g.watch, b, s, g.level, deg, dt);
  p.depth = g.depth = depth(move, g.counter, deg, g.level);
  if (!e) return null;
  p.idle = g.idleMs = 0;
  if (e.why) { g.combo = p.combo = 0; g.stats.badReps++; slip(g, e.why); r.bad++; p.why = e.why; return { good: false, why: e.why, deg: e.deg }; }
  g.task.done++; g.combo++; g.stats.cleanReps++; g.bestCombo = Math.max(g.bestCombo, g.combo); g.stats.did[move] = (g.stats.did[move] ?? 0) + 1;
  p.combo = g.combo; p.best = g.bestCombo; r.reps++; r.pts += worth(DUO.rounds[no], move);
  return { good: true, why: null, deg: e.deg };
}
export const totalOf = (p: Play): Round => p.rounds.reduce((a, r) => ({ pts: a.pts + r.pts, reps: a.reps + r.reps, bad: a.bad + r.bad }), { pts: 0, reps: 0, bad: 0 });

// ---- The match. Only the host moves it on ----
export type Phase = "wait" | "intro" | "break" | "count" | "round" | "settle" | "verdict" | "over";
export type Match = { phase: Phase; no: number; ms: number; wins: Who[]; held: boolean };
export const newMatch = (): Match => ({ phase: "wait", no: 0, ms: 0, wins: [], held: false });
export const startMatch = (m: Match) => Object.assign(m, newMatch(), { phase: "intro" });
const more = (a: number, b: number): Who => (a === b ? 2 : a > b ? 0 : 1);
export const roundWinner = (a: Play, b: Play, no: number) => more(a.rounds[no].pts, b.rounds[no].pts);
/** Rounds first, then points, then fewer mistakes. */
export function winnerOf(m: Match, a: Play, b: Play): Who {
  const w = (s: Seat) => m.wins.filter((x) => x === s).length, x = totalOf(a), y = totalOf(b), byRounds = more(w(0), w(1)), byPoints = more(x.pts, y.pts);
  return byRounds !== 2 ? byRounds : byPoints !== 2 ? byPoints : x.pts ? more(-x.bad, -y.bad) : 2;
}
/** How long the phase lasts, for the clock on the screen. */
export const lengthOf = (m: Match) => (m.phase === "round" ? DUO.roundS * 1000 : m.phase === "count" ? DUO.countMs : m.phase === "break" ? DUO.breakMs : 0);
export const leftOf = (m: Match) => Math.max(0, lengthOf(m) - m.ms);
/** `talking`: Aunty has not finished yet. Returns true when a new phase has begun. */
export function tick(m: Match, dt: number, talking: boolean, a: Play, b: Play): boolean {
  if (m.held || m.phase === "wait" || m.phase === "over") return false;
  m.ms += dt;
  const to = (phase: Phase) => { m.phase = phase; m.ms = 0; return true; };
  const said = (k: "intro" | "verdict") => m.ms > DUO.talkMs[k][1] || (m.ms > DUO.talkMs[k][0] && !talking);
  switch (m.phase) {
    case "intro": return said("intro") && to("break");
    case "break": return m.ms > DUO.breakMs && to("count");
    case "count": return m.ms > DUO.countMs && to("round");
    case "round": return m.ms > DUO.roundS * 1000 && to("settle");
    case "settle": if (m.ms <= DUO.settleMs) return false; m.wins[m.no] = roundWinner(a, b, m.no); return to("verdict");
    case "verdict": if (!said("verdict")) return false; if (m.no >= DUO.rounds.length - 1) return to("over"); m.no++; return to("break");
  }
}
/** Which side the rope is on, 0 to 1. Even at the start, and it needs a real lead to move far. */
export const ropeOf = (a: number, b: number) => (a + 30) / (a + b + 60);
/** The train on the route: a third of the way for each round. */
export const roadOf = (m: Match) => (m.phase === "over" || (m.phase === "verdict" && m.no === DUO.rounds.length - 1) ? 1 : (m.no + (m.phase === "round" ? Math.min(1, m.ms / (DUO.roundS * 1000)) : m.phase === "settle" || m.phase === "verdict" ? 1 : 0)) / DUO.rounds.length);

// ---- What Aunty says ----
type Own = keyof typeof data.lines;
/** `own:` lines were written for this mode, `joke:` lines belong to a ready-made name, and the rest are the normal game's lines, already recorded in her voice. */
export type SayId = `own:${Own}` | `joke:${NameId}` | LineId;
export type Say = { id: SayId; to: Who };
export type Spoken = { text: string; speech: string; clip: string | null; gentle: boolean };
const SAVED = new Set<string>(recorded);
/** Lines of the normal game that this mode uses. A test checks that every one has its recording, because a missing one would cost credits. */
export const SLOW: LineId[] = ["aunty_slow", "aunty_slow2", "aunty_slow3", "aunty_slow5", "idle_2", "idle_3"], STREAK: LineId[] = ["aunty_streak", "aunty_streak2", "aunty_streak3"];
const FIXES = new Set(["low", "march", "up", "elbow", "bend", "punch", "hop", "back", "tilt", "knee", "knees", "lean", "fast"]);
export const RISKY = new Set<Fault>(["knees", "knee", "lean", "fast"]); // about safety, so only that player hears it, and it is never a joke for the friend
/** "Device" lines have a recording only for the first wording. The others would be read by the browser. */
const inHerVoice = (id: LineId) => !LINES[id].device || /_1$|^idle_[1-4]$/.test(id);
export const fixLines = (f: Fault, gentle = false): LineId[] => (gentle ? [`fix_${f}_g`] : [`fix_${f}_1`, `fix_${f}_2`]).filter((k) => k in LINES && (gentle || inHerVoice(k as LineId))) as LineId[];
export function wordsOf(id: SayId): Spoken | null {
  if (id.startsWith("own:")) { const k = id.slice(4) as Own, l = data.lines[k] as { text: string; speech: string; gentle?: boolean }; return l ? { text: l.text, speech: l.speech, clip: SAVED.has(k) ? `/duo/${k}.mp3` : null, gentle: !!l.gentle } : null; }
  if (id.startsWith("joke:")) { const k = id.slice(5) as NameId, n = NAMES[k]; return n ? { text: n.joke, speech: n.say, clip: SAVED.has(`joke_${k}`) ? `/duo/joke_${k}.mp3` : null, gentle: false } : null; }
  const l = LINES[id as LineId]; return l?.who === "aunty" ? { text: l.text, speech: l.speech, clip: inHerVoice(id as LineId) ? `/api/line/${id}?lang=hinglish&saved=1` : null, gentle: !!l.gentle } : null;
}
/** How a name is called out. */
export function callOf(name: string): { speech: string; clip: string | null } { const k = nameIdOf(name); return k ? { speech: NAMES[k].speech, clip: SAVED.has(`name_${k}`) ? `/duo/name_${k}.mp3` : null } : { speech: `${name}!`, clip: null }; }
/** Every saved file the match may need, to load while the friends are still saying hello. */
export const clipsFor = (names: string[]) => [...Object.keys(data.lines).map((k) => `own:${k}` as SayId), ...SLOW, ...STREAK, ...names.flatMap((n) => { const k = nameIdOf(n); return k ? [`joke:${k}` as SayId] : []; })].flatMap((id) => wordsOf(id)?.clip ?? []).concat(names.flatMap((n) => callOf(n).clip ?? []));

/** Picks what Aunty says and to whom. Fair in one way only: both get teased. */
export class Referee {
  private at = 0; private last = 9e9; private leader: Who = 2; private bad = [0, 0]; private combo = [0, 0]; private used: Record<string, number> = {}; private teased = [0, 0]; private lastTo: Who = 2; private closing = false; private slowAt = -1e9;
  constructor(private gentle: boolean, private names: [string, string], private random = Math.random) {}
  /** The one used least, so nothing comes twice before everything came once. */
  private one<T extends SayId>(ids: T[]): T | null {
    const ok = ids.filter((id) => { const w = wordsOf(id); return w && (!this.gentle || w.gentle); }); if (!ok.length) return null;
    const low = Math.min(...ok.map((k) => this.used[k] ?? 0)), few = ok.filter((k) => (this.used[k] ?? 0) === low), pick = few[Math.floor(this.random() * few.length)];
    this.used[pick] = low + 1; return pick;
  }
  private say(to: Who, ...ids: SayId[]): Say[] { const id = this.one(ids); return id ? [{ id, to }] : []; }

  /** What she says when a new phase begins. */
  phase(m: Match, a: Play, b: Play): Say[] {
    if (m.phase === "intro") return [...this.say(2, "own:hello"), ...([0, 1] as Seat[]).flatMap((s) => { const k = nameIdOf(this.names[s]); return k && !this.gentle ? this.say(s, `joke:${k}`) : this.say(s, "own:own_1", "own:own_2"); })];
    if (m.phase === "break") return this.say(2, `own:${DUO.rounds[m.no] as "squat" | "march" | "reach"}`);
    if (m.phase === "count") { this.last = DUO.roastGapMs * 0.45; this.leader = 2; this.closing = false; this.bad = [a, b].map((p) => p.rounds[m.no].bad); this.combo = [0, 0]; this.slowAt = -1e9; return []; }
    if (m.phase === "over") return this.finale(m, a, b);
    if (m.phase !== "verdict") return [];
    const end = m.no === DUO.rounds.length - 1, w = end ? winnerOf(m, a, b) : m.wins[m.no];
    if (w === 2) return this.say(2, end ? "own:draw" : "own:round_tie");
    const l = (1 - w) as Seat; return [...this.say(w, end ? "own:win" : "own:round_win"), ...this.say(l, end ? "own:lose" : "own:round_lose")];
  }
  /** Her last words, about what really happened: one for praise, one for a tease, and a dare to play again. */
  private finale(m: Match, a: Play, b: Play): Say[] {
    const w = winnerOf(m, a, b), p = [a, b], sum = p.map(totalOf), low = sum.map((x) => x.reps < 5), praise: Say[] = [], tease: Say[] = []; type End = `own:${Own}`;
    const add = (to: Say[], id: End, who: Who) => { if (!this.gentle || wordsOf(id)!.gentle) to.push({ id, to: who }); }, any = (list: Say[]) => (list.length ? [list[Math.floor(this.random() * list.length)]] : []);
    if (low[0] && low[1]) return [...this.say(2, this.gentle ? "own:end_kind" : "own:end_both"), ...this.say(2, "own:end_again")];
    if (w !== 2) {
      const l = (1 - w) as Seat; if (m.wins[0] === l) add(praise, "own:end_back", w); if (m.wins.length === DUO.rounds.length && m.wins.every((x) => x === w)) add(praise, "own:end_sweep", w);
      if (low[l]) add(tease, "own:end_lazy", l); else if (sum[w].pts >= sum[l].pts * 2) add(tease, "own:end_big", l);
    }
    for (const s of [0, 1] as Seat[]) { if (!sum[s].bad && sum[s].reps >= 15) add(praise, "own:end_clean", s); else if (p[s].best >= 10) add(praise, "own:end_streak", s); if (sum[s].bad >= 6 && sum[s].bad > sum[1 - s].bad) add(tease, "own:end_bad", s); }
    if (Math.abs(sum[0].pts - sum[1].pts) <= DUO.repPoints * 2) add(praise, "own:end_close", 2);
    if (!tease.length && w !== 2) add(tease, "own:end_tease", (1 - w) as Seat); if (!praise.length) add(praise, "own:end_kind", 2);
    return [...any(praise), ...any(tease), ...this.say(2, "own:end_again")];
  }
  /** During a round. `free` is false while anybody is talking: then the remark waits, and is dropped if it gets old. */
  round(m: Match, a: Play, b: Play, dt: number, free: boolean): Say | null {
    if (m.phase !== "round" || m.held) return null;
    this.at += dt; this.last += dt; const p = [a, b], left = leftOf(m);
    const done = (s: Say[]): Say | null => { if (!s.length) return null; this.last = 0; this.lastTo = s[0].to; if (s[0].to !== 2) this.teased[s[0].to]++; return s[0]; };
    if (!this.closing && left < 11000 && left > 6000 && free) { this.closing = true; return done(this.say(2, "own:last")); }
    if (left < 6000 || !free || this.last < DUO.roastGapMs) return null;
    const x = a.rounds[m.no], y = b.rounds[m.no], lead = more(x.pts, y.pts), gap = Math.abs(x.pts - y.pts), here = p.map((q) => !q.away);
    const wrong = ([0, 1] as Seat[]).filter((s) => p[s].rounds[m.no].bad > this.bad[s] && p[s].why && FIXES.has(p[s].why!) && !RISKY.has(p[s].why!));
    this.bad = p.map((q) => q.rounds[m.no].bad); // older mistakes are forgotten, so she never talks about one from long ago
    const was = this.leader; if (lead !== 2 && gap >= 10) this.leader = lead;
    if (was !== 2 && this.leader !== was) return done(this.say(this.leader, "own:swap"));
    if (here[0] && here[1] && a.idle > DUO.slowMs && b.idle > DUO.slowMs) return done(this.say(2, "own:slow_1", "own:slow_2", "own:kind_2"));
    if (wrong.length) { const s = wrong.length === 2 ? (this.teased[0] <= this.teased[1] ? 0 : 1) : wrong[0]; const r = done(this.say(s, ...fixLines(p[s].why!, this.gentle))); if (r) return r; }
    const slow = ([0, 1] as Seat[]).find((s) => here[s] && p[s].idle > DUO.slowMs);
    if (slow !== undefined && this.at - this.slowAt > 20000) { const r = done(this.say(slow, ...SLOW)); if (r) { this.slowAt = this.at; return r; } }
    const hot = ([0, 1] as Seat[]).find((s) => p[s].combo >= 5 && p[s].combo > this.combo[s] + 5 && this.lastTo !== s); if (hot !== undefined) { this.combo[hot] = p[hot].combo; return done(this.say(hot, ...STREAK)); }
    if (gap >= DUO.leadBy && lead !== 2) { const behind = (1 - lead) as Seat, to = this.teased[behind] > this.teased[lead] ? lead : behind; const r = done(to === lead ? this.say(to, "own:lead_1", "own:lead_2") : this.say(to, "own:behind_1", "own:behind_2", "own:behind_3")); if (r) return r; }
    if (gap < 10 && x.pts > 40) { const r = done(this.say(2, "own:tie")); if (r) return r; }
    return this.last > DUO.roastGapMs * 1.6 ? done(this.say(2, "own:kind_1", "own:kind_2")) : null;
  }
}
export const moveName = (no: number, sore: Sore[]) => MOVES[swap(DUO.rounds[no], sore)];

// ---- The two of them, over many races. Kept on this device only ----
export type Duel = { me: string; them: string; won: number; lost: number; tied: number };
/** Adds one race and puts it on top. The same two names are the same two friends. */
export function addDuel(all: Duel[], me: string, them: string, result: "won" | "lost" | "tied"): Duel[] {
  const is = (d: Duel) => letters(d.me) === letters(me) && letters(d.them) === letters(them), old = all.find(is) ?? { me, them, won: 0, lost: 0, tied: 0 };
  return [{ ...old, me, them, [result]: old[result] + 1 }, ...all.filter((d) => !is(d))].slice(0, 20);
}
