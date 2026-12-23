"""Server-owned opt-in raids and paired duels.
Movement coordinates are the existing multiplayer positions; damage, cooldowns,
status effects and knockout rewards are calculated here, not by the browser.
"""
import math
import time
from dataclasses import dataclass, field
from .boss import Boss, BOSS_ID
from .field import COMMONS, clock
from .waves import FLOORS, DEFAULT_FLOOR, FINAL_WAVE, spawn_pack
from .kits import KITS, aim, distance, in_blast, point, push_away

ARENA_ROOM = "underground"
RESPAWN_SECONDS = 3.0
DASH_RECHARGE_SECONDS = 0.5
DASH_DISTANCE = 84
MAX_HP = 100
CLASH_WINDOW = .22
CLASH_SECONDS = 2.6
CLASH_BREAK_DAMAGE = 30
CLASH_PRESSURE = 6
EXECUTE_WINDOW = 15.0
FINISH_SECONDS = 2.8
# Duels: tougher cats, blade reach, sustain on hit and a slashing dash.
PVP_HP_SCALE = 3
PVP_BLADE_RANGE = 80
PVP_LIFESTEAL = 8
DASH_SLASH_DAMAGE = 8
DASH_SLASH_REACH = 34
CLASH_PUSH = 75
# After a clash both cats are faster for a while, and U flies back at the rival.
BOOST_SECONDS = 4.0
RECONNECT_RANGE = 420
RECONNECT_GAP = 40
# A duelist's ultimate pins the rival: no dash, half speed, until just after the hit.
ULT_SLOW_AFTER = .5
MOVES = ("slap", "slipper", "meme", "block", "dodge", "ultimate")
SPAWNS = ((178, 345), (400, 360), (638, 345), (205, 235), (600, 342))


@dataclass
class Fighter:
    mode: str = "pvp"
    rival: str | None = None
    hp: int | None = None
    wins: int = 0
    losses: int = 0
    cooldowns: dict[str, float] = field(default_factory=dict)
    block_until: float = 0.0
    dodge_until: float = 0.0
    stun_until: float = 0.0
    down_until: float = 0.0
    shield_until: float = 0.0
    skin: int = 0
    boost_until: float = 0.0
    slow_until: float = 0.0
    dash_spent: bool = False
    cast: dict | None = None
    pending: dict | None = None
    ward_until: float = 0.0
    raid_hit_until: float = 0.0
    raid_result: str | None = None

    def __post_init__(self):
        if self.hp is None:
            self.hp = self.max_hp

    @property
    def max_hp(self):
        return KITS[self.skin].get("hp", MAX_HP) * (PVP_HP_SCALE if self.mode == "pvp" else 1)

    def equip(self, skin):
        # Roaming wardrobe swaps must not refill health or reset cooldowns.
        old_max = self.max_hp
        self.skin = skin
        if self.hp:
            self.hp = max(1, self.hp * self.max_hp // old_max)

    @property
    def in_raid(self):
        return self.mode == "raid" and self.raid_result is None


def new_fighter(mode: str = "pvp", skin: int = 0) -> Fighter:
    return Fighter(mode=mode, skin=skin, shield_until=time.monotonic() + 1.5)


def _remaining(deadline: float, now: float) -> int:
    return max(0, round((deadline - now) * 1000))


def fighter_wire(f: Fighter, now: float) -> dict:
    return {
        "hp": f.hp, "maxHp": f.max_hp,
        "skin": f.skin, 
        "dashes": 0 if f.cooldowns.get("dodge", 0) > now else 1 if f.dash_spent else 2,
        "cast": {"origin": f.cast["origin"], "destination": f.cast["destination"],
                 "remainingMs": _remaining(f.cast["deadline"], now)} if f.cast else None,
        "mode": f.mode, "rival": f.rival,
        "raidResult": f.raid_result,
        "wins": f.wins,
        "losses": f.losses,
        "blockMs": _remaining(f.block_until, now),
        "dodgeMs": _remaining(f.dodge_until, now),
        "stunMs": _remaining(f.stun_until, now),
        "boostMs": _remaining(f.boost_until, now),
        "slowMs": _remaining(f.slow_until, now),
        "downMs": _remaining(f.down_until, now),
        "shieldMs": _remaining(max(f.shield_until, f.ward_until), now),
        "cooldowns": {key: _remaining(f.cooldowns.get(key, 0), now) for key in MOVES},
    }


class Arena:
    def __init__(self, room_id=ARENA_ROOM, meadow=None):
        self.meadow = meadow
        self.room_id = room_id
        self.boss_id = BOSS_ID
        self.floor = FLOORS.get(room_id, DEFAULT_FLOOR)
        self.wave = 0
        self.pack = {}
        self.next_wave = 0
        self.last_tick = time.monotonic()
        self.revision = 0
        self.boss: Boss | None = None
        self.raid_entries: set[str] = set()
        self.clashes: dict[str, dict] = {}

    def in_bounds(self, state):
        if not state:
            return False
        x, y = state["x"], state["y"]
        left, top, right, bottom = self.floor
        if self.room_id == "market" and abs(x - 400) <= 47:
            bottom = 487
        return left <= x <= right and top <= y <= bottom

    def pair(self, players):
        self.clear_orphaned_clashes(players)
        waiting = None
        for gid, p in players.items():
            f = p.fighter
            if not f or f.mode != "pvp":
                continue
            rival = players.get(f.rival)
            if rival and rival.fighter and rival.fighter.mode == "pvp" and rival.fighter.rival == gid:
                continue
            f.rival = None
            f.pending = None
            if not f.hp:
                continue
            if waiting:
                f.rival = waiting
                players[waiting].fighter.rival = gid
                waiting = None
            else:
                waiting = gid

    def changed(self):
        self.revision += 1

    def sync_boss(self, players: dict):
        raiders = [p for p in players.values() if p.fighter and p.fighter.in_raid]
        alive = [p for p in raiders if p.fighter.hp]
        won = self.wave == FINAL_WAVE and not self.pack and not (self.boss and self.boss.hp)
        if alive and not won:
            now = time.monotonic()
            if self.pack or (self.boss and self.boss.hp):
                return
            if self.wave and not self.next_wave:
                self.next_wave = now + 2.5
                for p in alive:
                    p.fighter.hp = min(p.fighter.max_hp, p.fighter.hp + 20)
            elif now >= self.next_wave:
                self.wave += 1
                self.next_wave = 0
                self.pack, self.boss = spawn_pack(self.room_id, self.wave, alive[0].state)
                self.last_tick = now
                self.changed()
            return
        if self.wave or self.raid_entries:
            for p in raiders:
                p.fighter.raid_result = "won" if won else "lost"
                p.fighter.cast = None
            self.raid_entries.clear()
            self.wave = self.next_wave = 0
            self.boss = None
            self.pack.clear()
            self.changed()

    def join_raid(self, players, player, skin):
        self.sync_boss(players)
        if (player.raid_key in self.raid_entries or not self.in_bounds(player.state)
                or (player.fighter and player.fighter.mode != "roam" and not player.fighter.raid_result)):
            return False
        self.raid_entries.add(player.raid_key)
        player.fighter = new_fighter("raid", skin)
        self.sync_boss(players)
        self.changed()
        return True

    def snapshot(self, players: dict) -> dict:
        self.sync_boss(players)
        self.pair(players)
        now = time.monotonic()
        return {
            "wave": self.wave, "nextMs": _remaining(self.next_wave, now),
            "mobs": [m.wire(key, now) for key, m in self.pack.items()],
            "revision": self.revision, "kits": True,
            "raidLocked": [gid for gid, p in players.items()
                           if getattr(p, "raid_key", None) in self.raid_entries],
            "boss": self.boss.wire(now) if self.boss else None,
            "clashes": [self.clash_wire(c, now) for c in self.clashes.values()],
            "fighters": {gid: fighter_wire(p.fighter, now) for gid, p in players.items() if p.fighter is not None},
        }

    def clash_wire(self, clash, now):
        hits = dict(clash["hits"])
        if clash["b"] == self.boss_id:
            hits[self.boss_id] = min(11, int((now - clash["started"]) / .24))
        return {"id": clash["id"], "a": clash["a"], "b": clash["b"],
                "launched": clash["launched"], "flightMs": round((now - clash["impact"]) * 1000),
                "aHits": hits.get(clash["a"], 0), "bHits": hits.get(clash["b"], 0),
                "remainingMs": _remaining(clash["deadline"], now),
                "infinite": clash["b"] != self.boss_id, "phase": clash.get("phase", "fight"),
                "winner": clash.get("winner"), "loser": clash.get("loser"),
                "round": clash.get("round", 1)}

    def clash_for(self, gid):
        return next((c for c in self.clashes.values() if gid in (c["a"], c["b"])), None)

    def clear_orphaned_clashes(self, players):
        """An opponent can disconnect or change modes between any two inputs."""
        for key, clash in list(self.clashes.items()):
            a, b = clash["a"], clash["b"]
            first = players[a].fighter if a in players else None
            if b == self.boss_id:
                if first and first.in_raid and first.hp and self.boss and self.boss.stage == "clashing":
                    continue
                if self.boss and self.boss.stage == "clashing":
                    self.boss.stage, self.boss.deadline = "idle", time.monotonic() + .65
            else:
                second = players[b].fighter if b in players else None
                if (first and second and first.mode == second.mode == "pvp"
                        and first.rival == b and second.rival == a):
                    continue
                # Before the KO there is no scheduled respawn to release a downed player.
                loser = players.get(clash.get("loser"))
                if loser and loser.fighter and loser.fighter.mode == "pvp":
                    loser.fighter.hp = loser.fighter.max_hp
            del self.clashes[key]
            self.changed()

    def lock_pair(self, players, a, b, now):
        key = ":".join(sorted((a, b)))
        clash = {"id": key, "a": a, "b": b, "started": now,
                 "impact": now, "launched": a if b == self.boss_id else b,
                 "deadline": now + CLASH_SECONDS if b == self.boss_id else 0,
                 "hits": {a: 1, b: 1 if b != self.boss_id else 0},
                 "phase": "fight", "round": 1}
        self.clashes[key] = clash
        for gid in (a, b):
            if gid in players and players[gid].fighter:
                players[gid].fighter.pending = None
                players[gid].fighter.cast = None
                players[gid].fighter.cooldowns.pop("slap", None)
        return clash

    def begin_clash(self, players, a, b, now):
        clash = self.lock_pair(players, a, b, now)
        if b == self.boss_id and self.boss:
            self.boss.stage = "clashing"
            self.boss.deadline = clash["deadline"]
            self.boss.orbs.clear()
        pa = point(players[a].state)
        pb = {"x": self.boss.x, "y": self.boss.y} if b == self.boss_id else point(players[b].state)
        return self.effect(a, "slap", pa, pb, "clash", b, clashId=clash["id"], skin=players[a].fighter.skin)

    def await_execution(self, players, winner, loser, now):
        clash = self.clash_for(winner) or self.lock_pair(players, winner, loser, now)
        clash.update(phase="execute", winner=winner, loser=loser, deadline=now + EXECUTE_WINDOW)
        for gid in (winner, loser):
            f = players[gid].fighter
            f.stun_until = f.block_until = f.dodge_until = 0
            f.cast = f.pending = None

    def duel_clash(self, players, a, b, now):
        """Both swung together: nobody is hurt and both are blasted apart."""
        pa, pb = point(players[a].state), point(players[b].state)
        pushes = {}
        for gid, other in ((a, pb), (b, pa)):
            f, state = players[gid].fighter, players[gid].state
            # Cats standing on the same spot still need opposite directions.
            if distance(state, other) < 1:
                other = {"x": state["x"] + (1 if gid == a else -1), "y": state["y"]}
            pushes[gid] = push_away(other, state, CLASH_PUSH, self.in_bounds)
            f.pending = f.cast = None
            f.stun_until = now + 1.4
            f.cooldowns["slap"] = now + 1.4
            f.boost_until = now + 1.4 + BOOST_SECONDS
        for gid, pos in pushes.items():
            players[gid].state = {**players[gid].state, **pos}
        return self.effect(a, "slap", pa, pb, "clash", b, skin=players[a].fighter.skin,
                           foeSkin=players[b].fighter.skin, pushes=pushes, duel=True)

    def execute_duelist(self, players, clash, gid, now):
        if clash["phase"] != "execute" or clash["winner"] != gid or now >= clash["deadline"]:
            return None
        clash.update(phase="finishing", deadline=now + FINISH_SECONDS)
        loser = clash["loser"]
        return self.effect(gid, "ultimate", point(players[gid].state), point(players[loser].state),
                           "execute", loser, skin=players[gid].fighter.skin, clashId=clash["id"])

    def finish_duel(self, players, clash, now):
        gid = clash["winner"]
        loser = clash["loser"]
        attacker, target = players[gid].fighter, players[loser].fighter
        origin, destination = point(players[gid].state), point(players[loser].state)
        target.down_until = now + RESPAWN_SECONDS
        target.losses += 1
        attacker.wins += 1
        del self.clashes[clash["id"]]
        # The match is over: both leave the duel and walk free.
        for key, f in ((gid, attacker), (loser, target)):
            players[key].fighter = new_fighter("roam", f.skin)
            players[key].fighter.cooldowns = {k: v for k, v in f.cooldowns.items() if k == "ultimate"}
        return self.effect(gid, "ultimate", origin, destination, "hit", loser,
                           skin=attacker.skin, clashId=clash["id"], ko=True, duel=True)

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
            for key, mob in self.pack.items():
                yield key, point(vars(mob))
        elif f.mode == "roam" and self.meadow:
            yield from self.meadow.targets(clock())
        elif f.mode == "pvp":
            self.pair(players)
            rival = players.get(f.rival)
            if rival and rival.fighter.hp and self.in_bounds(rival.state):
                yield f.rival, point(rival.state)

    def allies(self, players, gid, radius):
        player = players[gid]
        for key, other in players.items():
            if key == gid or (player.fighter.mode == "raid" and other.fighter
                              and other.fighter.in_raid and other.fighter.hp
                              and self.in_bounds(other.state) and distance(player.state, other.state) <= radius):
                yield key

    def mend(self, players, gid, target, move, skill, now):
        f = players[target].fighter
        heal = min(f.max_hp - f.hp, skill.get("heal", 0))
        f.hp += heal
        f.ward_until = max(f.ward_until, now + skill.get("shield", 0))
        return self.effect(gid, move, point(players[gid].state), point(players[target].state),
                           "heal", target, heal=heal, skin=players[gid].fighter.skin)

    def strike(self, players, gid, target, move, skill, origin, dest, now):
        attacker = players[gid].fighter if gid in players else None
        e = self.effect(gid, move, origin, dest, "hit", target, skin=attacker.skin if attacker else None)
        if self.clash_for(target):
            e["outcome"] = "shield"
            return e
        damage = skill["power"]
        if self.meadow and target.startswith("wild-"):
            i = int(target[5:])
            hit = self.meadow.hit(gid, players[gid], i, clock(), dest, move, damage)
            e.update(field=hit, damage=hit["damage"], ko=not hit["hits"][i]["hp"])
            return e
        if target in self.pack:
            mob = self.pack[target]
            e["damage"] = min(mob.hp, damage)
            mob.hp -= e["damage"]
            mob.stun = max(mob.stun, now + skill.get("stun", 0))
            if not mob.hp:
                del self.pack[target]
                e["ko"] = True
            return e
        if target == self.boss_id:
            bonus = 6 if self.boss.stage in ("recover", "exhausted") else 0
            e["damage"] = min(self.boss.hp, damage + bonus)
            self.boss.hp -= e["damage"]
            if self.boss.hp == 0:
                self.boss.defeat()
                e["ko"] = True
            elif move == "ultimate" and skill.get("bossStun"):
                self.boss.knock_down(now, skill["bossStun"])
                e["stun"] = True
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
        if attacker and attacker.mode == f.mode == "pvp" and e["damage"] and attacker.hp:
            e["heal"] = min(PVP_LIFESTEAL, attacker.max_hp - attacker.hp)
            attacker.hp += e["heal"]
        if not f.hp:
            if f.mode == "pvp" and attacker and attacker.rival == target:
                self.await_execution(players, gid, target, now)
                return e
            f.down_until = 0
            f.stun_until = f.block_until = f.dodge_until = 0
            f.cast = None
            f.losses += 1
            if attacker:
                attacker.wins += 1
            e["ko"] = True
        elif move == "blast":
            e["push"] = push_away(origin, player.state, 18 if blocked else 78, self.in_bounds)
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
        for step in range(1, DASH_DISTANCE + 1):
            x, y = state["x"] + step * dx, state["y"] + step * dy
            if not self.in_bounds({"x": x, "y": y}):
                break
            landing = {"x": x, "y": y}
        state.update(landing, dir={"x": dx, "y": dy})
        return landing

    def act(self, players: dict, gid: str, move, direction=None, aim_at=None) -> dict | None:
        player = players.get(gid)
        if not isinstance(move, str) or move not in MOVES or player is None or not self.in_bounds(player.state):
            return None
        f = player.fighter
        now = time.monotonic()
        if not f or f.raid_result or f.stun_until > now:
            return None
        self.clear_orphaned_clashes(players)
        clash = self.clash_for(gid)
        if not f.hp and not clash:
            return None
        if clash:
            if clash["phase"] != "fight":
                return self.execute_duelist(players, clash, gid, now) if move == "ultimate" else None
            if not f.hp or move != "slap":
                return None
            clash["hits"][gid] = clash["hits"].get(gid, 0) + 1
            other = clash["b"] if clash["a"] == gid else clash["a"]
            origin = point(player.state)
            dest = ({"x": self.boss.x, "y": self.boss.y} if other == self.boss_id
                    else point(players[other].state))
            f.cooldowns.pop("slap", None)
            return self.effect(gid, move, origin, dest, "clash", other,
                               skin=f.skin, clashId=clash["id"])
        if (f.cooldowns.get(move, 0) > now
                or (f.pending and move == "slap")
                or (f.cast and move != "dodge")
                or (move == "dodge" and f.slow_until > now)
                or (f.mode == "raid" and not self.wave)):
            return None
        came_from = None
        if move == "slap" and f.mode == "pvp" and f.boost_until > now:
            came_from = self.reconnect(players, gid)
        origin = point(player.state)
        kit = KITS[f.skin]
        if move == "block":
            f.cooldowns[move] = now + 3
            f.block_until = now + (1.55 if kit["role"] == "Tank" else 1.15)
            return self.effect(gid, move, origin, origin, "guard")
        if move == "dodge":
            # Refresh the burst so fast double taps can't bank immunity across recharges.
            f.cast = None
            f.pending = None
            f.dodge_until = now + .38
            if f.dash_spent:
                f.cooldowns[move] = now + DASH_RECHARGE_SECONDS
            f.dash_spent = not f.dash_spent
            dest = self.blink(player.state, direction or player.state["dir"])
            dash = self.effect(gid, move, origin, dest, "dash", skin=f.skin, dir=player.state["dir"])
            if f.mode == "pvp":
                self.dash_slash(players, gid, dash, now)
            return dash

        skill = kit[move]
        duel = f.mode == "pvp" and move == "slap"
        if duel:
            skill = {**skill, "range": max(skill["range"], PVP_BLADE_RANGE)}
        f.cooldowns[move] = now + skill["cd"]
        if not skill["power"]:
            target = min(self.allies(players, gid, skill["range"]),
                         key=lambda key: (players[key].fighter.hp / players[key].fighter.max_hp, key != gid, key))
            return self.mend(players, gid, target, move, skill, now)
        f.shield_until = 0
        candidates = [(distance(origin, pos), key, pos) for key, pos in self.enemies(players, gid)
                      if distance(origin, pos) <= skill["range"] + (26 if key == self.boss_id else 0)]
        _, target, pos = min(candidates, default=(0, None, None))
        # Bazaar critters are client-side. A cosmetic aim point can never select a player.
        if (f.mode == "roam" and self.room_id == "market" and aim_at
                and distance(origin, aim_at) <= skill["range"] + 12):
            pos = aim_at
        # Keep an unaimed cast visible in the close camera for peaceful lobbies.
        if f.mode == "roam" and not pos and move == "ultimate" and skill["range"] and skill["kind"] != "beam":
            pos = aim(player.state, None, {"range": min(skill["range"], 64)})
        dest = aim(player.state, pos, skill)
        if move == "ultimate":
            f.cast = {"origin": origin, "destination": dest, "deadline": now + skill["wind"]}
            f.dodge_until = f.block_until = 0
            rival = players.get(f.rival) if f.mode == "pvp" else None
            if rival and rival.fighter:
                rival.fighter.slow_until = now + skill["wind"] + ULT_SLOW_AFTER
                rival.fighter.dodge_until = 0
            return self.effect(gid, move, origin, dest, "charge", skin=f.skin)
        if move == "slap" and target == self.boss_id and self.boss and self.boss.stage == "warning" \
                and self.boss.attack == "sweep" and self.boss.deadline - now <= .45:
            f.cooldowns.pop(move, None)
            return self.begin_clash(players, gid, self.boss_id, now)
        if move == "slap" and target and f.mode == "pvp":
            rival = players[target].fighter
            pending = rival.pending
            if pending and pending["target"] == gid and pending["deadline"] >= now:
                return self.duel_clash(players, gid, target, now)
            f.pending = {"target": target, "origin": origin, "destination": dest,
                         "deadline": now + CLASH_WINDOW}
            flew = {"pushes": {gid: origin}, "flewFrom": came_from} if came_from else {}
            return self.effect(gid, move, origin, dest, "windup", target, skin=f.skin, duel=True, **flew)
        if target:
            return self.strike(players, gid, target, move, skill, origin, dest, now)
        return self.effect(gid, move, origin, dest, skin=f.skin, **({"duel": True} if duel else {}))

    def reconnect(self, players, gid):
        """Fly a boosted duelist back beside its rival; returns where it left from."""
        player = players[gid]
        rival = players.get(player.fighter.rival)
        if not rival or not rival.fighter or not rival.fighter.hp or self.clash_for(player.fighter.rival):
            return None
        a, b = point(player.state), point(rival.state)
        gap = distance(a, b)
        if not RECONNECT_GAP < gap <= RECONNECT_RANGE:
            return None
        share = RECONNECT_GAP / gap
        dest = {"x": b["x"] + (a["x"] - b["x"]) * share, "y": b["y"] + (a["y"] - b["y"]) * share}
        if not self.in_bounds(dest):
            return None
        player.state = {**player.state, **dest}
        player.fighter.boost_until = 0
        # Long enough to drop movement packets sent from the old spot.
        player.fighter.stun_until = time.monotonic() + .12
        return a

    def dash_slash(self, players, gid, dash, now):
        """A dash that cuts through the rival also nicks them."""
        f = players[gid].fighter
        rival = players.get(f.rival)
        if not rival or not rival.fighter or not rival.fighter.hp or self.clash_for(f.rival) or self.clash_for(gid):
            return
        a, b, c = dash["origin"], dash["destination"], rival.state
        dx, dy = b["x"] - a["x"], b["y"] - a["y"]
        t = max(0, min(1, ((c["x"] - a["x"]) * dx + (c["y"] - a["y"]) * dy) / ((dx * dx + dy * dy) or 1)))
        if distance({"x": a["x"] + t * dx, "y": a["y"] + t * dy}, c) > DASH_SLASH_REACH:
            return
        f.shield_until = 0
        hit = self.strike(players, gid, f.rival, "slap", {"power": DASH_SLASH_DAMAGE},
                          dash["origin"], point(c), now)
        dash.update(id=hit["id"], target=f.rival, damage=hit["damage"], heal=hit.get("heal", 0), slash=True)

    def tick_clashes(self, players):
        """Release unmatched strikes and resolve server-owned clash damage."""
        now = time.monotonic()
        events = []
        self.clear_orphaned_clashes(players)
        for gid, p in list(players.items()):
            f = p.fighter
            if not f or not f.pending or now < f.pending["deadline"]:
                continue
            pending, f.pending = f.pending, None
            target = players.get(pending["target"])
            if (target and target.fighter and target.fighter.hp and f.hp and f.stun_until <= now
                    and f.rival == pending["target"] and target.fighter.rival == gid
                    and distance(p.state, target.state) <= max(KITS[f.skin]["slap"]["range"], PVP_BLADE_RANGE) + 8):
                events.append(self.strike(players, gid, pending["target"], "slap",
                                           KITS[f.skin]["slap"], pending["origin"],
                                           point(target.state), now))
            else:
                events.append(self.effect(gid, "slap", pending["origin"],
                                          pending["destination"], skin=f.skin))
        for key, clash in list(self.clashes.items()):
            if clash["b"] != self.boss_id:
                if clash["phase"] != "fight" and now >= clash["deadline"]:
                    events.append(self.finish_duel(players, clash, now))
                continue
            if now < clash["deadline"]:
                continue
            del self.clashes[key]
            a, b = clash["a"], clash["b"]
            a_hits = clash["hits"].get(a, 0)
            b_hits = min(11, int((now - clash["started"]) / .24))
            winner, loser = (a, b) if a_hits > b_hits else (b, a)
            origin = ({"x": self.boss.x, "y": self.boss.y} if winner == self.boss_id
                      else point(players[winner].state))
            destination = ({"x": self.boss.x, "y": self.boss.y} if loser == self.boss_id
                           else point(players[loser].state))
            power = 42 if loser == self.boss_id else CLASH_BREAK_DAMAGE
            event = self.strike(players, winner, loser, "slap", {"power": power},
                                origin, destination, now)
            event.update(outcome="breakthrough", clashId=key)
            events.append(event)
            if self.boss and b == self.boss_id and self.boss.hp:
                if winner == a:
                    self.boss.knock_down(now, 1.25)
                else:
                    self.boss.stage = "recover"
                    self.boss.deadline = now + .85
        return events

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
            for key, dest in list(self.enemies(players, gid)):
                if in_blast(cast, skill, dest, 18 if key == self.boss_id else 0):
                    events.append(self.strike(players, gid, key, "ultimate", skill, cast["origin"], dest, now))
        return events

    def tick_boss(self, players: dict) -> list[dict]:
        self.sync_boss(players)
        boss = self.boss
        now = time.monotonic()
        dt = min(.18, now - self.last_tick)
        self.last_tick = now
        events = []
        living = {gid: p for gid, p in players.items()
                  if p.fighter and p.fighter.in_raid and p.fighter.hp}
        for key, mob in self.pack.items():
            if not living:
                break
            target = mob.advance(living, dt, now)
            if target:
                p = living[target]
                events.append(self.strike(players, key, target, "slap", {"power": mob.power},
                                          point(vars(mob)), point(p.state), now))
                if not p.fighter.hp:
                    del living[target]
        if not boss or not boss.hp:
            self.sync_boss(players)
            self.changed()
            return events

        def hit(gid, player, damage, move):
            f = player.fighter
            if not self.in_bounds(player.state) or (move == "slipper" and f.raid_hit_until > now):
                return
            e = self.strike(players, self.boss_id, gid, move, {"power": damage + 4 * boss.rank},
                            {"x": boss.x, "y": boss.y}, point(player.state), now)
            if move == "slipper" and e["damage"]:
                f.raid_hit_until = now + .30
            events.append(e)

        def cast(attack):
            pos = {"x": boss.x, "y": boss.y}
            move = {"sweep": "slap", "orbs": "meme", "blast": "blast"}[attack]
            events.append(self.effect(self.boss_id, move, pos, pos, radius=boss.blast_radius))

        boss.tick(players, now, hit, cast)
        self.sync_boss(players)
        self.changed()
        return events

    def respawn(self, player, fighter: Fighter) -> dict | None:
        if player.fighter is not fighter or fighter.mode != "pvp" or fighter.hp != 0:
            return None
        x, y = SPAWNS[(fighter.losses - 1) % len(SPAWNS)]
        if self.room_id == "umtc-campus":
            # Keep duel respawns near the central crossing, within sight of the other player.
            x += COMMONS["spawn"]["x"] - 400
            y += COMMONS["spawn"]["y"] - 310
        fighter.hp = fighter.max_hp
        fighter.down_until = fighter.stun_until = fighter.block_until = fighter.dodge_until = 0
        fighter.shield_until = time.monotonic() + 1.8
        fighter.raid_hit_until = 0
        fighter.pending = None
        fighter.dash_spent = False
        fighter.ward_until = 0
        # A KO must not refresh an ultimate.
        fighter.cooldowns = {k: v for k, v in fighter.cooldowns.items() if k == "ultimate"}
        player.state = {"x": x, "y": y, "dir": {"x": 0, "y": 1}}
        self.changed()
        return player.state
