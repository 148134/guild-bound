import { INTERACT_GAP, PLAYER_RADIUS } from './constants'
import type { Nearby, Rect, RoomDef, Vec } from './types'

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max)

/** Distance from a point to the closest point on a rect (0 if inside). */
export function distanceToRect(p: Vec, r: Rect): number {
  const nx = clamp(p.x, r.x, r.x + r.w)
  const ny = clamp(p.y, r.y, r.y + r.h)
  return Math.hypot(p.x - nx, p.y - ny)
}

export function isBlocked(pos: Vec, room: RoomDef): boolean {
  const b = room.bounds
  const R = PLAYER_RADIUS
  if (pos.x - R < b.x || pos.x + R > b.x + b.w || pos.y - R < b.y || pos.y + R > b.y + b.h) {
    return true
  }
  for (const prop of room.props) {
    if (prop.solid && distanceToRect(pos, prop.rect) < R) return true
  }
  for (const npc of room.npcs) {
    if (Math.hypot(pos.x - npc.pos.x, pos.y - npc.pos.y) < R + npc.radius) return true
  }
  return false
}

/** Move by (dx, dy), resolving each axis separately so the player slides along obstacles. */
export function stepMove(pos: Vec, dx: number, dy: number, room: RoomDef): Vec {
  let next = pos
  const tryX = { x: pos.x + dx, y: pos.y }
  if (!isBlocked(tryX, room)) next = tryX
  const tryY = { x: next.x, y: next.y + dy }
  if (!isBlocked(tryY, room)) next = tryY
  return next
}

/** Keep a click target inside the walkable area (so clicking a door walks up to it). */
export function clampToBounds(p: Vec, room: RoomDef): Vec {
  const b = room.bounds
  const R = PLAYER_RADIUS
  return {
    x: clamp(p.x, b.x + R, b.x + b.w - R),
    y: clamp(p.y, b.y + R, b.y + b.h - R),
  }
}

/** The closest door or NPC within interaction range, if any. */
export function findInteractable(pos: Vec, room: RoomDef, allowClassrooms = true): Nearby | null {
  let best: { gap: number; nearby: Nearby } | null = null

  for (const door of room.doors) {
    if (door.kind === 'classrooms' && !allowClassrooms) continue
    const gap = distanceToRect(pos, door.rect) - PLAYER_RADIUS
    if (gap <= INTERACT_GAP && (!best || gap < best.gap)) {
      best = { gap, nearby: { kind: 'door', id: door.id, label: `Enter ${door.label}` } }
    }
  }
  for (const prop of room.props) {
    if (!prop.interactionId) continue
    const gap = distanceToRect(pos, prop.rect) - PLAYER_RADIUS
    if (gap <= INTERACT_GAP && (!best || gap < best.gap)) {
      const label = prop.kind === 'chest' ? 'Inspect treasure chest' : prop.kind === 'signboard' ? 'Read signboard' : 'Inspect tree'
      best = { gap, nearby: { kind: 'prop', id: prop.id, label } }
    }
  }
  for (const npc of room.npcs) {
    const gap = Math.hypot(pos.x - npc.pos.x, pos.y - npc.pos.y) - PLAYER_RADIUS - npc.radius
    if (gap <= INTERACT_GAP && (!best || gap < best.gap)) {
      best = { gap, nearby: { kind: 'npc', id: npc.id, label: `Talk to ${npc.name}` } }
    }
  }
  return best ? best.nearby : null
}
