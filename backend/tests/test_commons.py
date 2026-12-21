"""The larger meadow uses regular world units, including outside the former map."""
import json
import unittest
from types import SimpleNamespace

from app.arena import Arena, Fighter
from app.field import COMMONS, Field
from app.main import parse_move
from app.neighborhood import EVENTS
from app.waves import spawn_pack

ROOM = 'umtc-campus'


class CampusCommonsTests(unittest.TestCase):
    def test_only_commons_accepts_the_extended_floor(self):
        campus = Arena(ROOM)
        left, top, right, bottom = COMMONS['floor']
        for x in (left, right):
            for y in (top, bottom):
                message = json.dumps(dict(type='move', x=x, y=y, dir={'x': 1, 'y': 0}))
                self.assertTrue(campus.in_bounds(parse_move(message, ROOM)))
                if x > 800 or y > 500:
                    self.assertIsNone(parse_move(message, 'ice'))
        for x, y in ((left-1, top), (left, top-1), (right+1, bottom), (right, bottom+1)):
            self.assertFalse(campus.in_bounds(dict(x=x, y=y)))

    def test_patrols_and_shared_items_stay_reachable(self):
        field = Field(ROOM)
        arena = Arena(ROOM)
        for _, x, y in field.spawns:
            for offset in (-1, 1):
                self.assertTrue(arena.in_bounds(dict(x=x+22*offset, y=y+13*offset)))
        for _, items in EVENTS:
            for room, x, y in items.values():
                if room == ROOM:
                    self.assertTrue(arena.in_bounds(dict(x=x, y=y)))

    def test_guardian_fires_beyond_the_old_map(self):
        arena = Arena(ROOM)
        for wave in (5, 10, 15):
            mobs, boss = spawn_pack(ROOM, wave, dict(x=1556, y=866))
            self.assertTrue(all(arena.in_bounds(vars(m)) for m in mobs.values()))
            self.assertTrue(arena.in_bounds(vars(boss)))
            self.assertEqual(boss.bounds, arena.floor)
            boss.attack, boss.stage, boss.deadline = 'orbs', 'warning', 0
            boss.tick({}, 1, self.fail, lambda attack: self.assertEqual(attack, 'orbs'))
            self.assertTrue(boss.orbs)
            self.assertTrue(all(o.x > 800 and o.y > 500 for o in boss.orbs))

    def test_duel_respawn_stays_near_plaza(self):
        arena = Arena(ROOM)
        for losses in range(1, 6):
            player = SimpleNamespace(fighter=Fighter(mode='pvp', hp=0, losses=losses))
            state = arena.respawn(player, player.fighter)
            self.assertTrue(arena.in_bounds(state))
            self.assertLess(abs(state['x'] - COMMONS['spawn']['x']), 250)
            self.assertLess(abs(state['y'] - COMMONS['spawn']['y']), 100)
