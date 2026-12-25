"""Pure rules. The code decides what happens in the game; the models only advise."""
from __future__ import annotations

import re
import time
from difflib import SequenceMatcher

# Emergencies end the ride. These never get an "it was just an excuse" button.
URGENT = [
    r"chest\s*(pain|hurt|tight)", r"(pain|tight\w*)\s+in\s+(my\s+)?chest", r"seen[ea]\s*(mein|me|main)?\s*(dard|dukh|jalan)",
    r"(सीने|छाती)\s*(में|मे)?\s*(दर्द|दुख|जलन)", r"chh?aati\s*(mein|me)?\s*(dard|dukh)",
    r"can'?t\s+breathe", r"cannot\s+breathe", r"trouble\s+breathing", r"sa+ns\s*(nahi|nahin|lene|phool)", r"(साँस|सांस)\s*(नहीं|लेने|फूल)",
    r"faint",  r"short\w*\s+(of|in)\s+breath", r"breathless", r"unable\s+to\s+breathe", r"(can'?t|cannot|not\s+able\s+to)\s+(catch|get)\s+(my\s+)?breath", r"chest\s+(is|feels)\s+(hurt|tight|pain|heav)", r"behosh", r"बेहोश", r"pass(ed|ing)?\s+out",
]
PAIN = [
    r"\bpain", r"\bhurt", r"\bdard\b", r"दर्द", r"\bdukh", r"दुख", r"दुःख", r"chakk?ar", r"चक्कर", r"dizz", r"\binjur", r"chot\b", r"चोट",
    r"moch\b", r"मोच", r"cramp", r"\bach(e|es|ing)\b", r"sprain", r"unwell", r"ulti\b", r"उल्टी", r"tabiyat", r"तबीयत", r"तबियत", r"nause",
]
# The 12 smaller languages. Translated back to English, "my chest hurts" became "tired of my job", so these are matched in the language itself.
URGENT += [
    r"(বুকু|বুকত).{0,20}(বিষ|দুখ)", r"উশাহ",  # Assamese
    r"(سینے|سینہ|چھاتی|چھاتس|سیٖنس).{0,20}(درد|تکلیف|جلن|دگ)", r"سانس", r"شاہ.{0,8}(یوان|کھسان)", r"بے\s?ہوش",  # Urdu, Kashmiri
    r"छाती.{0,20}(दुख|सूर|पी[डड़]|दर्द)", r"सास\s*(फेर्न|लिन)", r"(साँस|सांस).{0,12}(नहि|नइ)", r"साह्\s.{0,8}(नेई|नई)", r"साहु\s*(न|खणी)", r"बेहोस", r"उॿिका",  # Nepali, Maithili, Dogri, Sindhi
    r"हड्ड.{0,20}(दुख|दूख)", r"स्वास(?!्)", r"(वक्ष|हृदय).{0,20}(पी[डड़]|वेदना)", r"(?<!वि)श्वास", r"मूर्छ|मूर्च्छ",  # Konkani, Sanskrit
    r"बिखा.{0,20}(सायो|सानाय)", r"हां\s*लानो",  # Bodo
    r"ᱠᱚᱲᱟᱢ.{0,20}ᱦᱟᱹᱥ", r"ᱥᱟᱸᱦᱮᱫ", r"ꯊꯕꯥꯛ.{0,20}ꯅꯥ", r"(ꯁꯣꯔ|ꯁ꯭ꯋꯔ).{0,12}(ꯍꯣꯟ|ꯂꯧ)",  # Santali, Manipuri
]
PAIN += [
    r"বিষাই|বিষ কৰ", r"মূৰ.{0,8}ঘূৰ", r"درد|تکلیف|چکر|چوٹ|دگ\b|دگھ", r"घुंवळ|घुंवल", r"पी(ड़|ड़|डा|ड्य)", r"वेदना", r"भ्रमः|भ्रमम्|भ्रमति", r"सूरु", r"चकर",
    r"सायो|सानाय", r"गिदिं", r"ᱦᱟᱹᱥ", r"ᱵᱚᱦᱚᱜ.{0,10}(ᱵᱩᱡ|ᱟᱹᱪᱩᱨ)", r"ꯅꯥꯔ|ꯅꯥꯕ", r"ꯆꯔꯨꯝ",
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


_scripts = [
    ("pa-IN", "\u0a00-\u0a7f"), ("gu-IN", "\u0a80-\u0aff"), ("od-IN", "\u0b00-\u0b7f"), ("ta-IN", "\u0b80-\u0bff"), ("te-IN", "\u0c00-\u0c7f"),
    ("kn-IN", "\u0c80-\u0cff"), ("ml-IN", "\u0d00-\u0d7f"), ("sat-IN", "\u1c50-\u1c7f"), ("mni-IN", "\uabc0-\uabff\uaae0-\uaaff"),
]
# Scripts that several languages share: the detector picks between them, and the first one is the safe guess.
_shared = [
    ("\u0900-\u097f", ("hi-IN", "mr-IN", "ne-IN", "kok-IN", "sa-IN", "mai-IN", "doi-IN", "brx-IN", "sd-IN", "ks-IN")),
    ("\u0980-\u09ff", ("bn-IN", "as-IN", "mni-IN")),
    ("\u0600-\u06ff\u0750-\u077f", ("ur-IN", "ks-IN", "sd-IN")),
]
# What Saaras tends to call a smaller language. Someone who picked Dogri and is heard as Punjabi is speaking Dogri.
NEAR = {
    "as-IN": ("bn-IN",), "ur-IN": ("hi-IN",), "ne-IN": ("hi-IN",), "kok-IN": ("mr-IN", "hi-IN"), "ks-IN": ("ur-IN", "hi-IN", "pa-IN", "gu-IN"), "sd-IN": ("hi-IN", "pa-IN", "ur-IN"),
    "sa-IN": ("hi-IN", "mr-IN"), "sat-IN": ("bn-IN", "hi-IN"), "mni-IN": ("bn-IN",), "brx-IN": ("hi-IN", "as-IN"), "mai-IN": ("hi-IN", "ne-IN"), "doi-IN": ("hi-IN", "pa-IN"),
}


def spoken_language(text: str, chosen: str, detected: str = "", sure: float = 0.0) -> str:
    """Which language to answer in. The script settles most of it; where several languages share one, the detector and the menu choice decide."""
    if detected and detected in NEAR.get(chosen, ()):
        return chosen
    letters = len(re.findall(r"[^\W\d_]", text)) or 1
    for lang, chars in _scripts:
        if len(re.findall(f"[{chars}]", text)) / letters > 0.4:
            return lang
    for chars, langs in _shared:
        if not re.search(f"[{chars}]", text):
            continue
        if re.search("[ৰৱ]", text):  # two letters only Assamese has
            return "as-IN"
        hindi = chosen in ("hinglish", "hi-IN")
        if detected in langs and detected != "hi-IN" and sure >= (0.7 if hindi and detected in NEAR else 0.6):
            return detected
        if chosen in langs and not detected:
            return chosen
        if hindi and langs[0] in ("hi-IN", "ur-IN"):  # Hindi is sometimes written down in Urdu letters
            return chosen
        return langs[0] if detected != chosen else chosen
    if detected == "en-IN" and sure >= 0.8 and len(text.split()) >= 4:
        return "en-IN"
    return detected if sure >= 0.8 and detected not in ("", "hi-IN", "en-IN") else chosen


MOVES = {"march": (10, 60), "reach": (4, 20), "squat": (4, 20), "lunge": (4, 24), "punch": (6, 40)}
POSES = ("handles", "door", "pakad", "patli", "namaste")


def video_id(url: str) -> str:
    """Only the id is taken out of the link, so our server never opens an address a stranger typed."""
    m = re.search(r"(?:youtube\.com/(?:watch\?(?:[^#\s]*&)?v=|shorts/|embed/|live/)|youtu\.be/)([\w-]{11})(?![\w-])", url)
    return m.group(1) if m else ""


def clean_plan(items: object) -> list[dict]:
    """The model proposes a workout. Only moves the camera can count, in sensible amounts, get through."""
    out = []
    for i in items if isinstance(items, list) else []:
        move = i.get("use") if isinstance(i, dict) else None
        if move not in MOVES and move not in POSES:
            continue
        low, high = MOVES.get(move, (1, 1))
        try:
            reps = int(i.get("reps") or 10)
        except (TypeError, ValueError):
            reps = 10
        out.append({"asked": clean_line(i.get("asked"), 40), "use": move, "reps": max(low, min(high, reps))})
    return out[:8]


_commands = [
    ("stop", r"\bbas\b|बस\b|band kar|बंद कर|\bstop\b|\bquit\b|\bend\b"),
    ("easier", r"easy|easier|aasa+n|आसान|ईज़ी|इज़ी|\bkam\b|कम कर|slow(er| down)|too hard|dheere|धीरे|less|fewer"),
    ("harder", r"harder|hard kar|mushkil|मुश्किल|aur tez|और तेज़|और तेज|aur (do|zyada)|और (दो|ज़्यादा)|\bmore\b"),
    ("water", r"pa+ni|पानी|\bwater\b"),
    ("chai", r"cha+i|चाय|\btea\b|\bbreak\b"),
    ("express", r"express|एक्सप्रेस|fast|फ़ास्ट|फास्ट|\btez\b|तेज़|तेज"),
    ("pause", r"\bruk|रुक|रुको|pause|wait|hold on"),
]


def command_from(text: str) -> str:
    """The fallback when a command was typed, or when Dictate gives no action."""
    return next((name for name, words in _commands if re.search(words, text, re.I)), "none")


def said_it(said: str, wanted: str) -> float:
    """How close two lines are, 0 to 1, ignoring spaces, case and punctuation."""
    a, b = (re.sub(r"[\W_]+", "", t.casefold().replace("़", "")) for t in (said, wanted))
    if not a or not b:
        return 0.0
    if b in a:
        return 1.0
    return SequenceMatcher(None, a, b, autojunk=False).ratio()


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
