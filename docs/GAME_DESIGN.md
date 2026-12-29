# How Akhri Local works

This is for anyone changing the game. It covers the idea, the rules, the look, and the choices behind them. All numbers live in [config.ts](../frontend/core/config.ts); if this page and that file differ, the file is right.

## The idea

It is 00:58 and the last local is leaving Churchgate. It only moves when you do.

What makes it ours: **the train is the workout machine.** Speed, money, rest and arguments are all things a Mumbai commuter already understands, so no one has to learn a fitness app.

## One ride

| Part | Time | What happens |
|---|---|---|
| Camera setup | until you fit | The outline moves onto you. Stand still for 1.2 s so the game can measure you |
| Warm-up | 45 s, can skip | Easy marching, no fare. Skip it in the setup, with the button, or by holding both hands up |
| Churchgate to Dadar | about 1 min | March, reach, first poses |
| Dadar to Bandra | about 1 min | Squats, then **Seat Fight** with Aunty |
| Bandra to Andheri | about 1 min | Side lunges, then **Jhooth Pakda** with the ticket checker |
| Andheri to Borivali | about 1 min | Everything mixed |
| Cool-down | 60 s, can skip | Slow stretches |

Each station is a 16 s stop with a shop and the next chapter of the story. Every leg starts with a 3 s countdown, and every new exercise with a 4 s break that shows it and says it. The fare waits during both.

### The story

Aunty hands you 12 ladoos for Bunty's birthday in Borivali. Dadar's crowd squeezes the box, so you need Aunty's seat (Seat Fight). The ticket checker smells the sweets and starts asking questions (Jhooth Pakda). After Andheri the motor dies, and the train runs on your legs. Every three reps in bad form crush one ladoo, and the ending counts what is left. One always arrives.

### Standing still and skipping

After 5 s without a rep Aunty speaks up ("Khade kyun ho? Chalo, shuru karo!"), then every 8 s. After three times the screen says it is fine to be tired and offers to skip the exercise. A skipped exercise pays nothing and costs nothing, and a ride of only skips does not count for the streak.

### Story Mode

A second way to ride, chosen in the lobby: five chapters, two ways out of each problem, four endings. It uses the same rep counting and safety checks, with no fare and no AI calls. See [STORY_MODE.md](STORY_MODE.md).

### With a friend

Two friends race over a link: three rounds of 45 seconds, and the most clean reps wins the seat. Each device counts its own player, the host's device keeps the clock, and Aunty referees between them. No fare and no AI calls.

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
| Fare, per second | ₹1.2, ₹2.2 or ₹3 by level |
| Express ticket, ₹60 | much faster for 15 s |
| Chai, ₹40 | 20 s of rest with the fare on hold. The chaiwala comes, and the glass empties as the break runs out |
| Water, free, once per leg | 10 s of rest with the fare on hold |
| Ticket checker inspects sloppy reps | ₹20 for five clean ones in 30 s, or a ₹15 fine and two fewer reps per set |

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
- Then `form.ts` judges the whole rep. It earns nothing if it was too small, if the back folded more than 50° (45° in a lunge, 30° in a march) or leaned back more than 25° in a march or reach, the knees fell in, the body leaned sideways, the arms stayed bent, or it was dropped in under 0.6 s. A big card says what to fix, with the degrees.
- A fault must last 40% of the rep, so one shaky moment is forgiven.
- A bar fills while you go down and turns green when the rep is deep enough.
- Half squats earn nothing on Fast local and Virar fast.
- A slow phone may see only three frames a second and miss the moment you stand tall. So for squats on a slow camera, coming most of the way up and going down again also counts as a rep. With a normal camera you must stand up fully.
- If your knees are hidden, nothing counts and the game says so.
- Feet use the ankle, heel and toe. If the camera cuts them off, the game asks for them, then plays from your knees.
- The points it is tracking are drawn on you. Red means it is not sure.
- If two people are in the picture, the game picks the central one with visible legs and stays with them.

### Angles in degrees

`frontend/core/angles.ts` works out joint angles from MediaPipe's 3D points. Straight legs often read about 165°, so the first standing moments set a correction, which fades out by 90°. These angles decide whether a rep counts, and the screen shows the same number. If a joint is hidden, the flat picture decides alone. All limits are drafts and need a trainer's review.

| Exercise | Joint | Slow local | Fast local | Virar fast |
|---|---|---|---|---|
| Squat | Knee | 130° or less | 105° or less | 95° or less |
| Seat hold | Knee | 135° or less | 112° or less | 105° or less |
| Side lunge | Knee | 150° or less | 140° or less | 130° or less |
| March | Hip | 140° or less | 125° or less | 115° or less |
| Reach | Both arms | 135° or more | 145° or more | 150° or more |
| Punch | Elbow | 135° or more | 145° or more | 150° or more |

Checked on 68 frames of a real side-on squat (Wikimedia Commons, "Bodyweight Squats.gif"), where the flat picture shows the true knee angle: about 3° off on average between 70° and 130°, 5° over the whole squat, and up to 18° at the worst frame. The same clip was also played to the game as its camera: three full squats counted as three, and three half squats at about 107° counted as none. The other moves are tested with drawn figures only.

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

- The wrong part turns red on the body, with an arrow for the way to move. This comes after 0.3 s, before Aunty speaks. The three most common mistakes are on the scorecard.
- She also points out smaller things without refusing the rep: heels lifting, hips off centre, feet too close, the other leg bending in a lunge, and arms or legs out of place in a plank.
- She notices arms too low, not wide enough, outside the outline or shaking; hips too high or too low; leaning; knees falling inwards; low marching knees; short lunges; half punches.
- A mistake must last 1.5 seconds, so she leaves you alone while you move into a pose. She does not repeat the same complaint within 14 seconds.
- She only gives advice. Whether a rep counts is decided separately. Gentle Aunty has kind versions.

### Warnings that can prevent an injury

Four mistakes are treated as risky: a back that leans more than 50°, knees falling in, dropping into a squat in under 0.15 s twice, and hips sagging in a plank. They show a "Careful" banner at once and Aunty says the fix with a joke about your crush or partner. Every third warning makes the set two reps shorter. The limits are drafts and need a trainer's review.

### Seat Fight

You hold a squat and argue. Saaras hears you, Prism judges the excuse, Sarvam 105B writes the reply and Bulbul speaks it. The Trust Meter shows Prism's probabilities. There are at most two exchanges. Each verdict is stamped across the screen, so anyone watching sees that words changed the workout: a good reason wins the seat, a bad one adds two squats, and winning forgives them.

Sarvam 105B writes three comebacks and Prism picks the one that is funny, true and polite. One line on its own was often vague.

### Jhooth Pakda

The checker asks up to three questions and returns to something you said. Only a confident contradiction adds lunges. If the answer is unclear he asks again, with no penalty, because speech-to-text can be wrong.

If the player added a photo of a real ticket, its stations count as the first claim.

Characters can add at most five reps per leg.

### The inspection

When six of the last eight reps were bad, or the player keeps stopping, the ticket checker comes for five clean reps. The fare stops while he watches. If the player fails, the sets get shorter, because the move is probably too hard today. He then stays away for at least 75 seconds, and Gentle Aunty keeps him away for good.

### Talking to Aunty

The mic listens during the workout while its light is on. A clip is sent only after about 0.3 s of clear speech, so stomping and breathing are dropped, and at most eight are sent a minute. It is off while any character speaks.

`/api/talk` finds out which language was spoken, checks for pain, then lets 105B answer with the live ride numbers and choose one action: change the list, chai, water, express, easier, harder, pause, stop, or nothing. Talk meant for somebody else is ignored. The code decides what an action does; the model only names it.

At each station, and on the scorecard, she also says one new line about how the ride is really going.

### Voice tasks

| When | Task | Pays |
|---|---|---|
| Before the train starts | Shout "Aaj toh train pakadni hai!" | ₹15 |
| Dadar | Order chai or the express out loud | The thing you ordered, at its price |
| On the first and last leg | One acting job: best excuse, selling samosas, praising Aunty or a hero's entry. Prism grades it | ₹30, ₹15 or ₹5 |
| Bandra | Announce the next station, or another acting job | ₹30, ₹15 or ₹5 |
| Andheri | Repeat Aunty's tongue twister | ₹15 |
| Borivali | Shout "Ghar aa gaya!" | ₹15 |
| Any time | Ask or order anything, by just talking or with the Talk button | Nothing |

The ride and the fare wait during a voice task, but not while the player just talks. A set line is matched loosely, with one more try. When the mic hears nothing twice, the replies are tapped instead.

## Your own workout

Read, curate, check, confirm. `/api/plan` never calls Sarvam, and a test fails if it does.

1. **Read.** [workout.py](../backend/workout.py) finds the exercises and amounts with plain code: digits of any script, English and Hindi number words, and small typing mistakes.
2. **Help.** If something is left over, [gemini.py](../backend/gemini.py) asks Gemini's free tier once. It must copy the player's words into `quote`, and the code reads the numbers from that quote, so the model cannot change them. Without a key, or when the limit is reached, the code's own reading is kept.
3. **Curate.** Each exercise becomes one of six moves, two holds (seat hold and plank) or five poses, within safe limits, and gets a story beat from [story.ts](../frontend/core/story.ts).
4. **Confirm.** The popup in [PlanDialog.tsx](../frontend/game/PlanDialog.tsx) shows it all with everything that was not clear. The player edits and confirms. Nothing is saved before that.

- A video goes to Gemini. Without Gemini only its title is read, and the popup says the list is a guess. A list the player gives counts for more than the video.
- Pain words are checked before anything else, in every language the game speaks.
- A list that was said once is done once. A short list may end before the arguments.
- A move with a time, such as "30 sec march", runs by the clock. The clock starts with the first rep and stops after 4 s without one.
- A change during the ride works the same way, without the popup. If it is not clear, nothing changes.
- The list replaces the normal deck, in order. The train moves with it, and the ride ends when it is done. There are no surprise poses and no inspections. Seat Fight and Jhooth Pakda still play.
- With a time and equipment, the code works as a coach: sets and rests that fit the minutes. The form tips are fixed text, never written by the model.
- Fare stops during rests and holds. Jumps are never required: a march step counts too.
- Sore areas are still swapped. A sore area the player types is matched to knees, back or shoulders on the device. If it isn't known, only marching is left. Serious words lock the start until a doctor has said yes.

## Points and records

Clean rep 10, argument 50, pose 20, voice task 20, inspection passed 30, dare of the day 100. Points only go up. Six titles run from "Platform pe" to "Station master". The streak allows two rest days between rides. An unfinished ride keeps its points but does not count for the streak. Sample rides save nothing.

## Look and sound

| Part | Choice | Why |
|---|---|---|
| Colours | Ink, teal, cream, signal yellow, mauve, coral | Taken from local trains and station boards |
| Headings | Khand | Narrow and loud, like railway signs, and has Devanagari |
| Big Hindi words | Modak | Hand-painted poster feel |
| Reading text | Mukta | Clear in Hindi and English |
| Numbers | One very big plain number in the ride, split-flap digits on the scorecard | Readable from far away |
| The player | One fixed size for the whole ride, with a shadow on the floor and a light dotted outline. Cards stay at the sides | A picture that grows and shrinks is distracting |
| A clean rep | A small "+₹" beside the fare. Nothing flies out of the player | The player stays easy to see |
| Talking | Cards on both sides of the player: left hand picks the left one, right hand the right one | The player stays in sight while they argue |
| 3D | The same realistic coach and people as the landing page | One look everywhere. Slow devices get fewer effects |
| Landing music | A 74-second loop, `frontend/public/sounds/landing.mp3`: "The Complex" by Kevin MacLeod with rain, thunder, a passing train and a horn echoing in the hills. Off until you switch it on | It should feel like a night train in a storm. A calm sitar tune did not |
| Sound | Made in the browser: dhol, rails, passengers, horn, station bell, chai, coins, applause | Nothing to download. The beat speeds up with the train, and everything goes silent while the mic is open |

The landing page is one camera move: outside the train, to Aunty at the door, then inside. The train, horn, moves and Aunty all respond to the visitor. People who ask their device for less motion get a calmer version. The picture has four quality levels and drops one by itself when the device is slow (`frontend/three/LandingScene.tsx`).

## Choices made while building

| Choice | Reason |
|---|---|
| A money game instead of a timer for each station | Rest, speed and effort become decisions, not rules |
| Separate Next.js and Python apps | Requested, and it keeps the key away from the browser |
| Pose tracking runs in a worker | On the main thread the ride dropped to 12 frames a second; now it runs at about 50 to 60 on a laptop with Intel graphics |
| A slow AI reply gets a "thinking" line after 3 s, then plays | The original plan dropped late replies, but the reply is the best part |
| "Argue with Aunty now" skips to the two arguments | A judge should be having fun within 30 seconds, camera or not |
| Mic and speaker buttons with a device menu, like a video call | Headphones keep her voice out of the mic, and laptops often pick the wrong device |
| Aunty answers in the language she hears | People switch language when they are tired, whatever the menu says |
| Sample ride uses the same rules and counters | A judge without a camera sees the real game |
| Story Mode loads its physics, paths and effects only when it starts | The normal ride stays as light as before |
| Story Mode keeps every light in the scene, only dimmed | Adding or hiding a light makes the graphics card rebuild every surface, which froze the picture for seconds |

## Not built yet

- Grunt bonus
- Dodges, ducks and the bus chase
- Commentator voice

## Not tested yet

The camera path was tested by filming the 3D character and playing the film back as a webcam. Calibration and march counting passed live. Film of a real person was also played as a webcam: every squat done while the ride was running was counted, even at about four frames a second. Planks and jumps have not been tried with a real body. The always-on mic was tested with computer-made Bengali and Hindi speech. The 12 smaller languages were tested the same way, with a borrowed voice asking a question in each. The mic and speaker menus were tested with Chrome's pretend devices. It still needs native speakers, real headphones, a real person, a real microphone and a real phone.
