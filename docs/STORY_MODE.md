# Story Mode: "00:58"

The player carries 12 ladoos to Bunty's birthday in Borivali. Every choice costs an exercise, and the story moves only when the player does. The lines are in [saga.lines.ts](../frontend/core/saga.lines.ts), their Hinglish in [saga.hinglish.json](../frontend/core/saga.hinglish.json), the rules in [saga.ts](../frontend/core/saga.ts). If this page and those files differ, the files are right.

## Three ideas that hold it together

- **The phone message is cut off.** At the start we hear "Don't stop moving. Everyone who stopped is still on this train." The missing half comes at the end: "...so rest when you need to. Just don't give up on each other." Resting never traps anyone.
- **Ladoos wake people.** One bite and a stuck passenger remembers where they were going, so the count matters.
- **Bunty was 8 in 1998.** He is 36 now, and still waits on the platform.

The train has been stuck at 00:58 since 1998. It runs on legs. Every rider before gave up, and the passengers are the ones who stopped. Nobody is dead, only stuck.

## Chapters

Amounts are for Fast local. Lunges count both legs together.

| Chapter | Problem | Left hand | Right hand |
|---|---|---|---|
| 1. Churchgate, "Don't Stop" | A cat is caught under a fallen luggage cart, and the train is leaving | **Save the cat**: 10 squats lift the cart. Flag `cat` | **Run for it**: 24 march steps. The cat frees itself and gets in, angry. Flag `ran` |
| 2. Dadar, "This Seat Is Taken" | The crowd squeezes the box. Aunty guards an empty seat | **Push through**: 16 punches open a gap. The box gets a corner of the seat. Flag `boxSafe` | **Sit on air**: 15 s hold beside the seat. The crowd squashes 1 ladoo. Flag `respect` |
| 3. Bandra, "One Honest Rider" | The ticket checker hears the box ring | **Tell the truth**: namaste, 12 s. He takes 1 ladoo as evidence. Flag `truth` | **Hide the phone**: 8 reaches slide it along the rack. Flag `hid` |
| 4. Andheri, "Legs Only" | The motor dies in a tunnel | **Wake everyone**: hold both handles, 15 s. Light spreads through the coach. Flag `woke` | **Run it alone**: 30 march steps. Flag `alone` |
| 5. Borivali, "00:59" | The doors close with everyone inside | **Hold the door**: 20 s. They walk out under your arms. Flag `door` | **Cross alone**: 8 lunges over the gap |

## What a choice changes later

| Flag | Effect |
|---|---|
| `cat` | Chapter 4, waking everyone takes 10 s: its eyes light the way |
| `ran` | Chapter 3, the angry cat knocks out 1 ladoo. Chapter 4, running takes 20 steps |
| `boxSafe` | The box stays still when the train brakes |
| `respect` | Chapter 5, holding the door takes 12 s: Aunty helps |
| `truth` | Chapter 5, the checker gives his ladoo back |
| `hid` | Chapter 5, the door takes 5 s longer until you confess |
| `woke` | 3 ladoos are enough to bring everyone home, instead of 8 |

## Endings, checked in this order

0. **Pain or Stop:** no ending. "The train will wait. So will Bunty."
1. **The new passenger:** 3 or more exercises skipped. Warm, never a scolding.
2. **The Call Back (secret):** `cat`, `truth`, `woke` and `door`, nothing skipped, 9 or more ladoos. You give Aunty the whole message in 1998. The clock reads 01:00.
3. **Everyone home:** `door`, and 3 ladoos with `woke` or 8 without. The clock moves to 00:59.
4. **Alone on the platform:** everything else.

In endings 1, 3 and 4 the phone is in your hand and you leave the message for the next rider.

## Fairness

- Bad form crushes ladoos: three bad reps, one ladoo. For a hold, every four seconds out of position counts as a bad rep. One ladoo always arrives.
- Brakes make the ladoos jump for show. They never cost one.
- A skipped exercise sets no flag, and the story goes on. Rests and pauses never count against the player.
- Sore areas swap the exercise as in the normal ride, and the swap counts as done.
- No fare, no money and no Sarvam calls in Story Mode.

## Tension, chapter by chapter

Funny rush, then a chill from the clock. Comedy with one line that isn't funny. A quiet interrogation that ends in the dark. Fear, the full truth, then dawn. The closing door, then warmth, or one more ring.
