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
from rules import NEAR, RateLimiter, clean_line, clean_plan, fit_time, minutes_in, names_new_list, command_from, is_claim, is_contradiction, pain_level, said_it, spoken_language, verdict_from, video_id
from workout import ground, ground_edit, read_list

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
async def plan(request: Request, text: str = Form(""), audio: UploadFile | None = File(None), url: str = Form(""), current: str = Form("[]"), speak: bool = Form(False),
               coach: bool = Form(False), minutes: int = Form(10), gear: str = Form(""), level: str = Form("normal"), lang: str = Form("hinglish")):
    """The player's own list, a change to it, or a favourite YouTube video, turned into moves the camera can count. With `coach`, their time and equipment become sets."""
    _guard(talk_limit, request)
    if audio is not None:
        said, lang = await _hear_any(text, audio, lang)
    else:  # a typed list is mostly numbers and gym words, which the language check takes for almost anything
        said = text.strip()[:MAX_TEXT]
        lang = spoken_language(said, _lang(lang))
    vid = video_id(url[:300])
    if url.strip() and not vid:
        raise HTTPException(422, "That is not a YouTube link.")
    title = await sarvam.video_title(vid) if vid else ""
    if vid and not title and not said:
        raise HTTPException(422, "YouTube did not give a title for that video.")
    if not said and not title and not coach:
        return {"heard": "", "pain": "none", "items": []}
    english = await _english(said, lang)
    if (pain := pain_level(f"{said} | {gear[:100]} | {english}")) != "none":
        return {"heard": said, "pain": pain, "items": []}
    if coach:
        return await _coach(said, max(3, min(60, minutes)), gear[:100], level[:10], lang)
    now = _list(current)
    if now and await _new_list(said, english, now):
        now = []
    if title and read_list(said)[0]:  # what they said comes before the video
        title = ""
    out, items, notes, rounds, changed = await _checked(said, english, title, now, lang)
    done = {"heard": said, "pain": "none", "video": title, "name": clean_line(out.get("name"), 40), "items": items, "notes": notes, "changed": changed, "lang": lang, **({"rounds": rounds} if rounds else {})}
    if speak and items and changed:
        return {**done, "reply": await _say(out, "aunty", lang)}
    return {**done, "line": await _shown(out, lang) if changed else ""}


async def _checked(said: str, english: str, title: str, now: list[dict], lang: str) -> tuple[dict, list[dict], list[dict], int, bool]:
    """Ask 105B, check its answer against the player's own words, and let it repair a wrong answer once."""
    system, name, shape = (prompts.EDIT, "workout_change", prompts.EDIT_LINE) if now else (prompts.PLAN, "workout", prompts.PLAN_LINE)
    ask = {"player_said": said, **({"player_said_english": english, "current_list": [{"number": n, **i} for n, i in enumerate(now, 1)]} if now else {"video_title": title})}
    best = None
    for _ in range(2):
        try:
            out = await sarvam.write_json(prompts.voice(system, lang), ask, name, shape, max_tokens=1800, temperature=0.1)
        except sarvam.SarvamError as e:
            if best:
                break
            if now or title:
                raise
            log.warning("read the list without the AI: %s", e)
            items, notes, rounds, _problems = ground(said, *read_list(said))
            return {}, items, [{"kind": "no_ai", "said": ""}, *notes], rounds, bool(items)
        if title:  # nothing was said, so there are no words to check the list against
            return out, clean_plan(out.get("items")), [], _rounds(out), True
        items, notes, rounds, problems = ground_edit(said, now, out, english) if now else ground(said, out.get("items"), out.get("unclear"), english)
        changed = items != now or bool(rounds) if now else bool(items)
        if best is None or len(problems) < best[0]:
            best = (len(problems), (out, items, notes, rounds, changed))
        if not problems:
            break
        ask = {**ask, "problems": problems[:8], "last_answer": {k: out.get(k) for k in ("items", "remove", "change", "add") if out.get(k)}}
    return best[1]


async def _shown(out: dict, lang: str) -> str:
    """Her line for the screen only."""
    line = clean_line(out.get("text"))
    return await _into(line, lang) or line if line and lang in sarvam.BORROWED else line


def _rounds(out: dict) -> int:
    try:
        return max(0, min(8, int(out.get("rounds") or 0)))
    except (TypeError, ValueError):
        return 0


async def _new_list(said: str, english: str, now: list[dict]) -> bool:
    """Prism decides between a new workout and a change to this one. 105B gave a different answer each time."""
    if names_new_list(english or said):
        return True
    try:
        a = await sarvam.decide({"player_said": said, "player_said_english": english, "current_list": [i["asked"] for i in now]}, {"kind": prompts.NEW_LIST_Q})
    except sarvam.SarvamError as e:
        log.warning("kept the old list: %s", e)
        return False
    return (a.get("kind") or {}).get("choice") == "new_list"


def _list(raw: str) -> list[dict]:
    """The list the player has now, cleaned the same way as a new one, because it comes from the browser."""
    try:
        return clean_plan(json.loads(raw[:4000]))
    except ValueError:
        return []


async def _coach(said: str, minutes: int, gear: str, level: str, lang: str) -> dict:
    """The code reads the minutes and fits the sets into them; the model only picks the exercises."""
    minutes = minutes_in(said) or minutes
    out = await sarvam.write_json(prompts.voice(prompts.COACH, lang), {"player_said": said, "minutes": minutes, "equipment": gear or said or "none", "level": level}, "coach_plan", prompts.COACH_LINE, max_tokens=1800, temperature=0.4)
    items = clean_plan(out.get("items"), coach=True)
    return {"heard": said, "pain": "none", "name": clean_line(out.get("name"), 40), "items": fit_time(items, minutes) if items else [], "lang": lang, "coach": {"minutes": minutes, "gear": clean_line(out.get("equipment"), 60)}, "line": await _shown(out, lang)}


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
