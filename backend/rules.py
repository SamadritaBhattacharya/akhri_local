"""Pure rules. The code decides what happens in the game; the models only advise."""
from __future__ import annotations

import re
import time

# Emergencies end the ride. These never get an "it was just an excuse" button.
URGENT = [
    r"chest\s*(pain|hurt|tight)", r"(pain|tight\w*)\s+in\s+(my\s+)?chest", r"seen[ea]\s*(mein|me|main)?\s*(dard|dukh|jalan)",
    r"(सीने|छाती)\s*(में|मे)?\s*(दर्द|दुख|जलन)", r"chh?aati\s*(mein|me)?\s*(dard|dukh)",
    r"can'?t\s+breathe", r"cannot\s+breathe", r"trouble\s+breathing", r"sa+ns\s*(nahi|nahin|lene|phool)", r"(साँस|सांस)\s*(नहीं|लेने|फूल)",
    r"faint", r"behosh", r"बेहोश", r"pass(ed|ing)?\s+out",
]
PAIN = [
    r"\bpain", r"\bhurt", r"\bdard\b", r"दर्द", r"\bdukh", r"दुख", r"दुःख", r"chakk?ar", r"चक्कर", r"dizz", r"\binjur", r"chot\b", r"चोट",
    r"moch\b", r"मोच", r"cramp", r"unwell", r"ulti\b", r"उल्टी", r"tabiyat", r"तबीयत", r"तबियत", r"nause",
]
_urgent = re.compile("|".join(URGENT), re.I)
_pain = re.compile("|".join(PAIN), re.I)


def pain_level(text: str) -> str:
    if _urgent.search(text):
        return "urgent"
    return "possible" if _pain.search(text) else "none"


def verdict_from(answer: dict) -> tuple[str, float]:
    """Prism's choice, softened to 'unsure' when it is not confident. Returns (verdict, trust 0..1)."""
    p = answer.get("probabilities") or {}
    good, mid = float(p.get("convinced") or 0), float(p.get("unsure") or 0)
    trust = max(0.0, min(1.0, good + mid * 0.5))
    choice = answer.get("choice")
    if choice not in ("convinced", "unsure", "rejected") or float(p.get(choice) or 0) < 0.45:
        choice = "unsure"
    return choice, trust


def is_contradiction(answer: dict) -> bool:
    """Speech to text can be wrong, so only a confident contradiction costs the player anything."""
    p = answer.get("probabilities") or {}
    return answer.get("choice") == "contradiction" and float(p.get("contradiction") or 0) >= 0.75


_no_claim = re.compile(r"forg[oe]t|don'?t (know|remember)|does not (know|remember)|doesn'?t (know|remember)|not sure|unknown|yaad nah|pata nah|याद नह|पता नह", re.I)


def is_claim(text: str) -> bool:
    """"I forgot" is not a story, so it can never be used to call the player a liar later."""
    return bool(text) and not _no_claim.search(text)


def clean_line(text: object, limit: int = 180) -> str:
    return re.sub(r"\s+", " ", str(text or "")).strip().strip('"')[:limit]


class RateLimiter:
    """In memory, per process. Enough to stop a shared link from draining the credits."""

    def __init__(self, limit: int, window_s: float = 60.0):
        self.limit, self.window = limit, window_s
        self.hits: dict[str, tuple[int, float]] = {}

    def allow(self, ip: str, now: float | None = None) -> bool:
        now = time.monotonic() if now is None else now
        self.hits = {k: v for k, v in self.hits.items() if v[1] > now}
        count, reset = self.hits.get(ip, (0, now + self.window))
        self.hits[ip] = (count + 1, reset)
        return count < self.limit
