"""Small, allowlisted peer-to-peer reaction messages for both room types."""
from typing import Any

EMOTE_IDS = frozenset({"yapapa", "huh", "muhehee", "scuba", "laugh"})
# A little shorter than the UI's two-second cooldown to tolerate network jitter.
EMOTE_INTERVAL = 1.8


def valid_emote(msg: Any) -> str | None:
    if not isinstance(msg, dict) or msg.get("type") != "emote":
        return None
    key = msg.get("emote")
    return key if isinstance(key, str) and key in EMOTE_IDS else None
