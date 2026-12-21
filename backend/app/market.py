"""Customer-only adapter for the existing LDSeven service and ephemeral world presence."""
import asyncio
import json
import math
import os
import re
import secrets
import time

import httpx
from fastapi import APIRouter, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse, Response

router = APIRouter()
STORE = os.environ.get("LDSEVEN_API", "https://ldseventailoring.onrender.com").rstrip("/") + "/api"
COOKIE = "guild_customer"
PATH = "/api/market"
AUTH = {"auth/login", "auth/register", "auth/verify", "auth/resend", "auth/forgot", "auth/reset"}
READ = {"auth/me", "orders/mine", "payments/proofs/mine"}
WRITE = {"orders", "payments/proofs", "uploads/private"}
PUBLIC = {"products", "fabrics", "settings/public"}
tickets: dict[str, float] = {}


def customer(user):
    if not isinstance(user, dict) or user.get("role") != "customer" or not user.get("verified") or not user.get("active"):
        raise HTTPException(403, "Use a verified LDSeven customer account. Staff sign in on the shop website.")
    return {key: user.get(key) for key in ("id", "name", "email", "phone")}


async def request_shop(method, route, headers, body):
    # Never forward browser cookies, arbitrary destinations or redirects.
    try:
        async with httpx.AsyncClient(timeout=45) as client:
            return await client.request(method, f"{STORE}/{route}", headers=headers, content=body)
    except httpx.HTTPError:
        raise HTTPException(503, "The shop is taking a break. Check your orders before retrying.")


def summary(data, fields):
    if isinstance(data, list):
        return [summary(row, fields) for row in data]
    return {field: data.get(field) for field in fields}


@router.get(PATH + "/{route:path}")
@router.post(PATH + "/{route:path}")
async def market(request: Request, route: str):
    post = request.method == "POST"
    image = not post and re.fullmatch(r"(?:files|uploads)/[A-Za-z0-9_-]+(?:\.(?:webp|jpg|jpeg|png))?", route)
    if not image and route not in (AUTH | WRITE | {"logout", "pass"} if post else READ | PUBLIC):
        raise HTTPException(404)
    # The custom header forces a CORS preflight for foreign browser origins.
    if not image and request.headers.get("x-guild") != "market":
        raise HTTPException(403, "Open the market in Guild Bound.")
    headers = {}
    account, _, token = request.cookies.get(COOKIE, "").partition(":")
    private = route in READ | WRITE | {"pass"}
    if private:
        if not token:
            raise HTTPException(401, "Sign in to continue.")
        # A second tab may have signed into another account since this cart opened.
        # The shop always authenticates the actual bearer token.
        if route != "auth/me" and request.headers.get("x-guild-customer") != account:
            raise HTTPException(401, "Your shop account changed. Sign in again.")
        headers["Authorization"] = "Bearer " + token
    cache = {"Cache-Control": "private, no-store"}
    if route == "logout":
        response = JSONResponse({"ok": True}, headers=cache)
        response.delete_cookie(COOKIE, path=PATH)
        return response

    body = bytearray()
    if post and route != "pass":
        content_type = request.headers.get("content-type", "")
        upload = route == "uploads/private"
        if content_type.split(";")[0] != ("multipart/form-data" if upload else "application/json"):
            raise HTTPException(415)
        limit = 4_200_000 if upload else 64_000
        async for chunk in request.stream():
            if len(body) + len(chunk) > limit:
                raise HTTPException(413, "Choose an image smaller than 4 MB." if upload else "Request too large.")
            body.extend(chunk)
        headers["Content-Type"] = content_type
    if route in AUTH and request.client:
        headers["X-Forwarded-For"] = request.client.host
    res = await request_shop("GET" if route == "pass" else request.method,
                             "auth/me" if route == "pass" else route, headers, bytes(body))
    if image:
        mime = res.headers.get("content-type", "").split(";")[0]
        if res.status_code != 200 or mime not in {"image/jpeg", "image/png", "image/webp"}:
            raise HTTPException(404)
        return Response(res.content, media_type=mime, headers={"X-Content-Type-Options": "nosniff",
                                                             "Cache-Control": "public, max-age=600"})
    try:
        data = res.json()
    except ValueError:
        raise HTTPException(503, "LDSeven is unavailable right now. Please try again shortly.")
    if not res.is_success:
        detail = data.get("detail") if isinstance(data, dict) else None
        if isinstance(detail, list):
            detail = " ".join(d.get("msg", "") for d in detail if isinstance(d, dict))
        status = res.status_code if 400 <= res.status_code < 500 else 502
        return JSONResponse({"detail": detail or "The shop could not complete your request."}, status, headers=cache)
    if route in {"auth/login", "auth/verify"}:
        profile = customer(data["user"])
        response = JSONResponse(profile, headers=cache)
        response.set_cookie(COOKIE, str(profile["id"]) + ":" + data["token"], path=PATH, httponly=True, samesite="strict",
                            secure=request.url.hostname not in {"localhost", "127.0.0.1", "testserver"})
        return response
    if route in AUTH:
        data = {"message": data.get("message", "Check your email.")}
    elif route == "auth/me":
        data = customer(data)
    elif route in {"orders", "orders/mine"}:
        data = summary(data, ("code", "status", "total", "paid", "balance", "due_now", "pay_by", "reason", "items"))
    elif route in {"payments/proofs", "payments/proofs/mine"}:
        data = summary(data, ("key", "status", "reason"))
    elif route == "pass":
        customer(data)
        now = time.monotonic()
        for key in list(tickets):
            if tickets[key] < now:
                del tickets[key]
        key = secrets.token_urlsafe(24)
        tickets[key] = now + 45
        data = {"ticket": key}
    return JSONResponse(data, headers=cache)


# Neither cart contents nor account details belong in a multiplayer packet.
rooms: dict[str, dict[WebSocket, dict]] = {"garden": {}, "market": {}}


def appearance(msg: dict, garden: bool):
    def bounded(key, low, high):
        n = msg.get(key, 0)
        return max(low, min(high, n)) if type(n) in (float, int) and abs(n) < 10000 and math.isfinite(n) else low

    name = "Visitor" if garden else str(msg.get("name", "Cat"))
    return {
        "name": "".join(c for c in name if c.isprintable())[:16],
        "skin": int(bounded("skin", 0, 7)), "outfit": int(bounded("outfit", 0, 2)),
        "hair": int(bounded("hair", 0, 3)), "accessory": int(bounded("accessory", 0, 3)),
        "cart": 0 if garden else int(bounded("cart", 0, 2)),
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
    arena = arenas[zone]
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
            if first:
                if len(peers) >= 30 or (zone == "market" and tickets.pop(str(msg.get("ticket")), 0) < now):
                    break
                joined = manager.add(zone, ws, None)
                if not joined:
                    break
                uid, player = joined
                key = msg.get("raidKey")
                player.raid_key = key if isinstance(key, str) and len(key) == 32 else uid
            elif msg.get("type") in ("arena_join", "arena_action"):
                await combat(zone, uid, player, msg)
                continue
            if now - last < .065:
                continue
            last = now
            state = {"id": uid, **appearance(msg, zone == "garden")}
            if not arena.in_bounds(state):
                if first:
                    break
                continue
            if first:
                player.fighter = new_fighter("roam", state["skin"])
                player.skin = state["skin"]
                await ws.send_json({"players": list(peers.values()), "self": uid,
                                    "arena": arena.snapshot(manager.rooms[zone])})
                first = False
            f = player.fighter
            if not f.hp or f.cast or f.raid_result or f.stun_until > now:
                continue
            if f.mode == "roam" and player.skin != state["skin"]:
                player.skin = f.skin = state["skin"]
                arena.changed()
                await broadcast_arena(arena)
            player.state = {"x": state["x"], "y": state["y"],
                            "dir": {"x": state["dx"], "y": state["dy"]}}
            peers[ws] = state
            await broadcast(peers, ws, state)
    except (WebSocketDisconnect, asyncio.TimeoutError, ValueError, RuntimeError, OSError):
        pass
    finally:
        if uid:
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
