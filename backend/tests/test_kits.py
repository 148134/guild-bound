import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.arena import Arena, Fighter
from app.boss import MAX_POWER
from app.kits import KITS
from app.waves import guardian


def cat(skin, x, mode="pvp"):
    return SimpleNamespace(fighter=Fighter(mode=mode, skin=skin),
                           state={"x": x, "y": 310, "dir": {"x": 1, "y": 0}})


class CombatTest(unittest.TestCase):
    def setUp(self):
        clock = patch("time.monotonic", return_value=100)
        self.clock = clock.start()
        self.addCleanup(clock.stop)
        self.arena = Arena()
        self.players = {"a": cat(0, 400), "b": cat(2, 470), "c": cat(4, 570)}

    def act(self, move, who="a"):
        return self.arena.act(self.players, who, move)

    def test_double_dash(self):
        def state():
            return self.arena.snapshot(self.players)["fighters"]["a"]

        self.assertEqual(self.act("dodge")["outcome"], "dash")
        self.assertEqual(state()["dashes"], 1)
        self.assertEqual(state()["cooldowns"]["dodge"], 0)
        self.clock.return_value = 100.1
        self.assertEqual(self.act("dodge")["outcome"], "dash")
        self.assertEqual(state()["dashes"], 0)
        self.assertEqual(state()["cooldowns"]["dodge"], 500)
        self.clock.return_value = 100.599
        self.assertEqual(state()["dodgeMs"], 0)
        self.assertIsNone(self.act("dodge"))
        self.clock.return_value = 100.6
        self.assertEqual(state()["dashes"], 2)
        self.assertEqual(state()["cooldowns"]["dodge"], 0)
        self.assertEqual(self.act("dodge")["outcome"], "dash")

    def test_blink_moves_immediately_and_can_reverse(self):
        first = self.arena.act(self.players, "a", "dodge", {"x": .3, "y": -.4})
        self.assertEqual(first["origin"], {"x": 400, "y": 310})
        self.assertAlmostEqual(first["destination"]["x"], 450.4)
        self.assertAlmostEqual(first["destination"]["y"], 242.8)
        self.assertEqual(self.players["a"].state["x"], first["destination"]["x"])
        second = self.arena.act(self.players, "a", "dodge", {"x": -.3, "y": .4})
        self.assertEqual(second["origin"], first["destination"])
        self.assertAlmostEqual(second["destination"]["x"], 400)
        self.assertAlmostEqual(second["destination"]["y"], 310)
        self.assertIsNone(self.act("dodge"))

    def test_blink_stops_at_dungeon_walls(self):
        state = self.players["a"].state
        state.update(x=705, y=240)
        self.assertEqual(self.act("dodge")["destination"]["x"], 770)
        state.update(x=170, y=270, dir={"x": 0, "y": -1})
        self.assertEqual(self.act("dodge")["destination"]["y"], 202)

    def test_beam_locks_aim_and_spares_unpaired_duelists(self):
        self.assertEqual(self.act("ultimate")["outcome"], "charge")
        self.assertIsNone(self.act("slap"))
        self.clock.return_value += 1.39
        self.assertFalse(self.arena.tick_casts(self.players))
        self.clock.return_value += .02
        events = self.arena.tick_casts(self.players)
        self.assertEqual([e["damage"] for e in events], [0, 60])
        self.assertFalse(self.arena.tick_casts(self.players))
        self.assertIsNone(self.act("ultimate"))

    def test_meteor_is_avoidable(self):
        self.players["a"].fighter.skin = 2
        self.act("ultimate")
        self.players["b"].state["y"] += 100
        self.players["c"].state["x"] = 485
        self.clock.return_value += 1.7
        events = self.arena.tick_casts(self.players)
        self.assertEqual([e["target"] for e in events], [None])
        self.assertEqual(self.players["c"].fighter.hp, 100)

    def test_stun_or_dash_cancels(self):
        self.act("ultimate")
        self.act("meme", "b")
        self.assertIsNone(self.players["a"].fighter.cast)
        self.act("ultimate", "c")
        self.act("dodge", "c")
        self.clock.return_value += 2
        self.assertFalse(self.arena.tick_casts(self.players))

    def test_healing_and_tank_ward(self):
        p = self.players
        p["a"] = cat(3, 400, "raid")
        p["b"] = cat(4, 460, "raid")
        p["c"].fighter.hp = p["b"].fighter.hp = 20
        self.arena.sync_boss(p)
        self.arena.wave = 5
        self.arena.boss = guardian("underground", 0, 400, 310)
        self.assertEqual(self.act("meme")["target"], "b")
        self.act("ultimate")
        self.act("ultimate", "b")
        self.clock.return_value += 1.6
        self.arena.tick_casts(p)
        self.assertEqual(p["b"].fighter.hp, 91)
        self.assertGreater(p["a"].fighter.ward_until, self.clock.return_value)
        self.assertEqual(p["c"].fighter.hp, 20)
        self.assertEqual(self.arena.boss.hp, MAX_POWER - 30 - 38)

    def test_blast_timing_bounds_and_dodge(self):
        p = self.players
        p.update({"a": cat(0, 400, "raid"), "b": cat(5, 450, "raid"),
                  "d": cat(3, 440, "raid"), "far": cat(0, 600, "raid")})
        self.arena.sync_boss(p)
        self.arena.wave = 5
        self.arena.boss = guardian("underground", 0, 400, 310)
        boss = self.arena.boss
        boss.x, boss.stage, boss.turn, boss.deadline = 410, "recover", 2, 99
        self.arena.tick_boss(p)
        self.assertEqual(boss.wire(100)["warningMs"], 3000)
        self.clock.return_value = 102.99
        self.assertFalse(self.arena.tick_boss(p))
        self.assertEqual((boss.x, boss.stage), (410, "exhausted"))
        self.act("dodge", "b")
        self.act("block", "d")
        self.clock.return_value = 103
        events = self.arena.tick_boss(p)
        self.assertEqual([e["outcome"] for e in events], ["miss", "hit", "dodged", "blocked"])
        self.assertEqual(p["a"].state["x"], 322)
        self.assertEqual(p["b"].state["x"], 534)  # blinked 84, no extra knockback
        self.assertEqual(p["d"].state["x"], 458)
        self.assertEqual(boss.stage, "idle")
        self.assertFalse(self.arena.tick_boss(p))

    def test_all_eight_kits(self):
        self.assertEqual(len(KITS), 8)
        for skin in range(8):
            self.players["a"] = cat(skin, 400)
            self.players["b"] = cat(0, 435)
            for move in ("slap", "slipper", "meme", "ultimate"):
                self.assertIsNotNone(self.act(move))
            self.clock.return_value += 2
            self.assertTrue(any(e["damage"] for e in self.arena.tick_casts(self.players)))
