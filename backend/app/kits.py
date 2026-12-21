"""Shared avatar tuning, locked aim and world geometry. Times in seconds."""
import json
import math
from pathlib import Path

KITS = json.loads(Path(__file__).with_name("kits.json").read_text(encoding="utf8"))


def point(state):
    return {"x": state["x"], "y": state["y"]}


def distance(a, b):
    return math.hypot(b["x"] - a["x"], b["y"] - a["y"])


def aim(state, target, skill):
    reach = skill["range"]
    if reach == 0:
        return point(state)
    if target and skill.get("kind") != "beam":
        return point(target)
    dx, dy = state["dir"]["x"], state["dir"]["y"]
    if target and distance(state, target):
        dx, dy = target["x"] - state["x"], target["y"] - state["y"]
    if not dx and not dy:
        dx = 1
    scale = reach / math.hypot(dx, dy)
    return {"x": state["x"] + dx * scale, "y": state["y"] + dy * scale}


def in_blast(cast, skill, target, padding=0):
    start, end = cast["origin"], cast["destination"]
    if skill["kind"] != "beam":
        return distance(end, target) <= skill["radius"] + padding
    # Closest point on the locked beam segment.
    dx, dy = end["x"] - start["x"], end["y"] - start["y"]
    dot = (target["x"] - start["x"]) * dx + (target["y"] - start["y"]) * dy
    t = min(1, max(0, dot / (dx * dx + dy * dy)))
    nearest = {"x": start["x"] + t * dx, "y": start["y"] + t * dy}
    return distance(nearest, target) <= skill["radius"] + padding


def push_away(origin, state, amount, walkable):
    dx, dy = state["x"] - origin["x"], state["y"] - origin["y"]
    if not dx and not dy:
        dx = 1
    length = math.hypot(dx, dy)
    dest = point(state)
    for step in range(1, amount + 1):
        candidate = {"x": state["x"] + step * dx / length, "y": state["y"] + step * dy / length}
        if not walkable(candidate):
            break
        dest = candidate
    return dest
