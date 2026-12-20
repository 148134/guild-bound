import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.arena import Arena, Fighter
from app.boss import BOSS_ID, MAX_POWER
from app.canteen import CANTEEN_ROOM, CANTEEN_SPAWNS, MIMING_ID, Miming, push_away, walkable


def player(x, y):
    return SimpleNamespace(fighter=Fighter(mode="raid"),
                           state={"x": x, "y": y, "dir": {"x": 1, "y": 0}})


class CanteenTest(unittest.TestCase):
    def setUp(self):
        clock = patch("time.monotonic", return_value=10.)
        self.clock = clock.start()
        self.addCleanup(clock.stop)
        self.a = Arena(CANTEEN_ROOM)
        self.p = {"a": player(360, 290), "b": player(383, 300), "guest": player(360, 290)}
        self.p["guest"].fighter = None
        self.a.sync_boss(self.p)
        self.cat = self.a.boss

    def tick(self, t):
        self.clock.return_value = t
        return self.a.tick_boss(self.p)

    def test_separate_encounters_and_clear(self):
        court = Arena()
        court.sync_boss(self.p)
        self.assertEqual(court.boss.boss_id, BOSS_ID)
        self.assertEqual(self.cat.boss_id, MIMING_ID)
        self.assertEqual(self.cat.hp, Miming.max_power)
        self.cat.hp = 5
        hit = self.a.act(self.p, "b", "slipper")
        self.assertTrue(hit["ko"])
        self.assertEqual(hit["target"], MIMING_ID)
        self.assertEqual(self.cat.stage, "cleared")
        self.assertEqual(court.boss.hp, MAX_POWER)
        self.assertFalse(self.tick(40))
        self.a.sync_boss({})
        self.assertIsNone(self.a.boss)
        self.assertIsNotNone(court.boss)

    def test_locked_landing_and_dodge(self):
        self.cat.deadline = 10
        self.tick(10)
        self.assertEqual(self.cat.attack, "pounce")
        self.assertEqual(self.cat.wire(10)["landing"], {"x":383, "y":300})
        self.p["b"].state["x"] = 590
        self.tick(11.1)
        self.assertAlmostEqual(self.cat.wire(11.1)["jump"], .5)
        self.assertAlmostEqual(self.cat.x, (508+383)/2)
        self.a.act(self.p, "a", "dodge")
        events = self.tick(11.36)
        self.assertEqual((self.cat.x,self.cat.y), (383,300))
        self.assertEqual([e["target"] for e in events], [None,"a"])
        self.assertEqual(events[-1]["outcome"], "dodged")
        self.assertTrue(all(e["attacker"] == MIMING_ID for e in events))

    def test_fish_storm_then_nap_and_blast(self):
        self.cat.x, self.cat.y = 405, 300
        self.cat.deadline, self.cat.turn = 10, 1
        self.tick(10)
        self.assertEqual(self.cat.attack, "orbs")
        self.tick(11.1)
        self.assertTrue(self.cat.orbs)
        self.tick(13)
        self.assertFalse(self.cat.orbs)
        self.assertEqual(self.cat.stage, "exhausted")
        self.assertFalse(self.tick(15.99))
        events = self.tick(16)
        self.assertEqual(events[0]["move"], "blast")
        self.assertTrue(walkable(**events[1]["push"]))
        self.assertEqual(self.cat.stage, "idle")

    def test_blink_cannot_cross_mimi_or_counter(self):
        state = self.p["a"].state
        state.update(x=175, y=266)
        self.assertEqual(self.a.act(self.p, "a", "dodge")["destination"]["x"], 185)
        state.update(x=160, y=277, dir={"x": 0, "y": -1})
        self.assertEqual(self.a.act(self.p, "a", "dodge")["destination"]["y"], 237)

    def test_tables_npc_and_respawn(self):
        self.assertFalse(walkable(65,305))
        self.assertFalse(walkable(215,266))
        self.assertFalse(walkable(316,170))
        self.assertTrue(walkable(435,180))
        pos = push_away({"x":220,"y":330},{"x":170,"y":330},78)
        self.assertEqual(pos["x"],137)
        for i,spawn in enumerate(CANTEEN_SPAWNS):
            f = self.p["a"].fighter
            f.hp, f.losses = 0, i+1
            state = self.a.respawn(self.p["a"],f)
            self.assertEqual((state["x"],state["y"]),spawn)
            self.assertTrue(self.a.in_bounds(state))
