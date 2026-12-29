"""Save every ready-made line as an mp3 in backend/audio. Skips files that exist; use --force to redo.
Other languages are spoken on first use and kept in backend/audio/<language>.
--device records only the lines marked "device": Aunty's taunts and the exercise calls, with more feeling. Without --record it only shows the cost. --only a,b picks lines."""
import asyncio
import base64
import sys

from main import AUDIO, LINES
from sarvam import VOICES, SarvamError, _post, speak


def acted(line_id: str) -> dict:
    """How a line is said: a taunt is lively, a gentle line is soft, an exercise call is clear."""
    if line_id.endswith(("_g", "_g1", "_g2")) or line_id in ("idle_help", "end_some"):
        return {"pace": 0.96, "temperature": 0.7}
    if line_id.startswith(("fix_", "idle_", "end_")):
        return {"pace": 1.08, "pitch": 0.03, "loudness": 1.15, "temperature": 0.85}
    return {"pace": 1.05, "loudness": 1.1, "temperature": 0.7}


async def device() -> None:
    only = sys.argv[sys.argv.index("--only") + 1].split(",") if "--only" in sys.argv else list(LINES)
    todo = [i for i, x in LINES.items() if i in only and x.get("device") and not (AUDIO / f"{i}.mp3").exists()]
    chars = sum(len(LINES[i]["speech"]) for i in todo)
    print(f"{len(todo)} lines, {chars} characters, about Rs {chars * 0.002:.2f} before tax")
    if "--record" not in sys.argv:
        return
    try:
        for i in todo:
            x = LINES[i]
            j = await _post("/text-to-speech", 30.0, json={"model": "bulbul:v4-flash", "language_code": "hi-IN", "speaker": VOICES["hinglish"][x["who"]], "text": x["speech"], "output_audio_codec": "mp3", "speech_sample_rate": 24000, **acted(i)})
            (AUDIO / f"{i}.mp3").write_bytes(base64.b64decode(j["audios"][0]))
            print("saved", i)
    except SarvamError as e:  # stop at the first refusal
        print("stopped", e.status, e)


async def run() -> None:
    AUDIO.mkdir(exist_ok=True)
    for line_id, line in LINES.items():
        path = AUDIO / f"{line_id}.mp3"
        if line["who"] == "player" or (path.exists() and "--force" not in sys.argv):
            continue
        try:
            path.write_bytes(await speak(line["speech"], line["who"]))
            print("saved", line_id)
        except SarvamError as e:
            print("failed", line_id, e)
            if e.status in (402, 403, 500):
                sys.exit(1)


asyncio.run(device() if "--device" in sys.argv else run())
