# How Akhri Local works

This is for anyone changing the game. It covers the idea, the rules, the look, and the choices behind them. All numbers live in [config.ts](../frontend/core/config.ts); if this page and that file differ, the file is right.

## The idea

It is 00:58 and the last local is leaving Churchgate. It only moves when you do.

What makes it ours: **the train is the workout machine.** Speed, money, rest and arguments are all things a Mumbai commuter already understands, so no one has to learn a fitness app.

## One ride

| Part | Time | What happens |
|---|---|---|
| Camera setup | until you fit | The outline moves onto you. Stand still for 1.2 s so the game can measure you |
| Warm-up | 45 s, can skip | Easy marching, no fare |
| Churchgate to Dadar | about 1 min | March, reach, first poses |
| Dadar to Bandra | about 1 min | Squats, then **Seat Fight** with Aunty |
| Bandra to Andheri | about 1 min | Side lunges, then **Jhooth Pakda** with the ticket checker |
| Andheri to Borivali | about 1 min | Everything mixed |
| Cool-down | 60 s, can skip | Slow stretches |

Each station is a 12 s stop with a shop. Every leg starts with a 3 s countdown.

## Money

| Thing | Effect |
|---|---|
| Start | ₹40 |
| Clean rep | march ₹1.2, punch ₹2.4, reach ₹4, lunge ₹5, squat ₹6 |
| Five clean reps in a row | each rep pays 1.5 times |
| Finish a set | ₹10 |
| Hold a pose for 2 s | ₹20 |
| "Dhakka!" surprise pose, 8 s to react | ₹35, or lose ₹10 |
| Win the Seat Fight | ₹50 |
| Fare, per second | ₹1.2, ₹2.4 or ₹3 by level |
| Express ticket, ₹60 | much faster for 15 s |
| Chai, ₹40 | 20 s of rest with the fare on hold |

In simulated rides on Fast local, a player who moves about half the time only just gets home, and one who moves a third of the time does not.

At ₹0 you get 15 seconds to earn ₹10. Miss it and the conductor throws you off.

**Pause is always free.** Chai is a treat inside the game, never the only way to rest. The clock and fare also stop when you leave the picture or while an AI character is thinking.

## Moves

| Move | Slow local | Fast local | Virar fast |
|---|---|---|---|
| March, total steps | 20 | 30 | 50 |
| Reach | 8 | 10 | 15 |
| Squat | 6 | 10 | 15 |
| Side lunge, both legs | 10 | 16 | 24 |
| Punch, replaces squats and lunges for sore knees | 12 | 20 | 30 |
| Squat hold in the Seat Fight | 10 s | 15 s | 30 s |

Sore areas swap moves for gentler ones. The swaps are drafts and need a trainer's review.

### How a rep is counted

AI never counts reps. MediaPipe finds the joints in the browser, and a small state machine per move decides.

- Everything is measured against your own standing position. The outline follows you and measures again when you move closer or further back and stand still.
- "Down" and "up" have separate limits, so a shaky camera does not count twice.
- Half squats earn nothing on Fast local and Virar fast.
- If your knees are hidden, nothing counts and the game says so.
- Feet use the ankle, heel and toe. If the camera cuts them off, the game asks for them, then plays from your knees.
- The points it is tracking are drawn on you. Red means it is not sure.
- If two people are in the picture, the game picks the central one with visible legs and stays with them.

### One pose, four uses

A pose is described once, as a few angles, in `SPECS` in [body.ts](../frontend/core/body.ts). That one description draws the outline, checks the player, moves the 3D characters and plays the sample ride. Add a pose there and all four follow.

## Characters

| Character | Personality | Where |
|---|---|---|
| Aunty | Sharp, funny, secretly proud of you | All ride, and the Seat Fight |
| Ticket checker | Calm, suspicious, remembers everything | Jhooth Pakda |
| Conductor | Loud and rushed | Doors, shop, warnings |

They roast effort only. Body, weight, looks, religion, caste, region and gender are never joke material. "Gentle Aunty" only encourages.

### Aunty corrects your posture

She spots eleven mistakes, teases you once and says how to fix it. For example: "Haath upar, beta! Khana nahi khaya kya aaj?" If you correct it, she admits it.

- She notices arms too low, not wide enough, outside the outline or shaking; hips too high or too low; leaning; knees falling inwards; low marching knees; short lunges; half punches.
- A mistake must last 1.5 seconds, so she leaves you alone while you move into a pose. She does not repeat the same complaint within 14 seconds.
- It is advice only and never costs money. Gentle Aunty has kind versions.

### Seat Fight

You hold a squat and argue. Saaras hears you, Prism judges the excuse, Sarvam 105B writes the reply and Bulbul speaks it. The Trust Meter shows Prism's probabilities. There are at most two exchanges, and losing adds squats.

### Jhooth Pakda

The checker asks up to three questions and returns to something you said. Only a confident contradiction adds lunges. If the answer is unclear he asks again, with no penalty, because speech-to-text can be wrong.

If the player added a photo of a real ticket, its stations count as the first claim.

Characters can add at most five reps per leg.

### Voice tasks

| When | Task | Pays |
|---|---|---|
| Before the train starts | Shout "Aaj toh train pakadni hai!" | ₹15 |
| Dadar | Order chai or the express out loud | The thing you ordered, at its price |
| Bandra | Announce the next station. Prism grades it | ₹30, ₹15 or ₹5 |
| Andheri | Repeat Aunty's tongue twister | ₹15 |
| Borivali | Shout "Ghar aa gaya!" | ₹15 |
| Any time | Talk button: chai, express, easier, harder, pause, stop | Nothing |

The ride and the fare wait during a voice task. A set line is matched loosely, with one more try. When the mic hears nothing twice, the replies are tapped instead.

## Look and sound

| Part | Choice | Why |
|---|---|---|
| Colours | Ink, teal, cream, signal yellow, mauve, coral | Taken from local trains and station boards |
| Headings | Khand | Narrow and loud, like railway signs, and has Devanagari |
| Big Hindi words | Modak | Hand-painted poster feel |
| Reading text | Mukta | Clear in Hindi and English |
| Numbers | Split-flap digits | Old station boards, readable from far away |
| 3D | Smooth clay shapes, all made in code | Friendly, and nothing to download |
| Sound | Made in the browser: dhol, rails, passengers, horn, station bell, chai, coins, applause | Nothing to download. The beat speeds up with the train, and everything goes silent while the mic is open |

The landing page is one camera move: outside the train, to Aunty at the door, then inside. The train, horn, moves and Aunty all respond to the visitor. People who ask their device for less motion get a calmer version.

## Choices made while building

| Choice | Reason |
|---|---|
| A money game instead of a timer for each station | Rest, speed and effort become decisions, not rules |
| Separate Next.js and Python apps | Requested, and it keeps the key away from the browser |
| Pose tracking runs in a worker | On the main thread the ride dropped to 12 frames a second; now it runs at about 50 to 60 on a laptop with Intel graphics |
| A slow AI reply gets a "thinking" line after 3 s, then plays | The original plan dropped late replies, but the reply is the best part |
| Sample ride uses the same rules and counters | A judge without a camera sees the real game |

## Not built yet

- Grunt bonus
- Dodges, ducks and the bus chase
- Commentator voice

## Not tested yet

The camera path was tested by filming the 3D character and playing the film back as a webcam. Calibration and march counting passed live, and squats were counted from the same kind of film. It still needs a real person, a real microphone and a real phone.
