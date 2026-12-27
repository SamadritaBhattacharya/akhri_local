"""Write backend/data/lang/<code>.json: every ready-made line and all screen text in one language.

Sarvam 105B   writes character lines and exercise instructions natively, so jokes and safety cues survive.
Mayura        drafts the rest of the screen text, and 105B corrects each draft against the English.
Sarvam Translate does the health text, which must stay formal and exact, and everything in the 12 languages Mayura does not know.

English lines were written by hand in en-IN.json. Only missing entries are made. Usage: python make_lang.py [--polish] [ta-IN mr-IN ...]
"""
import asyncio
import json
import re
import sys

import sarvam
from main import LINES, ROOT

FRONT = ROOT.parent / "frontend"
OUT = ROOT / "data" / "lang"
TWISTER = {
    "mr-IN": "कच्चा पापड, पक्का पापड!", "ta-IN": "யாரு தச்ச சட்டை, தாத்தா தச்ச சட்டை!",
    "te-IN": "కాకీక కాకికి కాక కేకికా!", "bn-IN": "পাখি পাকা পেঁপে খায়!", "gu-IN": "કાચો પાપડ, પાકો પાપડ!",
    "kn-IN": "ಕಪ್ಪು ಕುಂಕುಮ, ಕೆಂಪು ಕುಂಕುಮ!", "ml-IN": "പച്ചപ്പാള, പഴുത്തപാള!", "pa-IN": "ਕੱਚਾ ਪਾਪੜ, ਪੱਕਾ ਪਾਪੜ!", "od-IN": "କଞ୍ଚା ପାମ୍ପଡ଼, ପକ୍କା ପାମ୍ପଡ଼!",
    "as-IN": "কেঁচা পাপৰ, পকা পাপৰ!", "ur-IN": "کچا پاپڑ، پکا پاپڑ!", "ne-IN": "काँचो पापड, पाकेको पापड!", "kok-IN": "कच्चो पापड, पक्को पापड!", "ks-IN": "کچا پاپڑ، پکا پاپڑ!", "sd-IN": "कचो पापड़, पको पापड़!",
    "sa-IN": "अपक्वः पर्पटः, पक्वः पर्पटः!", "sat-IN": "ᱠᱟᱪᱟ ᱯᱟᱯᱚᱲ, ᱯᱟᱠᱟ ᱯᱟᱯᱚᱲ!", "mni-IN": "ꯀꯆꯥ ꯄꯥꯄꯔ, ꯄꯀꯥ ꯄꯥꯄꯔ!", "brx-IN": "गोथां पापर, गोमोन पापर!", "mai-IN": "काँच पापड़, पाकल पापड़!", "doi-IN": "कच्चा पापड़, पक्का पापड़!",
}
# Small words a translator got badly wrong (Tamil "Chai" came back as liquor), so they are fixed by hand.
_CODES = ("hi-IN", "mr-IN", "ta-IN", "te-IN", "bn-IN", "gu-IN", "kn-IN", "ml-IN", "pa-IN", "od-IN",
          "as-IN", "ur-IN", "ne-IN", "kok-IN", "ks-IN", "sd-IN", "sa-IN", "sat-IN", "mni-IN", "brx-IN", "mai-IN", "doi-IN")
FIXED = {
    "Chai": dict(zip(_CODES, ("चाय", "चहा", "டீ", "టీ", "চা", "ચા", "ಟೀ", "ചായ", "ਚਾਹ", "ଚା", "চাহ", "چائے", "चिया", "च्या", "چاے", "चांहि", "चायम्", "ᱪᱟ", "ꯆꯥ", "साहा", "चाह", "चाऽ"))),
    "Express": dict(zip(_CODES, ("एक्सप्रेस", "एक्सप्रेस", "எக்ஸ்பிரஸ்", "ఎక్స్‌ప్రెస్", "এক্সপ্রেস", "એક્સપ્રેસ", "ಎಕ್ಸ್‌ಪ್ರೆಸ್", "എക്സ്പ്രസ്", "ਐਕਸਪ੍ਰੈਸ", "ଏକ୍ସପ୍ରେସ", "এক্সপ্ৰেছ", "ایکسپریس", "एक्सप्रेस", "एक्सप्रेस", "ایکسپریس", "एक्सप्रेस", "एक्स्प्रेस्", "ᱮᱠᱥᱯᱨᱮᱥ", "ꯑꯦꯛꯁꯞꯔꯦꯁ", "एक्सप्रेस", "एक्सप्रेस", "एक्सप्रेस"))),
    "Aunty": dict(zip(_CODES, ("आंटी", "आंटी", "ஆன்ட்டி", "ఆంటీ", "আন্টি", "આંટી", "ಆಂಟಿ", "ആന്റി", "ਆਂਟੀ", "ଆଣ୍ଟି", "আণ্টি", "آنٹی", "आन्टी", "आंटी", "آنٹی", "आंटी", "आण्टी", "ᱟᱱᱴᱤ", "ꯑꯥꯟꯇꯤ", "आन्टी", "आंटी", "आंटी"))),
}
# Cues the model kept getting wrong (Bengali said "heel" for "knee"), or that the check could not read back.
BY_HAND = {
    "bn-IN": {
        "fix_shape_g": "হাত দুটো হলুদ লাইনের ভেতরে আনো। আর একটু।", "fix_tall_1": "সিট পাওনি, এর মধ্যেই বসা শুরু? সোজা হয়ে দাঁড়াও!",
        "fix_tall_2": "এখনও স্টপ আসেনি, ঝুঁকো না। হাঁটু সোজা!", "fix_tall_g": "এবার সোজা হয়ে দাঁড়াও। হাঁটু সোজা।",
        "fix_knees_1": "হাঁটু দুটো নিজেদের মধ্যে আড্ডা মারছে! ওদের বাইরের দিকে রাখো।", "fix_knees_2": "দুই হাঁটুর মাঝে আমার সবজির থলি ঢোকা চাই। বাইরের দিকে খোলো!",
        "fix_knees_g": "হাঁটু একটু বাইরের দিকে, পায়ের আঙুলের সোজাসুজি।", "fix_march_1": "প্ল্যাটফর্ম ঝাঁট দিচ্ছ নাকি? হাঁটু কোমর পর্যন্ত তোলো!",
        "fix_march_2": "এত ছোট পা? ফাঁকে পড়ে যাবে। হাঁটু ওপরে!", "fix_march_g": "হাঁটু আর একটু ওপরে। একটা একটা করে।",
        "fix_lunge_1": "ফাঁক বড়, পা ছোট! পা দূরে রাখো, একটা হাঁটু ভাঁজ করো।", "fix_lunge_g": "পা আর একটু দূরে, তারপর একটা হাঁটু ভাঁজ করো।",
        "Knees up to hip height, one at a time": "হাঁটু কোমর পর্যন্ত তোলো, একটা একটা করে", "Step wide, bend one knee, come back to centre": "পা চওড়া করে রাখো, একটা হাঁটু ভাঁজ করো, আবার মাঝে ফিরে এসো",
    },
    "ml-IN": {"If something hurts now, rest today. If your knees, back or shoulders are often sore, choose them above and you will get gentler exercises.": "ഇപ്പോൾ എന്തെങ്കിലും വേദനിക്കുന്നുണ്ടെങ്കിൽ, ഇന്ന് വിശ്രമിക്കുക. നിങ്ങളുടെ കാൽമുട്ടുകളോ പുറമോ തോളുകളോ പതിവായി വേദനിക്കാറുണ്ടെങ്കിൽ, അവ മുകളിൽ തിരഞ്ഞെടുക്കുക. അപ്പോൾ നിങ്ങൾക്ക് ലളിതമായ വ്യായാമങ്ങൾ ലഭിക്കും."},
    "ur-IN": {"Home! Ride time: {time}": "گھر آ گیا! سفر کا وقت: {time}", "New title: {name}": "نیا خطاب: {name}", "Out of money near {name}": "{name} کے پاس پیسے ختم", "You got off near {name}": "{name} کے پاس اترے", "Your list: {name}": "آپ کی فہرست: {name}", "next stop {name}": "اگلا اسٹاپ {name}"},
    "mni-IN": {"Real pain": "Real pain", "Just an excuse": "Just an excuse"},  # it came back as "coldness" and "treasure", so these stay in English
    "kn-IN": {"fix_lunge_2": "ಇದು ಲಂಜ್ ಆ ಅಥವಾ ಶೂ ನೋಡ್ತಿದ್ದೀರಾ? ಒಂದು ಕಡೆ ಪೂರ್ತಿ ಬಗ್ಗಿ!", "fix_punch_1": "ಸೊಳ್ಳೆ ಓಡಿಸ್ತಿದ್ದೀರಾ? ಕೈ ಪೂರ್ತಿ ನೇರ, ಭುಜದ ಎತ್ತರಕ್ಕೆ!"},
    "gu-IN": {"fix_up_g": "હાથ થોડા વધુ ઉપર. થઈ જશે.", "fix_side_1": "દરવાજો રોકો છો કે હવા? હાથ બાજુમાં, ખભા સુધી!", "fix_tilt_2": "બારીની બહાર ડોકિયું કરવાની મનાઈ છે! વચ્ચે, સીધા ઊભા રહો."},
    "pa-IN": {"fix_tall_1": "ਸੀਟ ਮਿਲੀ ਨਹੀਂ, ਤੇ ਬੈਠਣਾ ਸ਼ੁਰੂ? ਸਿੱਧੇ ਖੜ੍ਹੇ ਹੋ ਜਾਓ!"},
}
# Added on 26 December: Punjabi written by hand, one Kannada fix, and tips that came back wrong ("behind the toes", "never bend the elbow") and so stay in English.
for _lang, _more in {
    "pa-IN": {"fix_lean_1": "ਛਾਤੀ ਉੱਪਰ, ਪਿੱਠ ਸਿੱਧੀ! ਇਹੋ ਜਿਹੀ ਫਾਰਮ ਨੂੰ ਤਾਂ ਪਾਰਟਨਰ ਵੀ 'ਸੀਨ' 'ਤੇ ਛੱਡ ਦੇਵੇ।", "fix_lean_2": "ਪਿੱਠ ਸਿੱਧੀ ਰੱਖੋ! ਕਰੱਸ਼ ਵੇਖ ਰਿਹਾ ਹੈ, ਤੇ ਤੁਸੀਂ ਜ਼ਮੀਨ ਵੇਖ ਰਹੇ ਹੋ।", "fix_lean_g": "ਛਾਤੀ ਥੋੜ੍ਹੀ ਉੱਪਰ, ਪਿੱਠ ਸਿੱਧੀ। ਆਰਾਮ ਨਾਲ।", "fix_fast_1": "ਹੌਲੀ ਹੇਠਾਂ ਜਾਓ, ਤਿੰਨ ਤੱਕ ਗਿਣੋ! ਇੰਨੀ ਛੇਤੀ ਤਾਂ ਕਰੱਸ਼ ਦਾ ਜਵਾਬ ਵੀ ਨਹੀਂ ਆਉਂਦਾ।", "fix_fast_2": "ਹੌਲੀ ਹੇਠਾਂ, ਗੋਡੇ ਬਚਾਓ! ਕਾਹਲੀ ਵਿੱਚ ਤਾਂ ਪਹਿਲੀ ਡੇਟ ਵੀ ਵਿਗੜ ਜਾਂਦੀ ਹੈ।", "fix_fast_g": "ਹੌਲੀ ਹੇਠਾਂ ਜਾਓ, ਤਿੰਨ ਤੱਕ ਗਿਣ ਕੇ। ਕੋਈ ਕਾਹਲੀ ਨਹੀਂ।", "fix_sag_1": "ਹਿੱਪ ਉੱਪਰ, ਇੱਕ ਸਿੱਧੀ ਲਾਈਨ! ਇੰਨਾ ਝੁਕੋਗੇ ਤਾਂ ਪਾਰਟਨਰ ਵੀ ਸਪੋਰਟ ਨਹੀਂ ਦੇਵੇਗਾ।", "fix_sag_2": "ਹਿੱਪ ਚੁੱਕੋ! ਇਹ ਪਲੈਂਕ ਹੈ, ਸਸਤਾ ਝੂਲਾ ਨਹੀਂ।", "fix_sag_g": "ਹਿੱਪ ਥੋੜ੍ਹੇ ਉੱਪਰ। ਮੋਢਿਆਂ ਤੋਂ ਪੈਰਾਂ ਤੱਕ ਇੱਕ ਲਾਈਨ।", "fix_ease": "ਰੁਕੋ। ਦੋ ਲੰਬੇ ਸਾਹ ਲਓ। ਮੈਂ ਸੈੱਟ ਛੋਟਾ ਕਰ ਦਿੱਤਾ, ਹੁਣ ਹੌਲੀ ਤੇ ਸਹੀ ਕਰੋ।", "coach_rest": "ਬਹੁਤ ਵਧੀਆ। ਹੁਣ ਸਾਹ ਲਓ, ਅਗਲਾ ਸੈੱਟ ਆ ਰਿਹਾ ਹੈ।", "coach_rest2": "ਸੈੱਟ ਪੂਰਾ! ਹੱਥ ਪੈਰ ਢਿੱਲੇ ਛੱਡੋ।", "coach_go": "ਚਲੋ, ਅਗਲਾ ਸੈੱਟ। ਹੌਲੀ ਤੇ ਪੂਰਾ!", "coach_last": "ਇਹ ਆਖ਼ਰੀ ਸੈੱਟ ਹੈ। ਫਾਰਮ ਸਹੀ ਰੱਖਣਾ!", "hold_half": "ਅੱਧਾ ਹੋ ਗਿਆ! ਸਾਹ ਲੈਂਦੇ ਰਹੋ।", "plank_ready": "ਹੁਣ ਪਲੈਂਕ! ਕੈਮਰੇ ਵੱਲ ਪਾਸਾ ਕਰੋ, ਹੱਥ ਮੋਢਿਆਂ ਦੇ ਹੇਠਾਂ।"},
    "kn-IN": {"Careful: push your knees out, over your toes": "ಎಚ್ಚರಿಕೆ: ಮೊಣಕಾಲುಗಳನ್ನು ಹೊರಕ್ಕೆ ತಳ್ಳಿ, ಕಾಲ್ಬೆರಳುಗಳ ನೇರಕ್ಕೆ ಇರಲಿ"},
    "ur-IN": {k: k for k in ["Tip: the bent knee follows your toes"]},
    "as-IN": {k: k for k in ["Tip: the bent knee follows your toes", "Tip: shoulders down, never snap the elbow"]},
    "od-IN": {k: k for k in ["Tip: the bent knee follows your toes"]},
    "ne-IN": {k: k for k in ["Tip: the bent knee follows your toes", "Tip: shoulders down, never snap the elbow"]},
    "kok-IN": {k: k for k in ["Tip: the bent knee follows your toes", "Tip: shoulders down, never snap the elbow"]},
    "te-IN": {k: k for k in ["Tip: shoulders down, never snap the elbow"]},
    "sd-IN": {k: k for k in ["Tip: the bent knee follows your toes", "Tip: land softly with bent knees", "Tip: stand tall, keep breathing", "Tip: stand tall, land softly", "Careful: lift your hips into one straight line"]},
}.items():
    BY_HAND.setdefault(_lang, {}).update(_more)
WRITER = (
    "You localise a funny workout game set on a Mumbai train into everyday spoken {lang}, in its own script. For each `items` entry write the same message natively under the same key. "
    "Keep any exercise instruction exact: the same body part, direction and action. Keep the tease about effort only; never mention body, weight, looks, religion, caste, region or gender. "
    "If a joke does not work, use a local one with the same meaning. Keep station names, numbers and common English words such as seat, ticket, squat, train as people say them. "
    "Address the player in a gender-neutral way. Short lines, no explanations, no Latin letters."
)
EDITOR = (
    "You check the {lang} screen text of a home workout game set on a Mumbai train. The player earns the train fare with exercise, a camera watches them, and Aunty, a conductor and a ticket checker talk to them. "
    "Each entry in `items` has the `english` original and a machine `draft`. The draft may be wrong. Return, under the same key, short and natural {lang} in its own script that means exactly what `english` means. "
    "Facts must not change: 'The mic is off' states a fact and is not an order. 'Ride' is one session of the game; 'hold' means stay in a pose or wait; 'reps' are exercise repetitions; 'board' means get on the train. "
    "Keep {{n}}, {{name}} and {{time}} exactly. Keep PDF, camera, mic, Sarvam. Write Aunty, chai, express, squat, lunge and the names of moves the way they sound. Buttons stay one to four words. Be polite and gender-neutral, for the player and for the game."
)
# A cue that names the wrong body part could hurt someone, so each one is translated back and checked.
CUES = {
    "fix_up": r"hand|arm", "fix_side": r"hand|arm", "fix_shape": r"hand|arm", "fix_still": r"hand|arm", "fix_low": r"hip|butt|waist|back|down|low|sit", "fix_tall": r"stand|straight|up",
    "fix_lean": r"back|chest|spine|straight", "fix_fast": r"slow|gentl|eas", "fix_sag": r"hip|waist|back|butt", "Careful: push": r"knee", "Tip: heels": r"knee", "Tip: the bent": r"knee", "Tip: hands": r"hand", "Tip: land": r"knee", "Careful: chest": r"back|chest", "Careful: go down": r"slow", "Careful: lift": r"hip|waist|butt",
    "Turn side-on": r"side", "A small hop": r"knee", "Sit back like": r"sit|chair",
    "fix_tilt": r"shoulder|straight|middle|cent", "fix_knees": r"knee", "fix_march": r"knee", "fix_lunge": r"knee|foot|feet|leg|side|bend|lean", "fix_punch": r"hand|arm",
    "Knees up": r"knee", "Press both": r"hand|arm", "fix_bend": r"elbow|hand|arm", "Sit back": r"hip|waist|butt|sit", "Step wide": r"knee", "Straighten one arm": r"arm|hand", "Both arms": r"arm|hand", "Arms": r"arm|hand", "One arm": r"arm|hand", "Half squat": r"palm|hand",
}


async def wrong_cues(lang: str, items: dict[str, str]) -> list[str]:
    """Keys whose line no longer names the body part it should."""
    checks = [(k, v, next((r for c, r in CUES.items() if k.startswith(c)), "")) for k, v in items.items()]
    checks = [c for c in checks if c[2]]
    bad = []
    for i in range(0, len(checks), 10):
        part = checks[i:i + 10]
        out = await patient(lambda: sarvam.translate("\n".join(f"{n}. {v}" for n, (_, v, _) in enumerate(part, 1)), "en-IN", lang))
        backs = re.split(r"(?:^|\s)\d+\.\s", out)[1:]
        if len(backs) != len(part):
            backs = [await patient(lambda v=v: sarvam.translate(v, "en-IN", lang)) for _, v, _ in part]
        bad += [k for (k, _, need), back in zip(part, backs) if not re.search(need, back, re.I)]
    return bad


def screen_text() -> tuple[set[str], set[str], set[str]]:
    """Every t("...") and formal("...") in the frontend, plus names and hints from config.ts."""
    plain, formal, hints = set(), set(), set()
    string = r'"((?:[^"\\]|\\.)+)"'
    for f in [*FRONT.glob("game/*.tsx"), *FRONT.glob("game/*.ts")]:
        src = f.read_text(encoding="utf-8")
        plain |= set(re.findall(r"\b(?:t|tr)\(" + string, src)) | set(re.findall(r"kind === \"hold\" \? " + string, src))
        plain |= {m for line in src.splitlines() if "setStatus(" in line or "setError(" in line for m in re.findall(string, line) if " " in m and ");" not in m}
        formal |= set(re.findall(r"\bformal\(" + string, src)) | set(re.findall(r"<Both text=" + string, src))
        formal |= {m for g in re.findall(r"<Both text=\{(.+?)\} />", src) for m in re.findall(string, g)}
    formal |= {"My knees", "My back", "My shoulders"} | set(re.findall(r'"(Careful: [^"]+)"', (FRONT / "core" / "posture.ts").read_text(encoding="utf-8"))) | set(re.findall(r'"(Tip: [^"]+)"', (FRONT / "core" / "config.ts").read_text(encoding="utf-8")))
    plain |= {"Knee", "Hip", "Arm", "Elbow", "Full rep: {n}° or less", "Full rep: {n}° or more", "Dumbbells", "Resistance band", "Water bottles", "Backpack", "of {n}", "Aunty", "Conductor", "Ticket checker", "Announcement", "Hold the squat", "Loading the pose tracker", "Opening the doors", "You are the announcer", "Sell samosas", "Praise Aunty", "Your best excuse", "Hero's entry"}
    plain |= {m for m in re.findall(string, (FRONT / "core" / "story.ts").read_text(encoding="utf-8")) if " " in m and "{" in m}
    cfg = (FRONT / "core" / "config.ts").read_text(encoding="utf-8")
    plain |= set(re.findall(r"(?:label|blurb): " + string, cfg)) | set(re.findall(r"(?:march|reach|squat|lunge|punch|jump|sit|plank|handles|door|pakad|patli|namaste): \{ name: " + string, cfg))
    hud, form = ((FRONT / x).read_text(encoding="utf-8") for x in ("game/Hud.tsx", "core/fix.ts"))
    for block in (re.search(r"const CUE\b.*?= (\{.*?\});", hud), re.search(r"const TELL\b.*?= (\{.*?\n\});", form, re.S)):  # what to fix, picked by code and so not inside t("...")
        hints |= set(re.findall(string, block[1]))
    hints |= {"Get into the pose", "Lift your hips"}
    plain |= {"You reached {a}°. It needs {b}° or less", "You reached {a}°. It needs {b}° or more", "Do the full move"} | set(re.findall(r"(?:title|text): " + string, (FRONT / "core" / "story.ts").read_text(encoding="utf-8")))
    hints |= set(re.findall(r"hint: " + string, cfg)) | {"Stay low for bonus money. Stand up any time."}
    return {x for x in plain - formal - hints if re.search("[a-z]", x, re.I)}, formal, hints


_gap = asyncio.Lock()


async def patient(job):
    """The free plan allows 60 calls a minute, so start one a second and wait when it says slow down."""
    for _ in range(8):
        async with _gap:
            await asyncio.sleep(1.1)
        try:
            return await job()
        except sarvam.SarvamError as e:
            if e.status not in (429, 503, 504, 502):
                raise
            await asyncio.sleep(8)
    return await job()


def intact(text: str, out: str) -> str:
    """Put back {n} and {name} if only their case changed. Empty when one was lost or made up."""
    for slot in re.findall(r"\{\w+\}", text):
        out = re.sub(re.escape(slot), slot, out, flags=re.I)
        if slot not in out:
            return ""
    if set(re.findall(r"\{\w+\}", out)) - set(re.findall(r"\{\w+\}", text)):  # one was made up
        return ""
    if re.search(r"(.{10,}?)[\s.،,]*\1", out) and not re.search(r"(.{10,}?)[\s.,]*\1", text):  # the translator got stuck and repeats itself
        return ""
    return out.strip() if text.endswith((".", "!", "?")) else out.strip().rstrip(".।۔᱾꯫ ")


async def screens(lang: str, texts: list[str], formal: bool) -> dict[str, str]:
    """Send numbered lists of about 600 characters. Anything that comes back wrong is sent again alone."""
    groups: list[list[str]] = [[]]
    for text in texts:
        if sum(map(len, groups[-1])) + len(text) > 600:
            groups.append([])
        groups[-1].append(text)

    async def some(group: list[str]) -> dict[str, str]:
        body = "\n".join(f"{i}. {x}" for i, x in enumerate(group, 1))
        out = await patient(lambda: sarvam.translate(body, lang, "en-IN", formal))
        parts = [p.strip() for p in re.split(r"(?:^|\s)\d+\.\s", out)[1:]]
        good = {t: intact(t, p) for t, p in zip(group, parts)} if len(parts) == len(group) else {}
        for text in group:
            if not good.get(text):
                good[text] = intact(text, await patient(lambda text=text: sarvam.translate(text, lang, "en-IN", formal)))
                if not good[text]:
                    print(lang, "stays in English:", text)
        return {k: v for k, v in good.items() if v}
    done: dict[str, str] = {}
    for part in await asyncio.gather(*(some(g) for g in groups if g)):
        done |= part
    return done


async def native(lang: str, items: dict[str, str]) -> dict[str, str]:
    """105B, eight at a time, so one bad reply never spoils the rest."""
    async def some(part: dict[str, str]) -> dict[str, str]:
        out = await patient(lambda: sarvam.write_json(WRITER.format(lang=sarvam.LANGS[lang]), {"items": part}, "lines", {k: {"type": "string"} for k in part}, max_tokens=1600, temperature=0.3))
        return {k: str(out[k]).strip() for k in part if out.get(k)}
    keys, done = list(items), {}
    parts = [{k: items[k] for k in keys[i:i + 8]} for i in range(0, len(keys), 8)]
    for got in await asyncio.gather(*map(some, parts), return_exceptions=True):
        if isinstance(got, BaseException):
            print(lang, "lines skipped, run again:", got)
        else:
            done |= got
    return done


async def polish(lang: str, drafts: dict[str, str]) -> dict[str, str]:
    """A translator sees one line at a time and guesses. 105B knows it is a game screen, so it corrects each draft."""
    async def some(part: list[str]) -> dict[str, str]:
        items = {f"s{i}": {"english": en, "draft": drafts[en]} for i, en in enumerate(part)}
        out = await patient(lambda: sarvam.write_json(EDITOR.format(lang=sarvam.LANGS[lang]), {"items": items}, "screens", {k: {"type": "string"} for k in items}, max_tokens=2500, temperature=0.1))
        return {en: fixed for i, en in enumerate(part) if (fixed := intact(en, str(out.get(f"s{i}") or "")))}
    keys, done = sorted(drafts), {}
    for got in await asyncio.gather(*(some(keys[i:i + 10]) for i in range(0, len(keys), 10)), return_exceptions=True):
        if isinstance(got, BaseException):
            print(lang, "drafts not checked, run again:", got)
        else:
            done |= got
    return done


async def small(lang: str) -> None:
    """One of the 12 languages 105B cannot be trusted to write. The hand-written English lines go through Sarvam Translate."""
    path = OUT / f"{lang}.json"
    have = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"lines": {}, "ui": {}}
    plain, formal, hints = screen_text()
    english = json.loads((OUT / "en-IN.json").read_text(encoding="utf-8"))["lines"]
    keep, new = plain | formal | hints, {k: v for k, v in english.items() if k not in have["lines"]}
    done = await screens(lang, sorted({*new.values(), *(keep - set(have["ui"]))}), True)
    have["lines"] |= {k: done[v] for k, v in new.items() if v in done} | {"twister": TWISTER[lang]}
    have["ui"] |= {k: done[k] for k in keep if k in done} | {en: by[lang] for en, by in FIXED.items()} | BY_HAND.get(lang, {})
    fresh = {**{k: have["lines"][k] for k in new if k.startswith("fix_") and k in have["lines"]}, **{h: done[h] for h in hints if h in done}}
    for k in await wrong_cues(lang, fresh):  # an English or Hinglish cue is better than one that may name the wrong body part
        print(lang, "cue left out:", k, fresh[k])
        have["lines"].pop(k, None), have["ui"].pop(k, None)
    have = {"lines": {k: have["lines"][k] for k in LINES if k in have["lines"]}, "ui": {k: v for k, v in sorted(have["ui"].items()) if k in keep}}
    path.write_text(json.dumps(have, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(lang, len(have["lines"]), "lines,", len(have["ui"]), "screen texts")


async def make(lang: str) -> None:
    if lang in sarvam.BORROWED:
        return await small(lang)
    path = OUT / f"{lang}.json"
    have = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"lines": {}, "ui": {}}
    old = {*have["lines"], *have["ui"]}  # already checked once
    plain, formal, hints = screen_text()
    if lang == "en-IN":
        return
    if lang == "hi-IN":
        have["lines"] = {k: v["speech"] for k, v in LINES.items()}
    else:
        have["lines"]["twister"] = TWISTER[lang]
        have["lines"] |= await native(lang, {k: v["speech"] for k, v in LINES.items() if k not in have["lines"]})
    todo = sorted(hints - set(have["ui"]))
    got = await native(lang, {f"h{i}": h for i, h in enumerate(todo)})
    have["ui"] |= {h: got[f"h{i}"] for i, h in enumerate(todo) if f"h{i}" in got}
    for group, exact in ((plain, False), (formal, True)):
        fresh = await screens(lang, sorted(group - set(have["ui"])), exact)
        if "--polish" in sys.argv:
            fresh = {k: v for k, v in have["ui"].items() if k in group} | fresh
        have["ui"] = {k: v for k, v in have["ui"].items() if k not in fresh} | await polish(lang, {k: fresh.get(k, k) for k in {*fresh, *(group - set(have["ui"]))}})
    keep = plain | formal | hints
    hand = BY_HAND.get(lang, {})
    have["ui"] |= {en: by[lang] for en, by in FIXED.items()}
    for tries in range(4):
        cues = {**{k: v for k, v in have["lines"].items() if k.startswith("fix_") and lang != "hi-IN"}, **{h: have["ui"][h] for h in hints if h in have["ui"]}}
        cues = {k: v for k, v in cues.items() if k not in hand and k not in old}
        wrong = await wrong_cues(lang, cues)
        if not wrong:
            break
        print(lang, "wrong body part:", [(k, cues[k]) for k in wrong])
        if tries == 3:  # better a correct English or Hindi cue than a wrong one
            for k in wrong:
                have["lines"].pop(k, None), have["ui"].pop(k, None)
            break
        ids = {f"k{i}": k for i, k in enumerate(wrong)}
        for i, new in (await native(lang, {i: LINES[k]["speech"] if k in LINES else k for i, k in ids.items()})).items():
            have["lines" if ids[i] in LINES else "ui"][ids[i]] = new
    for k, v in hand.items():
        have["lines" if k in LINES else "ui"][k] = v
    have = {"lines": {k: have["lines"][k] for k in LINES if k in have["lines"]}, "ui": {k: v for k, v in sorted(have["ui"].items()) if k in keep}}
    OUT.mkdir(exist_ok=True)
    path.write_text(json.dumps(have, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(lang, len(have["lines"]), "lines,", len(have["ui"]), "screen texts")


async def main() -> None:
    langs = [a for a in sys.argv[1:] if not a.startswith("--")] or [x for x in sarvam.LANGS if x != "hinglish"]
    gate = asyncio.Semaphore(4)

    async def one(x: str) -> None:
        async with gate:
            await make(x)
    await asyncio.gather(*map(one, langs))


if __name__ == "__main__":
    asyncio.run(main())
