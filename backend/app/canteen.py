"""Canteen raid. The cat telegraphs a fixed landing point before leaping."""
import math
from dataclasses import dataclass
from .boss import Boss

CANTEEN_ROOM = "umtc-canteen"
MIMING_ID = "miming-hitler"
CANTEEN_SPAWNS = ((360, 290), (590, 355), (275, 374), (450, 232))
# Solid rectangles from the Canteen in rooms.ts, plus Ate Mimi below.
SOLIDS = ((0,139,303,84), (0,203,123,178), (266,135,62,38), (326,135,78,48),
          (507,135,95,38), (618,141,30,56), (635,168,94,61), (730,192,70,92))


def walkable(x, y):
    if not (32 <= x <= 768 and 179 <= y <= 433) or math.hypot(x-215, y-266) < 30:
        return False
    for left, top, w, h in SOLIDS:
        if math.hypot(max(left-x, 0, x-left-w), max(top-y, 0, y-top-h)) < 14:
            return False
    return True


def push_away(origin, state, amount):
    dx, dy = state["x"]-origin["x"], state["y"]-origin["y"]
    if not dx and not dy:
        dx = 1
    length = math.hypot(dx, dy)
    x, y = state["x"], state["y"]
    for _ in range(amount):
        nx, ny = x+dx/length, y+dy/length
        if not walkable(nx, ny):
            break
        x, y = nx, ny
    return {"x": x, "y": y}


@dataclass
class Miming(Boss):
    boss_id = MIMING_ID
    max_power = 950
    hp: int = max_power
    x: float = 508
    y: float = 320
    blast_radius: int = 116
    landing: tuple[float, float] | None = None
    launch: tuple[float, float] | None = None
    leap: float = 0
    pounce_radius: int = 65

    def approach(self, dx, dy, gap, dt):
        if gap <= 53:
            return
        step = min(gap-53, dt*(62 if self.phase == 1 else 86))
        nx, ny = self.x + dx/gap*step, self.y + dy/gap*step
        if walkable(nx, self.y):
            self.x = nx
        if walkable(self.x, ny):
            self.y = ny

    def wind_up(self, target, now):
        super().wind_up(target, now)
        self.landing = self.launch = None
        self.leap = 0
        if self.attack == "sweep":
            self.attack = "pounce"
            self.launch = self.x, self.y
            self.landing = target["x"], target["y"]
            self.pounce_radius = 65 if self.phase == 1 else 78
            self.deadline = now + (1.35 if self.phase == 1 else 1.1)

    def tick(self, players, now, on_hit, on_cast):
        if self.stage == "warning" and self.attack == "pounce" and self.landing and self.launch:
            self.leap = min(1, max(0, 1 - (self.deadline-now)/.5))
            self.x = self.launch[0] + (self.landing[0]-self.launch[0])*self.leap
            self.y = self.launch[1] + (self.landing[1]-self.launch[1])*self.leap
        super().tick(players, now, on_hit, on_cast)

    def wire(self, now):
        state = super().wire(now)
        if self.stage == "warning" and self.attack == "pounce" and self.landing:
            x, y = self.landing
            state.update(landing={"x":x, "y":y}, jump=self.leap, radius=self.pounce_radius)
        return state
