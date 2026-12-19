"""Classroom rooms.

Whoever creates a room is its admin (the lecturer). Everyone else who joins is a student
and is assigned a seat. Rooms are either public (listed in the lobby) or private
(joinable only with the 6-character code). All state lives in memory.
"""
import asyncio
import json
import os
import secrets
import time
from contextlib import suppress
from dataclasses import dataclass, field
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from .emotes import EMOTE_INTERVAL, valid_emote

# --- Config -----------------------------------------------------------------

MAX_STUDENTS = 6  # must match SEATS in src/classroom/ClassroomView.tsx
MAX_ROOMS = 200
IDLE_TTL = 15 * 60  # seconds an empty room is kept (lets a lecturer reconnect)
NAME_MAX = 24
SKIN_COUNT = 8  # keep in sync with SKINS in src/game/skins.ts
ROOM_NAME_MAX = 40
BOARD_LINES = 3
BOARD_LINE_MAX = 30
MAX_MESSAGE_CHARS = 512
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # no look-alike characters

ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,https://guild-bound.vercel.app",
    ).split(",")
    if o.strip()
]

# Custom WebSocket close codes (the client maps these to messages).
CLOSE_NOT_FOUND = 4001
CLOSE_FULL = 4002
CLOSE_ROOM_CLOSED = 4003
CLOSE_REPLACED = 4004

router = APIRouter()


# --- Models -------------------------------------------------------------------

class CreateRoom(BaseModel):
    name: str = Field(min_length=1, max_length=ROOM_NAME_MAX)
    admin_name: str = Field(min_length=1, max_length=NAME_MAX)
    skin: int = Field(0, ge=0, lt=SKIN_COUNT)
    visibility: Literal["public", "private"] = "public"


@dataclass
class Student:
    ws: WebSocket
    name: str
    seat: int
    skin: int = 0


@dataclass
class Classroom:
    code: str
    name: str
    visibility: str
    admin_token: str
    lecturer_name: str
    lecturer_skin: int = 0
    board: str = "WELCOME"
    lecturer_ws: WebSocket | None = None
    students: dict[str, Student] = field(default_factory=dict)
    last_active: float = field(default_factory=time.monotonic)
    closed: bool = False


rooms: dict[str, Classroom] = {}


# --- Helpers ------------------------------------------------------------------

def _clean(text: str, limit: int) -> str:
    return " ".join(text.split())[:limit]


def _clean_board(text: str) -> str:
    lines = [" ".join(line.split())[:BOARD_LINE_MAX] for line in text.splitlines()]
    return "\n".join([line for line in lines if line][:BOARD_LINES])


def _sockets(room: Classroom) -> list[WebSocket]:
    socks = [s.ws for s in room.students.values()]
    if room.lecturer_ws is not None:
        socks.append(room.lecturer_ws)
    return socks


def _snapshot(room: Classroom) -> list[dict]:
    return [{"id": sid, "name": s.name, "seat": s.seat, "skin": s.skin} for sid, s in room.students.items()]


def _free_seat(room: Classroom) -> int | None:
    taken = {s.seat for s in room.students.values()}
    return next((i for i in range(MAX_STUDENTS) if i not in taken), None)


def _new_code() -> str:
    while True:
        code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(6))
        if code not in rooms:
            return code


def _purge_idle() -> None:
    now = time.monotonic()
    stale = [c for c, r in rooms.items() if not _sockets(r) and now - r.last_active > IDLE_TTL]
    for code in stale:
        rooms.pop(code, None)


def _touch(room: Classroom) -> None:
    room.last_active = time.monotonic()


async def _send(ws: WebSocket, message: dict) -> None:
    with suppress(Exception):
        await ws.send_json(message)


async def _broadcast(room: Classroom, message: dict, exclude: WebSocket | None = None) -> None:
    targets = [w for w in _sockets(room) if w is not exclude]
    if targets:
        await asyncio.gather(*(_send(w, message) for w in targets))


async def _close_room(room: Classroom) -> None:
    room.closed = True
    rooms.pop(room.code, None)
    socks = _sockets(room)
    await asyncio.gather(*(_send(w, {"type": "room_closed"}) for w in socks))
    for w in socks:
        with suppress(Exception):
            await w.close(code=CLOSE_ROOM_CLOSED)


def _info(room: Classroom) -> dict:
    return {
        "code": room.code,
        "name": room.name,
        "visibility": room.visibility,
        "lecturer": room.lecturer_name,
        "lecturer_online": room.lecturer_ws is not None,
        "students": len(room.students),
        "capacity": MAX_STUDENTS,
    }


# --- REST ---------------------------------------------------------------------

@router.post("/api/rooms")
async def create_room(body: CreateRoom):
    _purge_idle()
    name = _clean(body.name, ROOM_NAME_MAX)
    admin_name = _clean(body.admin_name, NAME_MAX)
    if not name or not admin_name:
        raise HTTPException(status_code=422, detail="Room name and your name are required.")
    if len(rooms) >= MAX_ROOMS:
        raise HTTPException(status_code=503, detail="Too many active classrooms, try again later.")

    room = Classroom(
        code=_new_code(),
        name=name,
        visibility=body.visibility,
        admin_token=secrets.token_urlsafe(24),
        lecturer_name=admin_name,
        lecturer_skin=body.skin,
    )
    rooms[room.code] = room
    return {
        "code": room.code,
        "name": room.name,
        "visibility": room.visibility,
        "admin_token": room.admin_token,
    }


@router.get("/api/rooms")
async def list_public_rooms():
    _purge_idle()
    public = [_info(r) for r in rooms.values() if r.visibility == "public"]
    public.sort(key=lambda r: (-r["students"], r["name"].lower()))
    return public


@router.get("/api/rooms/{code}")
async def get_room(code: str):
    room = rooms.get(code.strip().upper())
    if room is None:
        raise HTTPException(status_code=404, detail="Classroom not found. Check the code.")
    return _info(room)


# --- WebSocket ----------------------------------------------------------------

@router.websocket("/ws/class/{code}")
async def classroom_ws(
    websocket: WebSocket,
    code: str,
    name: str = Query("", max_length=80),
    token: str = Query("", max_length=100),
    skin: int = Query(0, ge=0, lt=SKIN_COUNT),
):
    origin = websocket.headers.get("origin")
    if origin is not None and origin not in ALLOWED_ORIGINS:
        await websocket.close(code=1008)
        return

    await websocket.accept()

    room = rooms.get(code.strip().upper())
    if room is None or room.closed:
        await websocket.close(code=CLOSE_NOT_FOUND)
        return

    is_lecturer = bool(token) and secrets.compare_digest(token, room.admin_token)
    display = _clean(name, NAME_MAX)

    # No awaits between the seat check and registration, so capacity can't race.
    if is_lecturer:
        role, seat, me_id = "lecturer", -1, "lecturer"
        display = display or room.lecturer_name
        room.lecturer_name = display
        room.lecturer_skin = skin
        previous = room.lecturer_ws
        room.lecturer_ws = websocket
    else:
        free = _free_seat(room)
        if free is None:
            await websocket.close(code=CLOSE_FULL)
            return
        role, seat, me_id = "student", free, uuid4().hex[:8]
        display = display or f"Guest-{me_id[:4]}"
        room.students[me_id] = Student(websocket, display, seat, skin)
        previous = None
    _touch(room)

    if previous is not None:
        with suppress(Exception):
            await previous.close(code=CLOSE_REPLACED)

    try:
        await _send(
            websocket,
            {
                "type": "welcome",
                "you": {"id": me_id, "role": role, "seat": seat, "name": display},
                "room": {
                    "code": room.code,
                    "name": room.name,
                    "visibility": room.visibility,
                    "capacity": MAX_STUDENTS,
                },
                "board": room.board,
                "lecturer": {
                    "name": room.lecturer_name,
                    "online": room.lecturer_ws is not None,
                    "skin": room.lecturer_skin,
                },
                "students": _snapshot(room),
            },
        )
        if role == "lecturer":
            await _broadcast(
                room,
                {
                    "type": "lecturer_status",
                    "online": True,
                    "name": room.lecturer_name,
                    "skin": room.lecturer_skin,
                },
                exclude=websocket,
            )
        else:
            await _broadcast(
                room,
                {"type": "student_joined", "student": {"id": me_id, "name": display, "seat": seat, "skin": skin}},
                exclude=websocket,
            )

        last_emote = -EMOTE_INTERVAL
        while True:
            raw = await websocket.receive_text()
            if len(raw) > MAX_MESSAGE_CHARS:
                continue
            try:
                msg = json.loads(raw)
            except ValueError:
                continue
            if not isinstance(msg, dict):
                continue

            kind = msg.get("type")
            if kind == "emote":
                key = valid_emote(msg)
                now = time.monotonic()
                if key is not None and now - last_emote >= EMOTE_INTERVAL:
                    last_emote = now
                    _touch(room)
                    await _broadcast(room, {"type": "emote", "id": me_id, "emote": key}, exclude=websocket)
                continue
            # Students may react, but only the lecturer can edit or close the room.
            if role != "lecturer":
                continue
            if kind == "board" and isinstance(msg.get("text"), str):
                room.board = _clean_board(msg["text"])
                _touch(room)
                await _broadcast(room, {"type": "board", "text": room.board})
            elif kind == "close":
                await _close_room(room)
                break
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        _touch(room)
        if role == "lecturer":
            if room.lecturer_ws is websocket:  # not replaced by a newer lecturer tab
                room.lecturer_ws = None
                await _broadcast(
                    room,
                    {
                        "type": "lecturer_status",
                        "online": False,
                        "name": room.lecturer_name,
                        "skin": room.lecturer_skin,
                    },
                )
        else:
            room.students.pop(me_id, None)
            await _broadcast(room, {"type": "student_left", "id": me_id})
