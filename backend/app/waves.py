"""Room geometry and encounters, in shared world units."""
import math
import time
from dataclasses import dataclass

from .boss import Boss
from .field import COMMONS
from .kits import distance

FINAL_WAVE = 15
ROSTERS = {
    'underground': (0, ('Iron Jailer', 'Gravecaller', 'The Hollow Wyrm')),
    'volcano': (3, ('Cinderheart', 'Ashen Minotaur', 'Sunfire Phoenix')),
    'ice': (6, ('Frostfang', 'Glacier Sentinel', 'Queen of Winter')),
    'umtc-campus': (0, ('Bell Keeper', 'Dean of Shadows', 'Midnight Drake')),
    'market': (3, ('Forge Golem', 'Brass Baron', 'Gilded Phoenix')),
}
# left, top, right, bottom of the main walking surface
FLOORS = {'market': (71, 174, 750, 404), 'garden': (20, 55, 780, 475),
          'umtc-campus': tuple(COMMONS['floor'])}
DEFAULT_FLOOR = (30, 202, 770, 432)


def guardian(room, rank, x, y):
    first, names = ROSTERS[room]
    boss = Boss(x=x, y=y)
    boss.rank = rank
    boss.art = first + rank
    boss.name = names[rank]
    boss.hp = boss.max_power = (950, 1400, 1950)[rank]
    boss.blast_radius += 10 * rank
    boss.bounds = FLOORS.get(room, DEFAULT_FLOOR)
    if room == 'umtc-campus':
        boss.world_size = (COMMONS['width'], COMMONS['height'])
    return boss


@dataclass
class Monster:
    x: float
    y: float
    kind: int
    hp: int
    maximum: int
    power: int
    ready: float
    warning: float = 0
    stun: float = 0

    def wire(self, key, now):
        return dict(id=key, kind=self.kind, x=round(self.x, 1), y=round(self.y, 1),
                    hp=self.hp, maxHp=self.maximum, damage=self.power,
                    warning=self.warning > 0, stunned=self.stun > now)

    def advance(self, living, dt, now):
        if self.stun > now:
            self.warning = 0
            return
        pos = vars(self)
        target = min(living, key=lambda gid: distance(pos, living[gid].state))
        state = living[target].state
        gap = distance(pos, state)
        if self.warning:
            if now >= self.warning:
                self.warning = 0
                self.ready = now + 1.8
                if gap <= 35:
                    return target
        elif gap > 23:
            step = min(gap - 23, dt * (31, 40, 49)[self.kind]) / gap
            self.x += (state['x'] - self.x) * step
            self.y += (state['y'] - self.y) * step
        elif now >= self.ready:
            self.warning = now + .64


def spawn_pack(room, wave, origin):
    left, top, right, bottom = FLOORS.get(room, DEFAULT_FLOOR)
    x = max(left + 100, min(right - 100, origin['x']))
    y = max(top + 72, min(bottom - 72, origin['y']))
    now = time.monotonic()
    pack = {}
    for i in range(wave + 1):
        angle = math.tau * i / (wave + 1) + wave * .8
        kind = i % min(3, 1 + wave // 3)
        hp = (12, 21, 34)[kind] + wave
        power = (3, 6, 10)[kind] + wave // 4
        pack[f'mob-{wave}-{i}'] = Monster(
            x + 100 * math.cos(angle), y + 72 * math.sin(angle),
            kind, hp, hp, power, now + .8 + .1 * i)
    boss = guardian(room, wave // 5 - 1, x, y - 62) if wave % 5 == 0 else None
    return pack, boss
