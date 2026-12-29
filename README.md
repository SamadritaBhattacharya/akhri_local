# Akhri Local

**A workout game that catches you lying.** Your camera counts the reps. Aunty judges the excuses.

[**Play it now**](https://akhri-local.onrender.com) · [Demo video, 2 min](https://github.com/SamadritaBhattacharya/akhri_local/raw/main/docs/akhri-local-demo.mp4) · [Story Mode trailer, 1.5 min](https://github.com/SamadritaBhattacharya/akhri_local/raw/main/docs/akhri-local-story-mode.mp4)

![Your commute is the workout: it counts your reps, judges your form, tells stories, races a friend, and takes your own workout in your own language](docs/overview.png)

Made for the Sarvam Year-End Hackathon, "Hit the Gym" track. The videos are about 50 MB each and may download before they play.

![Pick your ride: Daily Commute, where your reps pay the fare; Story Mode, with five chapters and four endings; and Duo, a live race with a friend](docs/modes-poster.jpg)

People quit their New Year workout because it's boring and nobody holds them to it. Aunty does.

You stand in front of your camera and appear inside the last Mumbai local. Every clean rep earns rupees, the fare drains every second, and if you run out of money you get thrown off. On the way you argue with Aunty for a seat while holding a squat, and a ticket checker catches you if your story changes.

**What you say changes your workout:**

| You say | What happens |
|---|---|
| A good excuse, while holding a squat | Aunty gives you the seat, and ₹50 |
| A bad excuse | Two more squats |
| One story now, another story later | The ticket checker quotes both back to you. Three more lunges |
| "আন্টি, আমার কতটা progress হয়েছে?" in the middle of a rep | Aunty answers in Bengali with your real numbers |
| "Ek chai do" | The chaiwala turns up with a steaming glass, and you get a paid break |
| "Pair dukh raha hai" | The exercise and the jokes stop, and the game asks if the pain is real |

## Try it in 90 seconds, no camera needed

| Link | What you get |
|---|---|
| **[Argue with Aunty](https://akhri-local.onrender.com/play?try=1)** | Straight into the Seat Fight, then the ticket checker. Use your voice, tap a reply or type your own. Tip: change your answer when he asks again |
| **[Watch a sample ride](https://akhri-local.onrender.com/play?sample=1)** | A made-up player does the whole ride and gets a few reps wrong on purpose, so you see how a mistake is caught. The AI characters still reply for real |
| **[Watch a sample story](https://akhri-local.onrender.com/play?story=1)** | Story Mode plays by itself, about six minutes from Churchgate to the birthday |

The game runs on a free server. If it is asleep, the first load can take about a minute.

![The sample ride: a squat that was not deep enough. The thighs are marked red with an arrow pointing down, and a card says "Not counted. Go lower. You reached 113°. It needs 105° or less"](docs/screen-ride.jpg)

*From the sample ride. Blue is the body, yellow dots are the shape to copy, red is the mistake. In your own ride the body lines are green.*

## What Sarvam does here

The AI is the opponent, not an extra: it decides if you get the seat. One argument uses four products in a row:

```mermaid
flowchart LR
  You(["You speak"]) --> Saaras["Saaras<br/>voice to text"]
  Saaras --> Pain{Pain check}
  Pain --> Judge["Prism<br/>convinced, unsure or rejected"]
  Judge --> Write["Sarvam 105B<br/>writes three comebacks"]
  Write --> Pick["Prism<br/>picks the best one"]
  Pick --> Bulbul["Bulbul<br/>speaks as Aunty"]
  Judge --> Game["Seat and ₹50,<br/>or two more squats"]
```

| Product | Model | Job in the game | Code |
|---|---|---|---|
| Saaras | `saaras:v4` | Turns what the player says into text and tells us which language it was | `backend/sarvam.py` |
| Sarvam Prism | `sarvam-prism` | Judges the excuse, spots a changed story, grades the acting, picks the best of three comebacks, helps check for pain | `backend/main.py`, `backend/prompts.py` |
| Sarvam 105B | `sarvam-105b-conversations` | Answers any question, writes the comebacks and roasts from live ride numbers, notes the player's claims | `backend/main.py`, `backend/prompts.py` |
| Bulbul | `bulbul:v4-flash` | Speaks as Aunty, the conductor, the ticket checker and the station announcer, with local voices | `backend/sarvam.py` |
| Mayura | `mayura:v1` | Turns what the player says into English for the pain check, puts the best excuse in English, drafts the screens in 10 languages | `backend/main.py`, `backend/make_lang.py` |
| Sarvam Translate | `sarvam-translate:v1` | Drafts the health and safety text. For the 12 languages Mayura does not know, it also puts the screens, the ready-made lines and every reply into the language | `backend/main.py`, `backend/make_lang.py` |
| Language identification | `/text-lid` | Spots the language of a typed line in English letters, such as "ami koto point peyechi" | `backend/main.py` |
| Dictate | `/v2/dictate` | Turns "ek chai do" or "easy karo" into one game action | `backend/main.py`, `backend/prompts.py` |
| Document AI | `/doc-ai/v1/job/extract` | Reads the stations on a real train ticket, so the checker can compare | `backend/main.py` |

**If Sarvam cannot be reached** or the credits run out, the game says so on the screen and reps still count. Each argument then plays a **recorded example**, clearly labelled: Sarvam's real replies from our typed test on 26 December 2026, read by the browser's own voice. Watching it wins nothing.

**To protect the credits**, every AI route has a limit per visitor, clips are kept short, and most ready-made lines are recorded once and played from a file.

## Three ways to ride

A short **How to play** guide runs before your first ride in each mode. You can skip it, or open it again from the lobby.

### Daily commute

1. Pick a speed, tell it what is sore (or type it under **Something else**), and answer the health check.
2. Stand about two metres back until your whole body fits.
3. Warm up, or skip it: with the button, or by holding both hands up. Any exercise can be skipped too.
4. Before each exercise the game shows it and says it. Then fill the outline. Clean reps push the train and pay the fare.
5. Pay the conductor ₹60 to go faster, or buy a ₹40 chai to rest. Water is free. At a station you can also buy by raising one hand.
6. Reach Borivali with Aunty's 12 ladoos. Reps in bad form crush them.

Stand still for too long and Aunty will ask: "Khade kyun ho?" At the end, **Share PDF** sends your scorecard, or saves it if your device can't share files.

### Story Mode

![Story Mode: the player squats on Churchgate platform to save a cat, next to a box of birthday ladoos, while Aunty talks](docs/screen-story.jpg)

The last train has been stuck at 00:58 for years, and you carry 12 ladoos to a birthday at the end of the line.

- Five chapters. In each one something goes wrong, and you pick one of two ways out by raising a hand or tapping. Each way is an exercise.
- Your reps move the story: squats lift a cart off a cat, punches open a gap in the crowd, and a long hold keeps the doors open.
- Choices come back later. There are four endings, one of them secret.
- No fare and no AI calls during the ride. The story is in Hinglish with English subtitles, and every line has its own feeling, pause and music. Voices are saved recordings, or your browser's own voice where a recording is missing. Pick English in the lobby for the English version.

<!-- The full plan, with spoilers, is in [docs/STORY_MODE.md](docs/STORY_MODE.md). -->

### With a friend (Duo)

![Duo on the real match screen, with 3D sample players: two friends squat in the same train coach with live scores, and Aunty stands between them as referee](docs/screen-duo.jpg)

*The match screen, shown with 3D sample players. In a real match, you and your friend stand here, live from your own cameras.*

**Real-time audio and video, like a video call inside the train:**

- **Live video:** your friend's camera picture is cut out from their room and placed in your coach, moving as they move.
- **Live audio:** talk, laugh and tease each other while you exercise. Mute, pick a mic or speaker, or turn the picture off at any time.
- **Live score:** reps, points, the clock and Aunty's lines stay in step on both screens.
- **Direct and private:** sound and picture go straight from browser to browser (WebRTC), never through our server. Your room is never sent.

Choose **With a friend**, then send the link on WhatsApp. No login. Two people race on the same train, each with their own camera.

1. Tell Aunty what to call you: your own name, or a funny one like "Bahana Master".
2. See and hear each other, then both press ready.
3. Three rounds of 45 seconds: squats, march, handle grabs. Only clean reps count, each on that player's own level.
4. Aunty stands between you, teases both by name, and the winner gets the seat. She ends with a roast about what really happened in your match. Then ask for a rematch.
5. Your score against each friend is kept on your own device.

You see your own posture lines and corrections. Your friend does not. Safety warnings are shown only to the player they are about, and pain stops the match for both. If the network blocks the direct video line, your friend is drawn as a moving figure and the race goes on.

This mode works without any AI. The only live call is Bulbul saying a name you typed. With no key or credit, your browser's voice says it.

## Only clean reps count

AI never counts reps. MediaPipe finds your joints in the browser, and plain, tested code decides.

- **Strict:** a rep earns nothing if it is too small, or if your back folds, your knees fall in, you lean sideways, your arms stay bent or you just drop.
- **Clear:** the wrong part of your body turns red, an arrow shows which way to move it, and a card gives the reason in degrees.
- **Careful:** risky form brings a warning at once, and Aunty tells you the fix: "Chest upar, peeth seedhi! Aisi form ko toh partner bhi 'seen' pe chhod dega." After three warnings she makes the set shorter. This can lower the risk. It can't promise you won't get hurt.

**What we checked:** we played a clip of a real person squatting to the game as its camera. Three full squats counted as three, and three half squats as none. On film of a real person squatting side-on, the knee angle was within about 3° on average between 70° and 130°. The other moves have been tested only with drawn figures so far. One camera has to guess depth, so treat the numbers as a good guide, not a medical measurement.

## Your own workout

Type or say a list, such as "4 platform march, 20 sec seat squat, 10 sec plank, 3 free jumps and 4 squats". The ride then asks for exactly those, in that order, and ends when the list is done. Aunty still argues with you on the way.

<details>
<summary>How it reads your list</summary>

- **Your numbers stay yours.** "20 sec plank" is a 20-second plank, "3 sets of 10 squats" is three sets, and "30 sec march" runs on a clock that stops when you do. The code reads each number from your own words, so the AI can't change it.
- **You confirm it first.** A popup shows the exercises station by station, each with its own bit of train story. Change any number, exercise, order, set or round, then press **Yes, use this**.
- **If something is not clear, the popup says so:** what it did not understand, and every number it had to choose.
- **Change it while riding.** Say "plank hata do" or "make it 10 squats" and the rest of the ride changes.
- **Let Aunty coach you.** Say your time and equipment, such as "15 minutes, one resistance band", and you get sets with rests, and she leads you through them.
- The camera can count six moves, two holds and five poses, so burpees become marching. The game shows you every swap before you start. If something is sore, it picks the gentler move.
- If the camera cannot count an exercise, such as crunches, the game picks the closest one it can and tells you.
- You can also paste a YouTube workout link. With a free Gemini key, Gemini watches the video and lists its exercises. Without one, only the title is read and the popup says that the list is a guess.
- Building a workout uses no Sarvam credits. Plain code reads your list. Google Gemini's free tier is optional and is asked only when the code is stuck, or for a video.

</details>

## Talk to it

- **Shout the line** to start the train, and again when you get home.
- **Order** at Dadar: "Ek chai do!" or "Express chahiye!"
- **Act:** announce the station, sell samosas, praise Aunty, give your best gym excuse or make a hero's entry. The mix changes every ride, and more drama pays more.
- **Say the tongue twister** at Andheri.
- **Just talk, any time**, in any of the 22 official Indian languages or English. Aunty works out which one it is and answers in it. Talk to somebody else in the room and she stays out of it.
- **Or press Talk** (`V`). You can switch the always-on mic off before the ride. No mic? Tap a reply instead.

Reps never stop for a chat. The ride waits only for the arguments, the voice tasks and the Talk button.

Two buttons at the top work like a video call: mute, choose your mic and speaker, set the volume and test both, even in the middle of a ride. On most phones the browser follows the phone's own speaker setting, so only volume and mute are offered. Headphones work best, because Aunty then never hears herself.

<details>
<summary>Languages: what is ready and what is not</summary>

The screens come in 24 choices: Hinglish, English and all 22 official Indian languages. Choose **Auto** and the screens switch to the language you speak, after two answers in a row in it.

- **Who wrote them:** the English lines were written by hand. Sarvam 105B wrote ten other languages and corrected their translated screens. Sarvam Translate wrote the other 12: Assamese, Urdu, Nepali, Konkani, Maithili, Dogri, Sindhi, Kashmiri, Sanskrit, Santali, Manipuri and Bodo.
- **Voices:** Bulbul has no voice for those 12, so the closest language's voice reads them. Bodo, Maithili, Dogri and Kashmiri can be mistaken for a bigger neighbour, so pick them in the menu for the best result.
- **Checks:** each exercise line was translated back to check that it names the right body part. Pain words are also matched in the 12 smaller languages themselves. Native speakers have not reviewed the text yet, so safety text also shows the English.
- **Not finished:** the newest screens, such as the friend race, are not translated yet and show English. Story Mode is in Hinglish and English only. To add missing text, run `python make_lang.py` in `backend/`. This uses Sarvam credits.

</details>

## Coming back tomorrow

The lobby shows what you did today. You get points, titles, a day streak that allows two rest days, personal bests, the last 14 days, and a new dare every day. If most of your reps are sloppy for a while, the ticket checker comes and wants five clean ones. All of this is saved in your browser, without an account.

## Privacy and safety

- Camera video is processed in your browser. It is never uploaded to our server, recorded or stored.
- Only when you ride **with a friend**: your voice and your cut-out picture, without your room, go straight from your browser to your friend's. Our server passes on the connection details, names, scores and, if there is no direct line, the points of your body. It stores none of it. Public servers from Google and Cloudflare help the two browsers find each other, and see only their internet addresses.
- Voice clips go to Sarvam through our backend. We do not store them. With the always-on mic, a clip is sent only when it hears speech, at most eight a minute, and only while the mic light is on.
- To answer you, Aunty gets your ride numbers, such as reps, money and streak. She never gets your health answers.
- A YouTube link is used to ask YouTube for the title, and goes to Google Gemini if a Gemini key is set.
- A workout list that our code can't read may also go to Google Gemini. On its free tier Google may use that text to improve its products. Lists that mention pain are never sent, unless only Gemini could tell that they do. **Say it instead** uses your browser's own speech service.
- A ticket photo is sent only if you add one. We read two station names from it and do not keep it.
- In a ride with a friend, a name you type is sent to Sarvam so Aunty can say it. The ready-made names are not.
- Health answers stay in your browser. So does anything you type about a sore area.
- The Sarvam key stays on the backend. The browser never sees it.
- Mentioning pain stops the exercise and the jokes. Chest pain, fainting or trouble breathing ends the ride and tells you to get urgent help.

## Run it on your computer

You need Node.js 22 or newer, Python 3.13, and a key from https://dashboard.sarvam.ai

Copy `.env.example` to `.env.local` in the main folder and paste your key. `GEMINI_API_KEY` is optional and free: https://aistudio.google.com/apikey Then open two terminals.

**Terminal 1, the backend:**

```bash
cd backend
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
.venv/Scripts/python -m uvicorn main:app --port 8000
```

On Mac or Linux, use `.venv/bin/python` instead of `.venv/Scripts/python`.

**Terminal 2, the frontend:**

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000. To check your key, open http://localhost:3000/status and press **Test all eight**. It makes one small real call to each product in the [Sarvam table](#what-sarvam-does-here), except language identification, so it uses a few credits.

### Or with Docker

Put `SARVAM_API_KEY` in `.env`, then run:

```bash
docker compose up --build
```

Open http://localhost:10000. This runs the same `Dockerfile` that Render uses, so it is a good check before a deploy. Render itself does not read `docker-compose.yml`.

### Tests

```bash
cd frontend && npm test
cd backend && .venv/Scripts/python -m pytest
```

228 frontend tests and 222 backend tests. They count clean, half and lazy reps, and play whole rides at every level. They need no key and use no credits.

### Put it online

The game runs as one free Render service. The `Dockerfile` builds the pages, and the Python server hands them out next to the API.

1. In Render, choose **New > Blueprint** and pick this repo. It reads `render.yaml`.
2. Paste your `SARVAM_API_KEY` when Render asks. `GEMINI_API_KEY` is optional.
3. When it is live, open `/status` on your new address and press **Test all eight**.

<details>
<summary>Keep the free server awake</summary>

Render's free server sleeps after 15 quiet minutes and takes about a minute to wake. The timer in `.github/workflows/keep-awake.yml` visits it every 10 minutes. To switch it on, go to the GitHub repo's **Settings > Secrets and variables > Actions > Variables** and add `APP_URL` with your live address. GitHub sometimes runs timers late, so the first visitor may still wait now and then.

</details>

## How it is built

![How it grew up: a pencil sketch, then a cartoon train that counted real reps, then the realistic 3D coach](docs/how-it-grew.jpg)

Next.js, Tailwind CSS, Three.js (React Three Fiber), GSAP, MediaPipe and FastAPI. No database and no login.

| Folder | What is in it |
|---|---|
| `frontend/core/` | Game rules, rep counters and poses, with no screen or camera code |
| `frontend/game/` | The three rides: camera, voice, sound, buttons, and the line between two friends |
| `frontend/three/` | The 3D train, stations and characters |
| `frontend/components/` | The landing page |
| `backend/` | FastAPI server, Sarvam calls, prompts, limits, friend rooms and the recording scripts |
| `docs/` | [How the game works](docs/GAME_DESIGN.md), [the story](docs/STORY_MODE.md), videos and pictures |

## Credits

The landing page and the ride are made with these free works:

- **Music:** "The Complex" by Kevin MacLeod ([incompetech.com](https://incompetech.com)), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We cut it into a loop and mixed in free recordings from Wikimedia Commons: rain and thunder by ezwa and rain from NASA (public domain), a horn by HarveyHenkelmann and a passing train from the Wirikuta Desert (CC0).
- **People:** [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) avatars and motion clips (MIT, Copyright (c) Microsoft Corporation). We changed their clothes and colours.
- **Sky, plants and surfaces:** [Poly Haven](https://polyhaven.com) (CC0).
- **Story Mode:** [Jolt Physics](https://github.com/jrouwe/JoltPhysics.js) moves the ladoos, [Recast Navigation](https://github.com/isaac-mason/recast-navigation-js) finds paths for the passengers, and [Effekseer](https://github.com/effekseer/EffekseerForWebGL) draws sparks, dust and petals (all MIT). They load only when the story starts, and it still plays if one of them fails.
