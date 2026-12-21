import type { Vec } from '../game/types'

export const places = {
  gate: { x: 380, y: 332, title: 'Enter the market' },
  shop: { x: 520, y: 366, title: 'Shop' },
  tailor: { x: 780, y: 366, title: 'Customize' },
  cashier: { x: 1040, y: 366, title: 'Pay & orders' },
  portal: { x: 1380, y: 355, title: 'Campus Commons' },
  south: { x: 800, y: 955, title: 'Campus Commons' },
}
export type Place = keyof typeof places
export const stalls = ['shop', 'tailor', 'cashier'] as const
const exits = ['portal', 'south'] as const
export const marketStops = [...stalls, ...exits]
export const plaza = { w: 1600, h: 1000 }
export const island = { w: 760, h: 620 }
const limit = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y)

// Both worlds have an open rectangle and extra walkable space along the bottom.
// The garden keeps the title clear, the market has a narrow path between flower beds.
export type Floor = {
  left: number
  right: number
  top: number
  edge: number
  bottom: number
  lane: (x: number) => number
}

export function gardenFloor(map: DOMRect, view: DOMRect, title: DOMRect, bottom: number): Floor {
  const unit = island.w / map.width
  const clearance = 46
  const half = (title.width * unit) / 2 + clearance
  const reach = Math.max(1, (view.width * unit) / 2 - clearance)
  return {
    left: places.gate.x - reach,
    right: places.gate.x + reach,
    top: (view.top - map.top) * unit + 115 + 20 * unit,
    edge: (view.bottom - map.top) * unit - 10,
    bottom: (bottom - map.top) * unit - 16,
    lane: (x) => (Math.abs(x - places.gate.x) > half ? Math.sign(x - places.gate.x) : 0),
  }
}

export function marketFloor(cart: number): Floor {
  return {
    left: cart ? 204 : 143,
    right: cart ? 1420 : 1500,
    top: 348,
    edge: 807,
    bottom: 974,
    lane: (x) => (Math.abs(x - places.south.x) < (cart ? 32 : 94) ? 1 : 0),
  }
}

export function onFloor(point: Vec, floor: Floor): Vec {
  const x = limit(point.x, floor.left, floor.right)
  const y = limit(point.y, floor.top, floor.lane(x) ? floor.bottom : floor.edge)
  return { x, y }
}

export function moveOnFloor(p: Vec, dx: number, dy: number, floor: Floor): Vec {
  // Slide against the flowerbeds / title instead of jumping up to their top edge.
  const x = p.y > floor.edge && !floor.lane(p.x + dx) ? p.x : p.x + dx
  return onFloor({ x, y: p.y + dy }, floor)
}

export function route(p: Vec, dest: Vec, floor: Floor): Vec {
  // Walk out of a side pocket before crossing, or line up with the south path first.
  const crosses = !floor.lane(dest.x) || floor.lane(p.x) !== floor.lane(dest.x)
  if (p.y > floor.edge && crosses) return { x: p.x, y: floor.edge - 3 }
  if (dest.y > floor.edge && crosses) return { x: dest.x, y: floor.edge - 3 }
  return dest
}

// Keep the existing presence protocol. Garden visitors share the same relative
// viewport position with the door as the anchor, even on different screen sizes.
export function projection(garden: boolean, floor: Floor) {
  const { x, y } = places.gate
  if (!garden)
    return {
      send: (p: Vec) => ({ x: (p.x * 1000) / plaza.w, y: (p.y * 562.5) / plaza.h }),
      receive: (p: Vec) => ({ x: (p.x * plaza.w) / 1000, y: (p.y * plaza.h) / 562.5 }),
    }
  const sx = x / (x - floor.left)
  const above = y / (y - floor.top),
    below = (island.h - y) / (floor.bottom - y)
  return {
    send(p: Vec) {
      return { x: x + (p.x - x) * sx, y: y + (p.y - y) * (p.y < y ? above : below) }
    },
    receive(p: Vec) {
      return onFloor({ x: x + (p.x - x) / sx, y: y + (p.y - y) / (p.y < y ? above : below) }, floor)
    },
  }
}
