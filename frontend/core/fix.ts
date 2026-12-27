// What went wrong, how to fix it, and where on the body. The screen shows all three; Aunty says the same thing in her own words.
// Everything here runs on the device. Drafts: the wording needs a trainer's review.
import { mid, type Body, type Joint, type Stand, type XY } from "./body";
import type { Fault } from "./form";

export const TELL: Record<Fault, { wrong: string; fix: string }> = {
  low: { wrong: "You stopped too high", fix: "Go lower" },
  tall: { wrong: "Your knees are bent", fix: "Stand up tall" },
  up: { wrong: "One arm stayed low", fix: "Both arms all the way up" },
  elbow: { wrong: "Your elbow is bent", fix: "Straighten your arms" },
  bend: { wrong: "Your arms came down straight", fix: "Bend your elbows" },
  side: { wrong: "Your arms are not at shoulder height", fix: "Arms out to the side" },
  shape: { wrong: "Your arm is outside the outline", fix: "Follow the dotted outline" },
  still: { wrong: "Your arms are moving", fix: "Hold still" },
  tilt: { wrong: "You are leaning to one side", fix: "Stand up straight, don't lean sideways" },
  knees: { wrong: "Your knees are falling in", fix: "Push your knees out" },
  knee: { wrong: "Your bent knee is falling in", fix: "Knee out, over your foot" },
  march: { wrong: "Your knee stayed low", fix: "Lift the knee higher" },
  lunge: { wrong: "Your knee did not bend enough", fix: "Step wider and bend the knee" },
  punch: { wrong: "Your elbow stayed bent", fix: "Straighten the arm fully" },
  hop: { wrong: "That hop was too small", fix: "Hop higher, or lift one knee" },
  lean: { wrong: "Your back is folding forward", fix: "Keep your chest up" },
  back: { wrong: "You are leaning back", fix: "Stand tall, ribs down" },
  fast: { wrong: "You dropped too fast", fix: "Slower, don't drop" },
  sag: { wrong: "Your hips are sagging", fix: "Lift your hips" },
  pike: { wrong: "Your hips are too high", fix: "Lower your hips" },
  heels: { wrong: "Your heels are lifting", fix: "Press your heels down" },
  shift: { wrong: "Your weight is on one leg", fix: "Hips back to the middle" },
  trail: { wrong: "Your other leg is bending", fix: "Keep the other leg straight" },
  hands: { wrong: "Your arms are not under your shoulders", fix: "Arms right under your shoulders" },
  legs: { wrong: "Your knees are bending", fix: "Straighten your legs" },
  feet: { wrong: "Your feet are too close together", fix: "Feet as wide as your shoulders" },
};

/** The part of the body to paint red, and which way it should move. `to` is a direction on the picture, one unit long. */
export type Mark = { bones: [Joint, Joint][]; arrows: { at: XY; to: XY }[] };
type Side = "l" | "r";
const BOTH: Side[] = ["l", "r"], UP = { x: 0, y: -1 }, DOWN = { x: 0, y: 1 }, out = (k: Side): XY => ({ x: k === "l" ? -1 : 1, y: 0 });
const arm = (k: Side): [Joint, Joint][] => [[`${k}Sho`, `${k}Elb`], [`${k}Elb`, `${k}Wri`]], leg = (k: Side): [Joint, Joint][] => [[`${k}Hip`, `${k}Kne`], [`${k}Kne`, `${k}Ank`]];
const thighs: [Joint, Joint][] = [["lHip", "rHip"], ["lHip", "lKne"], ["rHip", "rKne"]], trunk: [Joint, Joint][] = [["lSho", "rSho"], ["lSho", "lHip"], ["rSho", "rHip"], ["lHip", "rHip"]];
const level = (dx: number): XY => ({ x: Math.sign(dx) || 1, y: 0 });
/** How far an elbow is from straight, on the flat picture. */
const bent = (b: Body, k: Side) => { const s = b[`${k}Sho`], e = b[`${k}Elb`], w = b[`${k}Wri`]; return Math.hypot(e.x - s.x, e.y - s.y) + Math.hypot(w.x - e.x, w.y - e.y) - Math.hypot(w.x - s.x, w.y - s.y); };

/** `side` is the working arm or leg, `ok` says which arms already fill the outline. */
export function markOf(f: Fault, b: Body, s: Stand, side: Side | null = null, ok: Record<string, boolean> = {}): Mark {
  const hip = mid(b.lHip, b.rHip), sho = mid(b.lSho, b.rSho), other: Side = side === "l" ? "r" : "l", near: Side = b.lHip.v >= b.rHip.v ? "l" : "r";
  const wrong = BOTH.filter((k) => ok[`arm${k.toUpperCase()}u`] === false || ok[`arm${k.toUpperCase()}f`] === false), arms = wrong.length ? wrong : BOTH;
  const lowArm: Side = b.lWri.y > b.rWri.y ? "l" : "r", crooked: Side = side ?? (bent(b, "l") > bent(b, "r") ? "l" : "r");
  switch (f) {
    case "low": return { bones: thighs, arrows: [{ at: hip, to: DOWN }] };
    case "tall": return { bones: [...leg("l"), ...leg("r")], arrows: [{ at: hip, to: UP }] };
    case "up": { const ks = wrong.length ? wrong : [lowArm]; return { bones: ks.flatMap(arm), arrows: ks.map((k) => ({ at: b[`${k}Wri`], to: UP })) }; }
    case "elbow": { const ks = wrong.length ? wrong : [crooked]; return { bones: ks.flatMap(arm), arrows: [] }; }
    case "bend": return { bones: BOTH.flatMap(arm), arrows: BOTH.map((k) => ({ at: b[`${k}Elb`], to: DOWN })) };
    case "punch": return { bones: arm(crooked), arrows: [{ at: b[`${crooked}Wri`], to: out(crooked) }] };
    case "side": return { bones: arms.flatMap(arm), arrows: arms.map((k) => { const dy = b[`${k}Sho`].y - b[`${k}Wri`].y; return { at: b[`${k}Wri`], to: Math.abs(dy) > s.torso * 0.25 ? { x: 0, y: Math.sign(dy) } : out(k) }; }) };
    case "shape": case "still": return { bones: arms.flatMap(arm), arrows: [] };
    case "tilt": return { bones: trunk, arrows: [{ at: sho, to: level(hip.x - sho.x) }] };
    case "knees": return { bones: [...leg("l"), ...leg("r")], arrows: BOTH.map((k) => ({ at: b[`${k}Kne`], to: out(k) })) };
    case "knee": { const k = side ?? near; return { bones: leg(k), arrows: [{ at: b[`${k}Kne`], to: out(k) }] }; }
    case "march": { const k: Side = side ?? (b.lKne.y < b.rKne.y ? "l" : "r"); return { bones: leg(k), arrows: [{ at: b[`${k}Kne`], to: UP }] }; }
    case "lunge": { const k = side ?? near; return { bones: leg(k), arrows: [{ at: b[`${k}Ank`], to: out(k) }, { at: b[`${k}Hip`], to: DOWN }] }; }
    case "hop": return { bones: [...leg("l"), ...leg("r")], arrows: [{ at: hip, to: UP }] };
    case "lean": return { bones: trunk, arrows: [{ at: sho, to: UP }] };
    case "back": return { bones: trunk, arrows: [] };
    case "fast": return { bones: thighs, arrows: [] };
    case "sag": return { bones: [[`${near}Sho`, `${near}Hip`], [`${near}Hip`, `${near}Kne`]], arrows: [{ at: b[`${near}Hip`], to: UP }] };
    case "pike": return { bones: [[`${near}Sho`, `${near}Hip`], [`${near}Hip`, `${near}Kne`]], arrows: [{ at: b[`${near}Hip`], to: DOWN }] };
    case "heels": return { bones: BOTH.map((k) => [`${k}Hee`, `${k}Toe`]), arrows: BOTH.map((k) => ({ at: b[`${k}Hee`], to: DOWN })) };
    case "shift": return { bones: thighs, arrows: [{ at: hip, to: level(mid(b.lAnk, b.rAnk).x - hip.x) }] };
    case "trail": return { bones: leg(other), arrows: [] };
    case "hands": return { bones: arm(near), arrows: [{ at: b[`${near}Wri`], to: level(b[`${near}Sho`].x - b[`${near}Wri`].x) }] };
    case "legs": return { bones: leg(near), arrows: [{ at: b[`${near}Kne`], to: UP }] };
    case "feet": return { bones: [...leg("l"), ...leg("r")], arrows: BOTH.map((k) => ({ at: b[`${k}Ank`], to: out(k) })) };
  }
}
