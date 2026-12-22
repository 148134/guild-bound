import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.arena import Arena, Fighter
from app.boss import BOSS_ID
from app.waves import guardian


def player(mode, x, y, skin=0):
    return SimpleNamespace(fighter=Fighter(mode=mode, skin=skin),
                           state={"x": x, "y": y, "dir": {"x": 1, "y": 0}})


class ClashTest(unittest.TestCase):
    def setUp(self):
        timer = patch("time.monotonic", return_value=100.)
        self.now = timer.start()
        self.addCleanup(timer.stop)
        self.arena = Arena()

    def test_duel_clash_is_invulnerable_until_breakthrough(self):
        players = {"a": player("pvp", 390, 310), "b": player("pvp", 430, 310)}
        self.arena.snapshot(players)
        first = self.arena.act(players, "a", "slap")
        self.assertEqual(first["outcome"], "windup")
        self.assertEqual((players["a"].fighter.hp, players["b"].fighter.hp), (100, 100))
        self.now.return_value += .1
        clash = self.arena.act(players, "b", "slap")
        self.assertEqual((clash["outcome"], clash["damage"]), ("clash", 0))
        for _ in range(9):
            event = self.arena.act(players, "a", "slap")
            self.assertEqual((event["outcome"], event["damage"]), ("clash", 0))
        for _ in range(2):
            self.arena.act(players, "b", "slap")
        self.assertEqual((players["a"].fighter.hp, players["b"].fighter.hp), (100, 100))
        self.now.return_value += 2.7
        events = self.arena.tick_clashes(players)
        self.assertEqual(len(events), 1)
        self.assertEqual((events[0]["outcome"], events[0]["damage"], events[0]["target"]),
                         ("breakthrough", 30, "b"))
        self.assertEqual((players["a"].fighter.hp, players["b"].fighter.hp), (100, 70))

    def test_boss_sweep_can_be_locked_and_overpowered(self):
        players = {"cat": player("raid", 420, 310)}
        self.arena.wave = 5
        boss = self.arena.boss = guardian("underground", 0, 450, 310)
        boss.stage, boss.attack, boss.deadline = "warning", "sweep", 100.3
        event = self.arena.act(players, "cat", "slap")
        self.assertEqual((event["outcome"], boss.stage), ("clash", "clashing"))
        for _ in range(13):
            self.arena.act(players, "cat", "slap")
        self.now.return_value = 102.7
        events = self.arena.tick_clashes(players)
        hit = events[0]
        self.assertEqual((hit["target"], hit["damage"], hit["outcome"]),
                         (BOSS_ID, 42, "breakthrough"))
        self.assertEqual(players["cat"].fighter.hp, 100)
        self.assertEqual(boss.stage, "knocked")

    def test_lost_boss_clash_only_damages_on_resolution(self):
        players = {"cat": player("raid", 420, 310)}
        self.arena.wave = 5
        boss = self.arena.boss = guardian("underground", 0, 450, 310)
        boss.stage, boss.attack, boss.deadline = "warning", "sweep", 100.2
        self.arena.act(players, "cat", "slap")
        self.now.return_value = 101.5
        self.assertEqual(self.arena.tick_boss(players), [])
        self.assertEqual(players["cat"].fighter.hp, 100)
        self.now.return_value = 102.7
        events = self.arena.tick_clashes(players)
        self.assertEqual((events[0]["target"], events[0]["damage"]), ("cat", 30))
        self.assertEqual(players["cat"].fighter.hp, 70)


if __name__ == "__main__":
    unittest.main()
