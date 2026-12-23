/** One rotating campus event shared by all four campus locations on this server. */
import { COMMONS } from './field.ts'
import type { MoveState } from './kits.ts'

const EVENT_SECONDS = 600
const CLAIM_RANGE = 58 // Tolerate the 80ms movement update lag.

type EventSpot = [room: string, x: number, y: number]

const EVENTS: Array<[name: string, spots: Record<string, EventSpot>]> = [
  [
    'brownout',
    {
      'battery-k': ['umtc-campus', COMMONS.events['battery-k'][0], COMMONS.events['battery-k'][1]],
      'battery-s': ['volcano', 170, 290],
      'battery-h': ['ice', 640, 353],
      'battery-c': ['underground', 275, 282],
    },
  ],
  [
    'roundup',
    {
      'chicken-k': ['umtc-campus', COMMONS.events['chicken-k'][0], COMMONS.events['chicken-k'][1]],
      'chicken-s': ['volcano', 620, 385],
      'chicken-h': ['ice', 154, 360],
      'chicken-c': ['underground', 620, 235],
    },
  ],
  [
    'foodraid',
    {
      'tin-k': ['umtc-campus', COMMONS.events['tin-k'][0], COMMONS.events['tin-k'][1]],
      'tin-s': ['volcano', 195, 398],
      'tin-h': ['ice', 300, 245],
      'tin-c': ['underground', 315, 370],
    },
  ],
]

export function eventIndex(slot: number): number {
  return (Math.imul(slot ^ (slot >>> 16), 0x45d9f3b) >>> 0) % EVENTS.length
}

export class NeighborhoodEvent {
  slot = -1
  collected = new Set<string>()

  snapshot() {
    const slot = Math.floor(Date.now() / 1000 / EVENT_SECONDS)
    if (slot !== this.slot) {
      this.slot = slot
      this.collected.clear()
    }
    const [event] = EVENTS[eventIndex(slot)]
    return {
      slot,
      event,
      endsAt: (slot + 1) * EVENT_SECONDS * 1000,
      collected: Array.from(this.collected).sort(),
    }
  }

  claim(slot: unknown, item: unknown, room: string, state: MoveState | null): boolean {
    this.snapshot()
    if (typeof slot !== 'number' || !Number.isInteger(slot) || slot !== this.slot || typeof item !== 'string') {
      return false
    }
    if (this.collected.has(item) || !state) return false
    const [, spots] = EVENTS[eventIndex(this.slot)]
    const target = spots[item]
    if (!target || target[0] !== room) return false
    if (Math.hypot(state.x - target[1], state.y - target[2]) > CLAIM_RANGE) return false
    this.collected.add(item)
    return true
  }
}
