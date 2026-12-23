import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.arena import Arena, Fighter, fighter_wire, new_fighter
from app.kits import KITS
from app.waves import guardian


class TankTest(unittest.TestCase):
    def setUp(self):
        timer = patch("time.monotonic", return_value=100.)
        self.now = timer.start()
        self.addCleanup(timer.stop)
        self.arena = Arena()
        self.cat = SimpleNamespace(state={"x": 400, "y": 310, "dir": {"x": 1, "y": 0}})
        self.party = {"cat": self.cat}

    def test_role_health_heal_equipment_and_respawn(self):
        for skin in range(8):
            f = self.cat.fighter = new_fighter("pvp", skin)
            cap = 480 if skin in (1, 4) else 300
            self.assertEqual(f.hp, cap)
            self.assertEqual(fighter_wire(f, 100)["maxHp"], cap)
            f.hp -= 4
            event = self.arena.mend(self.party, "cat", "cat", "meme", {"heal": 26}, 100)
            self.assertEqual((event["heal"], f.hp), (4, cap))
            f.hp = 0
            self.arena.respawn(self.cat, f)
            self.assertEqual(f.hp, cap)
        f.hp = 60
        f.equip(1)
        self.assertEqual(f.hp, 96)
        f.equip(0)
        self.assertEqual(f.hp, 60)

    def test_between_waves(self):
        self.cat.fighter = Fighter(mode="raid", skin=4, hp=150)
        self.arena.wave = 3
        self.arena.sync_boss(self.party)
        self.assertEqual(self.cat.fighter.hp, 160)

    def cast(self, skin, distance=72):
        self.cat.fighter = Fighter(mode="raid", skin=skin)
        self.arena.wave = 5
        boss = self.arena.boss = guardian("underground", 0, 400+distance, 310)
        self.assertEqual(self.arena.act(self.party, "cat", "ultimate")["outcome"], "charge")
        self.now.return_value += KITS[skin]["ultimate"]["wind"]
        boss.stage, boss.deadline = "warning", self.now.return_value
        boss.orbs.append(object())
        events = self.arena.tick_casts(self.party)
        return boss, [e for e in events if e["target"] == boss.boss_id]

    def test_each_tank_interrupts_a_cast_for_exactly_three_seconds(self):
        for skin in (1, 4):
            boss, hits = self.cast(skin)
            self.assertEqual([e["damage"] for e in hits], [28])
            self.assertTrue(hits[0]["stun"])
            self.assertFalse(boss.orbs)
            now = self.now.return_value
            self.assertEqual(boss.wire(now)["warningMs"], 3000)
            for t in (now, now+1, now+2.999):
                self.now.return_value = t
                self.assertEqual(self.arena.tick_boss(self.party), [])
                self.assertEqual((boss.stage, boss.x), ("knocked", 472))
            self.now.return_value = now + 3
            self.assertEqual(self.arena.tick_boss(self.party), [])
            self.assertEqual(boss.stage, "idle")
            self.now.return_value += .1
            self.arena.tick_boss(self.party)
            self.assertLess(boss.x, 472)

    def test_boss_knockdown_does_not_transfer_to_duels(self):
        for skin, stun in ((1, 1.1), (4, 0)):
            self.cat.fighter = Fighter(mode="pvp", skin=skin)
            rival = Fighter(mode="pvp", skin=0)
            self.party["rival"] = SimpleNamespace(fighter=rival)
            self.arena.strike(self.party, "cat", "rival", "ultimate", KITS[skin]["ultimate"],
                              self.cat.state, {"x": 450, "y": 310}, 100)
            self.assertEqual(rival.hp, 272)
            self.assertAlmostEqual(max(0, rival.stun_until - 100), stun)

    def test_out_of_range_and_cancelled_cast(self):
        boss, hits = self.cast(4, 200)
        self.assertFalse(hits)
        self.assertEqual(boss.stage, "warning")
        self.cat.fighter = Fighter(mode="raid", skin=1)
        boss.x = 430
        self.arena.act(self.party, "cat", "ultimate")
        self.arena.act(self.party, "cat", "dodge")
        self.now.return_value += 2
        self.assertFalse(self.arena.tick_casts(self.party))
        self.assertEqual(boss.stage, "warning")

    def test_knockdown_does_not_stack_or_override_death(self):
        boss, _ = self.cast(1)
        now = self.now.return_value
        boss.knock_down(now + 1, 3)
        self.assertEqual(boss.deadline, now + 4)
        boss.hp = 1
        event = self.arena.strike(self.party, "cat", boss.boss_id, "ultimate", KITS[1]["ultimate"],
                                  self.cat.state, vars(boss), now+2)
        self.assertTrue(event["ko"])
        self.assertEqual(boss.stage, "cleared")
