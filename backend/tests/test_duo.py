import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

sys.path.insert(0, str(Path(__file__).parents[1]))
import duo  # noqa: E402
import main  # noqa: E402
from rules import RateLimiter  # noqa: E402


@pytest.fixture
def client(monkeypatch):
    for name in ("make_limit", "join_limit"):
        monkeypatch.setattr(duo, name, RateLimiter(1000))
    duo.rooms.clear()
    with TestClient(main.app) as c:
        yield c


def seat(client, code, me, run="run1"):
    return client.websocket_connect(f"/api/duo/{code}?me={me}&run={run}")


def test_two_friends_talk(client):
    code = client.post("/api/duo").json()["code"]
    with seat(client, code, "aaaaaaaa", "r-a1") as a:
        assert a.receive_json() == {"t": "hi", "host": True, "friend": None}
        with seat(client, code.lower(), "bbbbbbbb", "r-b1") as b:
            assert b.receive_json() == {"t": "hi", "host": False, "friend": "r-a1"}
            assert a.receive_json() == {"t": "in", "host": True, "friend": "r-b1"}
            a.send_text("p")
            a.send_json({"t": "sc", "reps": 3})
            assert b.receive_json() == {"t": "sc", "reps": 3}
            b.send_json({"t": "ready"})
            assert a.receive_json() == {"t": "ready"}
        assert a.receive_json() == {"t": "out"}
        with seat(client, code, "bbbbbbbb", "r-b2") as b:  # back again, as the same person
            assert b.receive_json()["host"] is False
            assert a.receive_json()["friend"] == "r-b2"


def closes(ws):
    with pytest.raises(WebSocketDisconnect) as e:
        ws.receive_json()
    return e.value.code


def test_a_third_person_stays_out(client):
    code = client.post("/api/duo").json()["code"]
    with seat(client, code, "aaaaaaaa") as a, seat(client, code, "bbbbbbbb") as b:
        a.receive_json(), b.receive_json(), a.receive_json()
        with seat(client, code, "cccccccc") as c:
            assert closes(c) == 4001


def test_wrong_links(client):
    with seat(client, "NOROOM", "aaaaaaaa") as a:
        assert closes(a) == 4004
    code = client.post("/api/duo").json()["code"]
    with client.websocket_connect(f"/api/duo/{code}") as a:
        assert closes(a) == 4000


def test_too_long_a_note_ends_the_line(client):
    code = client.post("/api/duo").json()["code"]
    with seat(client, code, "aaaaaaaa") as a:
        a.receive_json()
        a.send_text(json.dumps({"x": "y" * duo.MAX_NOTE}))
        assert closes(a) == 4009


def test_old_empty_rooms_are_forgotten(client):
    code = client.post("/api/duo").json()["code"]
    duo.rooms[code].seen -= duo.EMPTY_S + 1
    client.post("/api/duo")
    assert code not in duo.rooms and len(duo.rooms) == 1


def test_typed_names_are_capped_and_have_a_backup(client, monkeypatch):
    said = []

    async def speak(text, who):
        said.append((text, who))
        return b"mp3"
    monkeypatch.setattr(duo.sarvam, "speak", speak)
    monkeypatch.setattr(duo, "_names", {})
    monkeypatch.setattr(duo, "_paid", 0)
    monkeypatch.setattr(duo, "name_limit", RateLimiter(1000))
    monkeypatch.setenv("DUO_NAMES", "2")
    working = [False]  # no key, or no credit left
    monkeypatch.setattr(duo.sarvam, "working", lambda: working[0])
    code = client.post("/api/duo").json()["code"]
    ask = lambda n: client.post(f"/api/duo/{code}/name", json={"name": n}).status_code  # noqa: E731
    assert ask("Raju") == 404  # nobody is in the room
    with seat(client, code, "aaaaaaaa") as a:
        a.receive_json()
        assert ask("Raju") == 204 and not said
        working[0] = True
        assert [ask(n) for n in ("Raju", "raju", "प्रिया", "Asha", "x" * 15, "<>")] == [200, 200, 200, 204, 404, 404]
        assert said == [("Raju!", "aunty"), ("प्रिया!", "aunty")]
        monkeypatch.delenv("DUO_NAMES")
        monkeypatch.setattr(duo, "_paid", 49)
        assert [ask("Meena"), ask("Kabir")] == [200, 204]  # 50 when nothing is set


def test_a_race_never_makes_a_recording(client, monkeypatch):
    async def paid(*_):
        raise AssertionError("this costs credits")
    monkeypatch.setattr(main.sarvam, "speak", paid)
    assert client.get("/api/line/aunty_slow?lang=hinglish&saved=1").status_code == 200
    assert client.get("/api/line/aunty_slow?lang=gu-IN&saved=1").status_code == 404


def test_rooms_are_limited(client, monkeypatch):
    monkeypatch.setattr(duo, "make_limit", RateLimiter(1))
    assert client.post("/api/duo").status_code == 200
    assert client.post("/api/duo").status_code == 429
