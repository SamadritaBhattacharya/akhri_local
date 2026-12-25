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
from rules import RateLimiter, clean_plan, command_from, is_claim, is_contradiction, pain_level, said_it, spoken_language, verdict_from, video_id  # noqa: E402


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
        assert len(words["lines"]) >= len(main.LINES) - 3, lang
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
    assert [(i["use"], i["reps"]) for i in got] == [("squat", 20), ("patli", 1), ("march", 10)] and clean_plan("nope") == []


def test_plan_route(client, monkeypatch):
    fake(monkeypatch, {"name": "Mix", "items": [{"asked": "boxing", "use": "punch", "reps": 20}], "text": "Chalo", "speech": "चलो"})

    async def title(_):
        return "Boxing for beginners"
    monkeypatch.setattr(sarvam, "video_title", title)
    assert client.post("/api/plan", data={"url": "https://youtu.be/gC_L9qAHVJ8"}).json()["items"] == [{"asked": "boxing", "use": "punch", "reps": 20}]
    assert client.post("/api/plan", data={"url": "https://evil.com/x"}).status_code == 422
    assert client.post("/api/plan", data={"text": "my knee hurts"}).json()["pain"] == "possible"
