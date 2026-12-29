"""Akhri Local backend. The browser talks to this server; only this server talks to Sarvam."""
from __future__ import annotations

import asyncio
import base64
import gzip
import json
import logging
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import Headers

import duo
import gemini
import prompts
import sarvam
from rules import NEAR, RateLimiter, clean_line, clean_plan, names_new_list, command_from, is_claim, is_contradiction, pain_level, said_it, spoken_language, verdict_from, video_id
from workout import coach_plan, from_title, ground, ground_edit, read_edit, read_list

ROOT = Path(__file__).parent
for env_file in (ROOT.parent / ".env.local", ROOT.parent / ".env", ROOT / ".env"):
    load_dotenv(env_file)

log = logging.getLogger("akhri")
LINES: dict[str, dict] = json.loads((ROOT / "data" / "lines.json").read_text(encoding="utf-8"))
AUDIO = ROOT / "audio"
# Made once by make_lang.py: {"lines": {id: text}, "ui": {English: translated}}
WORDS: dict[str, dict] = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in (ROOT / "data" / "lang").glob("*.json")}
TAPS = {v["text"] for v in LINES.values() if v["who"] == "player"}  # the ready-made tap replies
MAX_AUDIO = 1_500_000
MAX_BODY = 1_700_000
MAX_TEXT = 300

app = FastAPI(title="Akhri Local", docs_url=None, redoc_url=None, openapi_url=None)
app.include_router(duo.router)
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
    return {"ok": True, "key": sarvam.has_key(), "ai": sarvam.working()}


def _lang(lang: str) -> str:
    if lang not in sarvam.LANGS:
        raise HTTPException(404, "Unknown language.")
    return lang


@app.get("/api/lang/{lang}")
async def words(lang: str):
    """The ready-made lines and screen text in one language."""
    return JSONResponse(WORDS.get(_lang(lang), {"lines": {}, "ui": {}}), headers={"Cache-Control": "public, max-age=3600"})


@app.get("/api/line/{line_id}")
async def line(line_id: str, request: Request, lang: str = "hinglish", saved: bool = False):
    """A ready-made line. Bulbul speaks it once, then it is served from disk. `saved` asks for a file that is already there, so it never costs credits."""
    _guard(line_limit, request)
    if line_id not in LINES or LINES[line_id]["who"] == "player":
        raise HTTPException(404, "Unknown line.")
    path = (AUDIO if _lang(lang) in ("hinglish", "hi-IN") else AUDIO / lang) / f"{line_id}.mp3"
    async with _line_locks.setdefault(f"{lang}/{line_id}", asyncio.Lock()):
        if not path.exists():
            if saved or LINES[line_id].get("device"):  # read by the browser for free until someone records it with make_audio.py
                raise HTTPException(404, "No recording yet.")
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


async def _hear_any(text: str, audio: UploadFile | None, lang: str) -> tuple[str, str]:
    """What was said and the language to answer in. People switch language mid-ride, so the menu choice is only a hint."""
    _lang(lang)
    if audio is None:
        said, found = text.strip()[:MAX_TEXT], ""
        if said.isascii() and len(said.split()) >= 3 and said not in TAPS:  # typed in English letters, so the script says nothing
            try:
                found = await sarvam.typed_language(said)
            except sarvam.SarvamError as e:
                log.warning("language not checked: %s", e)
        return said, spoken_language(said, lang, found, 1.0 if found else 0.0)
    clip, kind = await _clip(audio), audio.content_type or "audio/webm"
    said, found, sure = await sarvam.hear(clip, kind, "unknown")
    if found in NEAR.get(lang, ()):  # heard as the bigger neighbour, so listen again for the language they picked
        try:
            said = (await sarvam.hear(clip, kind, lang))[0] or said
        except sarvam.SarvamError as e:
            log.warning("kept the first hearing: %s", e)
    return said[:MAX_TEXT], spoken_language(said, lang, found, sure)


async def _english(said: str, lang: str) -> str:
    """Most of our pain words are in Hindi and English, so every other language is put into English first."""
    if lang in ("hinglish", "hi-IN", "en-IN") or not said:
        return ""
    try:
        return (await sarvam.translate(said, "en-IN", lang))[:MAX_TEXT]
    except sarvam.SarvamError as e:
        log.warning("no translation, Prism still checks for pain: %s", e)
        return ""


async def _into(text: str, lang: str) -> str:
    """English into one of the 12 smaller languages. Now and then the translator hands the English back, so ask once more. Empty if it fails."""
    for _ in range(2):
        try:
            out = clean_line(await sarvam.translate(text, lang, "en-IN"), 260)
        except sarvam.SarvamError as e:
            log.warning("no translation into %s: %s", lang, e)
            return ""
        if sum(c.isascii() for c in out if c.isalpha()) < sum(c.isalpha() for c in out) / 2:
            return out
    log.warning("the translator kept the English for %s", lang)
    return ""


async def _say(line_out: dict, who: str, lang: str) -> dict:
    """Voice is a bonus: if Bulbul fails, the text still goes back."""
    text, speech = clean_line(line_out.get("text")), clean_line(line_out.get("speech"))
    if not text:
        raise sarvam.SarvamError(502, "Empty reply")
    if lang in sarvam.BORROWED:
        there = await _into(text, lang)
        text, speech, lang = (there, there, lang) if there else (text, text, "en-IN")
    audio = None
    try:
        audio = base64.b64encode(await sarvam.speak(speech or text, who, lang)).decode()
    except sarvam.SarvamError as e:
        log.warning("voice skipped: %s", e)
    return {"text": text, "audio": audio}


async def _funniest(system: str, payload: dict) -> dict:
    """Sarvam 105B writes three comebacks and Prism picks the one Aunty says."""
    out = await sarvam.write_json(system + prompts.THREE, payload, "comebacks", prompts.LINES, max_tokens=600)
    lines = [x for x in out.get("lines") or [] if isinstance(x, dict) and clean_line(x.get("text"))][:3]
    if not lines:
        raise sarvam.SarvamError(502, "No comeback")
    if len(lines) == 1:
        return lines[0]
    try:
        a = await sarvam.decide({"situation": payload}, {"best": {**prompts.PICK_Q, "criteria": {f"line_{i}": clean_line(x["text"]) for i, x in enumerate(lines)}}})
        return lines[int(str((a.get("best") or {}).get("choice"))[-1])]
    except (sarvam.SarvamError, ValueError, IndexError):
        return lines[0]


def _pain(said: str, answers: dict) -> str:
    level = pain_level(said)
    if level == "none" and float((answers.get("pain") or {}).get("noul") or 0) >= 0.7:
        return "possible"
    return level


@app.post("/api/argue")
async def argue(request: Request, text: str = Form(""), audio: UploadFile | None = File(None), history: str = Form("[]"), gentle: bool = Form(False), squat: bool = Form(True), lang: str = Form("hinglish")):
    """Seat Fight: hear the excuse, check for pain, judge it, answer in Aunty's voice."""
    _guard(talk_limit, request)
    said, lang = await _hear_any(text, audio, lang)
    if not said:
        return {"heard": "", "pain": "none"}
    english = await _english(said, lang)
    if (pain := pain_level(f"{said} | {english}")) != "none":  # before any judging or joking
        return {"heard": said, "pain": pain}
    a = await sarvam.decide({"player_said": said, "player_said_english": english}, {"pain": prompts.PAIN_Q, "verdict": prompts.VERDICT_Q})
    if (pain := _pain(said, a)) != "none":
        return {"heard": said, "pain": pain}
    verdict, trust = verdict_from(a.get("verdict") or {})
    out = await _funniest(prompts.voice(prompts.AUNTY, lang, gentle), {"player_said": said, "verdict": verdict, "holding_squat": squat, "recent_dialogue": _history(history)})
    return {"heard": said, "pain": "none", "verdict": verdict, "trust": trust, "lang": lang, "reply": await _say(out, "aunty", lang)}


@app.post("/api/question")
async def question(request: Request, text: str = Form(""), audio: UploadFile | None = File(None), claims: str = Form("[]"), asked: str = Form(""), last: bool = Form(False), lang: str = Form("hinglish")):
    """Jhooth Pakda: compare the new answer with what the player said earlier in this ride."""
    _guard(talk_limit, request)
    said, lang = await _hear_any(text, audio, lang)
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
    return {"heard": said, "pain": "none", "result": result, "claim": claim if is_claim(claim["claim"]) and is_claim(said) and is_claim(english or said) else None, "lang": lang, "reply": await _say(out, "tc", lang)}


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


@app.post("/api/perform")
async def perform(request: Request, text: str = Form(""), audio: UploadFile | None = File(None), act: str = Form(""), station: str = Form(""), gentle: bool = Form(False), lang: str = Form("hinglish")):
    """A little acting job: announcer, hawker, flatterer, excuse maker, film hero. Prism grades it and a character reacts."""
    _guard(talk_limit, request)
    if act not in prompts.ACTS:
        raise HTTPException(404, "Unknown act.")
    said, lang = await _hear_any(text, audio, lang)
    if not said:
        return {"heard": "", "pain": "none"}
    english = await _english(said, lang)
    if (pain := pain_level(f"{said} | {english}")) != "none":
        return {"heard": said, "pain": pain}
    who, job = prompts.ACTS[act]
    a = await sarvam.decide({"job": job, "player_said": said, "player_said_english": english, "station": station[:40]}, {"pain": prompts.PAIN_Q, "grade": prompts.GRADE_Q})
    if (pain := _pain(said, a)) != "none":
        return {"heard": said, "pain": pain}
    grade = (a.get("grade") or {}).get("choice")
    grade = grade if grade in ("great", "okay", "weak") else "okay"
    out = await sarvam.write_json(prompts.voice(prompts.ACT[who] + prompts.ACT_REPLY, lang, gentle), {"job": job, "player_said": said, "station": station[:40], "grade": grade}, "act_line", prompts.LINE)
    return {"heard": said, "pain": "none", "grade": grade, "lang": lang, "reply": await _say(out, who, lang)}


@app.post("/api/talk")
async def talk(request: Request, text: str = Form(""), audio: UploadFile | None = File(None), ride: str = Form("{}"), history: str = Form("[]"), overheard: bool = Form(False), gentle: bool = Form(False), lang: str = Form("hinglish")):
    """Say anything, in any language, at any time. Aunty answers it, and does it if it was an order."""
    _guard(talk_limit, request)
    said, lang = await _hear_any(text, audio, lang)
    if sum(c.isalpha() for c in said) < 2:
        return {"heard": "", "pain": "none", "action": "ignore"}
    english = await _english(said, lang)
    if (pain := pain_level(f"{said} | {english}")) != "none":
        return {"heard": said, "pain": pain, "action": "none"}
    # Both run together to save a second. If Prism hears pain, the joke is thrown away unsaid.
    checked, out = await asyncio.gather(
        sarvam.decide({"player_said": said, "player_said_english": english}, {"pain": prompts.PAIN_Q}),
        sarvam.write_json(
            prompts.voice(prompts.TALK, lang, gentle),
            {"player_said": said, "player_said_english": english, "ride": _facts(ride), "recent_dialogue": _history(history), "overheard": overheard},
            "aunty_answer", prompts.TALK_LINE, temperature=0.4,
        ),
        return_exceptions=True,
    )
    if (pain := _pain(said, checked if isinstance(checked, dict) else {})) != "none":
        return {"heard": said, "pain": pain, "action": "none"}
    if isinstance(out, BaseException):
        if not isinstance(out, sarvam.SarvamError) or (action := command_from(f"{said} | {english}")) == "none":
            raise out
        return {"heard": said, "pain": "none", "action": action}  # an order still works without her voice
    action = out.get("action") if out.get("action") in prompts.TALK_LINE["action"]["enum"] else "none"
    if action == "ignore" and not overheard:
        action = "none"
    if action in ("ignore", "change"):  # a change is answered by /api/plan, which writes the new list
        return {"heard": said, "pain": "none", "action": action, "lang": lang}
    return {"heard": said, "pain": "none", "action": action, "lang": lang, "reply": await _say(out, "aunty", lang)}


@app.post("/api/roast")
async def roast(request: Request, moment: str = Form("station"), ride: str = Form("{}"), history: str = Form("[]"), gentle: bool = Form(False), lang: str = Form("hinglish")):
    """One fresh line about how the ride is really going."""
    _guard(talk_limit, request)
    out = await _funniest(prompts.voice(prompts.ROAST, _lang(lang), gentle), {"moment": "end" if moment == "end" else "station", "ride": _facts(ride), "already_said": _history(history)})
    return {"reply": await _say(out, "aunty", lang)}


@app.post("/api/plan")
async def plan(request: Request, text: str = Form(""), url: str = Form(""), current: str = Form("[]"),
               coach: bool = Form(False), minutes: int = Form(10), gear: str = Form(""), level: str = Form("normal"), lang: str = Form("hinglish")):
    """Read the player's words, a YouTube link, or their time and equipment, and propose a workout. They check and confirm it on the screen.

    This never calls Sarvam. The code reads the list. Gemini's free tier helps only where the code is stuck, or with a video."""
    _guard(talk_limit, request)
    _lang(lang)
    said, vid = text.strip()[:MAX_TEXT], video_id(url[:300]) or video_id(text[:MAX_TEXT])  # a link may also be pasted between the words
    if url.strip() and not vid:
        raise HTTPException(422, "That is not a YouTube link.")
    empty = {"heard": said, "pain": "none", "items": [], "notes": [], "changed": False}
    if (pain := pain_level(f"{said} | {gear[:100]}")) != "none":
        return {**empty, "pain": pain}
    if coach:
        items, notes, minutes, tools = coach_plan(f"{gear[:100]}, {said}", max(3, min(60, minutes)), level)
        return {**empty, "items": items, "notes": notes, "changed": True, "coach": {"minutes": minutes, "gear": tools}}
    now = [] if names_new_list(said) else _list(current)
    if now:
        return {**empty, **await _edited(said, now)}
    if vid and not read_list(said)[0]:  # a list they give counts for more than the video
        return {**empty, **await _from_video(vid, said, level)}
    return {**empty, **await _from_words(said, level)} if said else empty


async def _from_words(said: str, level: str = "normal") -> dict:
    """The code reads the list first. Gemini is asked only when something is left over, and its answer is checked the same way."""
    items, notes, rounds, problems = ground(said, *read_list(said))
    if problems and gemini.has_key():
        try:
            out = await gemini.ask(prompts.PLAN, {"player_said": said}, prompts.PLAN_LINE)
            if out.get("pain") is True:
                return {"pain": "possible"}
            second = ground(said, out.get("items"), out.get("unclear"))
            if second[0] and len(second[3]) <= len(problems):
                items, notes, rounds, _ = second
        except gemini.GeminiError as e:
            log.warning("kept the code's own reading: %s", e)
    if not items and (items := from_title(said, level)):  # "leg day" or "10 minute abs": a kind of workout, without exercises
        notes = [{"kind": "style", "said": said[:60]}]
    return {"items": items, "notes": notes, "rounds": rounds, "changed": bool(items)}


async def _from_video(vid: str, wish: str, level: str) -> dict:
    """Gemini watches the video. Without it only the title is known, so the workout is a guess, and the player is told."""
    title = await sarvam.video_title(vid)
    if gemini.has_key():
        try:
            out = await gemini.ask(prompts.VIDEO, {"player_said": wish}, prompts.VIDEO_LINE, video=vid)
            if items := clean_plan(out.get("items")):
                return {"items": items, "rounds": max(1, _rounds(out)), "video": title, "name": title[:40], "notes": [{"kind": "video", "said": title[:60]}], "changed": True}
        except gemini.GeminiError as e:
            log.warning("video not watched: %s", e)
    if not title:
        raise HTTPException(422, "YouTube did not give a title for that video.")
    items = from_title(title, level)
    return {"items": items, "rounds": 1, "video": title, "name": title[:40] if items else "", "notes": [{"kind": "title" if items else "not_workout", "said": title[:60]}], "changed": bool(items)}


async def _edited(said: str, now: list[dict]) -> dict:
    """A change to the list during the ride."""
    items, notes, rounds, problems = ground_edit(said, now, read_edit(said, now))
    if (problems or notes) and gemini.has_key():
        try:
            out = await gemini.ask(prompts.EDIT, {"player_said": said, "current_list": [{"number": n, **i} for n, i in enumerate(now, 1)]}, prompts.EDIT_LINE)
            if out.get("pain") is True:
                return {"pain": "possible"}
            second = ground_edit(said, now, out)
            if len(second[3]) <= len(problems):
                items, notes, rounds, _ = second
        except gemini.GeminiError as e:
            log.warning("kept the code's own reading: %s", e)
    return {"items": items, "notes": notes, "changed": items != now or bool(rounds), **({"rounds": rounds} if rounds else {})}


def _rounds(out: dict) -> int:
    try:
        return max(0, min(8, int(out.get("rounds") or 0)))
    except (TypeError, ValueError):
        return 0


def _list(raw: str) -> list[dict]:
    """The list the player has now, cleaned the same way as a new one, because it comes from the browser."""
    try:
        return clean_plan(json.loads(raw[:4000]))
    except ValueError:
        return []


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
    if action not in ("chai", "water", "express", "easier", "harder", "pause", "stop"):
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
async def english(request: Request, text: str = Form(""), lang: str = Form("hinglish")):
    """The best excuse, in English, for the scorecard."""
    _guard(talk_limit, request)
    said = text.strip()[:MAX_TEXT]
    spoken = spoken_language(said, _lang(lang))
    return {"text": await sarvam.translate(said, "en-IN", spoken if spoken in sarvam.BORROWED else "auto") if said else ""}


def _facts(raw: str) -> dict:
    """Live numbers from the ride. Short and flat, so nothing big can hide in them."""
    try:
        facts = json.loads(raw)
    except ValueError:
        return {}
    return {str(k)[:30]: v if isinstance(v, (int, float)) else str(v)[:60] for k, v in list(facts.items())[:36]} if isinstance(facts, dict) else {}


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
    sarvam.forget_outage()  # someone is checking right now, maybe just after a top-up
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


@lru_cache(maxsize=32)
def packed(file: Path) -> bytes:
    """A 3D model or tool at about half its size. Kept in memory, so each one is packed once."""
    return gzip.compress(file.read_bytes(), 9)


class Site(StaticFiles):
    """The built pages: /play is play.html, and files with a hash in their name never change."""

    async def get_response(self, path: str, scope):
        page = path not in ("", ".") and "." not in Path(path).name
        res = await super().get_response(f"{path}.html" if page else path, scope)
        if path.replace("\\", "/").startswith("_next/static/"):
            res.headers["cache-control"] = "public, max-age=31536000, immutable"
        elif path.replace("\\", "/").startswith(("landing/", "effekseer/", "story/")) and res.status_code == 200:  # the 3D files, effects and story voices: keep them for a day, then check for newer ones
            res.headers["cache-control"] = "public, max-age=86400, stale-while-revalidate=604800"
            if path.endswith((".glb", ".wasm", "effekseer.min.js")) and "gzip" in Headers(scope=scope).get("accept-encoding", "") and "range" not in Headers(scope=scope):
                keep = {k: v for k, v in res.headers.items() if k in ("cache-control", "etag", "last-modified")}
                res = Response(await asyncio.to_thread(packed, Path(res.path)), headers={**keep, "content-encoding": "gzip", "vary": "Accept-Encoding"}, media_type=res.media_type or res.headers.get("content-type"))
        return res


SITE = ROOT.parent / "frontend" / "out"
if SITE.is_dir():  # only after a STATIC_SITE build; on your own computer Next.js serves the pages
    app.mount("/", Site(directory=SITE, html=True))
