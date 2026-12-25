// Every number worth tuning lives here.
export type Level = "easy" | "normal" | "beast";
export type MoveId = "march" | "reach" | "squat" | "lunge" | "punch";
export type PoseId = "handles" | "door" | "pakad" | "patli" | "namaste";

// Fares are balanced so that moving about half the time only just gets a Fast local player home.
export const LEVELS: Record<Level, { label: string; blurb: string; reps: Record<MoveId, number>; holdS: number; fare: number }> = {
  easy: { label: "Slow local", blurb: "Half squats count. Fare is cheap.", reps: { march: 20, reach: 8, squat: 6, lunge: 10, punch: 12 }, holdS: 10, fare: 1.2 },
  normal: { label: "Fast local", blurb: "Full reps only. The real commute.", reps: { march: 30, reach: 10, squat: 10, lunge: 16, punch: 20 }, holdS: 15, fare: 2.4 },
  beast: { label: "Virar fast", blurb: "Nobody gets a seat. Nobody rests.", reps: { march: 50, reach: 15, squat: 15, lunge: 24, punch: 30 }, holdS: 30, fare: 3 },
};

export const MOVES: Record<MoveId, { name: string; hint: string; pay: number; push: number }> = {
  march: { name: "Platform march", hint: "Knees up to hip height, one at a time", pay: 1.2, push: 0.07 },
  reach: { name: "Handle grab", hint: "Reach both hands above your head, then down", pay: 4, push: 0.16 },
  squat: { name: "Seat squat", hint: "Sit back until your hips drop, then stand tall", pay: 6, push: 0.24 },
  lunge: { name: "Gap lunge", hint: "Step wide, bend one knee, come back to centre", pay: 5, push: 0.22 },
  punch: { name: "Crowd punch", hint: "Straighten one arm to the side at shoulder height, then pull it in", pay: 2.4, push: 0.1 },
};

export const POSES: Record<PoseId, { name: string; hint: string }> = {
  handles: { name: "Dono handle", hint: "Both arms straight up in a V" },
  door: { name: "Door blocker", hint: "Arms out wide like a T" },
  pakad: { name: "Hero entry", hint: "One arm up, the other on your hip" },
  patli: { name: "Patli gali", hint: "Arms up, hands joined, stand narrow" },
  namaste: { name: "Seat pe namaste", hint: "Half squat with palms together at your chest" },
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
  brokeSeconds: 15,
  escapeWallet: 10,
  stationSeconds: 12,
  countdownSeconds: 3,
  warmupSeconds: 45,
  cooldownSeconds: 60,
  comboForBoost: 5,
  boostPay: 1.5,
  taskBonus: 10,
  poseHoldS: 2,
  poseLimitS: 12,
  posePay: 20,
  rush: { everyS: 26, limitS: 8, pay: 35, fine: 10 },
  argueBonus: 50,
  shoutPay: 15,
  announcePay: { great: 30, okay: 15, weak: 5 },
  extraRepCap: 5,
  outOfFrameMs: 1200,
};
