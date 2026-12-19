"""Deterministic checks for opt-in raid / PvP isolation and phase transitions."""
import time
import unittest
from types import SimpleNamespace
from app.arena import Arena, Fighter
from app.boss import BOSS_ID, MAX_POWER

def player(mode,x,y):
    return SimpleNamespace(fighter=Fighter(mode=mode), state={"x":x,"y":y,"dir":{"x":1,"y":0}})

class BossTest(unittest.TestCase):
    def setUp(self):
        self.a = Arena()
        self.p = {"r1":player("raid",400,310),"r2":player("raid",425,310),
                  "p1":player("pvp",410,310),"p2":player("pvp",440,310),
                  "spectator":SimpleNamespace(fighter=None,state={"x":410,"y":310,"dir":{"x":1,"y":0}})}
        self.a.snapshot(self.p)

    def test_targeting_and_clear(self):
        a, p = self.a, self.p
        self.assertEqual(a.boss.hp,MAX_POWER)
        e=a.act(p,"r1","slap")
        self.assertEqual(e["target"],BOSS_ID)
        self.assertEqual(a.boss.hp,MAX_POWER-18)
        self.assertEqual(p["p1"].fighter.hp,100)
        e=a.act(p,"p1","slap")
        self.assertEqual(e["target"],"p2")
        self.assertEqual(p["r1"].fighter.hp,100)
        self.assertEqual(p["p2"].fighter.hp,82)
        p["r1"].fighter.cooldowns.clear()
        a.boss.hp=5
        e=a.act(p,"r1","slap")
        self.assertTrue(e["ko"])
        self.assertEqual(a.boss.stage,"cleared")
        self.assertFalse(a.boss.orbs)
        self.assertIsNone(a.act(p,"r1","slipper"))
        p["r1"].fighter=p["r2"].fighter=None
        self.assertIsNone(a.snapshot(p)["boss"])

    def test_boss_attacks_and_phase(self):
        a,p=self.a,self.p
        a.boss.stage="warning";a.boss.deadline=time.monotonic()-1;a.boss.attack="sweep"
        p["r2"].fighter.dodge_until=time.monotonic()+2
        events=a.tick_boss(p)
        self.assertTrue(any(e["target"]=="r1" and e["damage"]==24 for e in events))
        self.assertTrue(any(e["target"]=="r2" and e["outcome"]=="dodged" for e in events))
        self.assertEqual(p["p1"].fighter.hp,100)
        a.boss.hp=MAX_POWER//2
        a.boss.stage="warning";a.boss.deadline=time.monotonic()-1;a.boss.attack="orbs"
        a.tick_boss(p)
        self.assertEqual(a.boss.next_orb,18)
        self.assertGreater(len(a.boss.orbs),0)
        self.assertEqual(a.boss.phase,2)

if __name__=="__main__":
    unittest.main()
