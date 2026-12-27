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
# The larger languages, so a workout can be checked without a translator.
URGENT += [
    r"(நெஞ்சு|மார்பு).{0,20}வலி", r"(ఛాతీ|గుండె).{0,20}(నొప్పి|మంట)", r"ಎದೆ.{0,20}(ನೋವು|ನೋಯ)", r"(നെഞ്ച|മാറ).{0,20}വേദന", r"છાતી.{0,20}(દુખ|દુઃખ|દર્દ)", r"বুকে.{0,20}(ব্যথা|ব্যাথা|যন্ত্রণা)",
    r"ਛਾਤੀ.{0,20}(ਦਰਦ|ਪੀੜ|ਦੁਖ)", r"ଛାତି.{0,20}(ଯନ୍ତ୍ରଣା|କଷ୍ଟ|ବିନ୍ଧ)",
]
PAIN += [r"வலி(?!மை)", r"தலை.{0,4}சுற்ற", r"నొప్పి", r"ನೋವು|ನೋಯ", r"വേദന", r"દુખ|દુઃખ|દર્દ", r"ব্যথা|ব্যাথা|যন্ত্রণা", r"ਦਰਦ|ਪੀੜ|ਦੁਖ", r"ଯନ୍ତ୍ରଣା|ବିନ୍ଧ"]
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


# The most reps one step may have, and about how many seconds one rep takes.
MOVES = {"march": (100, 1.0), "reach": (40, 2.5), "squat": (40, 3.0), "lunge": (40, 3.0), "punch": (80, 1.2), "jump": (30, 1.5)}
HOLDS = {"sit": 120, "plank": 120}  # the longest hold in seconds
TIMED = 300  # the longest a move such as marching may go on by the clock
POSES = ("handles", "door", "pakad", "patli", "namaste")


def video_id(url: str) -> str:
    """Only the id is taken out of the link, so our server never opens an address a stranger typed."""
    m = re.search(r"(?i:youtube(?:-nocookie)?\.com/(?:watch\?(?:[^#\s]*&)?v=|watch/|shorts/|embed/|live/|v/)|youtu\.be/)([\w-]{11})(?![\w-])", url)
    return m.group(1) if m else ""


def _whole(value: object, low: int, high: int, usual: int) -> int:
    try:
        return max(low, min(high, int(value)))  # type: ignore[call-overload]
    except (TypeError, ValueError):
        return usual


def clean_plan(items: object, coach: bool = False) -> list[dict]:
    """The model proposes a workout. Only moves the camera can count get through. The player's own numbers stay as they said them: 4 means 4."""
    out = []
    for i in items if isinstance(items, list) else []:
        use = i.get("use") if isinstance(i, dict) else None
        if use not in MOVES and use not in HOLDS and use not in POSES:
            continue
        seconds, sets = _whole(i.get("seconds"), 0, 600, 0), _whole(i.get("sets"), 1, 6, 1)
        item = {"asked": clean_line(i.get("asked"), 40), "use": use, "reps": 1}
        if use in MOVES:
            most = MOVES[use][0]
            reps = _whole(i.get("reps"), 0, most, 0)
            item["reps"] = reps or (0 if seconds else 10)
            if seconds and not reps:  # "30 seconds of marching" goes by the clock, so there are no reps to reach
                item["seconds"] = min(TIMED, seconds)
        elif use in HOLDS:
            item["seconds"] = min(HOLDS[use], seconds or 15)
        elif seconds > 2:
            item["seconds"] = min(60, seconds)
        if sets > 1:
            item["sets"] = sets
        if coach or i.get("rest"):
            item["rest"] = _whole(i.get("rest"), 10, 60, 25) if coach else _whole(i.get("rest"), 5, 180, 25)
        out.append(item)
    return out[:12]


def plan_seconds(items: list[dict]) -> float:
    return sum((i["reps"] * MOVES[i["use"]][1] if i["use"] in MOVES and i["reps"] else i.get("seconds", 2) + 6) * i.get("sets", 1) + i.get("rest", 8) * i.get("sets", 1) for i in items)


AROUND = 210  # warm-up, stations, the two arguments and the cool-down


def fit_time(items: list[dict], minutes: int) -> list[dict]:
    """The model is bad at adding up time, so sets are added or taken away here until the workout fits the minutes the player has.
    Three exercises done two or three times beat six done once, so whole exercises go before the second set does."""
    room = max(minutes * 60 - AROUND, minutes * 60 * 0.35)
    items = [{**i, "sets": max(2, i.get("sets", 1))} for i in items]
    for fewest_sets, fewest_items in ((3, 9), (3, 4), (2, 4), (2, 3), (2, 2), (1, 2)):
        while len(items) > fewest_items and plan_seconds(items) > room * 1.1:
            items.pop()
        while plan_seconds(items) > room * 1.1 and max(i["sets"] for i in items) > fewest_sets:
            max(items, key=lambda i: i["sets"])["sets"] -= 1
    while plan_seconds(items) < room * 0.9 and min(i["sets"] for i in items) < 6:
        least = min(items, key=lambda i: i["sets"])
        least["sets"] += 1
        if plan_seconds(items) > room * 1.1:
            least["sets"] -= 1
            break
    return items


def edit_plan(now: list[dict], out: dict) -> list[dict]:
    """The model says what to change; the code changes it. Asked to hand back a whole new list, it left in the plank the player had removed."""
    add = clean_plan(out.get("add"))
    def places(key: str) -> dict[int, dict]:
        """Which exercises are meant. The number may be off by one, so it only counts if the exercise there is the right kind."""
        found = {}
        for c in out.get(key) or []:
            n, use = (c.get("number"), c.get("use")) if isinstance(c, dict) else (None, None)
            same = [k for k, i in enumerate(now, 1) if i["use"] == use]
            if same:
                found[n if n in same else same[0]] = c
        return found
    gone, new = places("remove"), places("change")
    items = []
    for n, item in enumerate(now, 1):
        if n in gone:
            continue
        if n in new:
            c = new[n]
            if c.get("seconds") or (item["use"] in MOVES and c.get("reps")):
                item = {**{k: v for k, v in item.items() if k != "seconds"}, **{k: v for k, v in clean_plan([{**item, "reps": c.get("reps"), "seconds": c.get("seconds")}])[0].items() if k in ("reps", "seconds")}}
            if c.get("sets"):
                item = {**item, "sets": _whole(c["sets"], 1, 6, 1)}
        items.append(item)
    return (items + add)[:12]


_adjust = re.compile(r"\b(add|also|remove|delete|skip|drop|without|make|change|increase|decrease|reduce|more|less|fewer|instead of|bhi|hata\w*|nikaa?l\w*|nahi karn\w*|kar do|badha\w*|kam)\b|भी|हटा|निकाल|कर दो|बढ़ा|कम", re.I)
_only = re.compile(r"\b(only|just|sirf|bas|new (list|workout))\b|सिर्फ|केवल", re.I)


def names_new_list(text: str) -> bool:
    """"Only 5 squats now", or two exercises with their numbers and no word like add or remove: that is a new workout, not a change."""
    amounts = re.findall(r"\d+", text.translate(_digits))
    return bool(amounts) and not _adjust.search(text) and (len(amounts) >= 2 or bool(_only.search(text)))


_digits = str.maketrans("०१२३४५६७८९০১২৩৪৫৬৭৮৯", "01234567890123456789")


def minutes_in(text: str) -> int | None:
    """"Mere paas 15 minute hai": the time they have, read by code because the model kept using the button's number."""
    text = text.translate(_digits)
    if m := re.search(r"(\d{1,3})\s*-?\s*(?:min|मिन|মিন|நிமி|నిమి|ನಿಮಿ|മിനി|ਮਿੰ|મિન|ମିନି|منٹ)", text, re.I):
        return max(3, min(60, int(m.group(1))))
    if re.search(r"half an? hour|aa?dh[ae] ghant|आध[ेा] घंट", text, re.I):
        return 30
    return 60 if re.search(r"\b(an|one|1|ek) (hour|ghant)|एक घंट", text, re.I) else None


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
