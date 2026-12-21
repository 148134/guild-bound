import { isBlocked } from './physics'
import type { RoomDef, Vec } from './types'

export const NIGHT = 60
type Track = { room: RoomDef; point: Vec; crossing?: boolean }
export type Hunt = {
  room: RoomDef
  pos: Vec
  trail: Track[]
  elapsed: number
  wait: number
  result: 'caught' | 'dawn' | null
}

export function beginHunt(hall: RoomDef): Hunt {
  // Spawn in the commons away from the player's arrival point.
  return { room: hall, pos: { x: hall.spawn.x - 292, y: hall.spawn.y + 35 }, trail: [{ room: hall, point: hall.spawn }], elapsed: 0, wait: 1.8, result: null }
}

export function crossDoor(hunt: Hunt, from: RoomDef, point: Vec, to: RoomDef, spawn: Vec) {
  hunt.trail.push({ room: from, point }, { room: to, point: spawn, crossing: true })
}

const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y)

function clearPath(a: Vec, b: Vec, room: RoomDef) {
  const steps = Math.ceil(distance(a, b) / 4)
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    if (isBlocked({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, room)) return false
  }
  return true
}

// Follow the player's actual route around furniture. Cut corners whenever
// the next stretch opens up, but never skip a doorway.
export function pursue(hunt: Hunt, room: RoomDef, player: Vec, dt: number) {
  hunt.elapsed += dt
  const trail = hunt.trail
  const last = trail[trail.length - 1]
  if (!last || last.room !== room || distance(last.point, player) > 5) {
    if (last && last.room === room && !last.crossing && trail.length > 1 && trail[trail.length - 2].room === room && clearPath(trail[trail.length - 2].point, player, room)) {
      trail.pop()
    }
    trail.push({ room, point: player })
  }

  if (hunt.wait > 0) {
    hunt.wait -= dt
  } else if (trail[0]?.crossing) {
    const entry = trail.shift()!
    hunt.pos = entry.point
    hunt.room = entry.room
  } else if (trail.length) {
    while (trail.length > 1 && !trail[1].crossing && trail[1].room === hunt.room && clearPath(hunt.pos, trail[1].point, hunt.room)) {
      trail.shift()
    }
    const target = trail[0].point
    const gap = distance(hunt.pos, target)
    const step = (78 + 56 * hunt.elapsed / NIGHT) * dt
    if (gap <= step) {
      hunt.pos = target
      trail.shift()
    } else {
      hunt.pos = {
        x: hunt.pos.x + (target.x - hunt.pos.x) * step / gap,
        y: hunt.pos.y + (target.y - hunt.pos.y) * step / gap,
      }
    }
  }

  const gap = hunt.room === room ? distance(hunt.pos, player) : Infinity
  if (gap <= 26) hunt.result = 'caught'
  else if (hunt.elapsed >= NIGHT) hunt.result = 'dawn'
  return gap
}
