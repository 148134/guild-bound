import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.arena import Arena, Fighter, EXECUTE_WINDOW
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

    def test_swinging_together_blasts_both_apart_unhurt(self):
        players = {"a": player("pvp", 390, 310), "b": player("pvp", 430, 310)}
        self.assertEqual(self.arena.act(players, "a", "slap")["outcome"], "windup")
        self.now.return_value += .1
        event = self.arena.act(players, "b", "slap")
        self.assertEqual((event["outcome"], event["damage"]), ("clash", 0))
        self.assertEqual((players["a"].fighter.hp, players["b"].fighter.hp), (300, 300))
        self.assertGreater(players["b"].state["x"] - players["a"].state["x"], 100)
        self.assertEqual(event["pushes"]["a"]["x"], players["a"].state["x"])
        self.assertFalse(self.arena.clashes)

    def test_u_after_a_clash_flies_back_to_the_rival(self):
        players = {"a": player("pvp", 390, 310), "b": player("pvp", 430, 310)}
        self.arena.act(players, "a", "slap")
        self.arena.act(players, "b", "slap")
        self.now.return_value += 1.5
        event = self.arena.act(players, "a", "slap")
        self.assertEqual(event["outcome"], "windup")
        self.assertEqual(event["pushes"]["a"]["x"], players["a"].state["x"])
        self.assertAlmostEqual(players["b"].state["x"] - players["a"].state["x"], 40)

    def test_a_duel_ultimate_stops_the_rival_dashing(self):
        players = {"a": player("pvp", 390, 310), "b": player("pvp", 430, 310)}
        players["a"].fighter.rival, players["b"].fighter.rival = "b", "a"
        self.arena.act(players, "a", "ultimate")
        self.assertIsNone(self.arena.act(players, "b", "dodge"))
        self.now.return_value += 5
        self.assertIsNotNone(self.arena.act(players, "b", "dodge"))

    def test_hits_heal_and_dashing_through_slashes(self):
        players = {"a": player("pvp", 390, 310), "b": player("pvp", 430, 310)}
        players["a"].fighter.hp = 200
        self.arena.act(players, "a", "slap")
        self.now.return_value += .3
        hit, = self.arena.tick_clashes(players)
        self.assertEqual((hit["damage"], hit["heal"], players["a"].fighter.hp), (18, 8, 208))
        dash = self.arena.act(players, "a", "dodge", {"x": 1, "y": 0})
        self.assertEqual((dash["outcome"], dash["slash"], dash["damage"]), ("dash", True, 8))
        self.assertEqual(players["b"].fighter.hp, 274)

    def test_execution_ends_the_match_for_both(self):
        players = {"a": player("pvp", 390, 310), "b": player("pvp", 430, 310)}
        self.arena.snapshot(players)
        players["b"].fighter.hp = 1
        self.arena.act(players, "a", "slap")
        self.now.return_value += .3
        self.arena.tick_clashes(players)
        self.assertEqual(self.arena.clash_for("b")["phase"], "execute")
        self.now.return_value += EXECUTE_WINDOW
        ko, = self.arena.tick_clashes(players)
        self.assertTrue(ko["ko"])
        self.assertEqual([p.fighter.mode for p in players.values()], ["roam", "roam"])
        self.assertFalse(self.arena.clashes)

    def test_leaving_and_disconnect_release_both_sides(self):
        players = {"a": player("pvp", 390, 310), "b": player("pvp", 430, 310)}
        self.arena.act(players, "a", "slap")
        self.arena.await_execution(players, "a", "b", 100.)
        players["b"].fighter = Fighter(mode="roam")
        self.assertFalse(self.arena.snapshot(players)["clashes"])
        players["c"] = player("pvp", 430, 310)
        players["a"].fighter.hp = 1
        self.arena.act(players, "c", "slipper")
        self.assertEqual(self.arena.clash_for("a")["winner"], "c")
        del players["c"]
        self.assertFalse(self.arena.snapshot(players)["clashes"])
        self.assertEqual(players["a"].fighter.hp, 300)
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
