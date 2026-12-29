"""Record Story Mode's Hinglish lines once with Bulbul, into frontend/public/story. The game only plays the files.

python make_story.py                     shows what is missing and what it would cost. Calls nothing.
python make_story.py --record            records what is missing. --only c1_a1,c4_a2 picks lines and records them again.
"""
import asyncio
import base64
import json
import re
import sys

from main import ROOT  # also loads the key
from sarvam import SarvamError, _post

CORE, OUT = ROOT.parent / "frontend" / "core", ROOT.parent / "frontend" / "public" / "story"
DONE = CORE / "saga.recorded.json"
RUPEES = 20 / 10_000  # Bulbul v4 Flash, per character, before tax
# Copied from the v4 Flash speaker list in the docs. Aunty, the checker and the conductor sound as they do in the normal game. The phone is the player's own voice, from an earlier ride.
CAST = {"aunty": "roopa_hi_conversational", "tc": "ashok_hi_character", "conductor": "sunny_hi_reels", "chai": "rahul_hi_conversational", "bunty": "aditya_hi_conversational", "voice": "ratan_hi_latenight_warm", "you": "ratan_hi_latenight_warm", "text": "shubh_hi_stories_dramatic"}
FEEL = {  # how a feeling is spoken
    "warm": {"pace": 0.98, "temperature": 0.7}, "tender": {"pace": 0.86, "loudness": 0.9, "temperature": 0.75}, "sad": {"pace": 0.8, "pitch": -0.04, "loudness": 0.9, "temperature": 0.8}, "urgent": {"pace": 1.15, "loudness": 1.3, "temperature": 0.8},
    "comic": {"pace": 1.04, "pitch": 0.03, "loudness": 1.1, "temperature": 0.85}, "eerie": {"pace": 0.82, "pitch": -0.05, "loudness": 0.9, "temperature": 0.7}, "stern": {"pace": 0.88, "pitch": -0.04, "temperature": 0.65}, "joy": {"pace": 1.06, "pitch": 0.04, "loudness": 1.15, "temperature": 0.8},
}


def spoken(text: str) -> str:
    """Many "…" make Bulbul choppy (docs, best practices). After a full stop it adds nothing, inside a sentence a comma is enough. One stays for a voice that trails off."""
    text = re.sub(r"([।?!])\s*…\s*|^…\s*", lambda m: f"{m[1]} " if m[1] else "", text)
    first, dots, rest = text.partition("…")
    return first + dots + re.sub(r"…(?=\s*$)", "।", rest).replace("…", ",")


def body(line: dict) -> dict:
    return {"model": "bulbul:v4-flash", "language_code": "hi-IN", "speaker": CAST[line["who"]], "text": spoken(line["speech"]), "output_audio_codec": "mp3", "speech_sample_rate": 24000, **FEEL[line["feel"]]}


async def run() -> None:
    lines = json.loads((CORE / "saga.hinglish.json").read_text(encoding="utf-8"))["lines"]
    only = sys.argv[sys.argv.index("--only") + 1].split(",") if "--only" in sys.argv else [i for i in lines if not (OUT / f"{i}.mp3").exists()]
    chars = sum(len(spoken(lines[i]["speech"])) for i in only)
    print(f"{len(only)} lines, {chars} characters, about Rs {chars * RUPEES:.2f} before tax")
    if "--record" not in sys.argv:
        return
    OUT.mkdir(parents=True, exist_ok=True)
    try:
        for i in only:
            audio = (await _post("/text-to-speech", 30.0, json=body(lines[i]))).get("audios") or []
            if not audio:
                print("empty", i)
                continue
            (OUT / f"{i}.mp3").write_bytes(base64.b64decode(audio[0]))
            print("saved", i)
    except SarvamError as e:  # stop at the first refusal, so nothing is spent for nothing
        print("stopped", e.status, e)
    finally:
        DONE.write_text(json.dumps([i for i in lines if (OUT / f"{i}.mp3").exists()], indent=0) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    asyncio.run(run())
