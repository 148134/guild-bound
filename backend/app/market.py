"""Public plaza presence. The garden is a peaceful entry zone."""
import asyncio
import json
import math
import time
from uuid import uuid4

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from .waves import FLOORS

router = APIRouter()
rooms: dict[str, dict[WebSocket, dict]] = {"garden": {}, "market": {}}


def appearance(msg: dict, garden: bool):
    def bounded(key, low, high):
        n = msg.get(key, 0)
        return max(low, min(high, n)) if type(n) in (float, int) and abs(n) < 10000 and math.isfinite(n) else low

    name = "Visitor" if garden else str(msg.get("name", "Cat"))
    return {
        "name": "".join(c for c in name if c.isprintable())[:16],
        "weapon": int(bounded("weapon", -1, 11)) if "weapon" in msg else -1,
        "shield": int(bounded("shield", -1, 5)) if "shield" in msg else -1,
        "skin": int(bounded("skin", 0, 7)), "outfit": int(bounded("outfit", 0, 2)),
        "hair": int(bounded("hair", 0, 3)), "accessory": int(bounded("accessory", 0, 3)),
        "x": bounded("x", 0, 800), "y": bounded("y", 0, 500),
        "dx": bounded("dx", -1, 1), "dy": bounded("dy", -1, 1),
    }


@router.websocket("/plaza/{zone}")
async def plaza(ws: WebSocket, zone: str):
    from .main import ALLOWED_ORIGINS, manager, arenas, broadcast_arena, combat, new_fighter
    if zone not in rooms or ws.headers.get("origin") not in ALLOWED_ORIGINS:
        await ws.close(code=1008)
        return
    peers = rooms[zone]
    await ws.accept()
    first = True
    uid = None
    garden = zone == "garden"
    arena = arenas.get(zone)
    left, top, right, bottom = FLOORS[zone]
    last = 0.
    try:
        while True:
            raw = await asyncio.wait_for(ws.receive_text(), 8 if first else 30)
            if len(raw) > 500:
                break
            msg = json.loads(raw)
            if not isinstance(msg, dict):
                break
            now = time.monotonic()
            if "type" in msg:
                if not first and arena and msg["type"] in ("arena_join", "arena_action"):
                    await combat(zone, uid, player, msg)
                continue
            if now - last < .065:
                continue
            last = now
            state = appearance(msg, garden)
            if arena:
                valid = arena.in_bounds(state)
            else:
                valid = left <= state["x"] <= right and top <= state["y"] <= bottom
            if not valid:
                if first:
                    break
                continue
            if first:
                if len(peers) >= 30:
                    break
                hello = {"players": list(peers.values())}
                if garden:
                    uid = "Visitor-" + uuid4().hex[:8]
                else:
                    joined = manager.add(zone, ws, None)
                    if not joined:
                        break
                    uid, player = joined
                    key = msg.get("raidKey")
                    player.raid_key = key if isinstance(key, str) and len(key) == 32 else uid
                    player.fighter = new_fighter("roam", state["skin"])
                    player.skin = state["skin"]
                    hello["arena"] = arena.snapshot(manager.rooms[zone])
                await ws.send_json({**hello, "self": uid})
                first = False
            if arena:
                f = player.fighter
                if not f.hp or f.cast or f.raid_result or f.stun_until > now or arena.clash_for(uid):
                    continue
                if f.mode == "roam" and player.skin != state["skin"]:
                    player.skin = state["skin"]
                    f.equip(player.skin)
                    arena.changed()
                    await broadcast_arena(arena)
                player.state = {"x": state["x"], "y": state["y"],
                                "dir": {"x": state["dx"], "y": state["dy"]}}
            state["id"] = uid
            peers[ws] = state
            await broadcast(peers, ws, state)
    except (WebSocketDisconnect, asyncio.TimeoutError, ValueError, RuntimeError, OSError):
        pass
    finally:
        if arena and uid:
            manager.remove(zone, uid)
            arena.changed()
            await broadcast_arena(arena)
        if peers.pop(ws, None):
            await broadcast(peers, ws, {"leave": uid})
        try:
            await ws.close()
        except (WebSocketDisconnect, RuntimeError, OSError):
            pass


async def broadcast(peers, sender, message):
    await asyncio.gather(*(asyncio.wait_for(peer.send_json(message), 1)
                           for peer in list(peers) if peer != sender), return_exceptions=True)
