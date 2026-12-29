"""Rooms for two friends. This server only introduces them and passes on small notes (scores, "ready", who Aunty is teasing).
Pictures and voices go straight from one browser to the other. Nothing is stored, and a room is gone when both have left."""
from __future__ import annotations

import asyncio
import json
import os
import secrets
import time
import unicodedata

from fastapi import APIRouter, HTTPException, Request, Response, WebSocket, WebSocketDisconnect
from pydantic import BaseModel

import sarvam
from rules import RateLimiter

LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # none that look alike
MAX_ROOMS = 300
EMPTY_S = 15 * 60  # time to send the link, or to come back after losing the network
MAX_AGE_S = 3 * 3600
MAX_NOTE = 24_000  # a WebRTC offer is about 6 KB
NOTES_PER_S = 40

router = APIRouter()
make_limit = RateLimiter(12)
join_limit = RateLimiter(60)
name_limit = RateLimiter(6)


class Room:
    def __init__(self) -> None:
        self.seats: dict[str, WebSocket] = {}  # who -> their socket. The first one is the host
        self.order: list[str] = []
        self.runs: dict[str, str] = {}  # a new page load is a new run, so the friend knows to connect again
        self.born = self.seen = time.monotonic()


rooms: dict[str, Room] = {}


def _tidy() -> None:
    now = time.monotonic()
    for code, r in list(rooms.items()):
        if now - r.born > MAX_AGE_S or (not r.seats and now - r.seen > EMPTY_S):
            del rooms[code]


def _ip(c: Request | WebSocket) -> str:
    fwd = c.headers.get("x-forwarded-for", "").split(",")[0].strip()
    return c.headers.get("cf-connecting-ip") or fwd or (c.client.host if c.client else "local")


@router.post("/api/duo")
async def make(request: Request):
    if not make_limit.allow(_ip(request)):
        raise HTTPException(429, "Too many rooms. Wait a minute.")
    _tidy()
    if len(rooms) >= MAX_ROOMS:
        raise HTTPException(503, "All rooms are full. Try again soon.")
    code = "".join(secrets.choice(LETTERS) for _ in range(6))
    rooms[code] = Room()
    return {"code": code}


class Name(BaseModel):
    name: str


_names: dict[str, bytes] = {}  # what Aunty has already said since the server started. Only in memory, because it may be a real name
_name_lock = asyncio.Lock()
_paid = 0


@router.post("/api/duo/{code}/name")
async def name(code: str, body: Name, request: Request):
    """A typed name in Aunty's voice. 204 means the browser reads it: no key, no credit, or this server has made its share.
    DUO_NAMES changes the share, 0 switches it off. A name costs at most Rs 0.036 with tax, so 50 stay under Rs 2."""
    global _paid
    text = "".join(c for c in body.name if c in " .'-" or unicodedata.category(c)[0] in "LMN").strip()  # \w would drop the vowel signs of Hindi
    room = rooms.get(code.upper())
    if room is None or not room.seats or not 0 < len(text) <= 14:
        raise HTTPException(404, "No such room or name.")
    async with _name_lock:  # both friends ask for the same name at the same moment
        key = text.casefold()  # "raju" and "Raju" are one recording
        if key not in _names:
            allowed = int(os.getenv("DUO_NAMES") or 50)
            if _paid >= allowed or not sarvam.working() or not name_limit.allow(_ip(request)):
                return Response(status_code=204)
            _paid += 1  # also when it fails, so a broken line never tries for ever
            try:
                _names[key] = await sarvam.speak(f"{text}!", "aunty")
            except sarvam.SarvamError:
                return Response(status_code=204)
    return Response(_names[key], media_type="audio/mpeg")


async def _tell(ws: WebSocket, note: dict) -> None:
    try:
        await asyncio.wait_for(ws.send_text(json.dumps(note)), 5)
    except Exception:  # they have just left; their own loop cleans up
        pass


@router.websocket("/api/duo/{code}")
async def join(ws: WebSocket, code: str, me: str = "", run: str = ""):
    await ws.accept()
    room = rooms.get(code.upper())
    if not join_limit.allow(_ip(ws)) or not (8 <= len(me) <= 40) or not (4 <= len(run) <= 40):
        return await ws.close(4000)
    if room is None:
        return await ws.close(4004)
    if me not in room.order:
        if len(room.order) >= 2:
            gone = [w for w in room.order if w not in room.seats]  # a seat is only given away in a room where somebody left
            if not gone:
                return await ws.close(4001)
            room.order.remove(gone[-1])
        room.order.append(me)
    old = room.seats.get(me)
    room.seats[me], room.runs[me] = ws, run
    if old:
        await _shut(old)
    friend = next((w for w in room.seats if w != me), None)
    await _tell(ws, {"t": "hi", "host": room.order[0] == me, "friend": room.runs.get(friend) if friend else None})
    if friend:
        await _tell(room.seats[friend], {"t": "in", "host": room.order[0] == friend, "friend": run})
    second, count = 0, 0
    try:
        while True:
            note = await ws.receive_text()
            now = int(time.monotonic())
            second, count = (second, count + 1) if now == second else (now, 1)
            if len(note) > MAX_NOTE:
                await ws.close(4009)
                break
            if count > NOTES_PER_S or note == "p":  # "p" only keeps the line open
                continue
            to = next((s for w, s in room.seats.items() if w != me), None)
            if to:
                try:
                    await asyncio.wait_for(to.send_text(note), 5)
                except Exception:
                    pass
    except (WebSocketDisconnect, RuntimeError, KeyError):
        pass
    finally:
        if room.seats.get(me) is ws:  # not when the same person has already come back on a new line
            del room.seats[me]
            room.seen = time.monotonic()
            for s in list(room.seats.values()):
                await _tell(s, {"t": "out"})


async def _shut(ws: WebSocket) -> None:
    try:
        await ws.close(4002)
    except Exception:
        pass
