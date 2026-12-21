import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.arena import Arena, Fighter
from app.waves import guardian


def guest(key, x=400):
    return SimpleNamespace(raid_key=key, fighter=None,
                           state={"x": x, "y": 310, "dir": {"x": 1, "y": 0}})


class RaidLivesTest(unittest.TestCase):
    def setUp(self):
        clock = patch("time.monotonic", return_value=100)
        self.now = clock.start()
        self.addCleanup(clock.stop)
        self.arena = Arena()
        self.players = {"a": guest("first"), "b": guest("second", 450)}
        self.a, self.b = self.players.values()
        self.assertTrue(self.arena.join_raid(self.players, self.a, 1))
        self.assertTrue(self.arena.join_raid(self.players, self.b, 3))

    def sweep(self, arena, players):
        self.now.return_value += 2
        if arena.boss is None:
            arena.wave = 15
            arena.pack.clear()
            arena.boss = guardian(arena.room_id, 2, 430, 310)
        boss = arena.boss
        boss.x, boss.y = 430, 310
        boss.stage, boss.attack, boss.deadline = "warning", "sweep", 0
        arena.tick_boss(players)

    def test_no_respawn_or_revival_and_wipe(self):
        self.a.fighter.hp = 1
        self.sweep(self.arena, self.players)
        boss = self.arena.boss
        self.now.return_value += 6
        self.assertIsNone(self.arena.respawn(self.a, self.a.fighter))
        self.assertEqual(self.a.fighter.hp, 0)
        self.assertIsNone(self.arena.act(self.players, "a", "dodge"))
        self.assertEqual(self.arena.act(self.players, "b", "meme")["target"], "b")
        self.assertIsNotNone(self.arena.act(self.players, "b", "slap"))
        self.assertIs(self.arena.boss, boss)
        self.assertIsNone(self.a.fighter.raid_result)
        self.assertFalse(self.arena.join_raid(self.players, self.a, 5))
        self.b.fighter.hp = 1
        self.sweep(self.arena, self.players)
        self.assertIsNone(self.arena.boss)
        self.assertEqual([p.fighter.raid_result for p in self.players.values()], ["lost", "lost"])
        self.assertTrue(self.arena.join_raid(self.players, self.a, 5))
        self.assertEqual(self.a.fighter.hp, 100)
        self.assertEqual(self.arena.wave, 1)
        self.assertIsNone(self.arena.boss)
        self.assertFalse(self.b.fighter.in_raid)

    def test_leave_and_reconnect_cannot_restore_life(self):
        self.a.fighter.hp = 1
        self.sweep(self.arena, self.players)
        self.a.fighter = None
        self.assertFalse(self.arena.join_raid(self.players, self.a, 0))
        del self.players["a"]
        same = self.players["new"] = guest("first")
        self.assertFalse(self.arena.join_raid(self.players, same, 4))
        self.assertIn("new", self.arena.snapshot(self.players)["raidLocked"])
        del self.players["b"]  # last survivor disconnected
        self.arena.sync_boss(self.players)
        self.assertTrue(self.arena.join_raid(self.players, same, 4))

    def test_palace_victory_unlocks_the_whole_team(self):
        arena = Arena("ice")
        a, b = guest("first"), guest("second", 450)
        players = {"a": a, "b": b}
        self.assertTrue(arena.join_raid(players, a, 7))
        self.assertTrue(arena.join_raid(players, b, 2))
        a.fighter.hp = 1
        self.sweep(arena, players)
        self.assertEqual(a.fighter.hp, 0)
        arena.boss.hp = 1
        self.assertTrue(arena.act(players, "b", "slap")["ko"])
        snap = arena.snapshot(players)
        self.assertEqual(snap["raidLocked"], [])
        self.assertEqual(snap["fighters"]["a"]["raidResult"], "won")
        self.assertTrue(arena.join_raid(players, a, 7))
        self.assertIsNone(arena.act(players, "b", "slap"))
        hp = b.fighter.hp
        self.sweep(arena, players)
        self.assertEqual(b.fighter.hp, hp)
        self.assertTrue(arena.join_raid(players, b, 2))
        self.assertEqual(b.fighter.hp, 100)

    def test_solo_loss_and_pvp_respawn(self):
        self.b.fighter = Fighter(hp=0, mode="pvp", losses=1)
        self.a.fighter.hp = 1
        self.sweep(self.arena, self.players)
        self.assertEqual(self.a.fighter.raid_result, "lost")
        self.assertTrue(self.arena.join_raid(self.players, self.a, 2))
        self.assertIsNotNone(self.arena.respawn(self.b, self.b.fighter))
        self.assertEqual(self.b.fighter.hp, 100)
