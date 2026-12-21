"""Offline contract tests. No orders or registration codes leave this process."""
import unittest
from unittest.mock import AsyncMock, patch

import httpx
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.main import app, ALLOWED_ORIGINS
from app.market import COOKIE, PATH, appearance

USER = {"id": 7, "role": "customer", "name": "Cat", "verified": True, "active": True}
ORIGIN = {"origin": ALLOWED_ORIGINS[0]}


class MarketTest(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app, base_url="https://guild.example")
        self.addCleanup(self.client.close)
        self.client.headers.update({"X-Guild": "market", "X-Guild-Customer": "7"})
        bridge = patch("app.market.request_shop", new_callable=AsyncMock)
        self.store = bridge.start()
        self.addCleanup(bridge.stop)

    def login(self, **extra):
        self.store.return_value = httpx.Response(200, json={"token": "test-session", "user": {**USER, **extra}})
        return self.client.post(PATH + "/auth/login", json={})

    def test_customer_session_and_logout(self):
        r = self.login()
        self.assertEqual(r.json()["id"], 7)
        self.assertNotIn("token", r.json())
        cookie = r.headers["set-cookie"].lower()
        for flag in ("httponly", "secure", "samesite=strict", "path=/api/market"):
            self.assertIn(flag, cookie)
        self.store.return_value = httpx.Response(200, json=[{"code": "LD-123", "address": "private"}])
        response = self.client.get(PATH + "/orders/mine")
        self.assertEqual(response.json()[0]["code"], "LD-123")
        self.assertNotIn("address", response.json()[0])
        self.assertEqual(self.store.await_args.args[2]["Authorization"], "Bearer test-session")
        self.assertIn("no-store", response.headers["cache-control"])
        self.client.post(PATH + "/logout")
        self.assertNotIn(COOKIE, self.client.cookies)
        self.assertEqual(self.client.get(PATH + "/orders/mine").status_code, 401)

    def test_restricted_routes(self):
        for path in ("/payments/proofs/2/verify", "/orders/LD-1/confirm", "/admin"):
            self.assertEqual(self.client.post(PATH + path, json={}).status_code, 404)
        self.assertEqual(self.client.get(PATH + "/files/p/receipt").status_code, 404)
        self.assertEqual(self.client.post(PATH + "/orders", json={}).status_code, 401)
        self.assertEqual(self.client.post(PATH + "/pass").status_code, 401)
        self.client.headers.pop("X-Guild")
        self.assertEqual(self.client.post(PATH + "/auth/login", json={}).status_code, 403)
        self.store.assert_not_awaited()

    def test_staff_unverified_and_changed_account(self):
        self.assertEqual(self.login(role="desk").status_code, 403)
        self.assertEqual(self.login(verified=False).status_code, 403)
        self.assertNotIn(COOKIE, self.client.cookies)
        self.login(id=8)
        self.store.reset_mock()
        self.assertEqual(self.client.post(PATH + "/orders", json={}).status_code, 401)
        self.store.assert_not_awaited()

    def test_verification_and_failures(self):
        self.store.return_value = httpx.Response(201, json={"message": "Sent", "dev_code": "123456"})
        self.assertEqual(self.client.post(PATH + "/auth/register", json={}).json(), {"message": "Sent"})
        self.store.return_value = httpx.Response(429, json={"detail": "Try again later"})
        self.assertEqual(self.client.post(PATH + "/auth/resend", json={}).status_code, 429)
        self.store.return_value = httpx.Response(503, text="Unavailable")
        self.assertEqual(self.client.get(PATH + "/products").status_code, 503)

    def test_market_pass_is_single_use(self):
        self.login()
        self.store.return_value = httpx.Response(200, json=USER)
        ticket = self.client.post(PATH + "/pass").json()["ticket"]
        with self.client.websocket_connect("/plaza/market", headers=ORIGIN) as ws:
            ws.send_json({"ticket": ticket, "name": "Player", "x": 400, "y": 260})
            first = ws.receive_json()
            self.assertEqual(first["players"], [])
            self.assertEqual(first["arena"]["fighters"][first["self"]]["mode"], "roam")
            ws.send_json({"type":"arena_join", "mode":"raid", "join":True})
            self.assertEqual(ws.receive_json()["arena"]["wave"], 1)
        with self.client.websocket_connect("/plaza/market", headers=ORIGIN) as ws:
            ws.send_json({"ticket": ticket})
            with self.assertRaises(WebSocketDisconnect):
                ws.receive_json()

    def test_public_appearance(self):
        packet = {"name": "Mochi", "cart": 20, "email": "private", "order": 1, "ticket": "secret", "x": -3}
        public = appearance(packet, True)
        self.assertEqual((public["name"], public["cart"], public["x"]), ("Visitor", 0, 0))
        town = appearance(packet, False)
        self.assertEqual((town["name"], town["cart"]), ("Mochi", 2))
        self.assertFalse({"email", "order", "ticket"} & town.keys())
