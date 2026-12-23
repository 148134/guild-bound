import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.arena import Arena, Fighter
from app.waves import ROSTERS


def guest(key, mode='roam'):
    return SimpleNamespace(raid_key=key, fighter=Fighter(mode=mode),
                           state={'x':400, 'y':310, 'dir':{'x':1, 'y':0}})


class WavesTest(unittest.TestCase):
    @patch('time.monotonic', return_value=100)
    def test_full_progression_in_every_lobby(self, clock):
        for room in ROSTERS:
            with self.subTest(room=room):
                arena = Arena(room)
                p = guest('one')
                players = {'a':p}
                self.assertTrue(arena.join_raid(players, p, 5))
                bosses = []
                for wave in range(1, 16):
                    snapshot = arena.snapshot(players)
                    self.assertEqual(snapshot['wave'], wave)
                    self.assertEqual(len(snapshot['mobs']), wave + 1)
                    if wave >= 6:
                        self.assertEqual(len({m['damage'] for m in snapshot['mobs']}), 3)
                    self.assertEqual(bool(arena.boss), wave % 5 == 0)
                    if arena.boss:
                        bosses.append(arena.boss.max_power)
                        arena.boss.hp = 1
                        self.assertTrue(arena.act(players, 'a', 'slap')['ko'])
                        self.assertEqual(arena.snapshot(players)['wave'], wave)
                        self.assertFalse(arena.next_wave)
                    # Resolve every kill via the same path used by a multi-hit ultimate.
                    for key in list(arena.pack):
                        hit = arena.strike(players, 'a', key, 'ultimate', {'power':78},
                                           p.state, vars(arena.pack[key]), clock.return_value)
                        self.assertTrue(hit['ko'])
                    arena.tick_boss(players)
                    if wave < 15:
                        self.assertEqual(arena.snapshot(players)['nextMs'], 2500)
                        self.assertIsNone(p.fighter.raid_result)
                    clock.return_value += 3
                self.assertEqual(bosses, [950, 1400, 1950])
                self.assertEqual(p.fighter.raid_result, 'won')
                self.assertFalse(arena.raid_entries)
                self.assertEqual(arena.wave, 0)

    @patch('time.monotonic', return_value=100)
    def test_swipe_telegraphs_and_respects_motion(self, clock):
        arena = Arena('market')
        p = guest('one')
        players = {'a':p, 'b':guest('two')}
        arena.join_raid(players, p, 0)
        m, other = arena.pack.values()
        m.x, m.y = 400, 310
        clock.return_value += 2
        arena.tick_boss(players)
        self.assertTrue(m.warning)
        p.state['x'] += 65
        clock.return_value += 1
        arena.tick_boss(players)
        self.assertEqual(p.fighter.hp, 100)
        p.state['x'] = 400
        clock.return_value += 2
        arena.tick_boss(players)
        clock.return_value += 1
        arena.tick_boss(players)
        self.assertEqual(p.fighter.hp, 100-m.power)
        self.assertEqual(players['b'].fighter.hp, 100)

    @patch('time.monotonic', return_value=100)
    def test_heaven_strike_and_duel_isolation(self, clock):
        arena = Arena('market')
        players = {key:guest(key,'pvp') for key in 'abcd'}
        players['v'] = guest('visitor')
        players['a'].fighter.skin = 5
        self.assertEqual(arena.act(players, 'a', 'ultimate')['outcome'], 'charge')
        clock.return_value += 1.5
        hits = arena.tick_casts(players)
        self.assertEqual([e['target'] for e in hits], [None,'b'])
        self.assertEqual(players['b'].fighter.hp, 222)
        self.assertEqual(arena.act(players,'v','slap')['damage'], 0)
        self.assertEqual(arena.act(players,'c','slap')['target'], 'd')

    @patch('time.monotonic', return_value=100)
    @patch('app.arena.clock', return_value=0)
    def test_heaven_strike_hits_shared_wild_monsters(self, _wall, monotonic):
        from app.field import Field
        field = Field('umtc-campus')
        arena = Arena('umtc-campus', field)
        cat = guest('one')
        cat.skin = cat.fighter.skin = 5
        players = {'a': cat, 'b': guest('observer')}
        self.assertEqual(arena.act(players, 'a', 'ultimate')['outcome'], 'charge')
        monotonic.return_value += 2
        hits = arena.tick_casts(players)
        self.assertEqual(hits[1]['target'], 'wild-0')
        self.assertEqual(hits[1]['field']['hits'][0]['hp'], 0)
        self.assertEqual(players['b'].fighter.hp, 100)
