"""One rotating campus event shared by all four campus locations on this server."""
import time
import math

EVENT_SECONDS = 600
CLAIM_RANGE = 58  # Tolerate the 80ms movement update lag.
EVENTS = (
    ("brownout", {
        "battery-k": ("umtc-campus", 520, 280),
        "battery-s": ("umtc-landmark", 170, 290),
        "battery-h": ("umtc-canteen", 640, 353),
        "battery-c": ("umtc-court", 275, 282),
    }),
    ("roundup", {
        "chicken-k": ("umtc-campus", 281, 340),
        "chicken-s": ("umtc-landmark", 620, 385),
        "chicken-h": ("umtc-canteen", 154, 360),
        "chicken-c": ("umtc-court", 620, 235),
    }),
    ("foodraid", {
        "tin-k": ("umtc-campus", 610, 312),
        "tin-s": ("umtc-landmark", 195, 398),
        "tin-h": ("umtc-canteen", 300, 245),
        "tin-c": ("umtc-court", 315, 370),
    }),
)


def event_index(slot: int) -> int:
    return (((slot ^ (slot >> 16)) * 0x45d9f3b) & 0xffffffff) % len(EVENTS)


class NeighborhoodEvent:
    def __init__(self):
        self.slot = -1
        self.collected: set[str] = set()

    def snapshot(self) -> dict:
        slot = int(time.time() // EVENT_SECONDS)
        if slot != self.slot:
            self.slot = slot
            self.collected.clear()
        event, _ = EVENTS[event_index(slot)]
        return {
            "slot": slot,
            "event": event,
            "endsAt": (slot + 1) * EVENT_SECONDS * 1000,
            "collected": sorted(self.collected),
        }

    def claim(self, slot, item, room: str, state: dict | None) -> bool:
        self.snapshot()
        if type(slot) is not int or slot != self.slot or not isinstance(item, str):
            return False
        if item in self.collected or state is None:
            return False
        _, spots = EVENTS[event_index(self.slot)]
        target = spots.get(item)
        if not target or target[0] != room:
            return False
        if math.hypot(state["x"] - target[1], state["y"] - target[2]) > CLAIM_RANGE:
            return False
        # No awaits between checking and adding: one credit per item, even across rooms.
        self.collected.add(item)
        return True
