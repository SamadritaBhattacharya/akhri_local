// Every number worth tuning lives here.
export type Level = "easy" | "normal" | "beast";
export type MoveId = "march" | "reach" | "squat" | "lunge" | "punch" | "jump";
/** Held for as long as the player's own plan says. */
export type HoldId = "sit" | "plank";
export type PoseId = "handles" | "door" | "pakad" | "patli" | "namaste";

// Fares are balanced so that moving about half the time only just gets a Fast local player home.
export const LEVELS: Record<Level, { label: string; blurb: string; reps: Record<MoveId, number>; holdS: number; fare: number }> = {
  easy: { label: "Slow local", blurb: "Half squats count. Fare is cheap.", reps: { march: 20, reach: 8, squat: 6, lunge: 10, punch: 12, jump: 5 }, holdS: 10, fare: 1.2 },
  normal: { label: "Fast local", blurb: "Full reps only. The real commute.", reps: { march: 30, reach: 10, squat: 10, lunge: 16, punch: 20, jump: 8 }, holdS: 15, fare: 2.2 },
  beast: { label: "Virar fast", blurb: "Nobody gets a seat. Nobody rests.", reps: { march: 50, reach: 15, squat: 15, lunge: 24, punch: 30, jump: 12 }, holdS: 30, fare: 3 },
};

export const MOVES: Record<MoveId, { name: string; hint: string; pay: number; push: number }> = {
  march: { name: "Platform march", hint: "Knees up to hip height, one at a time", pay: 1.2, push: 0.07 },
  reach: { name: "Handle grab", hint: "Press both hands up, then bend your elbows and bring your hands to your shoulders", pay: 4, push: 0.16 },
  squat: { name: "Seat squat", hint: "Sit back until your hips drop, then stand tall", pay: 6, push: 0.24 },
  lunge: { name: "Gap lunge", hint: "Step wide, bend one knee, come back to centre", pay: 5, push: 0.22 },
  punch: { name: "Crowd punch", hint: "Straighten one arm to the side at shoulder height, then pull it in", pay: 2.4, push: 0.1 },
  jump: { name: "Free jump", hint: "A small hop with soft knees. A march step counts too", pay: 3, push: 0.14 },
};

/** The angle, in degrees, that a rep must reach to count. The screen shows the same number, so what you see is what decides.
 * One camera is off by about 5 to 10 degrees, so these ask a little less than a trainer would. Drafts: they need a trainer's review. */
export const FULL: Record<Exclude<MoveId, "jump"> | "sit", Record<Level, number>> = {
  squat: { easy: 130, normal: 105, beast: 95 }, sit: { easy: 135, normal: 112, beast: 105 }, lunge: { easy: 150, normal: 140, beast: 130 },
  march: { easy: 140, normal: 125, beast: 115 }, reach: { easy: 135, normal: 145, beast: 150 }, punch: { easy: 135, normal: 145, beast: 150 },
};
/** Form that stops a rep from counting. */
export const FORM = {
  lean: 50, marchLean: 30, lungeLean: 45, back: 25, // the back, in degrees from upright. back: leaning backwards
  tilt: 0.27, // shoulders sideways from the hips, as a share of the torso
  angleWins: 0.7, // a squat whose knee angle is deep enough needs only this share of the hip drop
  straightKnee: 165, // this straight is standing up
  lungeTilt: 0.5, // a side lunge leans a little by itself
  kneesIn: 0.7, // knee gap divided by ankle gap
  lungeBent: 145, kneeInside: 0.14, trailBent: 130, // a side lunge: bent this far, the knee may be this share of the leg inside its foot, and the other knee stays straighter than this
  shift: 0.13, feetClose: 0.5, heelUp: 0.07, // a squat: hips off centre and heels up as a share of the leg, feet as a share of the shoulders
  handsOff: 0.35, legsBent: 145, // a plank: arms away from the shoulders as a share of the torso, and the knee angle
  armsStraight: 130, // elbows at the top of a reach
  armsBent: 120, armsFold: 0.85, // elbows on the way down from a reach: at least this bent. Hidden elbows: wrist to shoulder, as a share of the arm
  faultShare: 0.4, faultMs: 150, // a fault must last this share of the rep, so one shaky moment is forgiven
  minMs: { squat: 600, lunge: 600, reach: 350 } as Partial<Record<MoveId, number>>, // faster than this is dropping, not lowering
  sureFrames: 3, slowCameraMs: 120, // with fewer pictures than this, the deepest moment may have been missed
};

/** About how many seconds one rep takes. */
export const PACE: Record<MoveId, number> = { march: 1, reach: 2.5, squat: 3, lunge: 3, punch: 1.2, jump: 1.5 };

export const POSES: Record<PoseId, { name: string; hint: string }> = {
  handles: { name: "Dono handle", hint: "Both arms straight up in a V" },
  door: { name: "Door blocker", hint: "Arms out wide like a T" },
  pakad: { name: "Hero entry", hint: "One arm up, the other on your hip" },
  patli: { name: "Patli gali", hint: "Arms up, hands joined, stand narrow" },
  namaste: { name: "Seat pe namaste", hint: "Half squat with palms together at your chest" },
};

export const HOLDS: Record<HoldId, { name: string; hint: string }> = {
  sit: { name: "Seat hold", hint: "Sit back like on a chair and stay there" },
  plank: { name: "Plank", hint: "Turn side-on to the camera, one straight line from shoulders to feet" },
};

/** One safety tip for each exercise, for the coach's rests. Drafts: these need a trainer's review. */
export const TIPS: Record<MoveId | HoldId | PoseId, string> = {
  march: "Tip: stand tall, land softly", reach: "Tip: keep your ribs down, don't lean back", squat: "Tip: heels down, knees over your toes", lunge: "Tip: the bent knee follows your toes",
  punch: "Tip: shoulders down, never snap the elbow", jump: "Tip: land softly with bent knees", sit: "Tip: chest up, keep breathing", plank: "Tip: hands under shoulders, hips in line, keep breathing",
  handles: "Tip: shoulders down, keep breathing", door: "Tip: shoulders down, keep breathing", pakad: "Tip: stand tall, keep breathing", patli: "Tip: stand tall, keep breathing", namaste: "Tip: chest up, keep breathing",
};

export const STATIONS = [
  { name: "Churchgate", hi: "चर्चगेट" },
  { name: "Dadar", hi: "दादर" },
  { name: "Bandra", hi: "बांद्रा" },
  { name: "Andheri", hi: "अंधेरी" },
  { name: "Borivali", hi: "बोरिवली" },
] as const;

export const RIDE = {
  startWallet: 40,
  legDistance: 75, // seconds at speed 1
  minSpeed: 0.45,
  maxPush: 1.1, // extra speed the player can build with reps
  pushDecay: 0.09, // per second
  express: { price: 60, seconds: 15, speed: 1.4 },
  chai: { price: 40, seconds: 20 },
  water: { price: 0, seconds: 10 }, // free, once between two stations
  brokeSeconds: 15,
  escapeWallet: 10,
  introSeconds: 4, // what comes next, shown and said before every exercise. The fare waits
  stationSeconds: 16,
  countdownSeconds: 3,
  warmupSeconds: 45,
  cooldownSeconds: 60,
  comboForBoost: 5,
  boostPay: 1.5,
  taskBonus: 10,
  poseHoldS: 2,
  poseLimitS: 12,
  posePay: 20,
  holdPay: 2, // for each second held
  nudge: { firstS: 5, againS: 8, helpAfter: 3 }, // standing around: Aunty says something, and after a few times offers help
  ladoos: 12, ladooPerBad: 3, // the box you carry: this many reps in bad form crush one
  timedStillS: 4, // "30 sec march": the clock stops after this long without a rep
  planRestS: 8, // time to get ready for the next exercise on the player's own list
  rush: { everyS: 26, limitS: 8, pay: 35, fine: 10 },
  argueBonus: 50,
  shoutPay: 15,
  actPay: { great: 30, okay: 15, weak: 5 },
  extraRepCap: 5,
  // The ticket checker comes when most of the last reps were bad, or the player keeps stopping.
  inspect: { window: 8, bad: 6, need: 5, limitS: 30, fine: 15, pay: 20, coolS: 75 },
  outOfFrameMs: 1200,
};

/** Points are for showing off. They never cost money and never go down. */
export const POINTS = { rep: 10, argument: 50, pose: 20, voice: 20, inspection: 30, challenge: 100 };
export const RANKS = [
  { at: 0, label: "Platform pe" }, { at: 800, label: "Window seat" }, { at: 2500, label: "Season pass holder" }, { at: 6000, label: "Dabba captain" }, { at: 12000, label: "Local legend" }, { at: 25000, label: "Station master" },
] as const;
/** One small dare a day, the same for everybody. */
export const CHALLENGES = [
  { id: "reps", need: 80, label: "Do 80 clean reps in one ride" },
  { id: "argue", need: 2, label: "Win both arguments in one ride" },
  { id: "combo", need: 15, label: "Get 15 clean reps in a row" },
  { id: "voice", need: 5, label: "Win 5 voice tasks in one ride" },
  { id: "poses", need: 8, label: "Fill 8 outlines in one ride" },
] as const;
