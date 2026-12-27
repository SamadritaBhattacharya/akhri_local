// What Aunty may know about the ride, so she can answer "how am I doing?". Never add health answers here: this leaves the browser.
import { FULL, HOLDS, MOVES, POSES, RIDE, STATIONS } from "../core/config";
import { LEGS, ladoosOf, pointsOf, progressOf, type Game } from "../core/engine";
import { streakNow, todayOf, type Progress } from "../core/save";

export type Facts = Record<string, string | number | boolean>;
export function facts(g: Game, p: Progress): Facts {
  const s = g.stats, k = g.task, money = Math.floor(g.wallet), day = todayOf(p), squat = s.deg.squat, step = g.steps[g.stepNo], over = g.phase === "won" || g.phase === "lost" || g.phase === "cooldown";
  return {
    last_station: STATIONS[Math.min(LEGS, g.leg)].name, next_station: over ? "none" : STATIONS[Math.min(LEGS, g.leg + 1)].name, stations_left_to_go_home: Math.max(0, LEGS - g.leg), ride_done_percent: Math.min(100, Math.round(progressOf(g) * 100)),
    money, chai_price: RIDE.chai.price, short_for_chai: Math.max(0, RIDE.chai.price - money), express_price: RIDE.express.price, short_for_express: Math.max(0, RIDE.express.price - money), water_price: "free", can_buy_now: g.phase === "ride" || g.phase === "station",
    clean_reps: s.cleanReps, reps_not_counted_because_of_form: s.badReps, ladoos_safe_in_the_box: ladoosOf(g), best_combo: g.bestCombo, points: pointsOf(g), outlines_filled: s.poses, arguments_won: s.argumentsWon, ...(s.rideMs > 60000 ? { minutes_ridden: Math.round(s.rideMs / 6000) / 10 } : {}),
    ...(over ? {} : { task_now: k.kind === "reps" ? MOVES[k.move].name : k.kind === "pose" ? POSES[k.pose].name : HOLDS[k.hold].name, ...(k.kind === "reps" && k.needMs ? { seconds_left_in_this_task: Math.ceil((k.needMs - (k.heldMs ?? 0)) / 1000) } : k.kind === "reps" ? { reps_done_in_this_task: k.done, reps_left_in_task: k.target - k.done } : k.kind === "hold" ? { seconds_left_in_hold: Math.ceil((k.needMs - k.heldMs) / 1000) } : {}) }),
    ...(step && !over ? { exercises_left_in_own_list: g.steps.length - g.stepNo, next_exercise: g.steps[g.stepNo + 1]?.asked ?? "none, then home" } : {}),
    workouts_before_this_today: day.rides, reps_today: day.reps + s.cleanReps, minutes_today: Math.round((day.ms + s.rideMs) / 6000) / 10,
    ...(squat ? { average_knee_angle_in_squats: Math.round(squat.sum / squat.n), full_squat_is_below_degrees: FULL.squat[g.level] } : {}),
    day_streak: streakNow(p), rides_finished: p.rides, best_points_before: p.bestPoints,
    ...(g.phase === "warmup" ? { part: "warm-up, these reps are practice" } : {}),
    ...(over ? { got_home: g.phase !== "lost" } : {}),
  };
}
