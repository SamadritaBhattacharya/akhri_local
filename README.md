# Akhri Local

Your daily commute is your workout, and Aunty won't let you skip.

A workout game for the Sarvam Year-End Hackathon, "Hit the Gym" track. The plan: your camera counts reps while you argue with characters on a chaotic Mumbai commute.

**Status:** early build. Right now, Aunty speaks ready-made lines using Sarvam. The camera and workout are not built yet.

## Setup

1. Install Node.js 22 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and add your key from https://dashboard.sarvam.ai
4. Run `npm run dev` and open http://localhost:3000

## Sarvam products used

| Product | Job | Code |
|---|---|---|
| Bulbul (`bulbul:v4-flash`) | Aunty's voice | `src/lib/sarvam.ts` |

The API key stays on the server. The browser only calls our own route, `/api/sarvam/tts`.
