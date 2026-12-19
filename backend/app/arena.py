"""Server-owned, opt-in cartoon PvP for the basketball court.
Movement coordinates are the existing multiplayer positions; damage, cooldowns,
status effects and knockout rewards are calculated here, not by the browser.
"""
import math
import time
from dataclasses import dataclass, field
from .boss import BOSS_ID, Boss

ARENA_ROOM = "umtc-court"
RESPAWN_SECONDS = 3.0
MAX_HP = 100
# cooldown seconds, range, damage
MOVES = {
    "slap": (0.75, 54, 18),
    "slipper": (2.5, 140, 14),
    "meme": (5.0, 91, 8),
    "block": (3.0, 0, 0),
    "dodge": (2.5, 0, 0),
}
SPAWNS = ((178, 345), (400, 360), (638, 345), (205, 235), (600, 342))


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
    raid_hit_until: float = 0.0


def new_fighter(mode: str = "pvp") -> Fighter:
    return Fighter(mode=mode, shield_until=time.monotonic() + 1.5)


def _remaining(deadline: float, now: float) -> int:
    return max(0, round((deadline - now) * 1000))


def fighter_wire(f: Fighter, now: float) -> dict:
    return {
        "hp": f.hp,
        "mode": f.mode,
        "wins": f.wins,
        "losses": f.losses,
        "blockMs": _remaining(f.block_until, now),
        "dodgeMs": _remaining(f.dodge_until, now),
        "stunMs": _remaining(f.stun_until, now),
        "downMs": _remaining(f.down_until, now),
        "shieldMs": _remaining(f.shield_until, now),
        "cooldowns": {key: _remaining(f.cooldowns.get(key, 0), now) for key in MOVES},
    }


def in_court(state: dict | None) -> bool:
    return bool(state and 32 <= state["x"] <= 768 and 217 <= state["y"] <= 433)


class Arena:
    def __init__(self):
        self.revision = 0
        self.boss: Boss | None = None

    def changed(self):
        self.revision += 1

    def sync_boss(self, players: dict):
        active = any(p.fighter is not None and p.fighter.mode == "raid" for p in players.values())
        if active and self.boss is None:
            self.boss = Boss()
            self.changed()
        elif not active and self.boss is not None:
            self.boss = None
            self.changed()

    def snapshot(self, players: dict) -> dict:
        self.sync_boss(players)
        now = time.monotonic()
        return {
            "revision": self.revision,
            "boss": self.boss.wire(now) if self.boss else None,
            "fighters": {gid: fighter_wire(p.fighter, now) for gid, p in players.items() if p.fighter is not None},
        }

    def act(self, players: dict, gid: str, move) -> dict | None:
        player = players.get(gid)
        if not isinstance(move, str) or move not in MOVES or player is None or not in_court(player.state):
            return None
        f = player.fighter
        now = time.monotonic()
        if f is None or (f.mode == "raid" and self.boss is not None and self.boss.stage == "cleared") or f.hp <= 0 or f.stun_until > now or f.cooldowns.get(move, 0) > now:
            return None
        cooldown, reach, damage = MOVES[move]
        f.cooldowns[move] = now + cooldown
        px, py = player.state["x"], player.state["y"]
        origin = {"x": px, "y": py}
        event = {
            "attacker": gid, "target": None, "move": move, "damage": 0,
            "origin": origin, "destination": origin, "outcome": "miss", "ko": False,
        }
        if move == "block":
            f.block_until = now + 1.15
            event["outcome"] = "guard"
        elif move == "dodge":
            f.dodge_until = now + 0.48
            event["outcome"] = "dash"
        else:
            # Attacking ends the spawn shield. Pick the nearest eligible fighter.
            f.shield_until = 0
            if f.mode == "raid":
                boss = self.boss
                if boss and boss.hp > 0 and math.hypot(boss.x-px, boss.y-py) <= reach + 26:
                    event["target"] = BOSS_ID
                    event["destination"] = {"x": boss.x, "y": boss.y}
                    # Recovery is the attack window; boosted counter damage.
                    dealt = min(boss.hp, damage + (6 if boss.stage == "recover" else 0))
                    boss.hp -= dealt
                    event["damage"] = dealt
                    event["outcome"] = "hit"
                    if boss.hp == 0:
                        boss.defeat()
                        event["ko"] = True
                else:
                    direction = player.state["dir"]
                    length = math.hypot(direction["x"], direction["y"]) or 1
                    event["destination"] = {"x": px + direction["x"]/length*min(reach,100),
                                            "y": py + direction["y"]/length*min(reach,100)}
                self.changed()
                event["id"] = self.revision
                return event
            candidates = []
            for other_id, other in players.items():
                target = other.fighter
                if other_id == gid or target is None or target.mode != "pvp" or target.hp <= 0 or not in_court(other.state):
                    continue
                gap = math.hypot(other.state["x"] - px, other.state["y"] - py)
                if gap <= reach:
                    candidates.append((gap, other_id, other))
            if candidates:
                _, target_id, other = min(candidates, key=lambda item: (item[0], item[1]))
                target = other.fighter
                event["target"] = target_id
                event["destination"] = {"x": other.state["x"], "y": other.state["y"]}
                if target.shield_until > now:
                    event["outcome"] = "shield"
                elif target.dodge_until > now:
                    event["outcome"] = "dodged"
                else:
                    blocked = target.block_until > now
                    dealt = max(1, round(damage * 0.35)) if blocked else damage
                    dealt = min(target.hp, dealt)
                    target.hp -= dealt
                    event["damage"] = dealt
                    event["outcome"] = "blocked" if blocked else "hit"
                    if move == "meme" and not blocked:
                        target.stun_until = now + 0.95
                    if target.hp <= 0:
                        target.down_until = now + RESPAWN_SECONDS
                        target.stun_until = target.block_until = target.dodge_until = 0
                        target.losses += 1
                        f.wins += 1
                        event["ko"] = True
            else:
                direction = player.state["dir"]
                length = math.hypot(direction["x"], direction["y"]) or 1
                event["destination"] = {
                    "x": px + direction["x"] / length * min(reach, 100),
                    "y": py + direction["y"] / length * min(reach, 100),
                }
        self.changed()
        event["id"] = self.revision
        return event

    def tick_boss(self, players: dict) -> list[dict]:
        self.sync_boss(players)
        boss = self.boss
        if boss is None or boss.stage == "cleared":
            return []
        now = time.monotonic()
        events = []
        def event(gid, destination, move, damage=0, outcome="miss", ko=False):
            self.changed()
            events.append({"id": self.revision, "attacker": BOSS_ID, "target": gid,
                           "origin": {"x": boss.x, "y": boss.y}, "destination": destination,
                           "move": move, "damage": damage, "outcome": outcome, "ko": ko})
        def hit(gid, player, damage, move):
            f = player.fighter
            if f is None or f.mode != "raid" or f.hp <= 0 or not in_court(player.state):
                return
            # A short grace period prevents several overlapping orbs deleting a cat in one frame.
            if move == "slipper" and f.raid_hit_until > now:
                return
            dest = {"x": player.state["x"], "y": player.state["y"]}
            if f.shield_until > now:
                event(gid, dest, move, outcome="shield")
            elif f.dodge_until > now:
                event(gid, dest, move, outcome="dodged")
            else:
                blocked = f.block_until > now
                damage = min(f.hp, max(1, round(damage*.35)) if blocked else damage)
                f.hp -= damage
                if move == "slipper":
                    f.raid_hit_until = now + .30
                ko = f.hp == 0
                if ko:
                    f.down_until = now + RESPAWN_SECONDS
                    f.stun_until = f.block_until = f.dodge_until = 0
                    f.losses += 1
                event(gid, dest, move, damage, "blocked" if blocked else "hit", ko)
        def cast(attack):
            event(None, {"x": boss.x, "y": boss.y}, "slap" if attack == "sweep" else "meme")
        boss.tick(players, now, hit, cast)
        self.changed()
        return events

    def respawn(self, player, fighter: Fighter) -> dict | None:
        if player.fighter is not fighter or fighter.hp != 0:
            return None
        x, y = SPAWNS[(fighter.losses - 1) % len(SPAWNS)]
        fighter.hp = MAX_HP
        fighter.down_until = fighter.stun_until = fighter.block_until = fighter.dodge_until = 0
        fighter.shield_until = time.monotonic() + 1.8
        fighter.raid_hit_until = 0
        fighter.cooldowns.clear()
        player.state = {"x": x, "y": y, "dir": {"x": 0, "y": 1}}
        self.changed()
        return player.state
