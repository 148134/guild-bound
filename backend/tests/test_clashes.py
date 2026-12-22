import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.arena import Arena, Fighter, EXECUTE_WINDOW, FINISH_SECONDS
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
        for _ in range(5):
            event = self.arena.act(players, "a", "slap")
            self.assertEqual((event["outcome"], event["damage"]), ("clash", 0))
        self.assertEqual((players["a"].fighter.hp, players["b"].fighter.hp), (100, 100))
        event = self.arena.act(players, "a", "slap")
        self.assertEqual((event["outcome"], event["damage"], event["target"]),
                         ("breakthrough", 30, "b"))
        self.assertEqual((players["a"].fighter.hp, players["b"].fighter.hp), (100, 70))
        self.assertTrue(self.arena.snapshot(players)["clashes"][0]["infinite"])
        self.assertEqual(self.arena.snapshot(players)["clashes"][0]["round"], 2)
        self.now.return_value += 600
        self.assertEqual(self.arena.tick_clashes(players), [])
        self.assertTrue(self.arena.clash_for("a"))

    def test_flight_follows_the_counter_and_each_breakthrough_without_moving_players(self):
        players = {"a": player("pvp", 390, 310), "b": player("pvp", 430, 310)}
        before = [dict(p.state) for p in players.values()]
        self.arena.act(players, "a", "slap")
        self.arena.act(players, "b", "slap")
        self.now.return_value += .32
        self.arena.act(players, "a", "slap")
        lock, = self.arena.snapshot(players)["clashes"]
        self.assertEqual((lock["launched"], lock["flightMs"]), ("a", 320))
        for _ in range(5):
            self.arena.act(players, "a", "slap")
        self.now.return_value += .15
        lock, = self.arena.snapshot(players)["clashes"]
        self.assertEqual((lock["launched"], lock["flightMs"]), ("b", 150))
        self.assertEqual(before, [p.state for p in players.values()])
        self.assertEqual(players["b"].fighter.hp, 70)

    def test_duel_requires_ultimate_execution_at_zero_hp(self):
        players = {"a": player("pvp", 390, 310, 2), "b": player("pvp", 430, 310, 1)}
        self.arena.snapshot(players)
        self.arena.act(players, "a", "slap")
        self.now.return_value += .1
        self.arena.act(players, "b", "slap")
        # A tank's 160 HP needs six pressure breaks, proving its role HP still matters.
        breakthroughs = []
        while players["b"].fighter.hp:
            for _ in range(6):
                event = self.arena.act(players, "a", "slap")
            breakthroughs.append(event["damage"])
        self.assertEqual(breakthroughs, [30, 30, 30, 30, 30, 10])
        clash = self.arena.clash_for("a")
        self.assertEqual((clash["phase"], clash["winner"], clash["loser"]), ("execute", "a", "b"))
        self.assertEqual(players["a"].fighter.wins, 0)
        self.assertIsNone(self.arena.act(players, "b", "ultimate"))
        players["a"].fighter.cooldowns["ultimate"] = 123
        execution = self.arena.act(players, "a", "ultimate")
        self.assertEqual((execution["outcome"], execution["move"], execution["ko"]),
                         ("execute", "ultimate", False))
        self.assertEqual(players["a"].fighter.cooldowns["ultimate"], 123)
        self.assertEqual(self.arena.snapshot(players)["clashes"][0]["phase"], "finishing")
        for gid in players:
            for move in ("slap", "dodge", "ultimate"):
                self.assertIsNone(self.arena.act(players, gid, move))
        self.assertEqual(self.arena.tick_clashes(players), [])
        self.now.return_value += FINISH_SECONDS + .01
        ko, = self.arena.tick_clashes(players)
        self.assertTrue(ko["ko"])
        self.assertEqual(self.arena.tick_clashes(players), [])
        self.assertIsNone(self.arena.clash_for("a"))
        self.assertEqual((players["a"].fighter.wins, players["b"].fighter.losses), (1, 1))

    def test_regular_duel_hit_can_finish_and_idle_winner_does_not_trap_loser(self):
        players = {"a": player("pvp", 390, 310), "b": player("pvp", 430, 310)}
        players["b"].fighter.hp = 1
        self.arena.act(players, "a", "slap")
        self.now.return_value += .21
        self.assertIsNone(self.arena.act(players, "a", "slap"))
        self.now.return_value += .1
        hit, = self.arena.tick_clashes(players)
        self.assertEqual((hit["damage"], hit["ko"]), (1, False))
        self.assertEqual(self.arena.clash_for("b")["phase"], "execute")
        self.now.return_value += EXECUTE_WINDOW
        ko, = self.arena.tick_clashes(players)
        self.assertTrue(ko["ko"])
        self.assertIsNotNone(self.arena.respawn(players["b"], players["b"].fighter))

    def test_leaving_and_disconnect_release_both_sides(self):
        players = {"a": player("pvp", 390, 310), "b": player("pvp", 430, 310)}
        self.arena.act(players, "a", "slap")
        self.arena.act(players, "b", "slap")
        players["b"].fighter = Fighter(mode="roam")
        self.assertFalse(self.arena.snapshot(players)["clashes"])
        players["c"] = player("pvp", 430, 310)
        players["a"].fighter.hp = 1
        self.arena.act(players, "c", "slipper")
        self.assertEqual(self.arena.clash_for("a")["winner"], "c")
        del players["c"]
        self.assertFalse(self.arena.snapshot(players)["clashes"])
        self.assertEqual(players["a"].fighter.hp, 100)
        self.assertIsNone(players["a"].fighter.rival)

    def test_boss_sweep_can_be_locked_and_overpowered(self):
        players = {"cat": player("raid", 420, 310)}
        self.arena.wave = 5
        boss = self.arena.boss = guardian("underground", 0, 450, 310)
        boss.stage, boss.attack, boss.deadline = "warning", "sweep", 100.3
        event = self.arena.act(players, "cat", "slap")
        self.assertEqual((event["outcome"], boss.stage), ("clash", "clashing"))
        lock, = self.arena.snapshot(players)["clashes"]
        self.assertEqual((lock["launched"], lock["remainingMs"]), ("cat", 2600))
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
