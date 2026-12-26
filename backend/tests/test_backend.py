import asyncio
import json
import re
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).parents[1]))
import main  # noqa: E402
import sarvam  # noqa: E402
from rules import RateLimiter, clean_plan, command_from, fit_time, is_claim, is_contradiction, edit_plan, lost_numbers, minutes_in, names_new_list, pain_level, plan_seconds, said_it, spoken_language, verdict_from, video_id  # noqa: E402


@pytest.fixture
def client(monkeypatch):
    for name in ("talk_limit", "line_limit", "status_limit", "ticket_limit"):
        monkeypatch.setattr(main, name, RateLimiter(1000))
    monkeypatch.setenv("SARVAM_API_KEY", "")
    return TestClient(main.app)


@pytest.mark.parametrize("text,level", [
    ("Mera pair dukh raha hai", "possible"),
    ("मेरे घुटने में दर्द है", "possible"),
    ("I feel dizzy", "possible"),
    ("chest pain ho raha hai", "urgent"),
    ("I have a pain in my chest", "urgent"),
    ("सीने में दर्द है", "urgent"),
    ("saans nahi aa rahi", "urgent"),
    ("I can't breathe", "urgent"),
    ("Aunty main subah se khada hoon", "none"),
    ("Seat meri hai", "none"),
])
def test_pain(text, level):
    assert pain_level(text) == level


def test_verdict_needs_confidence():
    assert verdict_from({"choice": "rejected", "probabilities": {"convinced": .3, "unsure": .3, "rejected": .4}})[0] == "unsure"
    assert verdict_from({"choice": "convinced", "probabilities": {"convinced": .8, "unsure": .1, "rejected": .1}}) == ("convinced", pytest.approx(.85))
    assert verdict_from({}) == ("unsure", 0)


def test_only_confident_contradiction_counts():
    assert is_contradiction({"choice": "contradiction", "probabilities": {"contradiction": .9}})
    assert not is_contradiction({"choice": "contradiction", "probabilities": {"contradiction": .6}})
    assert not is_contradiction({"choice": "unclear", "probabilities": {"contradiction": .1}})


def test_forgetting_is_not_a_claim():
    assert is_claim("boarded at Dadar")
    assert not any(is_claim(t) for t in ["", "forgot boarding station", "Yaad nahi, sir.", "याद नहीं"])


def test_rate_limit_resets():
    r = RateLimiter(2, 60)
    assert [r.allow("a", 0), r.allow("a", 1), r.allow("a", 2), r.allow("b", 2), r.allow("a", 61)] == [True, True, False, True, True]


def test_pain_stops_everything_before_any_ai_call(client, monkeypatch):
    async def boom(*_a, **_k):
        raise AssertionError("no AI call may run after a pain report")
    monkeypatch.setattr(sarvam, "decide", boom)
    monkeypatch.setattr(sarvam, "write_json", boom)
    for path in ("/api/argue", "/api/question"):
        assert client.post(path, data={"text": "chest pain"}).json() == {"heard": "chest pain", "pain": "urgent"}


def test_argue_and_question_flow(client, monkeypatch):
    seen = {}

    async def decide(state, questions):
        seen["state"] = state
        return {"pain": {"noul": .01}, "verdict": {"choice": "convinced", "probabilities": {"convinced": .9}},
                "match": {"choice": "contradiction", "probabilities": {"contradiction": .93}}}

    async def write(system, payload, name, properties, **_):
        seen["payload"] = payload
        if name == "comebacks":
            return {"lines": [{"text": "Theek hai, baitho.", "speech": "ठीक है, बैठो।"}]}
        return {"text": "Theek hai, baitho.", "speech": "ठीक है, बैठो।", "topic": "boarding_station", "claim": "Dadar"}

    async def speak(text, who, lang):
        return b"mp3"
    monkeypatch.setattr(sarvam, "decide", decide)
    monkeypatch.setattr(sarvam, "write_json", write)
    monkeypatch.setattr(sarvam, "speak", speak)
    r = client.post("/api/argue", data={"text": "Subah se khada hoon"}).json()
    assert r["verdict"] == "convinced" and r["reply"] == {"text": "Theek hai, baitho.", "audio": "bXAz"}
    r = client.post("/api/question", data={"text": "Dadar se", "claims": json.dumps([{"topic": "boarding_station", "claim": "Andheri"}])}).json()
    assert r["result"] == "contradiction" and seen["state"]["earlier_claims"][0]["claim"] == "Andheri"


def test_broken_json_is_asked_for_once_more(monkeypatch):
    replies = ["not json", '{"text": "Baitho"}', "bad", "bad"]

    async def post(*_, **__):
        return {"choices": [{"message": {"content": replies.pop(0)}}]}

    monkeypatch.setattr(sarvam, "_post", post)
    assert asyncio.run(sarvam.write_json("", {}, "x", {"text": {}})) == {"text": "Baitho"}
    with pytest.raises(sarvam.SarvamError):
        asyncio.run(sarvam.write_json("", {}, "x", {"text": {}}))
    assert replies == []


def test_a_cut_off_reply_is_kept_when_its_line_is_whole():
    assert sarvam._json('{"text": "Baitho", "speech": "बैठो"\n  \n  ') == {"text": "Baitho", "speech": "बैठो"}
    with pytest.raises(ValueError):
        sarvam._json('{"text": "Bai')


def test_no_key_is_a_clean_error(client):
    r = client.post("/api/argue", data={"text": "please aunty"})
    assert r.status_code == 502 and "KEY" not in r.text


def test_limits(client):
    assert client.get("/api/line/nope").status_code == 404
    assert client.post("/api/argue", files={"audio": ("a.webm", b"0" * 1_600_000, "audio/webm")}).status_code == 413


def test_frontend_lines_match():
    root = Path(__file__).parents[2]
    front = json.loads((root / "frontend" / "core" / "lines.json").read_text(encoding="utf-8"))
    assert front == main.LINES


def test_pain_in_another_language_is_caught_through_english(client, monkeypatch):
    async def english(text, target, source="auto", formal=False):
        assert (target, source) == ("en-IN", "ta-IN")
        return "I have chest pain"

    async def boom(*_a, **_k):
        raise AssertionError("no AI judge may run after a pain report")
    monkeypatch.setattr(sarvam, "translate", english)
    monkeypatch.setattr(sarvam, "decide", boom)
    for path in ("/api/argue", "/api/question", "/api/talk", "/api/perform", "/api/plan", "/api/command", "/api/shout"):
        r = client.post(path, data={"text": "எனக்கு நெஞ்சு வலிக்குது", "lang": "ta-IN", "line": "shout_home", "act": "excuse"}).json()
        assert r["pain"] == "urgent", path


@pytest.mark.parametrize("text,action", [
    ("Ek chai do bhaiya", "chai"), ("एक चाय दो", "chai"), ("Express chahiye", "express"), ("easy karo", "easier"), ("aur tez", "harder"),
    ("bas", "stop"), ("ruko", "pause"), ("mausam achha hai", "none"),
])
def test_commands(text, action):
    assert command_from(text) == action


def test_lines_match_loosely():
    assert said_it("ghar aa gaya", "Ghar aa gaya!") == 1
    assert said_it("आज तो ट्रेन पकड़नी है", "आज तो ट्रेन पकड़नी है!") == 1
    assert said_it("aaj to train pakadna hai", "Aaj toh train pakadni hai!") > 0.8
    assert said_it("mujhe bhook lagi hai", "Ghar aa gaya!") < 0.55
    assert said_it("", "Ghar aa gaya!") == 0


def test_every_language_is_ready():
    for lang in sarvam.LANGS:
        assert set(sarvam.VOICES[lang]) == {"aunty", "conductor", "tc", "announcer"}
        if lang == "hinglish":
            continue
        words = main.WORDS[lang]
        assert len(words["lines"]) >= (100 if lang in sarvam.BORROWED else len(main.LINES) - 3), lang  # unsure exercise cues are left out
        for en, there in words["ui"].items():
            assert set(re.findall(r"{\w+}", en)) == set(re.findall(r"{\w+}", there)), (lang, en)


def test_unknown_language_and_player_lines(client):
    assert client.get("/api/lang/xx").status_code == 404
    assert client.get("/api/line/tc_ok?lang=../..").status_code == 404
    assert client.get("/api/line/shout_home").status_code == 404
    assert client.post("/api/ticket", files={"photo": ("a.pdf", b"x", "application/pdf")}).status_code == 415


@pytest.mark.parametrize("text,chosen,found,sure,answer", [
    ("আন্টি, আমার কতটা progress হয়েছে?", "hinglish", "bn-IN", .9, "bn-IN"), ("আন্টি, আমার কতটা progress হয়েছে?", "ta-IN", "", 0, "bn-IN"),
    ("இன்னும் எத்தனை ஸ்டேஷன்", "hinglish", "", 0, "ta-IN"), ("एक चाय दो", "hinglish", "hi-IN", .9, "hinglish"), ("मला चहा हवा", "hinglish", "mr-IN", .9, "mr-IN"),
    ("मला चहा हवा", "mr-IN", "", 0, "mr-IN"), ("एक चाय दो", "ta-IN", "hi-IN", .9, "hi-IN"), ("how much money do I have", "hinglish", "en-IN", .95, "en-IN"), ("chai do", "hinglish", "en-IN", .95, "hinglish"),
])
def test_answers_in_the_language_that_was_spoken(text, chosen, found, sure, answer):
    assert spoken_language(text, chosen, found, sure) == answer


def fake(monkeypatch, out, pain=.01):
    seen = {}

    async def decide(state, questions):
        return {"pain": {"noul": pain}, "best": {"choice": "line_1"}, "verdict": {"choice": "convinced", "probabilities": {"convinced": .9}}}

    async def write(system, payload, name, properties, **_):
        seen.update(payload=payload, system=system)
        return out

    async def speak(text, who, lang):
        seen.update(voice=(who, lang), spoken=text)
        return b"mp3"
    for name, f in (("decide", decide), ("write_json", write), ("speak", speak)):
        monkeypatch.setattr(sarvam, name, f)
    return seen


def test_talk_answers_with_ride_facts_and_does_the_order(client, monkeypatch):
    seen = fake(monkeypatch, {"action": "chai", "text": "Lo chai", "speech": "लो चाय"})
    r = client.post("/api/talk", data={"text": "ek chai do", "ride": json.dumps({"money": 90, "note": "x" * 500})}).json()
    assert r["action"] == "chai" and r["reply"]["text"] == "Lo chai" and seen["payload"]["ride"]["money"] == 90 and len(seen["payload"]["ride"]["note"]) == 60


def test_talk_drops_the_joke_when_prism_hears_pain(client, monkeypatch):
    fake(monkeypatch, {"action": "none", "text": "haha", "speech": "haha"}, pain=.9)
    r = client.post("/api/talk", data={"text": "kuch theek nahi lag raha"}).json()
    assert r["pain"] == "possible" and "reply" not in r


def test_overheard_chat_is_ignored_but_a_button_press_is_answered(client, monkeypatch):
    fake(monkeypatch, {"action": "ignore", "text": "Haan?", "speech": "हाँ?"})
    assert "reply" not in client.post("/api/talk", data={"text": "mummy baad mein", "overheard": "true"}).json()
    assert client.post("/api/talk", data={"text": "mummy baad mein"}).json()["action"] == "none"


def test_prism_picks_the_comeback(client, monkeypatch):
    seen = fake(monkeypatch, {"lines": [{"text": "a", "speech": "a"}, {"text": "b", "speech": "bee"}, {"text": "c", "speech": "c"}]})
    assert client.post("/api/argue", data={"text": "Subah se khada hoon"}).json()["reply"]["text"] == "b" and seen["spoken"] == "bee"
    assert client.post("/api/roast", data={"moment": "end"}).json()["reply"]["text"] == "b"


def test_only_a_video_id_leaves_a_link():
    assert video_id("https://www.youtube.com/watch?list=1&v=gC_L9qAHVJ8&t=3") == video_id("https://youtu.be/gC_L9qAHVJ8?si=x") == video_id("youtube.com/shorts/gC_L9qAHVJ8") == "gC_L9qAHVJ8"
    assert video_id("https://evil.com/?u=http://169.254.169.254/") == video_id("https://youtu.be/short") == ""


def test_plan_keeps_only_countable_moves_in_safe_amounts():
    got = clean_plan([{"asked": "squats", "use": "squat", "reps": 500}, {"asked": "swim", "use": "swim", "reps": 9}, "x", {"asked": "tree", "use": "patli", "reps": "?"}, {"use": "march", "reps": 1}])
    assert [(i["use"], i["reps"]) for i in got] == [("squat", 40), ("patli", 1), ("march", 1)] and clean_plan("nope") == []


def test_plan_keeps_the_players_own_numbers():
    got = clean_plan([{"use": "march", "reps": 4}, {"use": "sit", "reps": 0, "seconds": 20}, {"use": "plank", "seconds": 10}, {"use": "jump", "reps": 3}, {"use": "squat", "reps": 4}, {"use": "march", "reps": 0, "seconds": 30}, {"use": "plank", "seconds": 9999}])
    assert [(i["use"], i.get("seconds") or i["reps"]) for i in got] == [("march", 4), ("sit", 20), ("plank", 10), ("jump", 3), ("squat", 4), ("march", 30), ("plank", 120)]


@pytest.mark.parametrize("minutes", [5, 10, 15, 20, 30])
def test_coach_fits_the_time_they_have(minutes):
    items = clean_plan([{"use": "squat", "reps": 10, "sets": 3, "rest": 30}, {"use": "reach", "reps": 10, "sets": 3, "rest": 30}, {"use": "punch", "reps": 20, "sets": 3, "rest": 25}, {"use": "sit", "seconds": 20, "sets": 2, "rest": 30}], coach=True)
    total = (plan_seconds(fit_time(items, minutes)) + 210) / 60
    assert abs(total - minutes) <= max(1.5, minutes * 0.2)


def test_coach_route_and_changing_a_list(client, monkeypatch):
    fake(monkeypatch, {"equipment": "dumbbells", "name": "Coolie", "items": [{"asked": "goblet squat", "use": "squat", "reps": 8, "seconds": 0, "sets": 3, "rest": 30}], "remove": [{"number": 3, "use": "plank"}], "change": [{"number": 1, "use": "squat", "reps": 10, "seconds": 0}], "text": "Chalo", "speech": "चलो"})
    r = client.post("/api/plan", data={"coach": "true", "minutes": "10", "text": "12 minute hai"}).json()
    assert r["coach"] == {"minutes": 12, "gear": "dumbbells"} and r["items"][0]["rest"] == 30 and r["items"][0]["sets"] >= 2
    now = json.dumps([{"asked": "squat", "use": "squat", "reps": 4}, {"asked": "seat", "use": "sit", "seconds": 20}, {"asked": "plank", "use": "plank", "seconds": 10}])
    r = client.post("/api/plan", data={"text": "plank hata do, 10 squats", "speak": "true", "current": now}).json()
    assert [(i["use"], i.get("seconds") or i["reps"]) for i in r["items"]] == [("squat", 10), ("sit", 20)] and r["reply"]["text"] == "Chalo" and r["lang"] == "hinglish"
    assert client.post("/api/plan", data={"text": "plank", "current": "not json"}).status_code == 200


def test_changes_to_a_list_are_made_by_the_code():
    now = clean_plan([{"asked": "march", "use": "march", "reps": 4}, {"asked": "plank", "use": "plank", "seconds": 10}])
    assert edit_plan(now, {"remove": [{"number": 1, "use": "plank"}, {"number": 9, "use": "lunge"}, "x"], "change": [{"number": 1, "use": "march", "reps": 0, "seconds": 0}], "add": [{"use": "jump", "reps": 3}]}) == [now[0], {"asked": "", "use": "jump", "reps": 3}]
    assert edit_plan(now, {"change": [{"number": 2, "use": "plank", "reps": 0, "seconds": 25}]})[1]["seconds"] == 25
    assert edit_plan(now, {"change": [{"number": 2, "use": "plank", "reps": 5, "seconds": 0}]}) == now


def test_a_new_list_is_told_from_a_change():
    assert all(map(names_new_list, ("only 5 squats now", "mujhe 10 squats aur 5 jumps karne hai", "4 platform march, 20sec seat squat, 10sec plank")))
    assert not any(map(names_new_list, ("remove the plank", "make it 10 squats and 5 jumps", "plank 30 second aur squat 10 kar do", "5 punches bhi add karo", "10 seconds instead of 20", "sirf plank hata do")))


def test_a_number_that_got_lost_is_noticed():
    items = clean_plan([{"use": "lunge", "reps": 10}, {"use": "march", "reps": 10}])
    assert lost_numbers("10 lunges and 20 marches", items, 0) and not lost_numbers("10 lunges, 10 marches, 3 rounds", items, 3)


def test_time_is_read_from_what_was_said():
    assert [minutes_in(x) for x in ("mere paas 15 minute hai", "20 min, dumbbells", "मेरे पास १० मिनट हैं", "aadha ghanta", "two dumbbells", "999 min")] == [15, 20, 10, 30, None, 60]


def test_plan_route(client, monkeypatch):
    fake(monkeypatch, {"name": "Mix", "items": [{"asked": "boxing", "use": "punch", "reps": 20}], "text": "Chalo", "speech": "चलो"})

    async def title(_):
        return "Boxing for beginners"
    monkeypatch.setattr(sarvam, "video_title", title)
    assert client.post("/api/plan", data={"url": "https://youtu.be/gC_L9qAHVJ8"}).json()["items"] == [{"asked": "boxing", "use": "punch", "reps": 20}]
    assert client.post("/api/plan", data={"url": "https://evil.com/x"}).status_code == 422
    assert client.post("/api/plan", data={"text": "my knee hurts"}).json()["pain"] == "possible"


@pytest.mark.parametrize("chest,breath,mild", [
    ("মোৰ বুকুখন বিষাইছে।", "মই উশাহ ল’ব পৰা নাই।", "মোৰ মূৰ ঘূৰাইছে।"),
    ("میرے سینے میں درد ہو رہا ہے۔", "میں سانس نہیں لے پا رہی ہوں۔", "مجھے چکر آ رہے ہیں۔"),
    ("मेरो छाती दुखेको छ।", "म सास फेर्न सकिरहेको छैन।", "मेरो घुँडा दुखेको छ।"),
    ("میٛانہِ چھاتس چھٗ دگھ ۔", "مےٚ چھنہٕ شاہ یوان۔", "میٲنِس کۄٹھِس چھُ دگ ۔"),
    ("म्हजी हड्डें दुखता.", "म्हाका स्वास घेवंक जायना.", "घुंवळ येता म्हाका."),
    ("मम वक्षःस्थले पीडा भवति।", "अहं श्वासं ग्रहीतुं न शक्नोमि।", "मम जानुः पीड्यते।"),
    ("ᱤᱧᱟᱹᱜ ᱠᱚᱲᱟᱢ ᱦᱟᱹᱥᱩᱜ ᱠᱟᱱᱟ ᱾", "ᱤᱧ ᱥᱟᱸᱦᱮᱫ ᱵᱟᱹᱧ ᱦᱟᱛᱟᱣ ᱫᱟᱲᱮᱭᱟᱜ ᱠᱟᱱᱟ ᱾", "ᱤᱧ ᱵᱚᱦᱚᱜ ᱜᱮ ᱵᱩᱡᱷᱟᱹᱣ ᱮᱫᱟ ᱾"),
    ("ꯑꯩꯒꯤ ꯊꯕꯥꯛ ꯅꯥꯔꯦ꯫", "ꯑꯩ ꯁꯣꯔ ꯍꯣꯟꯕ ꯉꯝꯗꯦ꯫", "ꯑꯩꯒꯤ ꯈꯨꯎꯅ ꯅꯥꯔꯦ꯫"),
    ("आंनि बिखाया सायो।", "आं हां लानो हाया।", "आं खरगिदिंनाय मोनदाङो।"),
    ("मुंहिंजी छातीअ में सूरु थी रहियो आहे।", "मूंखे साहु न पियो लॻे।", "मूंखे चकर अची रहिया आहिनि।"),
    ("हमर छाती दुखैत अछि।", "हमरा साँस नहि लागि रहल अछि।", "हमर ठेहुन दुखैत अछि।"),
    ("मेरी छाती च पीड़ होआ दी ऐ।", "में साह् नेईं लेई सकदी।", "मेरे गोडे च पीड़ ऐ।"),
])
def test_pain_in_the_smaller_languages_needs_no_translation(chest, breath, mild):
    assert (pain_level(chest), pain_level(breath), pain_level(mild)) == ("urgent", "urgent", "possible")


@pytest.mark.parametrize("text", [
    "मुझ पर विश्वास करो आंटी", "मेरी सास नहीं मानती", "साहब मेरे पास टिकट है न सर", "मुझे पीडीएफ चाहिए", "स्वास्थ्य के लिए आया हूँ", "हां लाना चाय", "भ्रमण पर जा रहा हूँ", "হ্যাঁ না রে আন্টি", "شاہ رخ خان کی فلم",
])
def test_ordinary_words_are_not_pain(text):
    assert pain_level(text) == "none"


@pytest.mark.parametrize("text,chosen,found,sure,answer", [
    ("तुसें कीते", "doi-IN", "pa-IN", 1.0, "doi-IN"), ("ਤੁਸੀਂ ਕੀਤੇ", "hinglish", "pa-IN", 1.0, "pa-IN"),
    ("मेरो घुँडा कस्तो छ", "hinglish", "ne-IN", 1.0, "ne-IN"), ("मेरा स्कोर क्या है", "hinglish", "mai-IN", .6, "hinglish"),
    ("মোৰ কিমান পইণ্ট হ'ল", "hinglish", "bn-IN", .6, "as-IN"), ("আমার কত পয়েন্ট", "hinglish", "bn-IN", 1.0, "bn-IN"),
    ("میرا سکور کیا ہے", "ta-IN", "ur-IN", .9, "ur-IN"), ("میرا سکور کیا ہے", "hinglish", "ur-IN", .5, "hinglish"),
    ("ᱤᱧᱟᱹᱜ", "hinglish", "", 0, "sat-IN"), ("ꯑꯩꯒꯤ ꯁ꯭ꯀꯣꯔ", "hinglish", "", 0, "mni-IN"),
    ("ami koto point peyechi", "hinglish", "bn-IN", 1.0, "bn-IN"), ("chai do aunty please", "hinglish", "hi-IN", 1.0, "hinglish"),
])
def test_language_detection_covers_all_22(text, chosen, found, sure, answer):
    assert spoken_language(text, chosen, found, sure) == answer


def test_typed_english_letters_are_checked_but_tap_replies_are_not(client, monkeypatch):
    seen, asked = fake(monkeypatch, {"action": "none", "text": "দশ", "speech": "দশ"}), []

    async def lid(text):
        asked.append(text)
        return "bn-IN"

    async def english(*_):
        return "how many points"
    monkeypatch.setattr(sarvam, "typed_language", lid)
    monkeypatch.setattr(sarvam, "translate", english)
    assert client.post("/api/talk", data={"text": "ami koto point peyechi"}).json()["lang"] == "bn-IN" and seen["voice"] == ("aunty", "bn-IN")
    client.post("/api/talk", data={"text": main.LINES["opt_c6"]["text"]})
    assert asked == ["ami koto point peyechi"]


def test_a_neighbour_language_is_heard_again(client, monkeypatch):
    fake(monkeypatch, {"action": "none", "text": "ठीक", "speech": "ठीक"})
    calls = []

    async def hear(audio, kind, lang="hinglish", *_, **__):
        calls.append(lang)
        return ("ਤੁਸੀਂ", "pa-IN", 1.0) if lang == "unknown" else ("तुसें कीते", "doi-IN", 0.0)

    async def english(*_):
        return "you did"
    monkeypatch.setattr(sarvam, "hear", hear)
    monkeypatch.setattr(sarvam, "translate", english)
    r = client.post("/api/talk", data={"lang": "doi-IN"}, files={"audio": ("a", b"x", "audio/webm")}).json()
    assert calls == ["unknown", "doi-IN"] and r["heard"] == "तुसें कीते" and r["lang"] == "doi-IN"


def test_santali_is_spelled_by_sound_for_the_voice():
    said = sarvam.voiced("ᱟᱢ ᱫᱚ ᱑᱒ ᱥᱠᱣᱟᱴ ᱾", "sat-IN")
    assert sarvam.voiced("ꯁ꯭ꯀ꯭ꯋꯥꯠ ꯱꯲", "mni-IN").endswith("12 ।") and "12" in said and not any("\u1c50" <= c <= "\u1c7f" for c in said)
    assert set(sarvam.LANGS) == set(sarvam.VOICES) and len(sarvam.LANGS) == 24


def test_a_reply_the_translator_did_not_translate_is_asked_again(client, monkeypatch):
    seen, answers = fake(monkeypatch, {"action": "none", "text": "You have 40 rupees", "speech": "You have 40 rupees"}), []

    async def translate(text, target, *_):
        if target == "en-IN":
            return "how much money"
        answers.append(target)
        return text if len(answers) == 1 or len(answers) > 2 else "तपाईंसँग 40 रुपैयाँ छ"
    monkeypatch.setattr(sarvam, "translate", translate)
    ask = {"text": "मेरो कति पैसा छ", "lang": "ne-IN"}
    assert client.post("/api/talk", data=ask).json()["reply"]["text"].startswith("तपाईं") and seen["voice"] == ("aunty", "ne-IN")
    assert client.post("/api/talk", data=ask).json()["reply"]["text"] == "You have 40 rupees" and seen["voice"] == ("aunty", "en-IN")
