"""The player's words against the workout they get. No test here calls Sarvam."""
import json

import pytest

import sarvam
from test_backend import client, fake  # noqa: F401
from workout import amounts, ground, ground_edit, read_list


def short(items):
    """("plank", "20s"), ("squat", "3x10"): the way a person would say it."""
    return [(i["use"], (f"{i['sets']}x" if i.get("sets", 1) > 1 else "") + (f"{i['seconds']}s" if i.get("seconds") else str(i["reps"]))) for i in items]


def kinds(notes):
    return [n["kind"] for n in notes]


@pytest.mark.parametrize("text,want", [
    ("20 sec plank", [("seconds", 20)]), ("20sec", [("seconds", 20)]), ("20s plank", [("seconds", 20)]), ("plank for 20 seconds", [("seconds", 20)]),
    ("1 minute plank", [("seconds", 60)]), ("1.5 min", [("seconds", 90)]), ("1:30 plank", [("seconds", 90)]), ("1 min 30 sec plank", [("seconds", 90)]),
    ("one minute plank", [("seconds", 60)]), ("half a minute plank", [("seconds", 30)]), ("aadha minute", [("seconds", 30)]), ("dedh minute", [("seconds", 90)]),
    ("bees second plank", [("seconds", 20)]), ("twenty five squats", [("reps", 25)]), ("das squats", [("reps", 10)]),
    ("२० सेकंड प्लैंक", [("seconds", 20)]), ("बीस सेकंड प्लैंक", [("seconds", 20)]), ("২০ সেকেন্ড প্ল্যাঙ্ক", [("seconds", 20)]), ("20 விநாடி", [("seconds", 20)]), ("௨௦ விநாடி", [("seconds", 20)]),
    ("3 sets of 10 squats", [("sets", 3), ("reps", 10)]), ("3x10 squats", [("sets", 3), ("reps", 10)]), ("3 x 20 sec plank", [("sets", 3), ("seconds", 20)]), ("10x squats", [("reps", 10)]),
    ("3 rounds", [("rounds", 3)]), ("3 baar", [("times", 3)]), ("30 sec rest", [("rest", 30)]), ("rest for 30 seconds", [("rest", 30)]), ("30 second ka aaram", [("rest", 30)]),
    ("5 km run", [("distance", 5)]), ("10 kg squats", [("weight", 10)]), ("10-15 squats", [("reps", 10)]), ("10 se 15 squats", [("reps", 10)]),
    ("squats kar do", []), ("do squats", []), ("anyone", []), ("", []),
])
def test_amounts_are_read_with_their_unit(text, want):
    assert [(a.kind, a.value) for a in amounts(text) if not a.weak] == want


LISTS = [
    ("20 sec plank", [("plank", "20s")]),
    ("plank 20 sec", [("plank", "20s")]),
    ("4 platform march, 20 sec seat squat, 10 sec plank, 3 free jumps and 4 squats", [("march", "4"), ("sit", "20s"), ("plank", "10s"), ("jump", "3"), ("squat", "4")]),
    ("10 squats 20 sec plank 5 jumps", [("squat", "10"), ("plank", "20s"), ("jump", "5")]),
    ("squats 10, plank 20 sec, jumps 5", [("squat", "10"), ("plank", "20s"), ("jump", "5")]),
    ("squats 10 plank 20 sec jumps 5", [("squat", "10"), ("plank", "20s"), ("jump", "5")]),
    ("3 sets of 10 squats, 2x20 sec plank", [("squat", "3x10"), ("plank", "2x20s")]),
    ("30 sec march then 1 minute plank", [("march", "30s"), ("plank", "60s")]),
    ("bees second plank aur das squats", [("plank", "20s"), ("squat", "10")]),
    ("२० सेकंड प्लैंक और १० स्क्वॉट", [("plank", "20s"), ("squat", "10")]),
    ("squats, lunges and jumps 10 each", [("squat", "10"), ("lunge", "10"), ("jump", "10")]),
    ("squats 10-10-10", [("squat", "3x10")]),
    ("20 squats x 3", [("squat", "3x20")]),
    ("20 squats, 3 sets, 20 sec plank", [("squat", "3x20"), ("plank", "20s")]),
    ("plank 1 min 30, 10 squats", [("plank", "90s"), ("squat", "10")]),
    ("1 min plank 30 squats", [("plank", "60s"), ("squat", "30")]),
    ("1. 10 squats 2. 20 sec plank", [("squat", "10"), ("plank", "20s")]),
    ("1) 10 squats\n2) 20 sec plank", [("squat", "10"), ("plank", "20s")]),
    ("no plank, 10 squats", [("squat", "10")]),
    ("10 squats, plank nahi", [("squat", "10")]),
    ("10 plank and 10 squats and 10 sec plank", [("plank", "10s"), ("squat", "10"), ("plank", "10s")]),
]


@pytest.mark.parametrize("said,want", LISTS)
def test_a_list_can_be_read_without_any_ai(said, want):
    items, notes, _, _ = ground(said, *read_list(said))
    assert short(items) == want and "unclear" not in kinds(notes)


def test_the_players_number_beats_the_models_number():
    raw = [{"quote": "20 sec plank", "asked": "plank", "use": "plank", "reps": 20, "seconds": 0}, {"quote": "10 squats", "asked": "squats", "use": "squat", "reps": 20, "seconds": 0}]
    items, notes, _, problems = ground("20 sec plank, 10 squats", raw)
    assert short(items) == [("plank", "20s"), ("squat", "10")] and not notes and not problems


def test_swapped_numbers_and_order_are_put_right():
    raw = [{"quote": "squats", "asked": "squats", "use": "squat", "reps": 10}, {"quote": "20 sec plank", "asked": "plank", "use": "plank", "seconds": 10}]
    assert short(ground("20 sec plank, 10 squats", raw)[0]) == [("plank", "20s"), ("squat", "10")]


def test_nothing_is_dropped_or_invented_in_silence():
    raw = [{"quote": "10 squats", "asked": "squats", "use": "squat", "reps": 10}, {"quote": "15 lunges", "asked": "lunges", "use": "lunge", "reps": 15}]
    items, notes, _, problems = ground("10 squats, 20 sec plank", raw)
    assert short(items) == [("squat", "10")]
    assert [n["said"] for n in notes if n["kind"] == "unclear"] == ["20 sec plank"] and len(problems) == 2


@pytest.mark.parametrize("said,raw,kind,want", [
    ("squats", {"use": "squat", "reps": 12}, "how_many", "12"),
    ("0 squats", {"use": "squat", "reps": 0}, "how_many", "10"),
    ("plank", {"use": "plank", "seconds": 15}, "how_long", "15s"),
    ("10 plank", {"use": "plank", "reps": 10}, "as_seconds", "10s"),
    ("500 squats", {"use": "squat", "reps": 500}, "most", "40"),
    ("10 minute plank", {"use": "plank", "seconds": 600}, "longest", "120s"),
    ("10-15 squats", {"use": "squat", "reps": 15}, "two_numbers", "10"),
    ("5 km run", {"use": "march", "reps": 5}, "distance", "30"),
    ("10 squats in 30 sec", {"use": "squat", "reps": 10, "seconds": 30}, "reps_not_time", "10"),
])
def test_every_guess_is_told(said, raw, kind, want):
    items, notes, _, _ = ground(said, [{"quote": said, "asked": said, **raw}])
    assert short(items)[0][1] == want and kinds(notes) == [kind]


def test_rounds_rest_and_weights_are_not_exercises():
    raw = [{"quote": "10 squats", "asked": "squats", "use": "squat", "reps": 10}, {"quote": "20 sec plank", "asked": "plank", "use": "plank", "seconds": 20}]
    items, notes, rounds, problems = ground("10 squats with 5 kg, 30 sec rest, 20 sec plank, 3 rounds", raw)
    assert rounds == 3 and items[0]["rest"] == 30 and "rest" not in items[1] and not notes and not problems
    assert ground("10 squats, 20 sec plank, repeat 2 times", raw)[2] == 2
    assert ground("10 squats, 20 sec plank", raw)[2] == 1  # said once, done once


def test_words_the_model_did_not_understand_are_told_back():
    notes = ground("10 squats aur 5 blorfing", [{"quote": "10 squats", "asked": "squats", "use": "squat", "reps": 10}], ["blorfing", "never said"])[1]
    assert [(n["kind"], n["said"]) for n in notes] == [("unclear", "5 blorfing")]


def test_a_number_in_another_language_is_checked_in_english():
    raw = [{"quote": "இருபது விநாடி பிளாங்க்", "asked": "பிளாங்க்", "use": "plank", "seconds": 20}]
    assert ground("இருபது விநாடி பிளாங்க்", raw, english="twenty seconds plank")[1] == []
    assert kinds(ground("இருபது விநாடி பிளாங்க்", raw)[1]) == ["how_long"]


NOW = [{"asked": "squat", "use": "squat", "reps": 4}, {"asked": "plank", "use": "plank", "reps": 1, "seconds": 10}]


def edit(said, **out):
    return ground_edit(said, NOW, {"remove": [], "change": [], "add": [], **out})


def test_changes_keep_to_what_was_said():
    items, notes, *_ = edit("make the plank 20 sec", change=[{"number": 2, "use": "plank", "quote": "plank 20 sec", "reps": 20, "seconds": 0}])
    assert short(items) == [("squat", "4"), ("plank", "20s")] and not notes
    assert short(edit("plank 20 seconds instead of 10", change=[{"number": 2, "use": "plank", "quote": "plank 20 seconds instead of 10", "seconds": 20}])[0])[1] == ("plank", "20s")
    assert short(edit("5 more squats", change=[{"number": 1, "use": "squat", "quote": "5 more squats", "reps": 9}])[0])[0] == ("squat", "9")
    assert short(edit("squats double karo", change=[{"number": 1, "use": "squat", "quote": "squats double karo", "reps": 8}])[0])[0] == ("squat", "8")
    items, notes, *_ = edit("plank hata do aur 5 jumps add karo", remove=[{"number": 2, "use": "plank"}], add=[{"quote": "5 jumps", "asked": "jumps", "use": "jump", "reps": 5}])
    assert short(items) == [("squat", "4"), ("jump", "5")] and not notes


def test_an_unclear_change_changes_nothing_and_says_so():
    items, notes, *_ = edit("squats ko badlo", change=[{"number": 1, "use": "squat", "quote": "squats ko badlo", "reps": 25}])
    assert short(items) == short(NOW) and kinds(notes) == ["unclear"]
    items, notes, *_ = edit("woh wala kar do")
    assert short(items) == short(NOW) and kinds(notes) == ["unclear"]


def test_the_model_gets_one_chance_to_repair(client, monkeypatch):
    fake(monkeypatch, {})
    asked = []

    async def write(_system, payload, *_a, **_k):
        asked.append(payload)
        items = [{"quote": "10 squats", "asked": "squats", "use": "squat", "reps": 10}]
        return {"name": "Mix", "text": "Chalo", "speech": "चलो", "items": items + ([{"quote": "20 sec plank", "asked": "plank", "use": "plank", "seconds": 20}] if len(asked) > 1 else [])}
    monkeypatch.setattr(sarvam, "write_json", write)
    r = client.post("/api/plan", data={"text": "10 squats, 20 sec plank"}).json()
    assert short(r["items"]) == [("squat", "10"), ("plank", "20s")] and r["notes"] == [] and r["rounds"] == 1
    assert len(asked) == 2 and "20 sec plank" in json.dumps(asked[1]["problems"])


def test_a_typed_list_works_when_the_ai_is_down(client, monkeypatch):
    async def broke(*_a, **_k):
        raise sarvam.SarvamError(402, "no credits")
    monkeypatch.setattr(sarvam, "write_json", broke)
    r = client.post("/api/plan", data={"text": "20 sec plank, 10 squats, 5 blorfing"}).json()
    assert short(r["items"]) == [("plank", "20s"), ("squat", "10")] and kinds(r["notes"]) == ["no_ai", "unclear"]
    r = client.post("/api/plan", data={"text": "kuch bhi"}).json()
    assert r["items"] == [] and kinds(r["notes"]) == ["no_ai", "unclear"]
