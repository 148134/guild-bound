import type { Vec } from '../game/types'

export const places = {
  gate: { x: 1000, y: 647, title: 'Enter the market' },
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
export const island = { w: 2000, h: 1250 }
const limit = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y)

export type Floor = {
  left: number
  right: number
  top: number
  edge: number
  bottom: number
  lane: (x: number) => number
}

// Fixed arena coordinates let players on different screens share hazards in the void.
export function gardenFloor(): Floor {
  return { left: 50, right: 1950, top: 138, edge: 1187, bottom: 1187, lane: () => 0 }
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

export function projection(garden: boolean) {
  const scale = garden ? 2.5 : 2
  return {
    send: (p: Vec) => ({ x: p.x / scale, y: p.y / scale }),
    receive: (p: Vec) => ({ x: p.x * scale, y: p.y * scale }),
  }
}
