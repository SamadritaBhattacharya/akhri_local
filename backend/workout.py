"""Turns the player's words into a workout, and keeps it true to what they said. Plain code: no network and no AI.

`read_list` and `read_edit` find the exercises. When they get stuck, Gemini proposes a list instead. Either way `ground` reads the amounts
from the player's own words, so "20 sec plank" cannot come back as 10 seconds or 20 reps. Whatever does not fit goes into `problems`
(a reason to ask Gemini) and `notes` (shown to the player).
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from difflib import get_close_matches
from itertools import pairwise

from rules import HOLDS, MOVES, POSES, clean_line, clean_plan, edit_plan, fit_time, minutes_in

USUAL = {"march": 30, "punch": 20, "jump": 5}  # reps when nobody said a number; 10 for the rest
_L = r"\w\u0900-\u0963\u0966-\u0dff"  # letters, with the vowel signs that \w leaves out


def _word(options: str) -> str:
    return rf"(?<![{_L}])(?:{options})(?![{_L}])"


_ones = "one two three four five six seven eight nine".split()
_tens = "twenty thirty forty fifty sixty seventy eighty ninety".split()
WORDS: dict[str, float] = {w: n for n, w in enumerate("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(), 1)}
WORDS |= {t: n * 10 for n, t in enumerate(_tens, 2)} | {f"{t} {o}": n * 10 + k for n, t in enumerate(_tens, 2) for k, o in enumerate(_ones, 1)}
for _n, _names in {
    1: "ek एक a an", 2: "do दो", 3: "teen तीन", 4: "char chaar चार", 5: "paanch panch पांच पाँच", 6: "chhe chheh chhah छह छः छे", 7: "saat सात", 8: "aath आठ", 9: "nau नौ", 10: "das dus दस",
    11: "gyarah ग्यारह", 12: "barah baarah बारह", 13: "terah तेरह", 14: "chaudah चौदह", 15: "pandrah pandra पंद्रह पन्द्रह", 16: "solah सोलह", 17: "satrah सत्रह", 18: "atharah अठारह", 19: "unnis उन्नीस",
    20: "bees बीस", 25: "pachees pachchis pachis पच्चीस", 30: "tees तीस", 35: "paintees पैंतीस", 40: "chalis chalees चालीस", 45: "paintalis पैंतालीस", 50: "pachas pachaas पचास", 60: "saath साठ", 70: "sattar सत्तर",
    80: "assi अस्सी", 90: "nabbe नब्बे", 100: "sau सौ hundred", 0.5: "half aadha aadhe आधा आधे", 1.5: "dedh डेढ़ डेढ", 2.5: "dhai ढाई",
}.items():
    WORDS |= dict.fromkeys(_names.split(), _n)
# Everyday words that are also numbers ("squats kar do", "a plank"). They only count with a unit behind them.
_WEAK = {"one", "ek", "एक", "a", "an", "do", "दो", "saath", "half", "aadha", "aadhe", "आधा", "आधे"}

_num = r"\d{1,3}(?:,\d{3})+|\d+:[0-5]\d(?!\d)|\d+(?:\.\d+)?|" + _word("|".join(sorted((re.escape(w).replace(r"\ ", r"[\s-]+") for w in WORDS), key=len, reverse=True)))
_range = re.compile(rf"\s*(?:-|–|—|\b(?:to|se|or|ya)\b|से|या)\s*({_num})", re.I)
_number = re.compile(_num, re.I)
_units = [(kind, re.compile(rf"\s*-?\s*(?:an?\s+)?(?:{words})", re.I)) for kind, words in (
    ("minutes", rf"min(?:ute)?s?(?![{_L}])|minat|मिनट|मिनिट|মিনিট|நிமிட\w*|నిమిష\w*|ನಿಮಿಷ|മിനി|ਮਿੰਟ|મિનિટ|ମିନିଟ|منٹ"),
    ("seconds", rf"s(?:ec(?:ond)?s?|ekan?ds?)?(?![{_L}])|सेकंड|सेकेंड|सेकण्ड|सेकेण्ड|सैकंड|সেকেন্ড|ছেকেণ্ড|விநாடி|வினாடி|நொடி|సెకన్|సెకండ్|సెకను|ಸೆಕೆಂಡ್|ಸೆಕೆಂಡು|സെക്കൻഡ്|സെക്കന്റ്|ਸਕਿੰਟ|ਸੈਕਿੰਡ|સેકન્ડ|સેકંડ|ସେକେଣ୍ଡ|سیکنڈ|سيڪنڊ"),
    ("sets", rf"sets?(?![{_L}])|सेट|সেট|செட்|సెట్|ಸೆಟ್|സെറ്റ്|ਸੈੱਟ|સેટ|ସେଟ|سیٹ"),
    ("rounds", rf"rounds?(?![{_L}])|राउंड|राउन्ड|রাউন্ড|ரவுண்ட்|రౌండ్|ರೌಂಡ್|റൗണ്ട്|ਰਾਊਂਡ|રાઉન્ડ|ରାଉଣ୍ଡ|راؤنڈ"),
    ("times", rf"(?:times?|baa?r)(?![{_L}])|बार(?![{_L}])|বার(?![{_L}])|முறை|సార్లు|ಬಾರಿ|തവണ|ਵਾਰ|વાર|ଥର|بار"),
    ("reps", rf"(?:reps?|repetitions?)(?![{_L}])|रेप"),
    ("weight", rf"(?:kgs?|kilos?|kilograms?|lbs?|pounds?)(?![{_L}])|किलो"),
    ("distance", rf"(?:kms?|kilomet\w+|met(?:er|re)s?|miles?|cal|k?calories?|m)(?![{_L}])|किलोमीटर|मीटर|कैलोरी"),
)]
_REST = r"rest|break|gap|aa?raa?m|आराम|रेस्ट|ब्रेक|विश्राम"
_rest_after = re.compile(rf"\s*(?:ka|ke|का|के|of|to)?\s*{_word(_REST)}", re.I)
_rest_before = re.compile(rf"{_word(_REST)}\s*(?:for|of|:|-)?\s*$", re.I)
_cut = re.compile(rf"[,;\n।|+&]|\.(?!\d)|{_word('and|aur|then|phir|fir|plus|after that|uske baad|और|फिर|उसके बाद')}", re.I)
_each = re.compile(_word("each|har ek|sab|sabhi|dono|teeno|हर एक|सब|सभी|दोनों|तीनों"), re.I)
_not = re.compile(_word("no|not|without|except|skip|nahi|nahin|mat|bina|hata\\w*|नहीं|मत|बिना|हटा\\w*"), re.I)

# Words around a list that are not exercises: "mujhe ... karna hai", "please".
_filler = re.compile(_word("tabata|emom|amrap|i|we|me|my|want|need|to|do|the|a|please|today|now|workout|exercises?|start|with|my|list|is|for|lets?|give|ok(?:ay)?|hello|hi|aunty|mujhe|mera|meri|aaj|ab|karna|karni|karne|karo|kar|karwa\\w*|karenge|hai|he|h|chahiye|bhi|sirf|bas|ke|ka|ki|mein|main|मुझे|आज|अब|करना|करनी|करने|करो|है|चाहिए|भी|सिर्फ") + r"|[\s!?.,:'\"()-]+", re.I)

# Names we are sure about, checked in this order. They read a list when the AI is away, and spot an exercise the model left out.
_names = [(use, re.compile(_word(words), re.I)) for use, words in (
    ("squat", r"squat jumps?|jump squats?"), ("march", r"(?:jump|jumping) rope|rope jumps?|skipping|jumping on the spot"),
    ("sit", r"wall sits?|squat holds?|seat holds?|chair (?:pose|hold)|hold (?:a |the )?squat|वॉल सिट"),
    ("patli", r"tree pose|side stretch|patli gali"), ("namaste", r"seat pe namaste|namaste"), ("handles", r"dono handle"), ("door", r"door blocker"), ("pakad", r"hero (?:entry|pose)"),
    ("plank", r"(?:side |elbow |high )?planks?|प्लैंक|प्लांक|प्लैन्क|প্ল্যাঙ্ক|பிளாங்க்|ప్లాంక్"),
    ("reach", r"(?:overhead|shoulder) press|pull[\s-]?ups?|handle grabs?|reach(?:es)?"),
    ("punch", r"push[\s-]?ups?|(?:side|lateral) raises?|punch(?:es|ing)?|box(?:ing)?|jabs?|mukk[ae]|पंच(?:ेस)?|बॉक्सिंग|मुक्के|पुश[\s-]?अप"),
    ("lunge", r"(?:side |gap )?lunges?|लंज(?:ेस)?"),
    ("jump", r"(?:free )?jump(?:s|ing)?(?: jacks?)?|jacks?|hops?|(?:जंप|जम्प)(?:िंग)?(?: जैक(?:्स)?)?|जंप्स|कूद\w*"),
    ("squat", r"(?:seat |free |half |full )?squats?|(?:uthak|uthhak)[\s-]?baithak|(?:स्क्वॉट|स्क्वाट|स्क्वैट)(?:्स)?|उठक[\s-]?बैठक"),
    ("march", r"(?:platform )?march(?:es|ing)?|high knees?|burpees?|(?:mountain )?climbers?|walk(?:ing)?|jog(?:ging)?|run(?:ning)?|cycling|cardio|hiit|मार्च|बर्पी(?:ज़|ज़|ज)?|हाई नी(?:ज़|ज़|ज)?|वॉक|रनिंग|जॉगिंग"),
)]
# Exercises one camera cannot count. The closest one it can count takes their place, and the player is told.
_near = [(use, re.compile(_word(words), re.I)) for use, words in (
    ("plank", r"crunch(?:es)?|(?:bicycle|reverse) crunch(?:es)?|sit[\s-]?ups?|(?:flutter|scissor) kicks?|leg raises?|russian twists?|v[\s-]?ups?|dead ?bugs?|bird ?dogs?|hollow holds?|supermans?|क्रंच(?:ेस)?|सिट[\s-]?अप(?:्स)?"),
    ("squat", r"(?:romanian )?dead ?lifts?|glute bridges?|hip (?:thrusts?|bridges?)|calf raises?|leg press"),
    ("march", r"step[\s-]?ups?|butt kicks?|(?:front |high )?kicks?|knee raises?|skaters?|stairs?|(?:zumba|dance|dancing)"),
    ("reach", r"(?:bicep |hammer )?curls?|arm circles?|toe touch(?:es)?|shoulder (?:rolls?|shrugs?)|surya ?namaskar|sun salutations?|सूर्य ?नमस्कार"),
    ("punch", r"(?:tricep |bench )?dips?|(?:bent[\s-]over )?rows?|chest (?:press|fl(?:y|ies|yes))|bench press"),
)]

_spelled = {"squat": "squat", "squats": "squat", "plank": "plank", "planks": "plank", "lunge": "lunge", "lunges": "lunge", "march": "march", "marching": "march", "burpees": "march", "jumps": "jump", "jumping": "jump", "punches": "punch"}
_real = {"plant", "plants", "match", "lunch", "patch", "jumpy", "bench", "marsh", "crunch", "crunches", "lunches", "watch", "reach", "march", "jumper"}  # close to an exercise, but words of their own


@dataclass
class Amount:
    kind: str  # reps, seconds, sets, rounds, times, rest, weight or distance
    value: int
    start: int
    end: int
    weak: bool = False  # probably not meant as a number
    two: bool = False  # "10 to 15": the smaller one is used


def _digits(text: str) -> str:
    """Digits of every script as 0-9. One character stays one character, so places in the text stay right."""
    return "".join(str(unicodedata.digit(c)) if c.isdigit() and not c.isascii() else c for c in text)


def _tidy(said: str) -> str:
    """Take the "1." and "2)" out of a numbered list. They are places in the list, not amounts."""
    said = re.sub(r"https?://\S+|(?:www\.)?youtu\.?be\S*", " ", said, flags=re.I)  # a link is not an exercise
    said = re.sub(_word(r"(?:day|week|din|दिन)\s*\d{1,2}") + r"\s*[:.)\-–]?", ",", said, flags=re.I)  # "Day 1: 10 squats"
    said = re.sub(rf"(?:({_num})\s+)?" + _word("dozen|darjan|दर्जन"), lambda m: str(int(12 * (_value(m[1]) if m[1] else 1))), said, flags=re.I)
    said = re.sub(r"(\d+)\s*(?:s|secs?|seconds?)?\s*(?:on|work)\b[\s,/&-]*(?:and\s+)?(\d+)\s*(?:s|secs?|seconds?)?\s*(?:off|rest)\b", r"tabata \1 sec \2 sec rest", said, flags=re.I)  # "20 on, 10 off"
    said = re.sub(r"\bemom\s*(?:for\s*)?(\d+)\s*(?:m|mins?|minutes?)\b", r"\1 rounds", said, flags=re.I)  # one round every minute
    nth = 1
    for m in re.finditer(r"(?<!\d)(\d{1,2})[.)](?=\s)", _digits(said)):
        if int(m[1]) == nth and (nth > 1 or not said[:m.start()].strip()):
            said, nth = f"{said[:m.start()]}{',' * len(m[0])}{said[m.end():]}", nth + 1
    return said


def _value(word: str) -> float:
    if ":" in word:
        minutes, seconds = word.split(":")
        return int(minutes) * 60 + int(seconds)
    return float(word.replace(",", "")) if word[0].isdigit() else WORDS[re.sub(r"[\s-]+", " ", word.lower())]


def amounts(text: str) -> list[Amount]:
    """Every number in the text with what it counts, in any script."""
    text, out, at = _digits(text), [], 0
    while m := _number.search(text, at):
        word, value, end, kind, two = m[0], _value(m[0]), m.end(), "", False
        if same := re.compile(rf"(?:\s*[-,]\s*{word}(?!\d)){{2,}}").match(text, end) if word.isdigit() else None:  # 10-10-10 is three sets of ten
            out += [Amount("sets", len(re.findall(r"\d+", same[0])) + 1, m.start(), same.end()), Amount("reps", int(value), m.start(), same.end())]
            at = same.end()
            continue
        if r := _range.match(text, end):
            other = _value(r[1])
            value, two, end = min(value, other), value != other, r.end()
        if ":" in word:
            kind = "seconds"
        for name, unit in _units if not kind else ():
            if u := unit.match(text, end):
                kind, end = name, u.end()
                if name == "distance" and u[0].strip().lower() == "m" and value <= 5:
                    kind = "minutes"
                break
        if not kind and (x := re.compile(r"\s*[x×*](?:\s*(?=\d)|(?![a-z]))", re.I).match(text, end)):
            kind, end = ("sets" if text[x.end():x.end() + 1].isdigit() else "reps"), x.end()
        if not kind and re.search(r"[^\d\s]\s*[x×*]\s*$", text[:m.start()], re.I) and out:
            kind = "sets"  # 20 squats x 3
        weak = word.lower() in _WEAK and (not kind or bool(re.match(r"(?:do\s+(?:sets|rounds)\s+of)", text[m.start():], re.I)))
        if kind == "minutes":
            kind, value = "seconds", value * 60
        if kind == "seconds":
            before = out[-1] if out else None
            if m[0][0].isdigit() and (tail := re.compile(r"\s+([1-5]?\d)(?=\s*(?:$|[,;\n.]))").match(text, end)) and word.isdigit() and value % 60 == 0 and "min" in text[m.end():end].lower():
                value, end = value + int(tail[1]), tail.end()  # 1 min 30
            if before and before.kind == "seconds" and before.value % 60 == 0 and value < 60 and re.fullmatch(r"\s*(?:and|aur|और)?\s*", text[before.end:m.start()]):
                before.value, before.end = before.value + int(value), end  # 1 minute 30 seconds
                at = end
                continue
            if r := _rest_after.match(text, end):
                kind, end = "rest", r.end()
            elif _rest_before.search(text[:m.start()]):
                kind = "rest"
        if value >= 1:
            out.append(Amount(kind or "reps", int(value), m.start(), end, weak, two))
        at = max(end, m.end())
    return out


def _segments(said: str) -> list[tuple[int, int]]:
    """The list cut at commas and at words such as "and", "aur" or "phir"."""
    marks = [(0, 0), *(m.span() for m in _cut.finditer(said)), (len(said), len(said))]
    return [(a[1], b[0]) for a, b in pairwise(marks) if said[a[1]:b[0]].strip()]


def _is_near(name: str) -> bool:
    """Is this an exercise the camera cannot count, so that another one stands in for it?"""
    return any(x.search(name) for _, x in _near) and not any(x.search(name) for _, x in _names)


def _exercises(said: str) -> list[tuple[int, int, str]]:
    found: list[tuple[int, int, str]] = []
    for use, name in [*_names, *_near]:
        found += [(*m.span(), use) for m in name.finditer(said) if not any(m.start() < e and s < m.end() for s, e, _ in found)]
    for m in re.finditer(r"[a-z]{4,}", said, re.I):  # typing mistakes: "sqats", "plnk"
        word = m[0].lower()
        if word not in _real and not any(m.start() < e and s < m.end() for s, e, _ in found) and (near := get_close_matches(word, _spelled, 1, 0.8)):
            found.append((*m.span(), _spelled[near[0]]))
    return sorted(found)


def read_list(said: str) -> tuple[list[dict], list[str]]:
    """Read a list by code alone, for when the AI does not answer. Returns the exercises and the words nobody knows."""
    said = _tidy(said)
    raw, odd, known, numbers = [], [], _exercises(said), [a for a in amounts(said) if not a.weak and a.kind not in ("rest", "rounds", "weight")]
    for start, end in _segments(said):
        here, counts = [k for k in known if start <= k[0] < end], [a.start for a in numbers if start <= a.start < end]
        if not here:
            if not re.search(r"\b(?:repeat|times|baar|sets?|rounds?|rest|break)\b|बार|सेट", said[start:end], re.I) and (counts or _filler.sub("", said[start:end]).strip()):
                odd.append(said[start:end].strip())
            continue
        if not counts and _not.search(said[start:end]):  # "no plank"
            continue
        cuts = [start]
        for before, k in pairwise(here):  # "10 squats 20 sec plank" has no comma, but the next number starts the next exercise
            between = [c for c in counts if before[1] <= c < k[0]] if counts and counts[0] < here[0][0] else []
            cuts.append(between[0] if between else k[0])
        raw += [{"quote": said[a:b].strip(), "asked": said[k[0]:k[1]], "use": k[2]} for (a, b), k in zip(pairwise([*cuts, end]), here)]
    return raw, odd if raw or odd else [said.strip()]


def _find(said: str, words: object, taken: list[tuple[int, int]]) -> tuple[int, int] | None:
    """Where the model's quote stands in what was said. Commas and spaces may differ."""
    parts = [re.escape(p) for p in re.split(r"[\s,.;:!?।\-–]+", _digits(str(words or ""))) if p]
    if not parts:
        return None
    spots = [m.span() for m in re.finditer(r"[\s,.;:!?।\-–]*".join(parts), _digits(said), re.I)]
    return next((s for s in spots if not any(s[0] < e and b < s[1] for b, e in taken)), None)


def _model(raw: dict, key: str) -> int:
    try:
        return max(0, int(raw.get(key) or 0))
    except (TypeError, ValueError):
        return 0


def _note(kind: str, said: str, n: int = 0) -> dict:
    return {"kind": kind, "said": clean_line(said, 60), **({"n": n} if n else {})}


def ground(said: str, raw: object, unclear: object = (), english: str = "") -> tuple[list[dict], list[dict], int, list[str]]:
    """Check a proposed list against the player's words. Returns the exercises, notes for the player, the rounds, and problems for the model to repair."""
    said = _tidy(said)
    rows = [r for r in raw if isinstance(r, dict) and (r.get("use") in MOVES or r.get("use") in HOLDS or r.get("use") in POSES)] if isinstance(raw, list) else []
    numbers, segments, translated = [a for a in amounts(said)], _segments(said), {a.value for a in amounts(english)}
    free = [a for a in numbers if not a.weak and a.kind in ("reps", "seconds", "sets", "times", "distance")]
    notes, problems, taken, spans, own = [], [], [], [], []

    def claim(some: list[Amount]) -> list[Amount]:
        for a in some:
            free.remove(a)
        return some

    for r in rows:
        span = _find(said, r.get("quote"), taken) or _find(said, r.get("asked"), taken)
        if span:
            taken.append(span)
        spans.append(span)
        own.append(claim([a for a in free if span and span[0] <= a.start < span[1]]))
    for n, (r, span) in enumerate(zip(rows, spans)):  # the model quoted the name but not the number next to it
        if own[n]:
            continue
        segment = next((s for s in segments if span and s[0] <= span[0] < s[1]), None)
        alone = segment and sum(1 for s in spans if s and segment[0] <= s[0] < segment[1]) == 1
        near = [a for a in free if alone and segment[0] <= a.start < segment[1]] or [a for a in free if a.value in (_model(r, "reps"), _model(r, "seconds"))][:1]
        own[n] = claim(near)
    for a in [a for a in free if a.kind == "sets"]:  # "20 squats, 3 sets": the sets belong to the exercise before them
        before = [n for n, s in enumerate(spans) if s and s[0] < a.start]
        if before and not any(x.kind == "sets" for x in own[max(before, key=lambda n: spans[n][0])]):
            own[max(before, key=lambda n: spans[n][0])] += claim([a])
    each, drill = _each.search(said), re.search(r"\btabata\b|\bamrap\b", said, re.I)
    shared = min((a for a in numbers if a.kind in ("reps", "seconds") and not a.weak), key=lambda a: abs(a.start - each.start()), default=None) if each else None

    made: list[tuple[int, dict, list[dict]]] = []
    real = any(spans) or any(own)
    for r, span, mine in zip(rows, spans, own):
        name = clean_line(r.get("asked") or r.get("quote"), 40)
        if not span and not mine:
            problems.append(f"'{name}' is not in what the player said. Remove it, or copy the exact words into quote.")
            if real:
                continue
        where = span[0] if span else mine[0].start if mine else len(said)
        words = said[span[0]:span[1]] if span else ""
        known = {k[2] for k in _exercises(words)}
        use = "plank" if known == {"plank"} else r["use"]  # the one name that cannot mean anything else
        first = {a.kind: a for a in reversed(mine)}
        seconds, reps, times, sets = first.get("seconds"), first.get("reps"), first.get("times"), first.get("sets")
        if times and not sets and (reps or seconds or use not in MOVES):
            sets = times  # "10 squats, 3 times"
        elif times and not reps:
            reps = times  # "jump 10 times"
        if not reps and not seconds and shared:
            reps, seconds = (shared, None) if shared.kind == "reps" else (None, shared)
        told = []
        item = {"asked": name, "use": use, "reps": 0, "seconds": 0, "sets": sets.value if sets else 1}
        if use in MOVES and reps:
            item["reps"] = reps.value
            if seconds:
                told.append(_note("reps_not_time", name, reps.value))
        elif seconds:
            item["seconds"], item["use"] = seconds.value, "sit" if use == "squat" and not drill else use  # a squat with a time is held, unless the clock is for repeating it
        elif reps:
            item["seconds"] = reps.value
            told.append(_note("as_seconds", name, reps.value))
        else:
            key, usual = ("reps", USUAL.get(use, 10)) if use in MOVES else ("seconds", 15 if use in HOLDS else 5)
            guess = _model(r, key)
            timed = use in MOVES and not guess and _model(r, "seconds") in translated and _model(r, "seconds")
            if timed:
                item["seconds"], item["use"] = timed, "sit" if use == "squat" else use
            elif guess and (guess in translated or any(a.weak and a.value == guess and span and span[0] <= a.start < span[1] for a in numbers)):
                item[key] = guess
            else:
                item[key] = usual if "distance" in first or not guess else min(guess, 30)
                told.append(_note("distance" if "distance" in first else "how_many" if key == "reps" else "how_long", name, item[key]))
        done = clean_plan([item])[0]
        for key, kind in (("reps", "most"), ("seconds", "longest"), ("sets", "sets")):
            if item[key] > (done.get(key) or 1) and not (key == "reps" and done["use"] not in MOVES):
                told.append(_note(kind, name, done.get(key) or 1))
        if done["use"] == r["use"] and _is_near(name):
            told.append(_note("swap", name))
        if any(a.two for a in mine):
            told.append(_note("two_numbers", name, done.get("seconds") or done["reps"]))
        if not span and not mine:
            told.append(_note("unsure", name))
        extra = [a for a in mine if a not in (reps, seconds, times, sets) and a.kind != "distance"]
        free += extra  # two exercises in one quote
        made.append((where, done, told))
    made.sort(key=lambda m: m[0])

    for a in numbers:
        if a.kind == "rest" and (before := [m for m in made if m[0] < a.start]):
            before[-1][1]["rest"] = max(5, min(180, a.value))
    items = [m[1] for m in made]
    for m in made:
        notes += m[2]
    rounds = next((a.value for a in numbers if a.kind == "rounds" and not a.weak), 0)
    for a in [a for a in free if a.kind == "times"]:
        rounds = rounds or a.value
        free.remove(a)

    lost: list[str] = []
    for start, end in segments:
        inside = [a for a in free if start <= a.start < end]
        if inside:
            whole = not any(start <= t[0] < end for t in taken)
            lost.append(said[start:end].strip() if whole else said[inside[0].start:next((t[0] for t in sorted(taken) if t[0] > inside[0].start and t[0] < end), end)].strip())
    if rows:  # an exercise we know by name that the model left out
        for s, e, _ in _exercises(said):
            part = next((g for g in segments if g[0] <= s < g[1]), (s, e))
            if not any(s < t[1] and t[0] < e for t in taken) and not _not.search(said[part[0]:part[1]]) and not any(said[s:e] in x for x in lost) and not any(said[s:e].lower() == i["asked"].lower() for i in items):
                lost.append(said[s:e])
    for x in unclear if isinstance(unclear, (list, tuple)) else ():
        if (spot := _find(said, x, [])) and not any(str(x).lower() in y.lower() or y.lower() in str(x).lower() for y in lost) and not any(spot[0] < t[1] and t[0] < spot[1] for t in taken):
            lost.append(str(x))
    if not items and not lost and said.strip():
        lost.append(said)
    problems += [f"'{x}' was said but is not in your list. Add it, or put it in unclear." for x in lost]
    notes += [_note("unclear", x) for x in lost]
    if len(items) > 12:
        items = items[:12]
        notes.append(_note("too_long", "", 12))
    if rounds > 8:
        notes.append(_note("rounds", "", 8))
    return items, notes, max(1, min(8, rounds)), problems


_more = re.compile(_word("more|extra|less|fewer|another|aur|zyada|jyada|kam|badha\\w*|ghata\\w*|और|ज़्यादा|ज्यादा|कम|बढ़ा\\w*|घटा\\w*"), re.I)
_scale = re.compile(_word("double|twice|triple|half|halve|dugn[ai]|doogna|aadh[ae]|दुगुना|दोगुना|डबल|आधा|आधे"), re.I)


def ground_edit(said: str, now: list[dict], out: dict, english: str = "") -> tuple[list[dict], list[dict], int, list[str]]:
    """The same check for a change to the list. A change we cannot trace to the player's words is not made."""
    numbers, both = [a for a in amounts(said) if not a.weak], f"{said} | {english}"
    used: list[Amount] = []
    changes, notes, problems = [], [], []
    old = {i.get("seconds") or i["reps"] for i in now}
    for c in out.get("change") or []:
        same = [(n, i) for n, i in enumerate(now, 1) if isinstance(c, dict) and i["use"] == c.get("use")]
        if not same:
            continue
        item = next((i for n, i in same if n == c.get("number")), same[0][1])
        was, span = item.get("seconds") or item["reps"], _find(said, c.get("quote"), [])
        mine = [a for a in numbers if span and span[0] <= a.start < span[1]] or numbers
        want = {_model(c, "reps"), _model(c, "seconds")} - {0}
        sets, main = next((a for a in mine if a.kind == "sets"), None), [a for a in mine if a.kind in ("reps", "seconds", "times")]
        fit = [a for a in main if a.value in want] or (main if len(main) == 1 else [])
        moved = next((a for a in main if _more.search(both) and any(abs(w - was) == a.value for w in want)), None)
        if moved:
            used.append(moved)
            value = next(w for w in want if abs(w - was) == moved.value)
            changes.append({**c, "reps": 0, "seconds": 0, "seconds" if item.get("seconds") else "reps": value})
        elif fit:
            used.append(fit[0])
            timed = fit[0].kind == "seconds" or item["use"] not in MOVES
            changes.append({**c, "reps": 0 if timed else fit[0].value, "seconds": fit[0].value if timed else 0, "sets": sets.value if sets else 0})
        elif sets:
            changes.append({**c, "reps": 0, "seconds": 0, "sets": sets.value})
        elif want and (want & {a.value for a in amounts(english)} or (_scale.search(both) and want & {was * 2, was * 3, was // 2, (was + 1) // 2})):
            changes.append(c)
        else:
            problems.append(f"The new amount for '{item['asked']}' is not in what the player said.")
        if sets:
            used.append(sets)
    add: list[dict] = []
    if out.get("add"):
        add, told, _, more = ground(said, out["add"], (), english)
        notes += [n for n in told if n["kind"] != "unclear"]
        spots = [s for r in out["add"] if isinstance(r, dict) and (s := _find(said, r.get("quote"), []))]
        used += [a for a in numbers if any(s <= a.start < e for s, e in spots) or a.value in {i.get("seconds") or i["reps"] for i in add}]
        problems += [p for p in more if "is not in what the player said" in p]
    items = edit_plan(now, {"remove": out.get("remove") or [], "change": changes, "add": add})
    rounds = next((a.value for a in numbers if a.kind in ("rounds", "times") and a not in used), 0)
    left = [a for a in numbers if a not in used and a.kind in ("reps", "seconds") and a.value not in old and not (a.value <= len(now) and items != now)]
    if left or problems or (items == now and not rounds and not changes):
        notes.append(_note("unclear", said))
        problems += [f"'{said[a.start:a.end].strip()}' was said but nothing in your answer uses it." for a in left]
    return items, notes, min(8, rounds), problems


_drop = re.compile(_word("no|not|without|remove|delete|skip|drop|cut|hata\\w*|nika+l\\w*|nahi|nahin|mat|हटा\\w*|निकाल\\w*|नहीं|मत"), re.I)
_instead = re.compile(_word("instead of|in place of|rather than"), re.I)
_swap = re.compile(_word("replace|ki jagah|ke badle|की जगह|के बदले"), re.I)
_new = re.compile(_word("add|also|bhi|include|jod\\w*|भी|जोड़\\w*"), re.I)
_less = re.compile(_word("less|fewer|reduce|kam|ghata\\w*|कम|घटा\\w*"), re.I)


def read_edit(said: str, now: list[dict]) -> dict:
    """"Plank hata do", "make it 20 squats", "5 more jumps", "plank ki jagah 10 squats", read by code alone."""
    out: dict[str, list[dict]] = {"remove": [], "change": [], "add": []}
    known, numbers, swap = _exercises(said), [a for a in amounts(said) if not a.weak], bool(_swap.search(said))
    instead = _instead.search(said)
    for start, end in _segments(said):
        here = [k for k in known if start <= k[0] < end]
        for k in here:
            left, right = (start if k is here[0] else here[here.index(k) - 1][1]), (end if k is here[-1] else here[here.index(k) + 1][0])
            words, use = said[left:right], k[2]
            place = next((n for n, i in enumerate(now, 1) if i["use"] == use or {i["use"], use} == {"sit", "squat"} and not any(j["use"] == use for j in now)), 0)
            kept, mine = now[place - 1] if place else None, [a for a in numbers if left <= a.start < right and a.kind in ("reps", "seconds", "times")]
            gone = (swap and k is known[0]) or (instead and k[0] > instead.start()) or (_drop.search(said[start:end]) and not mine)
            if gone:
                if kept:
                    out["remove"].append({"number": place, "use": kept["use"]})
            elif kept and not (swap or _new.search(words)):
                was = kept.get("seconds") or kept["reps"]
                to = mine[0].value if mine else was * 2 if re.search(_word("double|dugna|दुगुना|डबल"), said, re.I) else (was + 1) // 2 if re.search(_word("half|aadha|aadhe|आधा|आधे"), said, re.I) else 0
                if mine and _more.search(said[start:end]):
                    to = was - to if _less.search(said[start:end]) and to < was else was + to if not _less.search(said[start:end]) else to
                timed = bool(kept.get("seconds")) or bool(mine and mine[0].kind == "seconds")
                out["change"].append({"number": place, "use": kept["use"], "quote": words.strip(" ,"), "reps": 0 if timed else to, "seconds": to if timed else 0})
            else:
                out["add"].append({"quote": words.strip(" ,"), "asked": said[k[0]:k[1]], "use": use})
    return out


LEVEL = {"easy": (8, 20, 15, 40), "normal": (10, 30, 20, 30), "beast": (14, 40, 30, 20)}  # reps, march steps, seconds of a hold, rest
_gear = [("Dumbbell", r"dumb+ ?bells?|weights?|डंबल|डम्बल"), ("Band", r"(?:resistance )?bands?|बैंड"), ("Bottle", r"(?:water )?bottles?|bot+al|बोतल"), ("Backpack", r"back ?packs?|bags?|basta|बैग")]


def _usual(use: str, name: str, level: str, sets: int = 3) -> dict:
    reps, steps, hold, rest = LEVEL.get(level, LEVEL["normal"])
    if use in MOVES:
        many = {"march": steps, "punch": reps * 2}.get(use, reps)
        return {"asked": name, "use": use, "reps": many, "sets": sets, "rest": rest}
    return {"asked": name, "use": use, "seconds": hold if use in HOLDS else 10, "sets": sets, "rest": rest}


def coach_plan(said: str, minutes: int, level: str) -> tuple[list[dict], list[dict], int, str]:
    """A workout from the time and equipment somebody has. Returns the exercises, notes, the minutes and the equipment."""
    minutes, tools = minutes_in(said) or minutes, [name for name, words in _gear if re.search(_word(words), said, re.I)]
    hands, back = next((x for x in tools if x != "Backpack"), ""), "Backpack" in tools
    press, squat = f"{hands} overhead press" if hands else "Overhead reach", "Goblet squat" if hands == "Dumbbell" else f"{hands} squat" if hands else "Backpack squat" if back else "Bodyweight squat"
    items = [_usual(*x, level) for x in (("march", "High knees"), ("squat", squat), ("reach", press), ("lunge", "Side lunge"), ("punch", f"{hands} side raise" if hands else "Cross punch"), ("sit", "Wall sit"))]
    left = re.sub("|".join(_word(words) for _, words in _gear), " ", said, flags=re.I)
    odd = [x.strip() for x in _cut.split(left) if _filler.sub("", re.sub(r"\d+|" + _word("min(?:ute)?s?|hours?|have|got|two|one|paas|mere|do|ek|hain|nothing|none|no|kuch|nahi|equipment|मिनट|मेरे|पास|हैं"), " ", x, flags=re.I)).strip()]
    return fit_time(clean_plan(items, coach=True), minutes), [_note("gear", x) for x in odd], minutes, ", ".join(tools)


# What a kind of workout is mostly made of.
_styles = [(re.compile(_word(words), re.I), uses) for words, uses in (
    (r"abs?|core|belly|tummy|six ?pack", ("plank", "march", "punch", "sit")), (r"legs?|glutes?|booty|thighs?|lower body", ("squat", "lunge", "sit", "march")),
    (r"arms?|upper body|chest|shoulders?|back workout|biceps?|triceps?", ("punch", "reach", "plank", "door")), (r"cardio|hiit|fat burn\w*|zumba|danc\w+|aerobics?|tabata|jump rope", ("march", "jump", "punch", "squat")),
    (r"yoga|stretch\w*|mobility|warm[\s-]?up|cool[\s-]?down|योग", ("reach", "patli", "march", "namaste")),
)]
_workout = re.compile(r"work ?out|exercis|fitness|training|\bgym\b|full body|(?:leg|arm|push|pull|chest|back)s? day|कसरत|व्यायाम|वर्कआउट|kasrat", re.I)


def from_title(title: str, level: str) -> list[dict]:
    """Nobody watched the video, so this is a workout in the style of its title: the exercises it names, then the ones that suit it."""
    named = list(dict.fromkeys(k[2] for k in _exercises(title)))[:4]
    style = next((uses for words, uses in _styles if words.search(title)), ())
    if not named and not style and not _workout.search(title):
        return []  # not a workout, so nothing is made up
    usual = coach_plan("", 10, level)[0]
    items = [_usual(u, next(title[s:e] for s, e, x in _exercises(title) if x == u), level) for u in named] + [_usual(u, "", level) for u in style if u not in named]
    items += [i for i in usual if i["use"] not in named and i["use"] not in style]
    return fit_time(clean_plan(items[:6 if not style else max(4, len(named))], coach=True), max(5, min(30, minutes_in(title) or 10)))
