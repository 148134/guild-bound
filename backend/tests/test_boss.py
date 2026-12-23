"""Deterministic checks for opt-in raid / PvP isolation and phase transitions."""
import time
import unittest
from types import SimpleNamespace
from app.arena import Arena, Fighter
from app.boss import BOSS_ID, MAX_POWER
from app.waves import guardian

def player(mode,x,y):
    return SimpleNamespace(fighter=Fighter(mode=mode), state={"x":x,"y":y,"dir":{"x":1,"y":0}})

class BossTest(unittest.TestCase):
    def setUp(self):
        self.a = Arena()
        self.p = {"r1":player("raid",400,310),"r2":player("raid",425,310),
                  "p1":player("pvp",410,310),"p2":player("pvp",440,310),
                  "spectator":SimpleNamespace(fighter=None,state={"x":410,"y":310,"dir":{"x":1,"y":0}})}
        self.a.snapshot(self.p)
        self.a.wave = 5
        self.a.boss = guardian("underground", 0, 400, 310)  # Place close for the melee and sweep fixtures.

    def test_approach_and_windup(self):
        a = Arena()
        a.snapshot(self.p)
        boss = a.boss = guardian("underground", 0, 530, 310)
        start = boss.x
        boss.last_tick -= .1
        a.tick_boss(self.p)
        self.assertLess(boss.x, start)
        self.assertEqual(boss.wire(time.monotonic())["facing"], -1)
        self.p["r1"].state["x"] = self.p["r2"].state["x"] = 665
        boss.deadline = 0
        a.tick_boss(self.p)
        self.assertEqual(boss.facing, 1)
        self.assertEqual(boss.stage, "warning")
        start = boss.x
        a.tick_boss(self.p)
        self.assertEqual(boss.x, start)

    def test_targeting_and_clear(self):
        a, p = self.a, self.p
        self.assertEqual(a.boss.hp,MAX_POWER)
        e=a.act(p,"r1","slap")
        self.assertEqual(e["target"],BOSS_ID)
        self.assertEqual(a.boss.hp,MAX_POWER-18)
        self.assertEqual(p["p1"].fighter.hp,300)
        e=a.act(p,"p1","slap")
        self.assertEqual(e["target"],"p2")
        self.assertEqual(p["r1"].fighter.hp,100)
        p["p1"].fighter.pending["deadline"] = 0
        a.tick_clashes(p)
        self.assertEqual(p["p2"].fighter.hp,282)
        p["r1"].fighter.cooldowns.clear()
        a.boss.hp=5
        e=a.act(p,"r1","slap")
        self.assertTrue(e["ko"])
        self.assertEqual(a.boss.stage,"cleared")
        self.assertFalse(a.boss.orbs)
        self.assertTrue(a.pack)  # Adds still have to be cleared.
        self.assertTrue(a.act(p,"r1","slipper")["target"].startswith("mob-"))
        p["r1"].fighter=p["r2"].fighter=None
        self.assertIsNone(a.snapshot(p)["boss"])

    def test_boss_attacks_and_phase(self):
        a,p=self.a,self.p
        a.boss.stage="warning";a.boss.deadline=time.monotonic()-1;a.boss.attack="sweep"
        p["r2"].fighter.dodge_until=time.monotonic()+2
        events=a.tick_boss(p)
        self.assertTrue(any(e["target"]=="r1" and e["damage"]==24 for e in events))
        self.assertTrue(any(e["target"]=="r2" and e["outcome"]=="dodged" for e in events))
        self.assertEqual(p["p1"].fighter.hp,300)
        a.boss.hp=MAX_POWER//2
        a.boss.stage="warning";a.boss.deadline=time.monotonic()-1;a.boss.attack="orbs"
        a.tick_boss(p)
        self.assertEqual(a.boss.next_orb,18)
        self.assertGreater(len(a.boss.orbs),0)
        self.assertEqual(a.boss.phase,2)

if __name__=="__main__":
    unittest.main()
