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
from rules import RateLimiter, clean_line, command_from, is_claim, is_contradiction, pain_level, said_it, verdict_from

ROOT = Path(__file__).parent
for env_file in (ROOT.parent / ".env.local", ROOT.parent / ".env", ROOT / ".env"):
    load_dotenv(env_file)

log = logging.getLogger("akhri")
LINES: dict[str, dict] = json.loads((ROOT / "data" / "lines.json").read_text(encoding="utf-8"))
AUDIO = ROOT / "audio"
# Made once by make_lang.py: {"lines": {id: text}, "ui": {English: translated}}
WORDS: dict[str, dict] = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in (ROOT / "data" / "lang").glob("*.json")}
MAX_AUDIO = 1_500_000
MAX_BODY = 1_700_000
MAX_TEXT = 300

app = FastAPI(title="Akhri Local", docs_url=None, redoc_url=None, openapi_url=None)
talk_limit = RateLimiter(20)
line_limit = RateLimiter(90)
status_limit = RateLimiter(3)
ticket_limit = RateLimiter(3)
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


def _lang(lang: str) -> str:
    if lang not in sarvam.LANGS:
        raise HTTPException(404, "Unknown language.")
    return lang


@app.get("/api/lang/{lang}")
async def words(lang: str):
    """The ready-made lines and screen text in one language."""
    return JSONResponse(WORDS.get(_lang(lang), {"lines": {}, "ui": {}}), headers={"Cache-Control": "public, max-age=3600"})


@app.get("/api/line/{line_id}")
async def line(line_id: str, request: Request, lang: str = "hinglish"):
    """A ready-made line. Bulbul speaks it once, then it is served from disk."""
    _guard(line_limit, request)
    if line_id not in LINES or LINES[line_id]["who"] == "player":
        raise HTTPException(404, "Unknown line.")
    path = (AUDIO if _lang(lang) in ("hinglish", "hi-IN") else AUDIO / lang) / f"{line_id}.mp3"
    async with _line_locks.setdefault(f"{lang}/{line_id}", asyncio.Lock()):
        if not path.exists():
            audio = await sarvam.speak(_words(line_id, lang), LINES[line_id]["who"], lang)
            path.parent.mkdir(exist_ok=True)
            path.write_bytes(audio)
    return FileResponse(path, media_type="audio/mpeg", headers={"Cache-Control": "public, max-age=86400"})


def _words(line_id: str, lang: str) -> str:
    return (WORDS.get(lang) or {}).get("lines", {}).get(line_id) or LINES[line_id]["speech"]


async def _clip(audio: UploadFile) -> bytes:
    data = await audio.read(MAX_AUDIO + 1)
    if len(data) > MAX_AUDIO:
        raise HTTPException(413, "That clip is too long.")
    return data


async def _hear(text: str, audio: UploadFile | None, lang: str, terms: list[str] | None = None, mode: str = "codemix") -> str:
    if audio is not None:
        return (await sarvam.transcribe(await _clip(audio), audio.content_type or "audio/webm", lang, terms, mode))[:MAX_TEXT]
    return text.strip()[:MAX_TEXT]


async def _english(said: str, lang: str) -> str:
    """Our pain words are in Hindi and English, so Mayura puts every other language into English first."""
    if lang in ("hinglish", "hi-IN", "en-IN") or not said:
        return ""
    try:
        return (await sarvam.translate(said, "en-IN", lang))[:MAX_TEXT]
    except sarvam.SarvamError as e:
        log.warning("no translation, Prism still checks for pain: %s", e)
        return ""


async def _say(line_out: dict, who: str, lang: str) -> dict:
    """Voice is a bonus: if Bulbul fails, the text still goes back."""
    text, speech = clean_line(line_out.get("text")), clean_line(line_out.get("speech"))
    if not text:
        raise sarvam.SarvamError(502, "Empty reply")
    audio = None
    try:
        audio = base64.b64encode(await sarvam.speak(speech or text, who, lang)).decode()
    except sarvam.SarvamError as e:
        log.warning("voice skipped: %s", e)
    return {"text": text, "audio": audio}


def _pain(said: str, answers: dict) -> str:
    level = pain_level(said)
    if level == "none" and float((answers.get("pain") or {}).get("noul") or 0) >= 0.7:
        return "possible"
    return level


@app.post("/api/argue")
async def argue(request: Request, text: str = Form(""), audio: UploadFile | None = File(None), history: str = Form("[]"), gentle: bool = Form(False), lang: str = Form("hinglish")):
    """Seat Fight: hear the excuse, check for pain, judge it, answer in Aunty's voice."""
    _guard(talk_limit, request)
    said = await _hear(text, audio, _lang(lang))
    if not said:
        return {"heard": "", "pain": "none"}
    english = await _english(said, lang)
    if (pain := pain_level(f"{said} | {english}")) != "none":  # before any judging or joking
        return {"heard": said, "pain": pain}
    a = await sarvam.decide({"player_said": said, "player_said_english": english}, {"pain": prompts.PAIN_Q, "verdict": prompts.VERDICT_Q})
    if (pain := _pain(said, a)) != "none":
        return {"heard": said, "pain": pain}
    verdict, trust = verdict_from(a.get("verdict") or {})
    out = await sarvam.write_json(
        prompts.voice(prompts.AUNTY, lang, gentle),
        {"player_said": said, "verdict": verdict, "recent_dialogue": _history(history)},
        "aunty_line",
        prompts.LINE,
    )
    return {"heard": said, "pain": "none", "verdict": verdict, "trust": trust, "reply": await _say(out, "aunty", lang)}


@app.post("/api/question")
async def question(request: Request, text: str = Form(""), audio: UploadFile | None = File(None), claims: str = Form("[]"), asked: str = Form(""), last: bool = Form(False), lang: str = Form("hinglish")):
    """Jhooth Pakda: compare the new answer with what the player said earlier in this ride."""
    _guard(talk_limit, request)
    said = await _hear(text, audio, _lang(lang))
    if not said:
        return {"heard": "", "pain": "none"}
    english = await _english(said, lang)
    if (pain := pain_level(f"{said} | {english}")) != "none":
        return {"heard": said, "pain": pain}
    earlier = _history(claims)
    a = await sarvam.decide(
        {"question_asked": asked[:MAX_TEXT], "player_said": said, "player_said_english": english, "earlier_claims": earlier},
        {"pain": prompts.PAIN_Q, **({"match": prompts.CONTRADICTION_Q} if earlier else {})},
    )
    if (pain := _pain(said, a)) != "none":
        return {"heard": said, "pain": pain}
    match = a.get("match") or {}
    caught = is_contradiction(match)
    result = "contradiction" if caught else ("consistent" if match.get("choice") == "consistent" or not earlier else "unclear")
    out = await sarvam.write_json(
        prompts.voice(prompts.TC, lang),
        {"question_asked": asked[:MAX_TEXT], "player_said": said, "earlier_claims": earlier, "result": result, "ask_next": not last},
        "tc_line",
        prompts.LINE_AND_CLAIM,
    )
    claim = {"topic": clean_line(out.get("topic"), 40), "claim": clean_line(out.get("claim"), 80)}
    return {"heard": said, "pain": "none", "result": result, "claim": claim if is_claim(claim["claim"]) and is_claim(said) and is_claim(english or said) else None, "reply": await _say(out, "tc", lang)}


@app.post("/api/shout")
async def shout(request: Request, text: str = Form(""), audio: UploadFile | None = File(None), line: str = Form(""), lang: str = Form("hinglish")):
    """Say a set line out loud. Matched loosely, because no transcript is ever exact."""
    _guard(talk_limit, request)
    if line not in LINES:
        raise HTTPException(404, "Unknown line.")
    want = [LINES[line]["text"], _words(line, _lang(lang))]
    said = await _hear(text, audio, lang, [w for w in want if len(w) <= 64], "transcribe")
    score = max(said_it(said, w) for w in want)
    pain = pain_level(f"{said} | {'' if score >= 0.55 else await _english(said, lang)}")
    return {"heard": said, "pain": pain, "score": round(score, 2), "ok": score >= 0.55}


@app.post("/api/announce")
async def announce(request: Request, text: str = Form(""), audio: UploadFile | None = File(None), station: str = Form(""), lang: str = Form("hinglish")):
    """The player is the station announcer. Prism grades it and the conductor answers."""
    _guard(talk_limit, request)
    said = await _hear(text, audio, _lang(lang))
    if not said:
        return {"heard": "", "pain": "none"}
    english = await _english(said, lang)
    if (pain := pain_level(f"{said} | {english}")) != "none":
        return {"heard": said, "pain": pain}
    a = await sarvam.decide({"player_said": said, "player_said_english": english, "station": station[:40]}, {"pain": prompts.PAIN_Q, "grade": prompts.GRADE_Q})
    if (pain := _pain(said, a)) != "none":
        return {"heard": said, "pain": pain}
    grade = (a.get("grade") or {}).get("choice")
    grade = grade if grade in ("great", "okay", "weak") else "okay"
    out = await sarvam.write_json(prompts.voice(prompts.ANNOUNCE, lang), {"player_said": said, "station": station[:40], "grade": grade}, "conductor_line", prompts.LINE)
    return {"heard": said, "pain": "none", "grade": grade, "reply": await _say(out, "conductor", lang)}


@app.post("/api/command")
async def command(request: Request, text: str = Form(""), audio: UploadFile | None = File(None), lang: str = Form("hinglish")):
    """"Ek chai do", "easy karo", "bas": Dictate turns what was said into one action the game knows."""
    _guard(talk_limit, request)
    said, action = text.strip()[:MAX_TEXT], "none"
    if audio is not None:
        said, out = await sarvam.dictate(await _clip(audio), audio.content_type or "audio/webm", _lang(lang), prompts.COMMAND_RULES)
        said, action = said[:MAX_TEXT], str(out.get("action"))
    english = await _english(said, _lang(lang))
    level = pain_level(f"{said} | {english}")
    if action == "pain" and level == "none":
        level = "possible"
    if action not in ("chai", "express", "easier", "harder", "pause", "stop"):
        action = command_from(f"{said} | {english}")
    return {"heard": said, "pain": level, "action": action if level == "none" else "none"}


@app.post("/api/ticket")
async def ticket(request: Request, photo: UploadFile = File(...)):
    """Document AI reads only the two station names. The photo is not kept."""
    _guard(ticket_limit, request)
    if photo.content_type not in ("image/jpeg", "image/png"):
        raise HTTPException(415, "Send a photo of the ticket.")
    out = await sarvam.extract(await _clip(photo), photo.content_type, prompts.TICKET)
    return {"from": clean_line(out.get("from_station"), 40), "to": clean_line(out.get("to_station"), 40)}


@app.post("/api/english")
async def english(request: Request, text: str = Form("")):
    """The best excuse, in English, for the scorecard."""
    _guard(talk_limit, request)
    return {"text": await sarvam.translate(text.strip()[:MAX_TEXT], "en-IN") if text.strip() else ""}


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
        return clean_line((await sarvam.write_json(prompts.voice(prompts.AUNTY, "hinglish"), {"player_said": "Please aunty", "verdict": "unsure"}, "aunty_line", prompts.LINE)).get("text"))

    async def run(name, job):
        try:
            return {"product": name, "ok": True, "detail": await job()}
        except sarvam.SarvamError as e:
            return {"product": name, "ok": False, "detail": str(e)}

    async def mayura():
        return await sarvam.translate("Seat meri hai, aunty!", "ta-IN", "hi-IN")

    async def formal():
        return await sarvam.translate("Sit down and rest.", "mr-IN", "en-IN", formal=True)

    async def dictate():
        if not clip:
            raise sarvam.SarvamError(0, "Needs Bulbul's clip first")
        said, out = await sarvam.dictate(clip[0], "audio/mpeg", "hinglish", prompts.COMMAND_RULES)
        return f"{said} -> {out.get('action')}"

    async def document():
        out = await sarvam.extract((ROOT / "data" / "sample-ticket.jpg").read_bytes(), "image/jpeg", prompts.TICKET)
        return f"{out.get('from_station')} to {out.get('to_station')}"

    first, *rest = await asyncio.gather(run("Bulbul", bulbul), run("Sarvam 105B", llm), run("Sarvam Prism", prism), run("Mayura", mayura), run("Sarvam Translate", formal), run("Document AI", document))
    return {"results": [*await asyncio.gather(run("Saaras", saaras), run("Dictate", dictate)), first, *rest]}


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
