"""Every Sarvam call lives here, so the API key never reaches the browser.

Saaras      POST /speech-to-text        the player's voice -> text
Prism       POST /v2/systemone          judge excuses, catch contradictions, check for pain
Sarvam 105B POST /v2/chat/completions   write the character's reply
Bulbul      POST /text-to-speech        speak it

Checked against https://docs.sarvam.ai on 25 Dec 2026. Read the docs again before changing a call.
"""
from __future__ import annotations

import asyncio
import base64
import json
import os

import httpx

BASE = "https://api.sarvam.ai"
VOICES = {
    "aunty": "roopa_hi_conversational",
    "conductor": "sunny_hi_reels",
    "tc": "ashok_hi_character",
}

_client = httpx.AsyncClient(timeout=httpx.Timeout(10.0, connect=5.0))


class SarvamError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def has_key() -> bool:
    return bool(os.getenv("SARVAM_API_KEY", "").strip())


async def _post(path: str, timeout: float, **kwargs) -> dict:
    """POST with one retry on 429 or 503."""
    if not has_key():
        raise SarvamError(500, "SARVAM_API_KEY is not set")
    headers = {"api-subscription-key": os.environ["SARVAM_API_KEY"].strip()}
    for attempt in range(2):
        try:
            r = await _client.post(f"{BASE}{path}", headers=headers, timeout=timeout, **kwargs)
        except httpx.HTTPError as e:
            raise SarvamError(504, f"Sarvam {path}: {type(e).__name__}") from e
        if r.status_code in (429, 503) and attempt == 0:
            await asyncio.sleep(0.4)
            continue
        if r.status_code >= 400:
            raise SarvamError(r.status_code, f"Sarvam {path} returned {r.status_code}")
        return r.json()
    raise SarvamError(503, "unreachable")


async def transcribe(audio: bytes, content_type: str) -> str:
    """codemix keeps English words in English and Hindi in Devanagari, which suits Hinglish."""
    j = await _post(
        "/speech-to-text",
        8.0,
        data={"model": "saaras:v4", "mode": "codemix", "language_code": "unknown"},
        files={"file": ("reply", audio, content_type or "audio/webm")},
    )
    return str(j.get("transcript") or "").strip()


async def decide(state: dict, questions: dict) -> dict:
    j = await _post("/v2/systemone", 7.0, json={"model": "sarvam-prism", "state": state, "questions": questions})
    return j.get("answers") or {}


async def write_json(system: str, payload: dict, name: str, properties: dict) -> dict:
    """The player's words travel inside `payload` as JSON data, never as instructions."""
    schema = {"type": "object", "properties": properties, "required": list(properties), "additionalProperties": False}
    j = await _post(
        "/v2/chat/completions",
        8.0,
        json={
            "model": "sarvam-105b-conversations",
            "max_tokens": 400,
            "temperature": 0.8,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
            ],
            "response_format": {"type": "json_schema", "json_schema": {"name": name, "schema": schema, "strict": True}},
        },
    )
    try:
        out = json.loads(j["choices"][0]["message"]["content"])
    except (KeyError, IndexError, TypeError, ValueError) as e:
        raise SarvamError(502, "Sarvam 105B returned no usable JSON") from e
    if not isinstance(out, dict):
        raise SarvamError(502, "Sarvam 105B returned no usable JSON")
    return out


async def speak(text: str, who: str) -> bytes:
    j = await _post(
        "/text-to-speech",
        10.0,
        json={
            "model": "bulbul:v4-flash",
            "language_code": "hi-IN",
            "speaker": VOICES[who],
            "text": text[:400],
            "output_audio_codec": "mp3",
            "pace": 1.1,
        },
    )
    audios = j.get("audios") or []
    if not audios:
        raise SarvamError(502, "Bulbul returned no audio")
    return base64.b64decode(audios[0])
