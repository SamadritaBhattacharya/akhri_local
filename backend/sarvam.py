"""Every Sarvam call lives here, so the API key never reaches the browser.

Saaras      POST /speech-to-text        the player's voice -> text
Prism       POST /v2/systemone          judge excuses, catch contradictions, check for pain
Sarvam 105B POST /v2/chat/completions   write the character's reply
Bulbul      POST /text-to-speech        speak it
Mayura      POST /translate             lines and screens in other languages, English for the pain check
Translate   POST /translate             sarvam-translate: health text, and the 12 languages Mayura does not know
Language ID POST /text-lid              which language a typed line in English letters is in
Dictate     POST /v2/dictate            a spoken order or command -> a small JSON action
Document AI POST /doc-ai/v1/job/extract from and to on a real train ticket

Checked against https://docs.sarvam.ai on 26 Dec 2026. Read the docs again before changing a call.
"""
from __future__ import annotations

import asyncio
import base64
import json
import os
import time
import unicodedata

import httpx

BASE = "https://api.sarvam.ai"
# Speaker names are copied from the Bulbul v4 Flash list in the docs. Never guess one.
_HI = {"aunty": "roopa_hi_conversational", "conductor": "sunny_hi_reels", "tc": "ashok_hi_character", "announcer": "shreya_hi_news"}
VOICES = {
    "hinglish": _HI,
    "hi-IN": _HI,
    "en-IN": {"aunty": "aparna_en_companion", "conductor": "ashwin_en_sports_energetic", "tc": "dev_en_conversational", "announcer": "ishita_en_customer"},
    "mr-IN": {"aunty": "ishita_mr_conversational", "conductor": "nilesh_mr_conversation", "tc": "mukul_mr_stories", "announcer": "neha_mr_narration"},
    "ta-IN": {"aunty": "thenmozhi_ta_customer", "conductor": "aravind_ta_ads", "tc": "aravind_ta_suspense", "announcer": "meenakshi_ta_narration"},
    "te-IN": {"aunty": "kavitha_te_conversation", "conductor": "venkat_te_narration", "tc": "srinath_te_customer", "announcer": "lavanya_te_narration"},
    "bn-IN": {"aunty": "roopa_bn_conversational", "conductor": "arnab_bn_conversation", "tc": "bimal_bn_suspense", "announcer": "roopa_bn_conversational"},
    "gu-IN": {"aunty": "pooja_gu_conversational", "conductor": "bhavik_gu_conversation", "tc": "bhavik_gu_conversation", "announcer": "pooja_gu_customer"},
    "kn-IN": {"aunty": "chaitra_kn_conversation", "conductor": "chetan_kn_conversation", "tc": "darshan_kn_customer", "announcer": "chaitra_kn_narration"},
    "ml-IN": {"aunty": "anagha_ml_companion", "conductor": "midhun_ml_companion", "tc": "sreejith_ml_customer", "announcer": "nimisha_ml_companion"},
    "pa-IN": {"aunty": "harpreet_pa_narration", "conductor": "anand_pa_conversation", "tc": "jaspal_pa_banking", "announcer": "harpreet_pa_narration"},
    "od-IN": {"aunty": "ipsita_or_customer", "conductor": "manas_or_customer", "tc": "niranjan_or_companion", "announcer": "snigdha_or_customer"},
}
# Bulbul speaks 11 languages. For the other 12 the closest native voice reads the line, which Saaras could still understand when we tested it.
BORROWED = {"as-IN": "bn-IN", "kok-IN": "mr-IN", **dict.fromkeys(("ur-IN", "ne-IN", "ks-IN", "sd-IN", "sa-IN", "sat-IN", "mni-IN", "brx-IN", "mai-IN", "doi-IN"), "hi-IN")}
VOICES |= {lang: VOICES[near] for lang, near in BORROWED.items()}
LANGS = {
    "hinglish": "Hinglish", "hi-IN": "Hindi", "en-IN": "Indian English", "mr-IN": "Marathi", "ta-IN": "Tamil", "te-IN": "Telugu",
    "bn-IN": "Bengali", "gu-IN": "Gujarati", "kn-IN": "Kannada", "ml-IN": "Malayalam", "pa-IN": "Punjabi", "od-IN": "Odia",
    "as-IN": "Assamese", "ur-IN": "Urdu", "ne-IN": "Nepali", "kok-IN": "Konkani (Devanagari script)", "ks-IN": "Kashmiri (Perso-Arabic script)", "sd-IN": "Sindhi (Devanagari script)",
    "sa-IN": "simple spoken Sanskrit", "sat-IN": "Santali (Ol Chiki script)", "mni-IN": "Manipuri (Meitei Mayek script)", "brx-IN": "Bodo (Devanagari script)", "mai-IN": "Maithili", "doi-IN": "Dogri (Devanagari script)",
}
TERMS = ["Churchgate", "Dadar", "Bandra", "Andheri", "Borivali", "Virar", "Aunty", "seat", "ticket", "chai", "express"]


def code(lang: str) -> str:
    """Hinglish is our own option. Sarvam calls it hi-IN."""
    return "hi-IN" if lang == "hinglish" else lang


_client = httpx.AsyncClient(timeout=httpx.Timeout(10.0, connect=5.0))


class SarvamError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def has_key() -> bool:
    return bool(os.getenv("SARVAM_API_KEY", "").strip())


REFUSED = (401, 402, 403)  # no credits, or a wrong key
_refused: tuple[int, float] | None = None  # the last refusal, and when


def forget_outage() -> None:
    global _refused
    _refused = None


def working() -> bool:
    """False when Sarvam refused us in the last half hour. Free to ask, because it calls nobody."""
    return has_key() and not (_refused and time.monotonic() - _refused[1] < 1800)


async def _call(method: str, path: str, timeout: float, **kwargs) -> dict:
    """One request, with one retry on 429 or 503."""
    if not has_key():
        raise SarvamError(500, "SARVAM_API_KEY is not set")
    global _refused
    if _refused and time.monotonic() - _refused[1] < 20:  # answer at once instead of making every player wait for the same refusal
        raise SarvamError(_refused[0], f"Sarvam {path} not asked: it returned {_refused[0]} a moment ago")
    headers = {"api-subscription-key": os.environ["SARVAM_API_KEY"].strip()}
    for attempt in range(2):
        try:
            r = await _client.request(method, f"{BASE}{path}", headers=headers, timeout=timeout, **kwargs)
        except httpx.HTTPError as e:
            raise SarvamError(504, f"Sarvam {path}: {type(e).__name__}") from e
        if r.status_code in (429, 503) and attempt == 0:
            await asyncio.sleep(0.4)
            continue
        if r.status_code in REFUSED:
            _refused = (r.status_code, time.monotonic())
        if r.status_code >= 400:
            raise SarvamError(r.status_code, f"Sarvam {path} returned {r.status_code}")
        _refused = None
        return r.json()
    raise SarvamError(503, "unreachable")


async def _post(path: str, timeout: float, **kwargs) -> dict:
    return await _call("POST", path, timeout, **kwargs)


async def hear(audio: bytes, content_type: str, lang: str = "hinglish", terms: list[str] | None = None, mode: str = "codemix") -> tuple[str, str, float]:
    """The words, the language Saaras heard and how sure it is. `unknown` lets it work the language out.

    codemix keeps English words in English, which suits how people really talk. transcribe keeps one script, which suits comparing."""
    j = await _post(
        "/speech-to-text",
        10.0,
        data={
            "model": "saaras:v4",
            "mode": mode,
            "language_code": "unknown" if lang in ("hinglish", "unknown") else code(lang),
            "keyterms": json.dumps([t[:64] for t in [*(terms or []), *TERMS]], ensure_ascii=False),
        },
        files={"file": ("reply", audio, content_type or "audio/webm")},
    )
    return str(j.get("transcript") or "").strip(), str(j.get("language_code") or ""), float(j.get("language_probability") or 0)


async def transcribe(audio: bytes, content_type: str, lang: str = "hinglish", terms: list[str] | None = None, mode: str = "codemix") -> str:
    return (await hear(audio, content_type, lang, terms, mode))[0]


async def translate(text: str, target: str, source: str = "auto", formal: bool = False) -> str:
    """Mayura for how people talk; Sarvam Translate for text that must stay formal and exact, and for languages Mayura does not know."""
    formal = formal or target in BORROWED or source in BORROWED
    body = {"input": text[:1000], "source_language_code": source, "target_language_code": target}
    body |= {"model": "sarvam-translate:v1", "mode": "formal"} if formal else {"model": "mayura:v1", "mode": "modern-colloquial" if target == "en-IN" else "classic-colloquial"}
    j = await _post("/translate", 12.0, json=body)
    return str(j.get("translated_text") or "").strip()


async def typed_language(text: str) -> str:
    """"ami koto point peyechi" is Bengali, even in English letters."""
    return str((await _post("/text-lid", 5.0, json={"input": text[:1000]})).get("language_code") or "")


async def dictate(audio: bytes, content_type: str, lang: str, output_rules: str) -> tuple[str, dict]:
    """What was said, and the JSON that `output_rules` asked for."""
    data = {"output_rules": output_rules, "mode": "codemix"}
    if lang != "hinglish":
        data["language_code"] = "or-IN" if lang == "od-IN" else code(lang)  # Dictate has its own code for Odia
    j = await _post("/v2/dictate", 10.0, data=data, files={"file": ("command", audio, content_type or "audio/webm")})
    try:
        out = json.loads((j.get("output") or {}).get("text") or "{}")
    except ValueError:
        out = {}
    return str(j.get("transcript") or "").strip(), out if isinstance(out, dict) else {}


async def extract(image: bytes, content_type: str, schema: dict) -> dict:
    """Read a few named fields from a photo. The job is polled here so the browser makes one call."""
    name = "ticket.png" if content_type == "image/png" else "ticket.jpg"
    j = await _post("/doc-ai/v1/job/extract", 20.0, data={"schema": json.dumps(schema), "language": "en-IN"}, files={"file": (name, image, content_type)})
    job = str(j.get("job_id") or "")
    for _ in range(20):
        await asyncio.sleep(2)
        status = (await _call("GET", f"/doc-ai/v1/job/{job}/status", 8.0)).get("status")
        if status in ("completed", "partially_completed"):
            return (await _call("GET", f"/doc-ai/v1/job/{job}/results", 8.0)).get("result") or {}
        if status in ("failed", "rejected"):
            raise SarvamError(502, f"Document AI job {status}")
    raise SarvamError(504, "Document AI took too long")


async def video_title(video_id: str) -> str:
    """YouTube's public oEmbed page gives a title without a key. The video itself is never watched."""
    try:
        r = await _client.get("https://www.youtube.com/oembed", params={"url": f"https://www.youtube.com/watch?v={video_id}", "format": "json"}, timeout=6.0)
        return str(r.json().get("title") or "")[:150] if r.status_code == 200 else ""
    except (httpx.HTTPError, ValueError, AttributeError):
        return ""


async def decide(state: dict, questions: dict) -> dict:
    j = await _post("/v2/systemone", 7.0, json={"model": "sarvam-prism", "state": state, "questions": questions})
    return j.get("answers") or {}


def _json(text: str) -> dict:
    """Read the reply. One that was cut off after a finished value is closed and kept."""
    try:
        return json.loads(text)
    except ValueError:
        return json.loads(text.rstrip().rstrip(",") + "}")


async def write_json(system: str, payload: dict, name: str, properties: dict, max_tokens: int = 400, temperature: float = 0.8) -> dict:
    """The player's words travel inside `payload` as JSON data, never as instructions."""
    schema = {"type": "object", "properties": properties, "required": list(properties), "additionalProperties": False}
    body = {
        "model": "sarvam-105b-conversations",
        "max_tokens": max_tokens,
        "temperature": temperature,
        "messages": [
            {"role": "system", "content": f"{system} Answer with compact JSON on one line."},
            {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
        ],
        "response_format": {"type": "json_schema", "json_schema": {"name": name, "schema": schema, "strict": True}},
    }
    for _ in range(2):  # now and then a reply is not valid JSON, so ask once more
        j = await _post("/v2/chat/completions", 8.0 if max_tokens <= 600 else 40.0, json=body)
        try:
            out = _json(j["choices"][0]["message"]["content"])
        except (KeyError, IndexError, TypeError, ValueError):
            continue
        if isinstance(out, dict):
            return out
    raise SarvamError(502, "Sarvam 105B returned no usable JSON")


_OL_CHIKI = dict(zip("ᱚᱛᱜᱝᱞᱟᱠᱡᱢᱣᱤᱥᱦᱧᱨᱩᱪᱫᱬᱭᱮᱯᱰᱱᱲᱳᱴᱵᱶᱷ", "अ त ग ं ल आ क ज म व इ स ह ञ र उ च द ण य ए प ड न ड़ ओ ट ब व ह".split()))
_SIGNS = {"आ": "ा", "इ": "ि", "उ": "ु", "ए": "े", "ओ": "ो", "अ": ""}
_BREATHY = dict(zip("कगचजटडतदपब", "खघछझठढथधफभ"))


def by_sound(text: str) -> str:
    """Santali's own letters spelled in Devanagari, because Bulbul refuses Ol Chiki."""
    out, after_consonant = "", False
    for ch in text:
        new = _OL_CHIKI.get(ch)
        if new is None:
            if ch in "ᱹᱺᱸᱻᱼᱽ":  # marks that colour a vowel
                out += "ं" if ch in "ᱸᱺ" else ""
                continue
            out, after_consonant = out + ("।" if ch in "᱾᱿" else ch), False
        elif new in _SIGNS:
            out, after_consonant = out + (_SIGNS[new] if after_consonant else new), False
        elif new == "ं":
            out, after_consonant = out + new, False
        else:
            if ch == "ᱷ" and after_consonant and out[-1] in _BREATHY:
                out = out[:-1] + _BREATHY[out[-1]]
            else:
                out += new
            after_consonant = True
    return out


def voiced(text: str, lang: str) -> str:
    """Bulbul also refuses the digits of some scripts, so a borrowed voice always gets plain ones."""
    if lang not in BORROWED:
        return text
    text = "".join(str(unicodedata.digit(c)) if c.isdigit() else c for c in text)
    if lang == "mni-IN":
        return f"{text} ।"  # with Manipuri letters alone Bulbul says it knows none of them
    return by_sound(text) if lang == "sat-IN" else text


async def speak(text: str, who: str, lang: str = "hinglish") -> bytes:
    j = await _post(
        "/text-to-speech",
        10.0,
        json={
            "model": "bulbul:v4-flash",
            "language_code": code(BORROWED.get(lang, lang)),
            "speaker": VOICES[lang][who],
            "text": voiced(text, lang)[:400],
            "output_audio_codec": "mp3",
            "pace": 1.1,
        },
    )
    audios = j.get("audios") or []
    if not audios:
        raise SarvamError(502, "Bulbul returned no audio")
    return base64.b64decode(audios[0])
