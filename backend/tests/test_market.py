"""The garden is presence-only and the market is open to all guests."""
import unittest

from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.main import app, ALLOWED_ORIGINS, arenas
from app.market import appearance


ORIGIN = {"origin": ALLOWED_ORIGINS[0]}
POSE = {"name": "Mochi", "x": 400, "y": 280, "dy": 1, "skin": 2}


class PlazaTest(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def test_market_guest_can_join_raid(self):
        with self.client.websocket_connect("/plaza/market", headers=ORIGIN) as ws:
            ws.send_json(POSE)
            hello = ws.receive_json()
            self.assertEqual(hello["arena"]["fighters"][hello["self"]]["mode"], "roam")
            ws.send_json({"type": "arena_join", "mode": "raid", "join": True})
            self.assertEqual(ws.receive_json()["arena"]["wave"], 1)

    def test_garden_has_presence_without_combat(self):
        self.assertNotIn("garden", arenas)
        with self.client.websocket_connect("/plaza/garden", headers=ORIGIN) as first:
            first.send_json(POSE)
            hello = first.receive_json()
            self.assertNotIn("arena", hello)
            first.send_json({"type": "arena_join", "mode": "raid", "join": True})
            first.send_json({"type": "arena_join", "mode": "pvp", "join": True})
            first.send_json({"type": "arena_action", "move": "ultimate"})
            with self.client.websocket_connect("/plaza/garden", headers=ORIGIN) as other:
                other.send_json({**POSE, "x": 320})
                self.assertEqual(other.receive_json()["players"][0]["id"], hello["self"])
                update = first.receive_json()
                self.assertEqual(update["name"], "Visitor")
                self.assertEqual(update["x"], 320)
            self.assertIn("leave", first.receive_json())

    def test_no_store_routes(self):
        for path in ("/api/market/auth/me", "/api/market/products", "/api/market/orders"):
            self.assertEqual(self.client.get(path).status_code, 404)
            self.assertEqual(self.client.post(path).status_code, 404)

    def test_rejects_unknown_zone_or_origin(self):
        for path, headers in [("/plaza/other", ORIGIN), ("/plaza/market", {"origin": "https://invalid.test"})]:
            with self.assertRaises(WebSocketDisconnect):
                with self.client.websocket_connect(path, headers=headers):
                    pass

    def test_public_appearance_is_allowlisted(self):
        packet = {**POSE, "private": "hidden", "x": -3, "skin": 200}
        public = appearance(packet, True)
        self.assertEqual((public["name"], public["skin"], public["x"]), ("Visitor", 7, 0))
        town = appearance(packet, False)
        self.assertEqual(town["name"], "Mochi")
        self.assertNotIn("private", town)
