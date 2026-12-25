"""Akhri Local backend. The browser talks to this server; only this server talks to Sarvam."""
from __future__ import annotations

import asyncio
import base64
import json
import logging
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

import prompts
import sarvam
from rules import RateLimiter, clean_line, is_claim, is_contradiction, pain_level, verdict_from

ROOT = Path(__file__).parent
for env_file in (ROOT.parent / ".env.local", ROOT.parent / ".env", ROOT / ".env"):
    load_dotenv(env_file)

log = logging.getLogger("akhri")
LINES: dict[str, dict] = json.loads((ROOT / "data" / "lines.json").read_text(encoding="utf-8"))
AUDIO = ROOT / "audio"
MAX_AUDIO = 1_500_000
MAX_BODY = 1_700_000
MAX_TEXT = 300

app = FastAPI(title="Akhri Local", docs_url=None, redoc_url=None, openapi_url=None)
talk_limit = RateLimiter(20)
line_limit = RateLimiter(90)
status_limit = RateLimiter(3)
_line_locks: dict[str, asyncio.Lock] = {}


def _ip(request: Request) -> str:
    if real := request.headers.get("cf-connecting-ip"):  # set by the network in front of Render
        return real
    fwd = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    return fwd or (request.client.host if request.client else "local")


def _guard(limiter: RateLimiter, request: Request) -> None:
    if not limiter.allow(_ip(request)):
        raise HTTPException(429, "Too many requests. Wait a minute.")


@app.middleware("http")
async def limit_body(request: Request, call_next):
    if int(request.headers.get("content-length") or 0) > MAX_BODY:
        return JSONResponse({"detail": "Too large."}, 413)
    return await call_next(request)


@app.exception_handler(sarvam.SarvamError)
async def sarvam_failed(_: Request, e: sarvam.SarvamError):
    log.warning("%s", e)
    return JSONResponse({"detail": "The characters lost their signal.", "sarvam_status": e.status}, 502)


@app.get("/api/health")
async def health():
    return {"ok": True, "key": sarvam.has_key()}


@app.get("/api/line/{line_id}")
async def line(line_id: str, request: Request):
    """A ready-made line. Bulbul speaks it once, then it is served from disk."""
    _guard(line_limit, request)
    if line_id not in LINES:
        raise HTTPException(404, "Unknown line.")
    path = AUDIO / f"{line_id}.mp3"
    async with _line_locks.setdefault(line_id, asyncio.Lock()):
        if not path.exists():
            audio = await sarvam.speak(LINES[line_id]["speech"], LINES[line_id]["who"])
            AUDIO.mkdir(exist_ok=True)
            path.write_bytes(audio)
    return FileResponse(path, media_type="audio/mpeg", headers={"Cache-Control": "public, max-age=86400"})


async def _hear(text: str, audio: UploadFile | None) -> str:
    if audio is not None:
        data = await audio.read(MAX_AUDIO + 1)
        if len(data) > MAX_AUDIO:
            raise HTTPException(413, "That clip is too long.")
        return (await sarvam.transcribe(data, audio.content_type or "audio/webm"))[:MAX_TEXT]
    return text.strip()[:MAX_TEXT]


async def _say(line_out: dict, who: str) -> dict:
    """Voice is a bonus: if Bulbul fails, the text still goes back."""
    text, speech = clean_line(line_out.get("text")), clean_line(line_out.get("speech"))
    if not text:
        raise sarvam.SarvamError(502, "Empty reply")
    audio = None
    try:
        audio = base64.b64encode(await sarvam.speak(speech or text, who)).decode()
    except sarvam.SarvamError as e:
        log.warning("voice skipped: %s", e)
    return {"text": text, "audio": audio}


def _pain(said: str, answers: dict) -> str:
    level = pain_level(said)
    if level == "none" and float((answers.get("pain") or {}).get("noul") or 0) >= 0.7:
        return "possible"
    return level


@app.post("/api/argue")
async def argue(request: Request, text: str = Form(""), audio: UploadFile | None = File(None), history: str = Form("[]"), gentle: bool = Form(False)):
    """Seat Fight: hear the excuse, check for pain, judge it, answer in Aunty's voice."""
    _guard(talk_limit, request)
    said = await _hear(text, audio)
    if not said:
        return {"heard": "", "pain": "none"}
    if pain_level(said) != "none":  # before any judging or joking
        return {"heard": said, "pain": pain_level(said)}
    a = await sarvam.decide({"player_said": said}, {"pain": prompts.PAIN_Q, "verdict": prompts.VERDICT_Q})
    if (pain := _pain(said, a)) != "none":
        return {"heard": said, "pain": pain}
    verdict, trust = verdict_from(a.get("verdict") or {})
    out = await sarvam.write_json(
        prompts.AUNTY_GENTLE if gentle else prompts.AUNTY,
        {"player_said": said, "verdict": verdict, "recent_dialogue": _history(history)},
        "aunty_line",
        prompts.LINE,
    )
    return {"heard": said, "pain": "none", "verdict": verdict, "trust": trust, "reply": await _say(out, "aunty")}


@app.post("/api/question")
async def question(request: Request, text: str = Form(""), audio: UploadFile | None = File(None), claims: str = Form("[]"), asked: str = Form(""), last: bool = Form(False)):
    """Jhooth Pakda: compare the new answer with what the player said earlier in this ride."""
    _guard(talk_limit, request)
    said = await _hear(text, audio)
    if not said:
        return {"heard": "", "pain": "none"}
    if pain_level(said) != "none":
        return {"heard": said, "pain": pain_level(said)}
    earlier = _history(claims)
    a = await sarvam.decide(
        {"question_asked": asked[:MAX_TEXT], "player_said": said, "earlier_claims": earlier},
        {"pain": prompts.PAIN_Q, **({"match": prompts.CONTRADICTION_Q} if earlier else {})},
    )
    if (pain := _pain(said, a)) != "none":
        return {"heard": said, "pain": pain}
    match = a.get("match") or {}
    caught = is_contradiction(match)
    result = "contradiction" if caught else ("consistent" if match.get("choice") == "consistent" or not earlier else "unclear")
    out = await sarvam.write_json(
        prompts.TC,
        {"question_asked": asked[:MAX_TEXT], "player_said": said, "earlier_claims": earlier, "result": result, "ask_next": not last},
        "tc_line",
        prompts.LINE_AND_CLAIM,
    )
    claim = {"topic": clean_line(out.get("topic"), 40), "claim": clean_line(out.get("claim"), 80)}
    return {"heard": said, "pain": "none", "result": result, "claim": claim if is_claim(claim["claim"]) and is_claim(said) else None, "reply": await _say(out, "tc")}


def _history(raw: str) -> list[dict]:
    """Client-sent context. Keep only short strings so it cannot be used to smuggle in a big prompt."""
    try:
        items = json.loads(raw)
    except ValueError:
        return []
    if not isinstance(items, list):
        return []
    return [{str(k)[:20]: str(v)[:MAX_TEXT] for k, v in list(i.items())[:3]} for i in items[-6:] if isinstance(i, dict)]


@app.post("/api/status")
async def status(request: Request):
    """One small real call per Sarvam product."""
    _guard(status_limit, request)
    clip: list[bytes] = []

    async def bulbul():
        clip.append(await sarvam.speak("टिकट है, सर!", "aunty"))
        return f"{len(clip[0]) // 1024} KB of audio"

    async def saaras():
        if not clip:
            raise sarvam.SarvamError(0, "Needs Bulbul's clip first")
        return await sarvam.transcribe(clip[0], "audio/mpeg")

    async def prism():
        a = await sarvam.decide({"player_said": "Aunty, main subah se khada hoon, please"}, {"verdict": prompts.VERDICT_Q})
        return str((a.get("verdict") or {}).get("choice"))

    async def llm():
        return clean_line((await sarvam.write_json(prompts.AUNTY, {"player_said": "Please aunty", "verdict": "unsure"}, "aunty_line", prompts.LINE)).get("text"))

    async def run(name, job):
        try:
            return {"product": name, "ok": True, "detail": await job()}
        except sarvam.SarvamError as e:
            return {"product": name, "ok": False, "detail": str(e)}

    first, p, l = await asyncio.gather(run("Bulbul", bulbul), run("Sarvam Prism", prism), run("Sarvam 105B", llm))
    return {"results": [await run("Saaras", saaras), l, p, first]}


class Site(StaticFiles):
    """The built pages: /play is play.html, and files with a hash in their name never change."""

    async def get_response(self, path: str, scope):
        page = path not in ("", ".") and "." not in Path(path).name
        res = await super().get_response(f"{path}.html" if page else path, scope)
        if path.replace("\\", "/").startswith("_next/static/"):
            res.headers["cache-control"] = "public, max-age=31536000, immutable"
        return res


SITE = ROOT.parent / "frontend" / "out"
if SITE.is_dir():  # only after a STATIC_SITE build; on your own computer Next.js serves the pages
    app.mount("/", Site(directory=SITE, html=True))
