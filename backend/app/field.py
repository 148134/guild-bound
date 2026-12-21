"""Shared outdoor encounters. Idle patrols and respawns need no server tick."""
import json
import math
import time
from pathlib import Path

from .kits import KITS, distance, point

RULES = json.loads(Path(__file__).with_name('field.json').read_text())
COMMONS = RULES['commons']


def clock():
    return time.time_ns() // 1_000_000


class Field:
    def __init__(self, room):
        self.spawns = RULES['spawns'][room]
        self.hits = {}
        self.sequence = 0

    def snapshot(self, now):
        self.hits = {i: m for i, m in self.hits.items() if m['until'] > now}
        return {'at': now, 'hits': self.hits.copy(), 'seq': self.sequence}

    def targets(self, now):
        hits = self.snapshot(now)['hits']
        for i, (_, x, y) in enumerate(self.spawns):
            active = hits.get(i)
            if active and not active['hp']:
                continue
            t = (now % RULES['period']) * math.tau / RULES['period'] + i * 2.4
            pos = point(active) if active else {'x': x + 22*math.sin(t), 'y': y + 13*math.sin(2*t)}
            yield 'wild-' + str(i), pos

    def attack(self, gid, player, packet, now):
        i, move = packet.get('index'), packet.get('move')
        if (type(i) is not int or not 0 <= i < len(self.spawns)
                or move not in ('slap', 'slipper') or not player.state or (player.fighter and getattr(player.fighter,"mode",None) != "roam")):
            return
        ranged = move == 'slipper'
        if now < player.field_ready.get(move, 0):
            return
        target = dict(self.targets(now)).get('wild-' + str(i))
        if not target:
            return
        skill = KITS[player.skin][move]
        if distance(target, player.state) > max(72, skill['range']) + 12:
            return
        player.field_ready[move] = now + RULES['shot' if ranged else 'swipe'] - 45
        return self.hit(gid, player, i, now, target, move, skill['power'] + (10 if ranged else 0))

    def hit(self, gid, player, i, now, target, move, power):
        active = self.hits.get(i)
        health = active['hp'] if active else RULES['species'][self.spawns[i][0]]['hp']
        damage = min(health, power)
        hp = health - damage
        members = active['members'] if active else []
        self.hits[i] = {**target, 'hp': hp, 'since': active['since'] if active else now,
                        'until': now + RULES['reset' if hp else 'respawn'],
                        'members': (members if gid in members else [*members, gid])[-30:]}
        self.sequence += 1
        return {**self.snapshot(now), 'index': i, 'attacker': gid, 'skin': player.skin,
                'move': move, 'damage': damage, 'origin': point(player.state)}
