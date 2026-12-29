"""Record Aunty's lines for the game with a friend once with Bulbul, into frontend/public/duo. The game only plays the files.

python make_duo.py                     shows what is missing and what it would cost. Calls nothing.
python make_duo.py --record            records what is missing. --only hello,name_ustad picks lines and records them again.
"""
import asyncio
import base64
import json
import sys

from make_story import CAST, CORE, FEEL, RUPEES, spoken
from sarvam import SarvamError, _post

OUT, DONE = CORE.parent / "public" / "duo", CORE / "duo.recorded.json"


def wanted() -> dict[str, str]:
    data = json.loads((CORE / "duo.lines.json").read_text(encoding="utf-8"))
    out = {k: x["speech"] for k, x in data["lines"].items()}
    for k, x in data["names"].items():
        out |= {f"name_{k}": x["speech"], f"joke_{k}": x["say"]}
    return {k: spoken(x) for k, x in out.items()}


async def run() -> None:
    lines = wanted()
    only = sys.argv[sys.argv.index("--only") + 1].split(",") if "--only" in sys.argv else [i for i in lines if not (OUT / f"{i}.mp3").exists()]
    chars = sum(len(lines[i]) for i in only)
    print(f"{len(only)} lines, {chars} characters, about Rs {chars * RUPEES:.2f} before tax")
    if "--record" not in sys.argv:
        return
    OUT.mkdir(parents=True, exist_ok=True)
    try:
        for i in only:
            body = {"model": "bulbul:v4-flash", "language_code": "hi-IN", "speaker": CAST["aunty"], "text": lines[i], "output_audio_codec": "mp3", "speech_sample_rate": 24000, **FEEL["comic"]}
            audio = (await _post("/text-to-speech", 30.0, json=body)).get("audios") or []
            if audio:
                (OUT / f"{i}.mp3").write_bytes(base64.b64decode(audio[0]))
            print("saved" if audio else "empty", i)
    except SarvamError as e:  # stop at the first refusal, so nothing is spent for nothing
        print("stopped", e.status, e)
    finally:
        DONE.write_text(json.dumps([i for i in lines if (OUT / f"{i}.mp3").exists()], indent=0) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    asyncio.run(run())
