import asyncio
import json
import math
import os
import time
from dataclasses import dataclass, field
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .emotes import EMOTE_INTERVAL, valid_emote
from .neighborhood import NeighborhoodEvent
from .arena import ARENA_ROOM, RESPAWN_SECONDS, Arena, Fighter, new_fighter
from .waves import ROSTERS, FINAL_WAVE
from .field import Field, RULES, COMMONS, clock
from .market import router as market_router

# --- Config -----------------------------------------------------------------

WORLD_W, WORLD_H = 800, 500
ROOM_IDS = {"umtc-campus", "volcano", "ice", ARENA_ROOM}
MAX_PLAYERS_PER_ROOM = 30
MAX_MESSAGE_CHARS = 256
MIN_UPDATE_INTERVAL = 1 / 30  # updates faster than ~30 Hz are dropped
MAX_SIGNAL_CHARS = 8000  # WebRTC offers/answers/ICE candidates (SDP is a few KB)
SIGNAL_LIMIT = 100  # signaling messages allowed per SIGNAL_WINDOW seconds
SIGNAL_WINDOW = 5.0
PING = '{"type":"ping"}'
SKIN_COUNT = 8  # keep in sync with SKINS in src/game/skins.ts
MAX_NAME_CHARS = 16
IDLE_TIMEOUT = float(os.getenv("IDLE_TIMEOUT", "30"))  # drop connections silent this long (clients ping every 10s)
MAX_STRIKES = 20  # invalid messages tolerated before the connection is closed

# Comma-separated list, override in production: ALLOWED_ORIGINS=https://my-site.com,https://other.com
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,https://guild-bound.vercel.app",
    ).split(",")
    if o.strip()
]

@asynccontextmanager
async def lifespan(_app):
    tasks = [asyncio.create_task(boss_loop(arena)) for arena in arenas.values()]
    try:
        yield
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

app = FastAPI(title="Guild Bound Multiplayer Server", lifespan=lifespan)
app.include_router(market_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET"],
)



# --- Validation ---------------------------------------------------------------

def clean_skin(raw: str | None) -> int:
    try:
        skin = int(raw) if raw is not None else 0
    except ValueError:
        return 0
    return skin if 0 <= skin < SKIN_COUNT else 0


def clean_name(raw: str | None) -> str | None:
    """Collapse whitespace, drop control chars, cap length. None if nothing usable is left."""
    if not raw:
        return None
    name = " ".join("".join(c for c in raw if c.isprintable()).split())[:MAX_NAME_CHARS].strip()
    return name or None


def _is_number(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def parse_move(raw: str, room_id: str = ARENA_ROOM) -> dict | None:
    """Return a clean {x, y, dir} dict, or None if the message is invalid."""
    if len(raw) > MAX_MESSAGE_CHARS:
        return None
    try:
        msg = json.loads(raw)
    except ValueError:
        return None
    if not isinstance(msg, dict) or msg.get("type") != "move":
        return None

    direction = msg.get("dir")
    if not isinstance(direction, dict):
        return None

    x, y = msg.get("x"), msg.get("y")
    dx, dy = direction.get("x"), direction.get("y")
    if not all(_is_number(v) for v in (x, y, dx, dy)):
        return None
    width, height = (COMMONS["width"], COMMONS["height"]) if room_id == "umtc-campus" else (WORLD_W, WORLD_H)
    if not (0 <= x <= width and 0 <= y <= height):
        return None
    if abs(dx) > 1.01 or abs(dy) > 1.01:
        return None

    return {"x": float(x), "y": float(y), "dir": {"x": float(dx), "y": float(dy)}}


# --- Connection management ----------------------------------------------------

@dataclass
class Player:
    ws: WebSocket
    name: str = ""
    skin: int = 0
    state: dict | None = None  # last valid {x, y, dir}; None until first move
    outfit: int = 0
    weapon: int = -1
    shield: int = -1
    field_ready: dict = field(default_factory=dict)
    last_update: float = 0.0
    last_emote: float = -EMOTE_INTERVAL
    last_event_claim: float = -1.0
    fighter: Fighter | None = None
    last_arena_toggle: float = -10.0
    ultimate_until: float = 0.0
    last_arena_action: float = -10.0
    dash_id: int | None = None
    raid_key: str = ""
    sig_window: float = 0.0
    sig_count: int = 0


class ConnectionManager:
    def __init__(self):
        self.rooms: dict[str, dict[str, Player]] = {}

    def add(self, room_id: str, ws: WebSocket, name: str | None, skin: int = 0) -> tuple[str, Player] | None:
        """Register a connection synchronously (no awaits) so the capacity check can't race."""
        room = self.rooms.setdefault(room_id, {})
        if len(room) >= MAX_PLAYERS_PER_ROOM:
            if not room:
                self.rooms.pop(room_id, None)
            return None
        guest_id = f"Guest-{uuid4().hex[:8]}"
        player = Player(ws, name=name or guest_id, skin=skin)
        room[guest_id] = player
        return guest_id, player

    def remove(self, room_id: str, guest_id: str):
        room = self.rooms.get(room_id)
        if not room:
            return
        room.pop(guest_id, None)
        if not room:
            self.rooms.pop(room_id, None)

    def count(self, room_id: str) -> int:
        return len(self.rooms.get(room_id, {}))

    def snapshot(self, room_id: str, exclude: str) -> list[dict]:
        return [
            {"guest_id": gid, "name": p.name, "skin": p.skin, "outfit": p.outfit, "weapon": p.weapon, "shield": p.shield, **p.state}
            for gid, p in self.rooms.get(room_id, {}).items()
            if gid != exclude and p.state is not None
        ]

    async def broadcast(self, room_id: str, message: dict, exclude: str | None = None):
        room = self.rooms.get(room_id, {})
        targets = [(gid, p) for gid, p in room.items() if gid != exclude]
        results = await asyncio.gather(
            *(p.ws.send_json(message) for _, p in targets),
            return_exceptions=True,
        )
        for (gid, _), result in zip(targets, results):
            if isinstance(result, Exception):
                self.remove(room_id, gid)


manager = ConnectionManager()
neighborhood = NeighborhoodEvent()
fields = {room: Field(room) for room in RULES['spawns']}
arenas = {room: Arena(room, fields.get(room)) for room in ROSTERS}


async def broadcast_arena(arena: Arena):
    room_id = arena.room_id
    await manager.broadcast(room_id, {"type": "arena_state", "arena": arena.snapshot(manager.rooms.get(room_id, {}))})


async def respawn_fighter(arena: Arena, guest_id: str, player: Player, fighter: Fighter):
    room_id = arena.room_id
    await asyncio.sleep(RESPAWN_SECONDS)
    if manager.rooms.get(room_id, {}).get(guest_id) is not player:
        return
    state = arena.respawn(player, fighter)
    if state is None:
        return
    try:
        await player.ws.send_json({"type": "arena_respawn", "x": state["x"], "y": state["y"]})
    except Exception:
        pass
    if room_id in ROOM_IDS:
        await manager.broadcast(room_id, {"type": "player_update", "guest_id": guest_id, "name": player.name, "skin": player.skin, "outfit": player.outfit, "weapon": player.weapon, "shield": player.shield, "data": state}, exclude=guest_id)
    await broadcast_arena(arena)


async def combat(room_id, guest_id, player, packet):
    arena = arenas[room_id]
    websocket = player.ws
    now = time.monotonic()
    if packet["type"] == "arena_join":
        join = packet.get("join")
        mode = packet.get("mode", "pvp")
        if mode not in ("pvp", "raid"):
            return
        if join is True:
            skin = packet.get("skin", player.skin)
            if type(skin) is not int or not 0 <= skin < SKIN_COUNT:
                return
            if mode == "raid":
                if not arena.join_raid(manager.rooms[room_id], player, skin):
                    await websocket.send_json({"type": "arena_state", "arena": arena.snapshot(manager.rooms[room_id])})
                    return
            elif player.fighter.mode == "roam" and arena.in_bounds(player.state) and now - player.last_arena_toggle >= .25:
                player.fighter = new_fighter(mode, skin)
            else:
                return
            player.fighter.cooldowns["ultimate"] = player.ultimate_until
            player.last_arena_toggle = now
            arena.changed()
            await broadcast_arena(arena)
        elif join is False and player.fighter.mode != "roam":
            player.fighter = new_fighter("roam", player.skin)
            player.fighter.cooldowns["ultimate"] = player.ultimate_until
            player.last_arena_toggle = now
            arena.changed()
            await broadcast_arena(arena)
        else:
            await websocket.send_json({"type": "arena_state", "arena": arena.snapshot(manager.rooms.get(room_id, {}))})
    elif (now - player.last_arena_action >= 0.09 or
          (packet.get("move") == "ultimate" and (lock := arena.clash_for(guest_id))
           and lock["phase"] == "execute" and lock["winner"] == guest_id) or
          (packet.get("move") == "dodge" and player.fighter and player.fighter.dash_spent)):
        direction = packet.get("dir") if packet.get("move") == "dodge" else None
        if direction is not None:
            if not isinstance(direction, dict) or not all(
                _is_number(direction.get(k)) and abs(direction[k]) <= 1.01 for k in ("x", "y")
            ):
                return
        player.last_arena_action = now
        players = manager.rooms.get(room_id, {})
        aim_at = packet.get("aimAt")
        if not (isinstance(aim_at, dict) and all(_is_number(aim_at.get(k)) for k in ("x", "y"))
                and arena.in_bounds(aim_at)):
            aim_at = None
        effect = arena.act(players, guest_id, packet.get("move"), direction, aim_at)
        if effect is not None:
            if effect["outcome"] == "dash" and direction is not None:
                player.dash_id = effect["id"]
            if effect["outcome"] == "charge":
                player.ultimate_until = player.fighter.cooldowns["ultimate"]
            if effect["ko"]:
                target = players.get(effect["target"])
                if target and target.fighter and target.fighter.mode == "pvp":
                    asyncio.create_task(respawn_fighter(arena, effect["target"], target, target.fighter))
            await manager.broadcast(room_id, {"type": "arena_effect", "effect": effect})
            await broadcast_arena(arena)


async def boss_loop(arena: Arena):
    room_id = arena.room_id
    # Server clock continues even while every player stands still.
    while True:
        await asyncio.sleep(.10)
        players = manager.rooms.get(room_id, {})
        was_active = bool(arena.wave)
        arena.sync_boss(players)
        active = bool(arena.wave)
        # Free casts and duels continue while no raid is active.
        events = arena.tick_clashes(players)
        events.extend(arena.tick_casts(players))
        charging = any(p.fighter and (p.fighter.cast or p.fighter.pending) for p in players.values())
        if not (active or events or charging or arena.clashes or (was_active and not active)):
            continue
        events.extend(arena.tick_boss(players))
        for effect in events:
            if effect["ko"]:
                target = players.get(effect["target"])
                if target and target.fighter and target.fighter.mode == "pvp":
                    asyncio.create_task(respawn_fighter(arena, effect["target"], target, target.fighter))
            await manager.broadcast(room_id, {"type": "arena_effect", "effect": effect})
        await broadcast_arena(arena)


async def broadcast_neighborhood():
    message = {"type": "neighborhood_event", "event": neighborhood.snapshot()}
    await asyncio.gather(*(manager.broadcast(room, message) for room in list(manager.rooms)))


# --- Routes -------------------------------------------------------------------

@app.get("/")
async def root():
    return {"message": "Guildbound Multiplayer Server is running!"}


@app.get("/health")
async def health():
    return {
        "status": "healthy", "waves": FINAL_WAVE, "combatZones": len(ROSTERS),
        "revision": os.getenv("RENDER_GIT_COMMIT", "local")[:8],
    }


@app.websocket("/ws/{room_id}")
async def multiplayer(websocket: WebSocket, room_id: str):
    # Browsers don't apply CORS to WebSockets, so check Origin ourselves.
    # (A missing Origin means a non-browser client, which can't be used for cross-site abuse.)
    origin = websocket.headers.get("origin")
    if origin is not None and origin not in ALLOWED_ORIGINS:
        await websocket.close(code=1008)
        return

    if room_id not in ROOM_IDS:
        await websocket.close(code=1008)
        return

    joined = manager.add(
        room_id,
        websocket,
        clean_name(websocket.query_params.get("name")),
        clean_skin(websocket.query_params.get("skin")),
    )
    if joined is None:  # room full
        await websocket.close(code=1008)
        return
    guest_id, player = joined
    player.fighter = new_fighter("roam", player.skin)
    # A guest's connection ID changes on reload and room travel. The browser
    # supplies a stable anonymous key, which never goes into public snapshots.
    profile = websocket.query_params.get("raidKey", "")
    player.raid_key = ("id:" + profile if len(profile) == 32 and profile.isalnum()
                       else "name:" + player.name.casefold())
    arena = arenas.get(room_id)
    meadow = fields.get(room_id)

    strikes = 0
    try:
        await websocket.accept()
        await websocket.send_json(
            {
                "type": "welcome",
                "guest_id": guest_id,
                "name": player.name,
                "skin": player.skin,
                "room_id": room_id,
                "online_count": manager.count(room_id),
                "players": manager.snapshot(room_id, exclude=guest_id),
                "neighborhood_event": neighborhood.snapshot(),
                "field": meadow.snapshot(clock()) if meadow else None,
                "arena": arena.snapshot(manager.rooms.get(room_id, {})) if arena is not None else None,
            }
        )
        await manager.broadcast(
            room_id,
            {
                "type": "player_joined",
                "guest_id": guest_id,
                "name": player.name,
                "skin": player.skin,
                "online_count": manager.count(room_id),
            },
            exclude=guest_id,
        )

        while True:
            try:
                raw = await asyncio.wait_for(websocket.receive_text(), IDLE_TIMEOUT)
            except asyncio.TimeoutError:
                await websocket.close(code=1001)  # dead/ghost connection: free the slot
                break

            if raw == PING:
                await websocket.send_json({"type": "neighborhood_event", "event": neighborhood.snapshot()})
                if arena is not None:
                    await websocket.send_json({"type": "arena_state", "arena": arena.snapshot(manager.rooms.get(room_id, {}))})
                continue

            # Reactions are ephemeral and never alter movement state.
            if len(raw) <= MAX_MESSAGE_CHARS:
                try:
                    packet = json.loads(raw)
                except ValueError:
                    packet = None
                if isinstance(packet, dict) and packet.get("type") == "field_attack":
                    if meadow and not player.fighter.cast and player.fighter.stun_until <= time.monotonic():
                        event = meadow.attack(guest_id, player, packet, clock())
                        if event:
                            await manager.broadcast(room_id, {"type": "field_hit", "field": event})
                    continue
                if isinstance(packet, dict) and packet.get("type") in ("arena_join", "arena_action"):
                    await combat(room_id, guest_id, player, packet)
                    continue
                if isinstance(packet, dict) and packet.get("type") == "neighborhood_claim":
                    now = time.monotonic()
                    if now - player.last_event_claim < 0.35:
                        continue
                    player.last_event_claim = now
                    if neighborhood.claim(packet.get("slot"), packet.get("item"), room_id, player.state):
                        await websocket.send_json({"type": "neighborhood_claimed", "slot": packet["slot"], "id": packet["item"]})
                        await broadcast_neighborhood()
                    else:
                        await websocket.send_json({"type": "neighborhood_event", "event": neighborhood.snapshot()})
                    continue
                if isinstance(packet, dict) and packet.get("type") == "emote":
                    key = valid_emote(packet)
                    now = time.monotonic()
                    if key is not None and now - player.last_emote >= EMOTE_INTERVAL:
                        player.last_emote = now
                        await manager.broadcast(
                            room_id,
                            {"type": "emote", "guest_id": guest_id, "emote": key},
                            exclude=guest_id,
                        )
                    continue

            # Voice chat signaling: relay a WebRTC message to one player in the same room.
            if raw.startswith('{"type":"signal"'):
                now = time.monotonic()
                if now - player.sig_window > SIGNAL_WINDOW:
                    player.sig_window, player.sig_count = now, 0
                player.sig_count += 1
                if len(raw) > MAX_SIGNAL_CHARS or player.sig_count > SIGNAL_LIMIT:
                    continue
                try:
                    msg = json.loads(raw)
                except ValueError:
                    continue
                to, data = msg.get("to"), msg.get("data")
                target = manager.rooms.get(room_id, {}).get(to) if isinstance(to, str) else None
                if target is None or to == guest_id or not isinstance(data, dict):
                    continue
                try:
                    await target.ws.send_json({"type": "signal", "from": guest_id, "data": data})
                except Exception:
                    pass  # target is gone; its own handler cleans up
                continue

            now = time.monotonic()
            if now - player.last_update < MIN_UPDATE_INTERVAL:
                continue  # too fast: drop silently

            state = parse_move(raw, room_id)
            if state is None:
                strikes += 1
                if strikes >= MAX_STRIKES:
                    await websocket.close(code=1008)
                    break
                continue

            # Discard coordinates already in flight when the server moved the cat.
            if player.dash_id is not None and packet.get("dashId") != player.dash_id:
                continue
            if player.fighter is not None and (player.fighter.hp <= 0 or player.fighter.raid_result or player.fighter.stun_until > now or player.fighter.cast or arena.clash_for(guest_id)):
                continue  # locked while down, stunned or charging
            if arena and not arena.in_bounds(state):
                continue
            if type(packet.get("outfit")) is int and 0 <= packet["outfit"] <= 2:
                player.outfit = packet["outfit"]
            if type(packet.get("weapon")) is int and -1 <= packet["weapon"] < 22:
                player.weapon = packet["weapon"]
            if type(packet.get("shield")) is int and -1 <= packet["shield"] < 9:
                player.shield = packet["shield"]
            if (player.fighter.mode == "roam" and type(packet.get("skin")) is int
                    and 0 <= packet["skin"] < SKIN_COUNT and player.skin != packet["skin"]):
                player.skin = packet["skin"]
                player.fighter.equip(player.skin)
                arena.changed()
                await broadcast_arena(arena)
            player.last_update = now
            player.state = state
            await manager.broadcast(
                room_id,
                {"type": "player_update", "guest_id": guest_id, "name": player.name, "skin": player.skin, "outfit": player.outfit, "weapon": player.weapon, "shield": player.shield, "data": state},
                exclude=guest_id,
            )

    except (WebSocketDisconnect, RuntimeError, KeyError):
        pass
    finally:
        was_fighter = player.fighter is not None
        player.fighter = None
        manager.remove(room_id, guest_id)
        if was_fighter and arena is not None:
            arena.changed()
            await broadcast_arena(arena)
        await manager.broadcast(
            room_id,
            {
                "type": "player_left",
                "guest_id": guest_id,
                "online_count": manager.count(room_id),
            },
        )
