import unittest
from types import SimpleNamespace

from app.field import Field, RULES


def player(skin=0):
    return SimpleNamespace(skin=skin, field_ready={}, fighter=None, state={'x': 457, 'y': 304})


class FieldTests(unittest.TestCase):
    def setUp(self):
        self.field = Field('umtc-campus')
        self.cat = player()
        self.attack = {'move': 'slap', 'index': 0}

    def test_shared_health_assist_and_respawn(self):
        hit = self.field.attack('a', self.cat, self.attack, 0)
        self.assertEqual(hit['hits'][0]['hp'], 18)
        kill = self.field.attack('b', player(), self.attack, 50)
        self.assertEqual(kill['hits'][0]['hp'], 0)
        self.assertEqual(kill['hits'][0]['members'], ['a', 'b'])
        self.assertIsNone(self.field.attack('c', player(), self.attack, 500))
        self.assertFalse(self.field.snapshot(50 + RULES['respawn'])['hits'])
        fresh = self.field.attack('c', player(), self.attack, 15000)
        self.assertEqual(fresh['hits'][0]['members'], ['c'])
        self.assertEqual(fresh['hits'][0]['hp'], 18)

    def test_invalid_targets_and_distance(self):
        for index in (True, -1, 100, '0', None, 3):
            self.assertIsNone(self.field.attack('a', self.cat, dict(self.attack, index=index), 0))
        for move in ('ultimate', 'dodge', None, 42):
            self.assertIsNone(self.field.attack('a', self.cat, dict(self.attack, move=move), 0))
        self.cat.fighter = object()
        self.assertIsNone(self.field.attack('a', self.cat, self.attack, 0))
        self.assertFalse(self.field.hits)

    def test_cooldowns_and_damage_are_server_owned(self):
        hit = self.field.attack('a', self.cat, dict(self.attack, damage=10000), 0)
        self.assertEqual(hit['damage'], 18)
        self.assertIsNone(self.field.attack('a', self.cat, self.attack, 5))
        ranged = dict(self.attack, move='slipper')
        kill = self.field.attack('a', self.cat, ranged, 100)
        self.assertEqual(kill['hits'][0]['members'], ['a'])
        self.assertEqual(kill['seq'], 2)

    def test_disengage_heals_and_resets_assists(self):
        self.field.attack('a', self.cat, self.attack, 0)
        event = self.field.attack('b', player(2), self.attack, RULES['reset'])
        self.assertEqual(event['hits'][0]['hp'], 23)
        self.assertEqual(event['hits'][0]['members'], ['b'])
        self.assertEqual(event['hits'][0]['since'], RULES['reset'])
