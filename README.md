# Akhri Local

![Akhri Local poster: Aunty drives the last train through the rain towards a barbell on the tracks](image.png)

**The last train runs on your sweat.** A 3D workout game for the Sarvam Year-End Hackathon, "Hit the Gym" track.

You stand in front of your camera and appear inside a Mumbai local. A chalk outline shows the pose to fill. Every clean rep earns rupees, the fare drains every second, and if you run out of money you get thrown off. On the way you argue with Aunty for a seat, and a ticket checker catches you if your story changes.

- **Live link:** not deployed yet
- **Demo video:** not recorded yet

## Play

1. Pick a speed, tell it what is sore, and answer the health check.
2. Stand about two metres back until your whole body fits.
3. Fill the outline. Reps push the train and pay the fare.
4. Pay the conductor ₹60 to go faster, or buy a ₹40 chai to rest. At a station you can also buy by raising one hand.
5. Reach Borivali.

No camera? Press **Watch a sample ride**. A make-believe player does the moves, and the AI characters still reply for real.

## Run it on your computer

You need Node.js 22 or newer, Python 3.13, and a key from https://dashboard.sarvam.ai

Copy `.env.example` to `.env.local` in this folder and paste your key. Then open two terminals.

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

Open http://localhost:3000. To check your key, open http://localhost:3000/status and press **Test all four**.

### Or with Docker

Put `SARVAM_API_KEY` in `.env`, then run:

```bash
docker compose up --build
```

Open http://localhost:10000. This runs the same `Dockerfile` that Render uses, so it is a good check before a deploy. Render itself does not read `docker-compose.yml`.

## Which Sarvam product does what

| Product | Model | Job in the game | Code |
|---|---|---|---|
| Saaras | `saaras:v4` | Turns the player's spoken excuse into text | `backend/sarvam.py` |
| Sarvam Prism | `sarvam-prism` | Judges the excuse, spots a changed story, helps check for pain | `backend/main.py`, `backend/prompts.py` |
| Sarvam 105B | `sarvam-105b-conversations` | Writes the character's reply and notes the player's claims | `backend/main.py`, `backend/prompts.py` |
| Bulbul | `bulbul:v4-flash` | Speaks as Aunty, the conductor and the ticket checker | `backend/sarvam.py` |

One argument uses all four: the voice becomes text, the text is judged, a reply is written, and the reply is spoken.

## Privacy and safety

- Camera video is processed in your browser. It is never uploaded, recorded or stored.
- Voice clips go to Sarvam through our backend. We do not store them.
- Health answers stay in your browser.
- The Sarvam key stays on the backend. The browser never sees it.
- Mentioning pain stops the exercise and the jokes. Chest pain, fainting or trouble breathing ends the ride and tells you to get urgent help.

## Folders

| Folder | What is in it |
|---|---|
| `frontend/core/` | Game rules, rep counters and poses, with no screen or camera code |
| `frontend/game/` | The play page: camera, voice, sound, buttons |
| `frontend/three/` | The 3D train, stations and characters |
| `frontend/components/` | The landing page |
| `backend/` | FastAPI server, Sarvam calls, prompts, limits |
| `docs/` | [How the game works](docs/GAME_DESIGN.md) |

Built with Next.js, Tailwind CSS, Three.js (React Three Fiber), GSAP, MediaPipe and FastAPI.

## Tests

```bash
cd frontend && npm test
cd backend && .venv/Scripts/python -m pytest
```

The frontend tests count clean, half and lazy reps, and play whole rides at every level.

## Put it online

The game runs as one free Render service. The `Dockerfile` builds the pages, and the Python server hands them out next to the API.

1. In Render, choose **New > Blueprint** and pick this repo. It reads `render.yaml`.
2. Paste your `SARVAM_API_KEY` when Render asks.
3. When it is live, open `/status` on your new address and press **Test all four**.

**Keep it awake:** Render's free server sleeps after 15 quiet minutes and takes about a minute to wake. The timer in `.github/workflows/keep-awake.yml` visits it every 10 minutes. To switch it on, go to the GitHub repo's **Settings > Secrets and variables > Actions > Variables** and add `APP_URL` with your live address. GitHub sometimes runs timers late, so the first visitor may still wait now and then.
