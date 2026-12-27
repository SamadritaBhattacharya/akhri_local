"""Google Gemini's free tier, only for building a workout: a list the code cannot read, or a YouTube video. Optional: without GEMINI_API_KEY the code works alone.

Checked against https://ai.google.dev/gemini-api/docs/interactions on 27 Dec 2026. Sarvam is never used for this job.
"""
from __future__ import annotations

import json
import os

import httpx

URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
_client = httpx.AsyncClient()


class GeminiError(Exception):
    pass


def has_key() -> bool:
    return bool(os.getenv("GEMINI_API_KEY", "").strip())


async def ask(system: str, payload: dict, properties: dict, video: str = "") -> dict:
    """One question, one JSON answer. `video` is a YouTube id. The player's words travel as data, never as instructions."""
    if not has_key():
        raise GeminiError("GEMINI_API_KEY is not set")
    parts: list[dict] = [{"type": "text", "text": json.dumps(payload, ensure_ascii=False)}]
    if video:
        parts.append({"type": "video", "uri": f"https://www.youtube.com/watch?v={video}", "processing": "auto"})
    body = {
        "model": os.getenv("GEMINI_MODEL", "").strip() or "gemini-4-hydrogen",
        "system_instruction": system,
        "input": parts,
        "response_format": {"type": "text", "mime_type": "application/json", "schema": {"type": "object", "properties": properties, "required": list(properties)}},
        "store": False,
    }
    try:
        r = await _client.post(URL, headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"].strip()}, json=body, timeout=60.0 if video else 12.0)
        if r.status_code != 200:
            raise GeminiError(f"Gemini returned {r.status_code}")
        text = "".join(c.get("text", "") for s in r.json().get("steps") or [] if s.get("type") == "model_output" for c in s.get("content") or [] if c.get("type") == "text")
        out = json.loads(text)
    except (httpx.HTTPError, ValueError, AttributeError, TypeError) as e:
        raise GeminiError(f"Gemini gave no usable answer: {type(e).__name__}") from e
    if not isinstance(out, dict):
        raise GeminiError("Gemini gave no usable answer")
    return out
