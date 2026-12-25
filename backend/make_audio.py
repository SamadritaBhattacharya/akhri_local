"""Save every ready-made line as an mp3 in backend/audio. Skips files that exist; use --force to redo.
Other languages are spoken on first use and kept in backend/audio/<language>."""
import asyncio
import sys

from main import AUDIO, LINES
from sarvam import SarvamError, speak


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


asyncio.run(run())
