"""Server-owned opt-in raids and Campus Court PvP.
Movement coordinates are the existing multiplayer positions; damage, cooldowns,
status effects and knockout rewards are calculated here, not by the browser.
"""
import math
import time
from dataclasses import dataclass, field
from .boss import Boss
from . import canteen
from .kits import KITS, aim, distance, in_blast, point, push_away

ARENA_ROOM = "umtc-court"
RESPAWN_SECONDS = 3.0
DASH_RECHARGE_SECONDS = 0.5
DASH_DISTANCE = 84
MAX_HP = 100
MOVES = ("slap", "slipper", "meme", "block", "dodge", "ultimate")
SPAWNS = ((178, 345), (400, 360), (638, 345), (205, 235), (600, 342))
# Left, right and bottom edges of the court bleachers and pillars in rooms.ts.
COURT_SOLIDS = ((68, 342, 204), (453, 735, 204), (0, 27, 207), (775, 800, 207))


@dataclass
class Fighter:
    mode: str = "pvp"
    hp: int = MAX_HP
    wins: int = 0
    losses: int = 0
    cooldowns: dict[str, float] = field(default_factory=dict)
    block_until: float = 0.0
    dodge_until: float = 0.0
    stun_until: float = 0.0
    down_until: float = 0.0
    shield_until: float = 0.0
    skin: int = 0
    dash_spent: bool = False
    cast: dict | None = None
    ward_until: float = 0.0
    raid_hit_until: float = 0.0
    raid_result: str | None = None

    @property
    def in_raid(self):
        return self.mode == "raid" and self.raid_result is None


def new_fighter(mode: str = "pvp", skin: int = 0) -> Fighter:
    return Fighter(mode=mode, skin=skin, shield_until=time.monotonic() + 1.5)


def _remaining(deadline: float, now: float) -> int:
    return max(0, round((deadline - now) * 1000))


def fighter_wire(f: Fighter, now: float) -> dict:
    return {
        "hp": f.hp,
        "skin": f.skin,
        "dashes": 0 if f.cooldowns.get("dodge", 0) > now else 1 if f.dash_spent else 2,
        "cast": {"origin": f.cast["origin"], "destination": f.cast["destination"],
                 "remainingMs": _remaining(f.cast["deadline"], now)} if f.cast else None,
        "mode": f.mode,
        "raidResult": f.raid_result,
        "wins": f.wins,
        "losses": f.losses,
        "blockMs": _remaining(f.block_until, now),
        "dodgeMs": _remaining(f.dodge_until, now),
        "stunMs": _remaining(f.stun_until, now),
        "downMs": _remaining(f.down_until, now),
        "shieldMs": _remaining(max(f.shield_until, f.ward_until), now),
        "cooldowns": {key: _remaining(f.cooldowns.get(key, 0), now) for key in MOVES},
    }


def in_court(state: dict | None) -> bool:
    return bool(state and 32 <= state["x"] <= 768 and 217 <= state["y"] <= 433)


def court_walkable(x, y):
    if not (32 <= x <= 768 and 217 <= y <= 433) or math.hypot(x-690, y-240) < 30:
        return False
    return all(math.hypot(max(left-x, 0, x-right), y-bottom) >= 14
               for left, right, bottom in COURT_SOLIDS)


class Arena:
    def __init__(self, room_id=ARENA_ROOM):
        self.room_id = room_id
        self.food_fight = room_id == canteen.CANTEEN_ROOM
        self.boss_type = canteen.Miming if self.food_fight else Boss
        self.boss_id = self.boss_type.boss_id
        self.revision = 0
        self.boss: Boss | None = None
        self.raid_entries: set[str] = set()

    def in_bounds(self, state):
        if self.food_fight:
            return bool(state and canteen.walkable(state["x"], state["y"]))
        return in_court(state)

    def changed(self):
        self.revision += 1

    def sync_boss(self, players: dict):
        raiders = [p.fighter for p in players.values() if p.fighter and p.fighter.in_raid]
        won = self.boss is not None and self.boss.stage == "cleared"
        if not won and any(f.hp > 0 for f in raiders):
            if self.boss is None:
                self.boss = self.boss_type()
                self.changed()
            return

        # Keep the result for each viewer until they leave or explicitly play again.
        # Nobody on the previous results screen belongs to the next encounter.
        if raiders or self.raid_entries:
            for f in raiders:
                f.raid_result = "won" if won else "lost"
                f.cast = None
            self.raid_entries.clear()
            self.changed()
        if self.boss and not (won and any(p.fighter and p.fighter.raid_result == "won" for p in players.values())):
            self.boss = None
            self.changed()

    def join_raid(self, players, player, skin):
        self.sync_boss(players)
        if (player.raid_key in self.raid_entries or not self.in_bounds(player.state)
                or (player.fighter and not player.fighter.raid_result)):
            return False
        if self.boss and self.boss.stage == "cleared":
            self.boss = None
        self.raid_entries.add(player.raid_key)
        player.fighter = new_fighter("raid", skin)
        self.sync_boss(players)
        self.changed()
        return True

    def snapshot(self, players: dict) -> dict:
        self.sync_boss(players)
        now = time.monotonic()
        return {
            "revision": self.revision, "kits": True,
            "raidLocked": [gid for gid, p in players.items()
                           if getattr(p, "raid_key", None) in self.raid_entries],
            "boss": self.boss.wire(now) if self.boss else None,
            "fighters": {gid: fighter_wire(p.fighter, now) for gid, p in players.items() if p.fighter is not None},
        }

    def effect(self, gid, move, origin, destination, outcome="miss", target=None, **extra):
        self.changed()
        return {"id": self.revision, "attacker": gid, "move": move, "target": target,
                "origin": origin, "destination": destination, "outcome": outcome,
                "damage": 0, "ko": False, **extra}

    def enemies(self, players, gid):
        f = players[gid].fighter
        if f.mode == "raid":
            if self.boss and self.boss.hp:
                yield self.boss_id, {"x": self.boss.x, "y": self.boss.y}
            return
        for key, other in players.items():
            target = other.fighter
            if key != gid and target and target.mode == "pvp" and target.hp and self.in_bounds(other.state):
                yield key, point(other.state)

    def allies(self, players, gid, radius):
        player = players[gid]
        for key, other in players.items():
            if key == gid or (player.fighter.mode == "raid" and other.fighter
                              and other.fighter.in_raid and other.fighter.hp
                              and self.in_bounds(other.state) and distance(player.state, other.state) <= radius):
                yield key

    def mend(self, players, gid, target, move, skill, now):
        f = players[target].fighter
        heal = min(MAX_HP - f.hp, skill.get("heal", 0))
        f.hp += heal
        f.ward_until = max(f.ward_until, now + skill.get("shield", 0))
        return self.effect(gid, move, point(players[gid].state), point(players[target].state),
                           "heal", target, heal=heal, skin=players[gid].fighter.skin)

    def strike(self, players, gid, target, move, skill, origin, dest, now):
        attacker = players[gid].fighter if gid != self.boss_id else None
        e = self.effect(gid, move, origin, dest, "hit", target, skin=attacker.skin if attacker else None)
        damage = skill["power"]
        if target == self.boss_id:
            bonus = 6 if self.boss.stage in ("recover", "exhausted") else 0
            e["damage"] = min(self.boss.hp, damage + bonus)
            self.boss.hp -= e["damage"]
            if self.boss.hp == 0:
                self.boss.defeat()
                e["ko"] = True
                for p in players.values():
                    if p.fighter and p.fighter.in_raid:
                        p.fighter.cast = None
            return e
        player = players[target]
        f = player.fighter
        if max(f.shield_until, f.ward_until) > now:
            e["outcome"] = "shield"
            return e
        if f.dodge_until > now:
            e["outcome"] = "dodged"
            return e
        blocked = f.block_until > now
        if blocked:
            damage = max(1, round(damage * (.18 if KITS[f.skin]["role"] == "Tank" else .35)))
            e["outcome"] = "blocked"
        e["damage"] = min(f.hp, damage)
        f.hp -= e["damage"]
        if not f.hp:
            f.down_until = now + RESPAWN_SECONDS if f.mode == "pvp" else 0
            f.stun_until = f.block_until = f.dodge_until = 0
            f.cast = None
            f.losses += 1
            if attacker:
                attacker.wins += 1
            e["ko"] = True
        elif move == "blast":
            push = canteen.push_away if self.food_fight else push_away
            e["push"] = push(origin, player.state, 18 if blocked else 78)
            player.state = {**player.state, **e["push"]}
            f.cast = None
            f.stun_until = now + .26
        elif not blocked and skill.get("stun"):
            f.stun_until = max(f.stun_until, now + skill["stun"])
            f.cast = None
            e["stun"] = True
        return e

    def blink(self, state, direction):
        """Sweep from the server position, never trusting a client landing point."""
        dx, dy = direction["x"], direction["y"]
        length = math.hypot(dx, dy)
        if not length:
            dx, dy, length = 0, 1, 1
        dx, dy = dx / length, dy / length
        landing = point(state)
        walkable = canteen.walkable if self.food_fight else court_walkable
        for step in range(1, DASH_DISTANCE + 1):
            x, y = state["x"] + step * dx, state["y"] + step * dy
            if not walkable(x, y):
                break
            landing = {"x": x, "y": y}
        state.update(landing, dir={"x": dx, "y": dy})
        return landing

    def act(self, players: dict, gid: str, move, direction=None) -> dict | None:
        player = players.get(gid)
        if not isinstance(move, str) or move not in MOVES or player is None or not self.in_bounds(player.state):
            return None
        f = player.fighter
        now = time.monotonic()
        if (not f or not f.hp or f.raid_result or f.stun_until > now or f.cooldowns.get(move, 0) > now
                or (f.cast and move != "dodge")
                or (f.mode == "raid" and (not self.boss or self.boss.stage == "cleared"))):
            return None
        origin = point(player.state)
        kit = KITS[f.skin]
        if move == "block":
            f.cooldowns[move] = now + 3
            f.block_until = now + (1.55 if kit["role"] == "Tank" else 1.15)
            return self.effect(gid, move, origin, origin, "guard")
        if move == "dodge":
            # Refresh the burst so fast double taps can't bank immunity across recharges.
            f.cast = None
            f.dodge_until = now + .38
            if f.dash_spent:
                f.cooldowns[move] = now + DASH_RECHARGE_SECONDS
            f.dash_spent = not f.dash_spent
            dest = self.blink(player.state, direction or player.state["dir"])
            return self.effect(gid, move, origin, dest, "dash", skin=f.skin, dir=player.state["dir"])

        skill = kit[move]
        f.cooldowns[move] = now + skill["cd"]
        if not skill["power"]:
            target = min(self.allies(players, gid, skill["range"]),
                         key=lambda key: (players[key].fighter.hp, key != gid, key))
            return self.mend(players, gid, target, move, skill, now)
        f.shield_until = 0
        candidates = [(distance(origin, pos), key, pos) for key, pos in self.enemies(players, gid)
                      if distance(origin, pos) <= skill["range"] + (26 if key == self.boss_id else 0)]
        _, target, pos = min(candidates, default=(0, None, None))
        dest = aim(player.state, pos, skill)
        if move == "ultimate":
            f.cast = {"origin": origin, "destination": dest, "deadline": now + skill["wind"]}
            f.dodge_until = f.block_until = 0
            return self.effect(gid, move, origin, dest, "charge", skin=f.skin)
        if target:
            return self.strike(players, gid, target, move, skill, origin, dest, now)
        return self.effect(gid, move, origin, dest, skin=f.skin)

    def tick_casts(self, players):
        now = time.monotonic()
        events = []
        for gid, p in players.items():
            f = p.fighter
            if not f or not f.cast or now < f.cast["deadline"]:
                continue
            cast, f.cast = f.cast, None
            skill = KITS[f.skin]["ultimate"]
            events.append(self.effect(gid, "ultimate", cast["origin"], cast["destination"],
                                      "release", skin=f.skin))
            if skill.get("heal") or skill.get("shield"):
                for key in self.allies(players, gid, skill["radius"]):
                    events.append(self.mend(players, gid, key, "ultimate", skill, now))
            for key, dest in self.enemies(players, gid):
                if in_blast(cast, skill, dest, 18 if key == self.boss_id else 0):
                    events.append(self.strike(players, gid, key, "ultimate", skill, cast["origin"], dest, now))
        return events

    def tick_boss(self, players: dict) -> list[dict]:
        self.sync_boss(players)
        boss = self.boss
        if boss is None or boss.stage == "cleared":
            return []
        now = time.monotonic()
        events = []

        def hit(gid, player, damage, move):
            f = player.fighter
            if not self.in_bounds(player.state) or (move == "slipper" and f.raid_hit_until > now):
                return
            e = self.strike(players, self.boss_id, gid, move, {"power": damage},
                            {"x": boss.x, "y": boss.y}, point(player.state), now)
            if move == "slipper" and e["damage"]:
                f.raid_hit_until = now + .30
            events.append(e)

        def cast(attack):
            pos = {"x": boss.x, "y": boss.y}
            move = {"pounce": "slap", "sweep": "slap", "orbs": "meme", "blast": "blast"}[attack]
            events.append(self.effect(self.boss_id, move, pos, pos, radius=boss.blast_radius))

        boss.tick(players, now, hit, cast)
        self.sync_boss(players)
        self.changed()
        return events

    def respawn(self, player, fighter: Fighter) -> dict | None:
        if player.fighter is not fighter or fighter.mode != "pvp" or fighter.hp != 0:
            return None
        x, y = SPAWNS[(fighter.losses - 1) % len(SPAWNS)]
        fighter.hp = MAX_HP
        fighter.down_until = fighter.stun_until = fighter.block_until = fighter.dodge_until = 0
        fighter.shield_until = time.monotonic() + 1.8
        fighter.raid_hit_until = 0
        fighter.dash_spent = False
        fighter.ward_until = 0
        # A KO must not refresh an ultimate.
        fighter.cooldowns = {k: v for k, v in fighter.cooldowns.items() if k == "ultimate"}
        player.state = {"x": x, "y": y, "dir": {"x": 0, "y": 1}}
        self.changed()
        return player.state
