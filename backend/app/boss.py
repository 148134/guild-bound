"""Opt-in co-op Pop Quiz challenge. Server simulates all hazards."""
import math
import time
from dataclasses import dataclass, field

BOSS_ID = "prof-el-jay"
MAX_POWER = 800
# The fight is cartoon energy and quiz orbs, not physical injuries.
@dataclass
class Orb:
    x: float
    y: float
    vx: float
    vy: float
    id: int
    expires: float

@dataclass
class Boss:
    boss_id = BOSS_ID
    max_power = MAX_POWER
    pounce_radius = 0
    blast_radius: int = 128
    x: float = 530
    facing: int = -1
    y: float = 310
    hp: int = MAX_POWER
    stage: str = "idle"
    deadline: float = field(default_factory=lambda: time.monotonic() + 1.8)
    attack: str = "sweep"
    turn: int = 0
    orbs: list[Orb] = field(default_factory=list)
    next_orb: int = 0
    last_tick: float = field(default_factory=time.monotonic)

    @property
    def phase(self):
        return 2 if self.hp <= self.max_power / 2 else 1

    def wire(self, now):
        return {
            "x": self.x, "y": self.y, "facing": self.facing, "hp": self.hp, "maxHp": self.max_power, "id": self.boss_id,
            "phase": self.phase, "stage": self.stage, "attack": self.attack,
            "warningMs": max(0, round((self.deadline-now)*1000)),
            "radius": self.blast_radius if self.stage == "exhausted" else 88 if self.phase == 1 else 108,
            "orbs": [{"id": o.id, "x": o.x, "y": o.y} for o in self.orbs],
        }

    def defeat(self):
        self.hp = 0
        self.stage = "cleared"
        self.orbs.clear()

    def approach(self, dx, dy, gap, dt):
        if gap > 55:
            step = min(gap-55, dt*(46 if self.phase == 1 else 68))
            self.x = max(85, min(715, self.x + dx/gap*step))
            self.y = max(246, min(405, self.y + dy/gap*step))

    def wind_up(self, target, now):
        self.attack = "sweep" if self.turn % 2 == 0 else "orbs"
        self.stage = "warning"
        self.deadline = now + (1.05 if self.phase == 1 else .78)

    def tick(self, players, now, on_hit, on_cast):
        dt = min(.18, max(0, now-self.last_tick))
        self.last_tick = now
        if self.stage == "cleared":
            return
        alive = [(gid, p) for gid,p in players.items() if p.fighter is not None
                 and p.fighter.mode == "raid" and p.fighter.hp > 0 and p.state is not None]
        if self.stage == "idle" and alive:
            _, target = min(alive, key=lambda t: math.hypot(t[1].state["x"]-self.x, t[1].state["y"]-self.y))
            dx, dy = target.state["x"]-self.x, target.state["y"]-self.y
            gap = math.hypot(dx,dy)
            if abs(dx) > 3:
                self.facing = 1 if dx > 0 else -1
            self.approach(dx, dy, gap, dt)
            if now >= self.deadline:
                self.wind_up(target.state, now)
        elif self.stage == "warning" and now >= self.deadline:
            self.stage = "recover"
            self.turn += 1
            self.deadline = now + (1.7 if self.phase == 1 else 1.22)
            on_cast(self.attack)
            if self.attack in ("sweep", "pounce"):
                radius = self.pounce_radius if self.attack == "pounce" else (88 if self.phase == 1 else 108)
                for gid,p in alive:
                    if math.hypot(p.state["x"]-self.x,p.state["y"]-self.y) <= radius:
                        on_hit(gid,p,24 if self.phase == 1 else 29,"slap")
            else:
                count = 12 if self.phase == 1 else 18
                speed = 130 if self.phase == 1 else 178
                for i in range(count):
                    angle = i*math.tau/count + self.turn*.19
                    cx,cy = math.cos(angle),math.sin(angle)
                    self.next_orb += 1
                    self.orbs.append(Orb(self.x+cx*34,self.y+cy*34,cx*speed,cy*speed,
                                         self.next_orb,now+3.2))
        elif self.stage == "recover" and now >= self.deadline:
            if self.turn % 2 == 0:
                self.stage = "exhausted"
                self.orbs.clear()
                self.deadline = now + 3.0
            else:
                self.stage = "idle"
                self.deadline = now + (.65 if self.phase == 1 else .38)
        elif self.stage == "exhausted" and now >= self.deadline:
            on_cast("blast")
            for gid, p in alive:
                if math.hypot(p.state["x"]-self.x, p.state["y"]-self.y) <= self.blast_radius:
                    on_hit(gid, p, 32 if self.phase == 1 else 38, "blast")
            self.stage = "idle"
            self.deadline = now + 1.5
        remaining = []
        for orb in self.orbs:
            orb.x += orb.vx*dt
            orb.y += orb.vy*dt
            if orb.expires <= now or not (20 <= orb.x <= 780 and 205 <= orb.y <= 446):
                continue
            hit = next(((gid,p) for gid,p in alive if p.fighter.hp > 0 and
                        math.hypot(p.state["x"]-orb.x,p.state["y"]-orb.y) <= 21), None)
            if hit:
                on_hit(*hit, 12 if self.phase == 1 else 16, "slipper")
            else:
                remaining.append(orb)
        self.orbs = remaining
