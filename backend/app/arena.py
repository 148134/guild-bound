"""Server-owned, opt-in cartoon PvP for the basketball court.
Movement coordinates are the existing multiplayer positions; damage, cooldowns,
status effects and knockout rewards are calculated here, not by the browser.
"""
import math
import time
from dataclasses import dataclass, field

ARENA_ROOM = "castle-courtyard"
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
SPAWNS = ((178, 345), (400, 360), (638, 345), (205, 218), (600, 342))


@dataclass
class Fighter:
    hp: int = MAX_HP
    wins: int = 0
    losses: int = 0
    cooldowns: dict[str, float] = field(default_factory=dict)
    block_until: float = 0.0
    dodge_until: float = 0.0
    stun_until: float = 0.0
    down_until: float = 0.0
    shield_until: float = 0.0


def new_fighter() -> Fighter:
    return Fighter(shield_until=time.monotonic() + 1.5)


def _remaining(deadline: float, now: float) -> int:
    return max(0, round((deadline - now) * 1000))


def fighter_wire(f: Fighter, now: float) -> dict:
    return {
        "hp": f.hp,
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
    return bool(state and 40 <= state["x"] <= 760 and 171 <= state["y"] <= 428)


class Arena:
    def __init__(self):
        self.revision = 0

    def changed(self):
        self.revision += 1

    def snapshot(self, players: dict) -> dict:
        now = time.monotonic()
        return {
            "revision": self.revision,
            "fighters": {gid: fighter_wire(p.fighter, now) for gid, p in players.items() if p.fighter is not None},
        }

    def act(self, players: dict, gid: str, move) -> dict | None:
        player = players.get(gid)
        if not isinstance(move, str) or move not in MOVES or player is None or not in_court(player.state):
            return None
        f = player.fighter
        now = time.monotonic()
        if f is None or f.hp <= 0 or f.stun_until > now or f.cooldowns.get(move, 0) > now:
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
            candidates = []
            for other_id, other in players.items():
                target = other.fighter
                if other_id == gid or target is None or target.hp <= 0 or not in_court(other.state):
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

    def respawn(self, player, fighter: Fighter) -> dict | None:
        if player.fighter is not fighter or fighter.hp != 0:
            return None
        x, y = SPAWNS[(fighter.losses - 1) % len(SPAWNS)]
        fighter.hp = MAX_HP
        fighter.down_until = fighter.stun_until = fighter.block_until = fighter.dodge_until = 0
        fighter.shield_until = time.monotonic() + 1.8
        fighter.cooldowns.clear()
        player.state = {"x": x, "y": y, "dir": {"x": 0, "y": 1}}
        self.changed()
        return player.state
