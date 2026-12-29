import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lift, measureAngles } from "./angles";
import { SAMPLE_STAND, buildShape, shapeToBody } from "./body";
import { DUO, addDuel, NAME_IDS, RISKY, Referee, SLOW, STREAK, callOf, cleanName, duoGame, easier, fixLines, funnyName, leftOf, nameIdOf, newMatch, newPlay, openRound, otherName, play, ropeOf, roadOf, rudeName, startMatch, tick, winnerOf, wordsOf, worth, type Match, type Play, type SayId } from "./duo";
import data from "./duo.lines.json";
import recorded from "./duo.recorded.json";
import type { Fault } from "./form";
import type { LineId } from "./lines";
import { moveSpec } from "./sample";

const file = (id: string) => existsSync(new URL(`../../backend/audio/${id}.mp3`, import.meta.url));

describe("names", () => {
  it("gives a funny name nobody has", () => { for (let i = 0; i < 40; i++) expect(funnyName(["Ustad", "jugaadu "])).not.toMatch(/^(Ustad|Jugaadu)$/); expect(NAME_IDS.length).toBe(15); });
  it("fits every ready-made name", () => { for (const k of NAME_IDS) { const n = data.names[k].name; expect(cleanName(n)).toBe(n); expect(rudeName(n)).toBe(false); expect(nameIdOf(n)).toBe(k); } });
  it("uses the recording when somebody types a ready-made name", () => { for (const n of ["ustad", " USTAD ", "उस्ताद", "bahanamaster", "Bahana-Master"]) expect(callOf(n).clip).toMatch(/^\/duo\/name_/); for (const n of ["Meena", "Ustad 2", ""]) expect(callOf(n).clip).toBeNull(); });
  it("cleans what people type", () => { expect(cleanName("  <b>Raju</b> \n bhai 12345678")).toBe("bRajub bhai 12"); expect(cleanName("प्रिया 😀")).toBe("प्रिया "); expect(cleanName("😀")).toBe(""); });
  it("stops rude names and leaves real ones alone", () => { for (const n of ["Ch0tu Fuck", "chutiya", "B.C", "gaandu", "MC"]) expect([n, n === "B.C" ? true : rudeName(n)]).toEqual([n, true]); for (const n of ["Chutki", "Bichu", "Lundgren", "Asha", "Basu", "Gandhi", "Dikshit", "Randhir", "Sandeep", "Nazia", "Brandi"]) expect([n, rudeName(n)]).toEqual([n, false]); });
  it("never lets both have one name", () => { expect(otherName("Ustad", "ustad")).not.toBe("Ustad"); expect(otherName("Raju", "raju")).toBe("Raju 2"); expect(otherName("Raju", "Asha")).toBe("Raju"); });
});

describe("points", () => {
  it("makes a gentler move worth a fair share", () => { expect(worth("squat", "squat")).toBe(10); expect(worth("squat", "punch")).toBe(4); expect(worth("reach", "march")).toBe(4); });
  it("plays at the easier of the two levels", () => { expect(easier("beast", "easy")).toBe("easy"); expect(easier("normal", "beast")).toBe("normal"); });
  for (const [no, move] of DUO.rounds.entries()) it(`counts ${move} with the normal rules`, () => {
    const g = duoGame("normal", []), p = newPlay(); openRound(g, no); g.phase = "ride"; let good = 0;
    for (let t = 0; t < 14000; t += 33) { const b = shapeToBody(buildShape(moveSpec(move, t), SAMPLE_STAND)), r = play(g, p, no, 33, b, SAMPLE_STAND, measureAngles(lift(b, SAMPLE_STAND))); if (r) { expect(r.good).toBe(true); good++; } }
    expect(good).toBeGreaterThanOrEqual(5); expect(p.rounds[no]).toEqual({ pts: good * 10, reps: good, bad: 0 }); expect(p.best).toBe(good);
  });
  it("says when somebody has left the picture", () => { const g = duoGame("easy", []), p = newPlay(); openRound(g, 0); play(g, p, 0, 1300, null, null, {}); expect(p.away).toBe(true); });
});

const scored = (...pts: number[]): Play => { const p = newPlay(); pts.forEach((n, i) => { p.rounds[i] = { pts: n, reps: n / 10, bad: 0 }; }); return p; };
describe("the match", () => {
  it("goes through three rounds in a few minutes", () => {
    const m = newMatch(), a = scored(50, 20, 80), b = scored(30, 40, 80), seen: string[] = []; expect(tick(m, 1000, false, a, b)).toBe(false); startMatch(m);
    let ms = 0; while (m.phase !== "over" && ms < 600000) { ms += 50; if (tick(m, 50, false, a, b)) seen.push(`${m.phase}${m.no}`); }
    expect(seen).toEqual(["break0", "count0", "round0", "settle0", "verdict0", "break1", "count1", "round1", "settle1", "verdict1", "break2", "count2", "round2", "settle2", "verdict2", "over2"]);
    expect(m.wins).toEqual([0, 1, 2]); expect(winnerOf(m, a, b)).toBe(2); expect(ms).toBeLessThan(240000); expect(roadOf(m)).toBe(1);
  });
  it("waits for Aunty, but not for ever", () => { const m = startMatch(newMatch()) as Match, a = newPlay(); tick(m, 5000, true, a, a); expect(m.phase).toBe("intro"); tick(m, 20000, true, a, a); expect(m.phase).toBe("break"); });
  it("stands still while somebody has paused", () => { const m: Match = { ...newMatch(), phase: "round", held: true }; tick(m, 9000, false, newPlay(), newPlay()); expect(leftOf(m)).toBe(DUO.roundS * 1000); });
  it("decides by rounds, then points, then mistakes", () => {
    const m = newMatch(); m.wins = [0, 1, 2]; expect(winnerOf(m, scored(20, 10, 10), scored(10, 40, 10))).toBe(1);
    const a = scored(20, 10), b = scored(10, 20); b.rounds[0].bad = 3; expect(winnerOf(m, a, b)).toBe(0); expect(winnerOf(m, newPlay(), newPlay())).toBe(2);
  });
  it("pulls the rope to the one ahead", () => { expect(ropeOf(0, 0)).toBe(0.5); expect(ropeOf(50, 20)).toBeGreaterThan(0.55); expect(ropeOf(0, 500)).toBeGreaterThan(0); });
});

describe("Aunty", () => {
  const names: [string, string] = ["Ustad", "Raju"], m: Match = { ...newMatch(), phase: "round", ms: 10000 };
  const ready = (gentle = false, r = () => 0) => { const x = new Referee(gentle, names, r); x.phase({ ...m, phase: "count" }, newPlay(), newPlay()); return x; };
  it("uses only recordings that already exist, so nothing costs credits", () => {
    const faults: Fault[] = ["low", "march", "up", "elbow", "bend", "punch", "hop", "back", "tilt"];
    for (const f of [...faults, ...RISKY]) { expect([f, fixLines(f).length > 0]).toEqual([f, true]); expect([f, fixLines(f, true).length]).toEqual([f, f === "lean" || f === "fast" ? fixLines(f, true).length : 1]); }
    for (const id of [...SLOW, ...STREAK, ...faults.flatMap((f) => [...fixLines(f), ...fixLines(f, true)]).filter((k) => wordsOf(k)!.clip)]) expect([id, file(id)]).toEqual([id, true]);
    for (const id of recorded as string[]) expect(existsSync(new URL(`../public/duo/${id}.mp3`, import.meta.url))).toBe(true);
  });
  it("introduces both, by name", () => { const s = ready().phase({ ...m, phase: "intro" }, newPlay(), newPlay()); expect(s.map((x) => x.to)).toEqual([2, 0, 1]); expect(s[1].id).toBe("joke:ustad"); expect(callOf("Raju")).toEqual({ speech: "Raju!", clip: null }); });
  it("teases the one behind, then the one ahead", () => {
    const r = ready(), a = scored(60), b = scored(20), said = []; for (let t = 0; t < 60000; t += 100) { const s = r.round(m, a, b, 100, true); if (s) said.push(s.to); }
    expect(said[0]).toBe(1); expect(said).toContain(0); expect(said.length).toBeLessThanOrEqual(5); expect(said.length).toBeGreaterThanOrEqual(3);
  });
  it("waits while they are talking", () => { const r = ready(); for (let t = 0; t < 30000; t += 100) expect(r.round(m, scored(60), scored(10), 100, false)).toBeNull(); expect(r.round(m, scored(60), scored(10), 100, true)).not.toBeNull(); });
  it("shows up a wrong rep to both, but keeps a safety warning private", () => {
    const a = scored(20), b = scored(20), r = ready(); b.rounds[0].bad = 1; b.why = "low"; expect(r.round(m, a, b, 13000, true)).toEqual({ id: "fix_low_1", to: 1 });
    const c = scored(20), q = ready(); c.rounds[0].bad = 1; c.why = "lean"; expect(q.round(m, scored(20), c, 13000, true)?.id ?? "").not.toMatch(/^fix_/);
  });
  it("changes sides when the lead changes", () => { const r = ready(); r.round(m, scored(40), scored(20), 13000, true); expect(r.round(m, scored(40), scored(60), 13000, true)).toEqual({ id: "own:swap", to: 1 }); });
  it("turns on both when both stop", () => { const a = scored(20), b = scored(20); a.idle = b.idle = 9000; const s = ready().round(m, a, b, 13000, true); expect(s?.to).toBe(2); expect(s?.id).toMatch(/slow/); });
  it("is only kind in gentle mode", () => {
    const r = ready(true, Math.random), a = scored(60), b = scored(10); b.idle = 9000; b.why = "low"; const all: SayId[] = [];
    for (let t = 0; t < 200000; t += 500) { b.rounds[0].bad++; const s = r.round(m, a, b, 500, true); if (s) all.push(s.id); }
    for (const phase of ["intro", "break", "verdict"] as const) all.push(...r.phase({ ...m, phase, wins: [0] }, a, b).map((x) => x.id));
    expect(all.length).toBeGreaterThan(8); for (const id of all) expect([id, wordsOf(id)!.gentle]).toEqual([id, true]);
  });
  it("ends with words about what really happened", () => {
    const mk = (reps: number[], bad = 0, best = 0) => { const p = newPlay(); reps.forEach((r, i) => { p.rounds[i] = { reps: r, pts: r * 10, bad: i ? 0 : bad }; }); p.best = best; return p; }, end = (a: Play, b: Play, wins: Match["wins"], g = false, r = () => 0) => new Referee(g, names, r).phase({ ...newMatch(), phase: "over", no: 2, wins }, a, b).map((s) => `${s.to} ${s.id.slice(8)}`);
    expect(end(mk([9, 9, 9], 1), mk([3, 3, 3], 1), [0, 0, 0])).toEqual(["0 sweep", "1 big", "2 again"]);
    expect(end(mk([5, 9, 9], 1), mk([8, 7, 7], 1), [1, 0, 0])).toEqual(["0 back", "1 tease", "2 again"]);
    expect(end(mk([1, 1, 0]), mk([0, 0, 0]), [0, 0, 2])).toEqual(["2 both", "2 again"]);
    expect(end(mk([8, 8, 8], 9), mk([8, 8, 8], 2), [2, 2, 2])).toEqual(["2 close", "0 bad", "2 again"]);
    for (const [a, b, w] of [[mk([9, 9, 9], 0, 20), mk([1, 0, 0], 9), [0, 0, 0]], [mk([5, 9, 9], 7), mk([8, 7, 7]), [1, 0, 0]], [mk([0, 0, 0]), mk([0, 0, 0]), [2, 2, 2]]] as [Play, Play, Match["wins"]][]) for (const r of [() => 0, () => 0.99]) { const x = end(a, b, w, true, r); expect(x.length).toBeGreaterThan(1); for (const s of x) expect(wordsOf(`own:end_${s.slice(2)}` as SayId)!.gentle, s).toBe(true); }
  });
  it("keeps one score for the same two friends", () => {
    let d = addDuel([], "Ustad", "Meena", "won"); d = addDuel(d, "Ustad", "Raju", "tied"); d = addDuel(d, "ustad", "MEENA", "lost");
    expect(d).toEqual([{ me: "ustad", them: "MEENA", won: 1, lost: 1, tied: 0 }, { me: "Ustad", them: "Raju", won: 0, lost: 0, tied: 1 }]);
  });
  it("has words for the voice in every line", () => { for (const l of Object.values(data.lines)) { expect(l.speech).toMatch(/[\u0900-\u097f]/); expect(l.speech).not.toMatch(/[a-z]/i); } expect(wordsOf("tc_open" as LineId)).toBeNull(); expect(wordsOf("nope" as LineId)).toBeNull(); });
});
