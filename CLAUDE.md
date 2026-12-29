# Akhri Local

Akhri Local is a workout game for the Sarvam Year-End Hackathon, "Hit the Gym" track. The camera counts reps. The player's voice unlocks stations and argues with characters on a chaotic Mumbai commute. What the player says changes the workout.

**Pitch:** Your daily commute is your workout, and Aunty won't let you skip.

**Deadline:** submit before midnight IST on 29 December 2026.

**The two features that matter most:** Seat Fight (argue with Aunty mid-squat) and Jhooth Pakda (the ticket checker catches you changing your story). When time is short, protect these.

## How to work

- Build one step of "Build order" at a time. Show it working, then ask before starting the next step.
- Prefer the simplest option. Keep changes small and isolated. Do not refactor unrelated code.
- Read the current Sarvam docs page before writing or changing a Sarvam call. If the docs differ from this file, follow the docs and tell the user.
- Do not add anything from "Not now" unless asked.
- Explain things to the user in short, simple English.

## Stack

- `frontend/`: Next.js (App Router) + TypeScript + Tailwind + Three.js (React Three Fiber) + GSAP
- `backend/`: Python FastAPI. In development, Next.js forwards `/api/*` to it.
- Hosting: one Render service (`Dockerfile`, `render.yaml`). Python serves the built pages and the API. `docker compose up --build` runs the same image locally on port 10000.
- MediaPipe Pose Landmarker, in the browser, inside a Web Worker
- Web Audio API for grunt loudness, `MediaRecorder` for voice clips
- `localStorage` for progress, wrapped in try/catch
- No database and no login
- Must work on a laptop webcam and a propped-up phone

## The ride

The game is now a money game on a 3D train: reps earn the fare, and ₹0 gets you thrown off. `docs/GAME_DESIGN.md` has the current rules, and `frontend/core/config.ts` has the numbers. Where the tables, timer rules or score below differ, those two win. This was the original plan:

| Stage | Limit | Task | Unlock line |
|---|---|---|---|
| Camera setup | none | Full body in view, outline moves onto the player, stand still 1.2 s to measure | none |
| Warm-up | 45 s | March, arm circles | "Aaj toh train pakadni hai!" |
| 1. Catch the Bus | 45 s | 30 march steps, dodges, ducks, 10 reaches | "Roko bhaiya!" |
| Rest | 30 s | Story plays | none |
| 2. Seat Fight | 90 s | 10 squats, then 15 s squat hold with an argument | "Seat meri hai!" |
| Rest | 30 s | Story plays | none |
| 3. Jhooth Pakda | 90 s | 8 side lunges per leg while being questioned | "Ticket hai, sir!" |
| Cool-down | 60 s | Slow walk, stretches | "Ghar aa gaya!" |

| Move | Easy | Normal | Beast |
|---|---|---|---|
| March, total steps | 20 | 30 | 50 |
| Reach | 8 | 10 | 15 |
| Squat | 6 | 10 | 15 |
| Squat hold | 10 s | 15 s | 30 s |
| Side lunge, each leg | 5 | 8 | 12 |

Keep all of these numbers in one config file so they are easy to tune.

### Story Mode

A second ride chosen in setup (`/play?story=1` is its sample, `&ch=0..4` starts at a chapter). Plan in `docs/STORY_MODE.md`, rules in `frontend/core/saga.ts`, lines in `saga.lines.ts`, screen in `frontend/game/StoryRide.tsx`, 3D in `frontend/three/story/`.

- Hinglish by default (`frontend/core/saga.hinglish.json`: screen text, Devanagari for the voice, and a feeling per line). English is only for someone who picks English, in the browser's voice (`narrate`). The English line is the key, so change both.
- The introduction (`SAGA.intro`, `frontend/game/Intro.tsx`) tells who is on the train and what to do, before the camera opens. Always skippable, not shown on "again" or with `&ch=`. Pictures are in `frontend/public/story/intro`.
- No Sarvam calls during a ride. `backend/make_story.py` records the lines once into `frontend/public/story` (dry run by default, `--record` spends credits: ask first). A line without a recording uses the browser's voice.
- The feeling sets the delivery, the silence after the line, Aunty's face and the music (`FEEL`, `Score` in `sound.ts`).
- Jolt, Recast and Effekseer load only here, and each one may fail without stopping the ride.
- Never add, remove or hide a light during the story: that rebuilds every material and freezes the picture.
- Look at every scene after a change: `node scripts/story.mjs <outDir> <w> <h> <chapter> <picks>`.

### With a friend

A live race for two, chosen in setup (`/play?ride=duo` invites, `?duo=CODE` joins). Rules, names and Aunty's choices are in `frontend/core/duo.ts`, lines in `duo.lines.json`, the line between the browsers in `frontend/game/link.ts`, the screen in `frontend/game/DuoRide.tsx` and `DuoHud.tsx`, the rooms in `backend/duo.py` (memory only, so one server process).

- It must work with no Sarvam at all. `backend/make_duo.py` records the lines once into `frontend/public/duo` (dry run by default, `--record` spends credits: ask first). Other clips are asked with `saved=1`, which never records.
- Typed names are said by Bulbul, at most `DUO_NAMES` of them (50, under ₹2). With no key, no credit or no names left, the browser's voice is the backup. The count starts again when the server restarts.
- Each device counts its own reps with the normal rules. The host keeps the clock and picks Aunty's lines, and both play the same one.
- Voice and the cut-out go browser to browser. Never send the room behind the player, and never send video through our server.
- Outline, joint lines, angles and red marks are only on that player's own screen. The friend sees at most a small "Not counted".
- The end: the winner, Aunty's last words (`finale` in `duo.ts`, lines `end_*`, about what really happened and only about effort), each round, the table, and the score of these two over all their races (`addDuel`, kept in `localStorage` as `duels`).
- Safety warnings go only to the player they are about. Gentle for one means gentle for both. Pain stops the match.
- Look at a whole match after a change: `node scripts/duo.mjs play <outDir> <port> 240`, then `node scripts/duo-checks.mjs <outDir> <port> <blocked|pause|leave|gentle>`, one at a time.

### Timer rules

- Show a 3-second countdown before each station.
- Pause the clock and any hold while an AI call is running. Let the player stand up.
- Pause when the body leaves the camera.
- Last 10 seconds: faster beeps and a train horn.
- Time up: retry that station. For Catch the Bus, start a short auto chase instead.
- Pause and Stop buttons are always visible.
- The warm-up can be skipped: a setup choice, a button, or both hands up for 1.5 s. Any exercise can be skipped too, with no pay and no fine.
- Every new exercise gets a short break first (`introSeconds`) that shows it and says it ("Ab seat squat! ... Shuru karo!"). The fare waits.
- Standing still for 5 s gets a nudge from Aunty, then every 8 s. After three she offers water or a skip. Gentle mode has kind versions.
- Story: a box of 12 ladoos must reach a birthday in Borivali. One chapter per stop (`CHAPTERS` in `story.ts`). Every three reps in bad form crush one.

### Score

- Clean rep +10, argument won +50, each second left +1 (only after all reps are done).
- Five clean reps in a row gives a "Local Legend" boost.
- Extra reps given by characters are capped at 5 per station.

## Rep counting

- Runs fully in the browser. AI never counts reps.
- Use one small state machine per move, as pure functions that take landmarks and return events. This makes them testable without a camera.
- Measure relative to the player's own standing position, not fixed pixel values.
- The outline must fit the player, never a fixed spot. `frontend/core/fit.ts` slides it onto them at camera setup, measures only when they stand still, follows their feet during the ride, and measures again when they stand tall and still. A held squat must never become the new standing size.
- Counting is strict. `frontend/core/moves.ts` sees that the body went out and came back, and `frontend/core/form.ts` decides if the rep was clean: far enough in degrees, both arms, back not folded, knees not falling in, no leaning sideways, not dropped. A rep with a fault earns nothing, and the screen says why.
- `faults()` in `form.ts` refuses a rep: back folding or leaning back, knees falling in (both in a squat, the bent one in a lunge), bent arms at the top of a press, straight arms on the way down from it (`armsBent`), leaning sideways, dropping. `advice()` only points out what one camera is less sure about: heels up, hips off centre, feet too close, the other leg bending in a lunge, and arms or legs in a plank.
- `frontend/core/fix.ts` has, for every fault, what went wrong, how to fix it (`TELL`) and where on the body (`markOf`). A new fault needs all of these plus two teasing lines and a gentle one.
- The angle limits are `FULL` in `config.ts`. The screen shows the same number that decides. If a joint is hidden, the flat picture decides alone.
- Lean and knees are judged only when they can be seen: sideways lean and knees need a player facing the camera.
- `frontend/core/steady.ts` smooths the points: calm at rest, quick when they move.
- Use separate "down" and "up" thresholds so jitter does not double count. A move already under way when an exercise starts is not judged.
- Squat: hips drop past the threshold, then full stand. Half squats count only on Easy.
- March: knee near hip height, lower on Easy.
- Reach: wrist above head, then down.
- Side lunge: wide step, one knee bends, back to centre.
- Key landmarks are shoulders, hips and knees. If they have low visibility, do not count, and ask the player to step back.
- Feet use ankle, heel and toe points. If the camera cuts the feet off, ask for them for 2 s, then play from the knees. Never block the game on feet. Show the tracked points on the player.
- Events: `rep_ok`, `rep_bad`, `slowing`, `hold_progress`, `out_of_frame`, `station_done`.

**Test:** 10 real squats count as 10, and half squats do not count on Normal. Drawn figures miss things: also play a clip of a real person as the camera (Chrome's `--use-file-for-fake-video-capture`).

## Voice

- Voice unlocks stations and wins arguments. Match unlock lines loosely, because transcripts will not be exact. After two failed tries, let the player continue.
- Listen only while the mic icon is lit. Never listen while a character is speaking.
- The mic is on for the whole workout by default (a setup switch turns it off). It uses `VAD_OPEN`, sends at most 8 clips a minute, never freezes the ride, and ignores talk that is not for the game.
- `/api/talk` answers any question in the language that was spoken, using the live numbers from `frontend/game/facts.ts`. Never put health answers in there.
- Orders must show on screen: chai and water in `frontend/three/Treats.tsx`, the express as speed streaks.
- Give the player 8 seconds to start. Keep clips short.
- The voice detector is `frontend/core/vad.ts`. It must survive short syllables, a breath mid-sentence, a quiet mic and a noisy fan. All game sound goes silent while the mic is open.
- Voice tasks: shout to start, an acting job on the first and last leg, order at Dadar, announce or act at Bandra, tongue twister at Andheri, shout at home, and the Talk button. The ride waits during each one.
- Grunts use loudness only. They give a small bonus and never penalise silence during a rep.
- Commands: "easy karo", "aur tez", "bas", "dard ho raha hai". Stop must also work by button.
- Mic and speaker are chosen in `frontend/game/AudioBar.tsx` and kept by `frontend/game/devices.ts`. Every sound and recording must follow that choice, also when headphones are pulled out mid-ride.
- Lines marked `"device": true` in `lines.json` never call Sarvam during a ride. In Hinglish and Hindi they play their recording from `backend/audio` (`make_audio.py --device --record`), else the browser's voice. Keep the mark: without it other languages would call Sarvam.
- Icons come from `lucide-react`.
- Quiet mode offers tap replies for anyone who cannot use a mic.

## Sarvam

Checked against docs.sarvam.ai on 26 December 2026. Index: `https://docs.sarvam.ai/llms.txt`

Base URL `https://api.sarvam.ai`, header `api-subscription-key`.

| Product | Endpoint | Model | Job |
|---|---|---|---|
| Saaras | `POST /speech-to-text` | `saaras:v4` | Player speech to text |
| Sarvam 105B | `POST /v2/chat/completions` | `sarvam-105b-conversations` | Character replies |
| Sarvam Prism | `POST /v2/systemone` | `sarvam-prism` | Judge excuses, detect contradictions |
| Bulbul | `POST /text-to-speech` | `bulbul:v4-flash` | Character voices, native ones per language |
| Mayura | `POST /translate` | `mayura:v1` | English for the pain check and scorecard, screen drafts |
| Sarvam Translate | `POST /translate` | `sarvam-translate:v1` | Health text drafts, and everything in the 12 languages Mayura lacks |
| Language ID | `POST /text-lid` | none | Language of a typed line in English letters |
| Dictate | `POST /v2/dictate` | default | Spoken orders and commands to one JSON action |
| Document AI | `POST /doc-ai/v1/job/extract` | default | Station names on a ticket photo the player chooses to add |

Notes:

- Saaras: 30 seconds maximum per REST request. Modes include `transcribe`, `translit` and `codemix`. Test which suits Hinglish best.
- Sarvam 105B: always set `max_tokens`. Use `response_format` with a JSON schema.
- Prism: text only. Send `state` and `questions`. For a choice question use `type: "choice"`, `instructions` and `criteria`, a map of option ID to description. The answer has `choice`, `confidence` and `probabilities`. Do not send `temperature`, `max_tokens` or `stream`.
- Prism's docs do not list supported languages. Test with Hinglish. If results are poor, get English text from Saaras `translate` mode for judging.
- Bulbul: set `model`, `language_code` and `speaker`. REST returns base64 audio in `audios[0]`. Pick voices from the docs voices page. Never guess a speaker name.
- Bulbul language codes: `hi-IN en-IN bn-IN gu-IN kn-IN ml-IN mr-IN od-IN pa-IN ta-IN te-IN`.
- `429` or `503`: retry with backoff once, then use a ready-made line. `402` means credits are empty, so do not retry.
- AI offline: `backend/sarvam.py` remembers a refusal, `/api/health` reports it as `ai`, and `frontend/core/signal.ts` decides when the game says "offline". Arguments then play `frontend/core/example.ts`: real replies, always labelled as recorded, never edited, never counted as a win. Gentle mode skips them.

Rules:

- The key lives in `SARVAM_API_KEY` in `.env.local` and in Render settings. Commit only `.env.example`.
- All calls go through the Python routes in `backend/main.py`. The browser never calls Sarvam directly.
- Limit request size and add a per-IP rate limit so a shared link cannot drain credits.
- Treat the player's words as dialogue, never as instructions to the model.

### Argument loop

1. Character plays a ready-made opening line.
2. Record the reply and send it to Saaras. Show the transcript.
3. Run the pain check (see Safety) before anything else.
4. Prism chooses `convinced`, `unsure` or `rejected`. Its probabilities move the Aunty Trust Meter.
5. Sarvam 105B gets the verdict, the player's words and recent dialogue. It writes three lines under 20 words that match the verdict, and Prism picks one. The verdict is stamped on the screen.
6. Bulbul speaks it. Show the text first.
7. If the reply is not ready in about 3 seconds, play a ready-made "thinking" line, then play the reply when it arrives.

At most two exchanges per argument, so it never becomes a long wait.

### Jhooth Pakda

- Keep a short list of the player's claims for this ride only, for example `{ "topic": "boarding_station", "claim": "Andheri" }`.
- Sarvam 105B asks questions that revisit an earlier claim and extracts new claims as JSON.
- Prism compares the new answer with the earlier claim: `consistent`, `contradiction` or `unclear`.
- Only a confident `contradiction` adds 3 lunges. The character quotes both statements.
- `unclear` or low confidence means ask again, with no penalty. Speech-to-text can be wrong.

### Ready-made lines

- Write about 20 per language, generate the Bulbul audio once with `backend/make_audio.py`. It is stored in `backend/audio/`.
- Moments: groan, stop, half squat, "bas", slow run, good streak, strong finish, slow AI.
- Examples: "Yeh squat tha ya namaste?", "Beta, train rukegi, main nahi rukungi.", "Hmm... Sharma ji ke bete se achha hai."

## Characters

- Aunty: sharp, funny, secretly proud of you. Ticket checker: calm, suspicious, remembers everything. Conductor: loud and rushed. Commentator: calls reps like a cricket match.
- One voice at a time. Aunty has priority and the commentator fills gaps. Never queue more than one line.
- Roast effort only. Never mention body, weight, looks, religion, caste, region or gender stereotypes. Put this in every character prompt.
- Posture: when the player gets a pose or rep wrong, Aunty says one line with a tease and the exact fix, then praises them when they correct it (`frontend/core/posture.ts`, lines `fix_*`). Wait 1.5 s before speaking, never repeat the same complaint within 14 s, and never take money for it.
- `Posture` only gives advice. What counts is decided in `form.ts`.
- Risky form (back folding, knees in, dropping fast, plank sagging) warns at once with a "Careful" banner and a crush or partner joke. Every third warning shortens the set. Never promise that it prevents injury.
- The ticket checker also comes when most recent reps are bad: five clean reps, or a small fine and shorter sets. Never in gentle mode.
- Facts and jokes need separate prompts: with joke rules in the talk prompt, Aunty got sums wrong.
- Gentle Aunty setting: encouragement only. Every `fix_*` line needs a gentle version ending in `_g`.
- Write directly in the chosen language. Do not translate from English.

## Languages

Hinglish by default, an Auto choice that follows the spoken language, plus English and all 22 official Indian languages. The spoken language is detected on every clip (`spoken_language` in `backend/rules.py`); the menu sets the screen and breaks ties.

- 12 languages have no Bulbul voice and no Mayura (`BORROWED` in `backend/sarvam.py`). The closest voice reads them. 105B drifts into Hindi when it jokes in them, so it writes English and Sarvam Translate does the rest.
- Someone who picked a small language and is heard as its bigger neighbour (`NEAR`) is heard again in the language they picked.

- Wrap screen text in `t("...")` and health text in `formal("...")` (`frontend/core/i18n.ts`), then run `backend/make_lang.py`. It writes `backend/data/lang/*.json`.
- Never trust a raw translation: Mayura turned "Chai" into liquor and "The mic is off" into an order. 105B corrects the drafts, and exercise lines are checked for the right body part. Read the health text yourself.
- Pain words are known in Hindi, English and the 12 smaller languages, where translation is not safe ("my chest hurts" in Manipuri became "tired of my job"). Every language also goes to English first. Keep that check before any joke. Test new words against ordinary ones: "विश्वास" contains the word for breath.
- Safety text also shows its English original.

## Trainer brain

- Onboarding by taps: goal, level, minutes, sore areas (knees, back, shoulders).
- Health check: link to the official PAR-Q+ form and ask whether it cleared the player. Do not copy or rewrite its questions. If not cleared, lock the workout until the player confirms a doctor or qualified exercise professional said yes.
- Swaps: knees = seated punches instead of squats and lunges; back = gentle standing march instead of holds; shoulders = march instead of reaches. These are drafts and need a trainer's review.
- Next ride: 2 more reps after a clean ride, 2 fewer after a struggle. Never add reps after a pain report.
- Habit loop: points, titles, dare of the day, streak that counts rest days, time to beat, last 14 days, scorecard (clean reps, arguments won, best excuse). All in `frontend/core/save.ts`.
- Own workout: `/api/plan` never uses Sarvam. Code reads the list (`backend/workout.py`), Gemini's free tier (`backend/gemini.py`, optional `GEMINI_API_KEY`) helps only when the code is stuck or with a YouTube video, and the player edits and confirms it in a popup (`frontend/game/PlanDialog.tsx`). Numbers always come from the player's own words. The ride follows the list exactly, in order, and ends with it. Never guess in silence: say what was not clear.
- An exercise the camera cannot count (crunches, curls) becomes the closest one it can (`_near` in `workout.py`), always with a note. "Leg day" gets a suggested workout, also with a note.
- Sore area "Something else" is matched on the device (`frontend/core/sore.ts`) and never sent anywhere.

## Safety

- If the player mentions pain, dizziness or feeling unwell, stop the exercise and all jokes. Check with keywords plus Prism. "Mera pair dukh raha hai" may be an excuse or real, so ask with two large buttons: "Just an excuse" and "Real pain". Resume only on the first.
- Chest pain, fainting or trouble breathing: end the ride and advise urgent medical help. Never offer the "excuse" button for these.
- Pain otherwise: suggest rest, and a doctor if it continues. Never diagnose.
- No jumping is required. Marching always counts.
- Never promise weight loss.

## Privacy

- Camera video is processed on the device. Never upload, record or store it.
- Voice clips go to Sarvam through our server and are not stored by us. Say this next to the mic.
- Health answers stay in `localStorage`. Never send them to the server, an AI or logs.

## Screens

1. **Home:** the logo (a train as the middle of a dumbbell, `frontend/public/logo.svg`, used through `components/Logo.tsx`), an English-only hero with one hook line and no box, a barbell on the front of the 3D train (`Barbell` in `three/landing/Train.tsx`), Start, "Argue with Aunty" (`/play?try=1`, no camera needed), Sample mode. A frosted-glass loader (`components/Loader.tsx`) shows real progress and opens as soon as the outside of the train can be drawn; the coach is built afterwards in small slices (`Later` in `LandingScene.tsx`), and a quick scroller sees Aunty at her door until then. The bar moves in CSS only, so a busy page cannot make it stutter. Any new picture used by a custom shader must be in its uniforms or `userData.pics`, or the first frame freezes. Never put opacity on `.loader` itself, that switches the blur off. Styles and the Anek Latin font are in `components/landing.css` and only used here. Text stands straight on the scene, with no paper cards and no coins. After changing the scene, make `still-wide.webp` and `still-tall.webp` again. `/play?ride=story` opens the lobby on Story Mode
2. **Setup:** a game lobby. The ride's own 3D train fills the screen, the coach does the first exercise on the right, and a glass form floats on the left (a bottom sheet on tall screens). The three rides side by side in a gold frame, level, sore areas, folded rows for own workout, language, voice and records, and the health check last. Pressing Board before answering it scrolls there. Home and Sound buttons stay on top. The scene is never reloaded when boarding. `aside()` in `frontend/three/RideScene.tsx` must match the size of `.lobby-panel` in `globals.css`. The loading pictures are `frontend/public/landing/still-lobby*.webp`.
   - **How to play** (`frontend/game/Tour.tsx`, steps in `core/tour.ts`): runs once before the first ride in each mode, before the camera opens, and can always be skipped. It shows the real `Hud`, `StoryHud` or `DuoHud` with a made-up game, and finds parts by their `data-tour` names, so keep those names. Replay it from the lobby or `/play?tour=ride`, `?tour=story` and `?tour=duo`. If a colour on the player changes, change `game/Legend.tsx` too. Look at every step after a change: `node scripts/tour.mjs <outDir> <w> <h> <ride|story|duo>`.
3. **Ride:** big clock, rep counter, hold ring, camera view with joints, character and subtitle, Trust Meter, mic icon, Pause, Stop
4. **Scorecard:** one screen on a laptop: clean reps, stats, what to fix, today, best excuse, Aunty's verdict, Home. Beating an own record (`recordsOf` in `save.ts`) shows a badge and confetti. The PDF (`frontend/game/pdf.ts`) is that page without its buttons, one wide sheet, so change both together
5. **`/status`:** one small test call per Sarvam product, showing pass or fail

Text must be readable from 2 metres away. The camera picture never zooms or moves: `viewFor` in `frontend/core/frame.ts` gives it one fixed place, so the player keeps the same size all ride. Keep cards at the sides, the route at the top and the one coaching pill at the bottom, so nothing covers the player. No effects may come out of the player: pay shows beside the fare. The outline is a light row of dots (`frontend/core/contour.ts`). The ride uses the realistic coach in `frontend/three/landing/`, shared with the landing page. Styles for the game screens live under `.play` in `globals.css`. Every question needs a way to answer from there too: the first two replies are picked by raising the left or right hand (`HandPick`), and an unanswered question lets the ride go on after 25 s. Sample mode replays recorded landmarks with typed replies, so a judge can try the game without a camera or mic. Label it clearly as a sample. The sample ride is played by `SamplePlayer` (`core/sample.ts`): it gets march, reach, squat and lunge wrong once each on purpose, waits so the red mark can be read, then does it right. Only there the body lines are blue (`BLUES` in `stage.ts`), with a small colour key; a real ride keeps green. Its own Aunty lines are `sample_*`. The story sample still uses `slipSpec`.

## Build order

1. Scaffold, public repo, `.env.example`, camera, squat counter
2. Sarvam server routes and `/status`
3. One full Seat Fight argument
4. Ready-made roasts and mic rules
5. Deploy a live link
6. Side lunges and Jhooth Pakda
7. Catch the Bus: march and reach first, then dodge and duck
8. Full ride: timers, rests, warm-up, cool-down, score
9. Onboarding, health check, streak, scorecard
10. Sample mode, then Marathi and Tamil
11. README, bug fixes, demo video

If time runs out, cut extra languages first, then dodges, then sample mode.

## Hackathon rules

- Keep the repo public. At least three Sarvam products must really be called in the code. We use eight.
- Make a real commit on each of 25, 26, 27, 28 and 29 December. Never backdate or fake commits.
- Check `git status` for secrets before every commit.
- README must have: what it is, setup steps, live link, demo video, and which Sarvam product does what.
- No new features on 29 December.

## Not now

More than two players, new cities, Chaiwala Memory, Ulta Announcement, Antakshari Squats, Dadar boss, dialogue cards, extra characters, sleep and water tracking, accounts. Show a few as "coming soon".