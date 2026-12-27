"""The player's words against the workout they get. No test here calls Sarvam."""
import json

import pytest

import gemini
import main
import sarvam
from test_backend import client  # noqa: F401
from workout import amounts, from_title, ground, ground_edit, read_edit, read_list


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
    ("10 sqats, 20 sec plnk, 5 luges", [("squat", "10"), ("plank", "20s"), ("lunge", "5")]),
    ("no plank, 10 squats", [("squat", "10")]),
    ("10 squats, plank nahi", [("squat", "10")]),
    ("Day 1: 10 squats, 20 lunges, 30 sec plank", [("squat", "10"), ("lunge", "20"), ("plank", "30s")]),
    ("2 dozen squats and half minute plank", [("squat", "24"), ("plank", "30s")]),
    ("10 squats https://youtu.be/gC_L9qAHVJ8", [("squat", "10")]),
    ("tabata squats 20 sec on 10 sec off", [("squat", "20s")]),
    ("10 plank and 10 squats and 10 sec plank", [("plank", "10s"), ("squat", "10"), ("plank", "10s")]),
]


@pytest.mark.parametrize("said,want", LISTS)
def test_a_list_can_be_read_without_any_ai(said, want):
    items, notes, _, _ = ground(said, *read_list(said))
    assert short(items) == want and "unclear" not in kinds(notes)


def test_a_word_that_only_looks_close_is_not_an_exercise():
    assert read_list("lunch, water the plants") == ([], ["lunch", "water the plants"])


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


@pytest.mark.parametrize("said,want", [
    ("plank hata do", [("squat", "4")]), ("remove the plank", [("squat", "4")]), ("make it 20 squats", [("squat", "20"), ("plank", "10s")]), ("plank 30 second kar do", [("squat", "4"), ("plank", "30s")]),
    ("5 more squats", [("squat", "9"), ("plank", "10s")]), ("2 squats kam karo", [("squat", "2"), ("plank", "10s")]), ("double the squats", [("squat", "8"), ("plank", "10s")]), ("add 5 jumps", [("squat", "4"), ("plank", "10s"), ("jump", "5")]),
    ("plank ki jagah 10 lunges", [("squat", "4"), ("lunge", "10")]), ("replace the plank with 10 lunges", [("squat", "4"), ("lunge", "10")]), ("10 lunges instead of plank", [("squat", "4"), ("lunge", "10")]),
    ("plank hata do aur 5 jumps add karo", [("squat", "4"), ("jump", "5")]), ("प्लैंक हटा दो", [("squat", "4")]),
])
def test_a_change_can_be_read_without_any_ai(said, want):
    items, notes, *_ = ground_edit(said, NOW, read_edit(said, NOW))
    assert short(items) == want and not notes


@pytest.fixture
def free(client, monkeypatch):  # noqa: F811
    """A server where any call to Sarvam fails the test. `ask` is what Gemini would say."""
    async def never(*_a, **_k):
        raise AssertionError("building a workout must not use Sarvam credits")
    monkeypatch.setattr(sarvam, "_post", never)
    monkeypatch.setenv("GEMINI_API_KEY", "")
    calls = []

    def setup(answer=None, title="Fun video"):
        async def ask(_system, payload, _shape, video=""):
            calls.append((payload, video))
            if isinstance(answer, Exception):
                raise answer
            return answer

        async def named(_):
            return title
        monkeypatch.setattr(gemini, "ask", ask)
        monkeypatch.setattr(sarvam, "video_title", named)
        if answer is not None:
            monkeypatch.setenv("GEMINI_API_KEY", "test")
        return calls
    return lambda **data: client.post("/api/plan", data=data), setup


def test_a_clear_list_needs_no_ai_at_all(free):
    post, setup = free
    calls = setup({"items": []})
    r = post(text="20 sec plank, 30 sec march, 3 sets of 10 squats").json()
    assert short(r["items"]) == [("plank", "20s"), ("march", "30s"), ("squat", "3x10")] and r["notes"] == [] and r["rounds"] == 1 and calls == []


def test_gemini_helps_only_when_stuck_and_is_checked(free):
    post, setup = free
    calls = setup({"items": [{"quote": "10 squats", "asked": "squats", "use": "squat", "reps": 99}, {"quote": "15 kettlebell swings", "asked": "kettlebell swings", "use": "squat", "reps": 15}], "unclear": [], "pain": False})
    r = post(text="10 squats, 15 kettlebell swings").json()
    assert short(r["items"]) == [("squat", "10"), ("squat", "15")] and r["notes"] == [] and len(calls) == 1


@pytest.mark.parametrize("answer", [None, gemini.GeminiError("429")])
def test_without_gemini_the_player_is_told_what_is_open(free, answer):
    post, setup = free
    setup(answer)
    r = post(text="10 squats, 15 kettlebell swings").json()
    assert short(r["items"]) == [("squat", "10")] and [(n["kind"], n["said"]) for n in r["notes"]] == [("unclear", "15 kettlebell swings")]
    assert post(text="kuch ajeeb sa").json()["items"] == []


def test_a_video_is_watched_or_guessed_from_its_title(free):
    post, setup = free
    link, watched = "https://youtu.be/gC_L9qAHVJ8", {"items": [{"asked": "jab cross", "use": "punch", "reps": 0, "seconds": 40, "sets": 1, "rest": 20}], "rounds": 2}
    calls = setup(watched)
    r = post(url=link).json()
    assert short(r["items"]) == [("punch", "40s")] and r["items"][0]["rest"] == 20 and r["rounds"] == 2 and kinds(r["notes"]) == ["video"] and calls[0][1] == "gC_L9qAHVJ8"
    setup(gemini.GeminiError("429"), "10 min boxing workout")
    r = post(url=link).json()
    assert r["items"][0]["use"] == "punch" and len(r["items"]) >= 2 and kinds(r["notes"]) == ["title"]
    setup(gemini.GeminiError("429"), "How to cook biryani")
    r = post(url=link).json()
    assert r["items"] == [] and kinds(r["notes"]) == ["not_workout"]
    assert short(post(url=link, text="5 squats").json()["items"]) == [("squat", "5")]
    assert post(url="https://evil.com/x").status_code == 422
    setup(gemini.GeminiError("429"), "")
    assert post(url=link).status_code == 422


def test_coach_uses_time_and_equipment(free):
    post, setup = free
    setup()
    r = post(coach="true", minutes="10", gear="Dumbbells", text="12 minute hai").json()
    assert r["coach"] == {"minutes": 12, "gear": "Dumbbell"} and any("Goblet" in i["asked"] for i in r["items"]) and all(i["rest"] and i.get("sets", 1) >= 2 for i in r["items"]) and r["notes"] == []
    assert kinds(post(coach="true", gear="Resistance band, kettlebell").json()["notes"]) == ["gear"]


def test_changing_a_list_mid_ride(free):
    post, setup = free
    setup()
    r = post(text="plank hata do", current=json.dumps(NOW)).json()
    assert short(r["items"]) == [("squat", "4")] and r["changed"] is True and "rounds" not in r
    r = post(text="woh wala badlo", current=json.dumps(NOW)).json()
    assert short(r["items"]) == short(NOW) and r["changed"] is False and kinds(r["notes"]) == ["unclear"]
    assert short(post(text="only 5 squats now", current=json.dumps(NOW)).json()["items"]) == [("squat", "5")]


@pytest.mark.parametrize("text,level", [("my knee hurts", "possible"), ("20 squats, chest pain", "urgent"), ("எனக்கு நெஞ்சு வலிக்குது", "urgent"), ("মাথা ব্যথা", "possible"), ("మోకాలి నొప్పి", "possible"), ("ಎದೆ ನೋವು", "urgent"), ("കാൽ വേദന", "possible"), ("છાતીમાં દુખે છે", "urgent"), ("ਗੋਡੇ ਵਿੱਚ ਦਰਦ", "possible")])
def test_pain_stops_the_plan_before_gemini(free, text, level):
    post, setup = free
    calls = setup({"items": [], "pain": False})
    r = post(text=text).json()
    assert r["pain"] == level and r["items"] == [] and calls == []


def test_gemini_can_also_notice_pain(free):
    post, setup = free
    setup({"items": [], "unclear": [], "pain": True})
    assert post(text="10 squats, something feels wrong in my leg").json()["pain"] == "possible"


def test_the_gemini_request(monkeypatch):
    import asyncio
    seen = {}

    class Reply:
        status_code = 200

        def json(self):
            return {"steps": [{"type": "thought", "summary": []}, {"type": "model_output", "content": [{"type": "text", "text": '{"items": []}'}]}]}

    async def post(url, headers, json, timeout):
        seen.update(json, url=url)
        return Reply()
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    monkeypatch.setattr(gemini._client, "post", post)
    assert asyncio.run(gemini.ask("rules", {"player_said": "x"}, main.prompts.VIDEO_LINE, video="gC_L9qAHVJ8")) == {"items": []}
    assert seen["store"] is False and seen["input"][1]["uri"].endswith("gC_L9qAHVJ8") and "test" not in json.dumps(seen)


def test_an_exercise_the_camera_cannot_count_is_swapped_and_the_player_is_told():
    items, notes, _, problems = ground("20 crunches, 15 bicep curls, 10 squats", *read_list("20 crunches, 15 bicep curls, 10 squats"))
    assert short(items) == [("plank", "20s"), ("reach", "15"), ("squat", "10")] and not problems
    assert [n["said"] for n in notes if n["kind"] == "swap"] == ["crunches", "bicep curls"]


def test_a_kind_of_workout_gets_a_suggestion_that_suits_it():
    first = lambda title: [i["use"] for i in from_title(title, "normal")]  # noqa: E731
    assert first("20 Min Abs")[0] == "plank" and first("Leg day at home")[:2] == ["squat", "lunge"] and first("Yoga for beginners")[0] == "reach"
    assert first("Lo-fi beats to study") == [] and "squat" in first("10 min HIIT with squats")


@pytest.mark.parametrize("text,kind", [("leg day", "style"), ("lunch with my sister", "unclear")])
def test_words_without_exercises(client, text, kind):  # noqa: F811
    r = client.post("/api/plan", data={"text": text}).json()
    assert kinds(r["notes"]) == [kind] and bool(r["items"]) == (kind == "style")


def test_a_link_between_the_words_is_found(client, monkeypatch):  # noqa: F811
    async def title(vid):
        assert vid == "gC_L9qAHVJ8"
        return "10 Min Abs Workout"
    monkeypatch.setattr(sarvam, "video_title", title)
    r = client.post("/api/plan", data={"text": "do this one https://youtu.be/gC_L9qAHVJ8?si=x please"}).json()
    assert r["video"] == "10 Min Abs Workout" and r["items"][0]["use"] == "plank" and kinds(r["notes"]) == ["title"]
