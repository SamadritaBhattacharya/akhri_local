// What Aunty may know about the ride, so she can answer "how am I doing?". Never add health answers here: this leaves the browser.
import { MOVES, POSES, RIDE, STATIONS } from "../core/config";
import { LEGS, pointsOf, progressOf, type Game } from "../core/engine";
import { streakNow, type Progress } from "../core/save";

export type Facts = Record<string, string | number | boolean>;
export function facts(g: Game, p: Progress): Facts {
  const s = g.stats, k = g.task, money = Math.floor(g.wallet), over = g.phase === "won" || g.phase === "lost" || g.phase === "cooldown";
  return {
    last_station: STATIONS[Math.min(LEGS, g.leg)].name, next_station: over ? "none" : STATIONS[Math.min(LEGS, g.leg + 1)].name, stations_left_to_go_home: Math.max(0, LEGS - g.leg), ride_done_percent: Math.min(100, Math.round(progressOf(g) * 100)),
    money, chai_price: RIDE.chai.price, short_for_chai: Math.max(0, RIDE.chai.price - money), express_price: RIDE.express.price, short_for_express: Math.max(0, RIDE.express.price - money), water_price: "free", can_buy_now: g.phase === "ride" || g.phase === "station",
    clean_reps: s.cleanReps, half_reps: s.badReps, best_combo: g.bestCombo, points: pointsOf(g), outlines_filled: s.poses, arguments_won: s.argumentsWon, ...(s.rideMs > 60000 ? { minutes_ridden: Math.round(s.rideMs / 6000) / 10 } : {}),
    ...(over ? {} : { task_now: k.kind === "reps" ? MOVES[k.move].name : k.kind === "pose" ? POSES[k.pose].name : "Hold the squat", ...(k.kind === "reps" ? { reps_done_in_this_task: k.done, reps_left_in_task: k.target - k.done } : {}) }),
    day_streak: streakNow(p), rides_finished: p.rides, best_points_before: p.bestPoints,
    ...(g.phase === "warmup" ? { part: "warm-up, these reps are practice" } : {}),
    ...(over ? { got_home: g.phase !== "lost" } : {}),
  };
}
