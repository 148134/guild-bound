/** Shared avatar tuning, locked aim and world geometry. Times in seconds. */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export interface Vec {
  x: number
  y: number
}

export interface MoveState extends Vec {
  dir: Vec
}

export interface SkillSpec {
  name: string
  kind?: string
  icon: string
  cd: number
  range: number
  power: number
  wind?: number
  radius?: number
  stun?: number
  bossStun?: number
  heal?: number
  shield?: number
}

export interface KitSpec {
  role: string
  hp?: number
  color: string
  slap: SkillSpec
  slipper: SkillSpec
  meme: SkillSpec
  ultimate: SkillSpec
}

const dir = path.dirname(fileURLToPath(import.meta.url))
export const KITS: KitSpec[] = JSON.parse(
  fs.readFileSync(path.resolve(dir, '../backend/app/kits.json'), 'utf8'),
)

export function point(state: Vec): Vec {
  return { x: state.x, y: state.y }
}

export function distance(a: Vec, b: Vec): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

export function aim(state: MoveState, target: Vec | null, skill: { range: number; kind?: string }): Vec {
  const reach = skill.range
  if (reach === 0) return point(state)
  if (target && skill.kind !== 'beam') return point(target)
  let dx = state.dir.x
  let dy = state.dir.y
  if (target && distance(state, target)) {
    dx = target.x - state.x
    dy = target.y - state.y
  }
  if (!dx && !dy) dx = 1
  const scale = reach / Math.hypot(dx, dy)
  return { x: state.x + dx * scale, y: state.y + dy * scale }
}

export function inBlast(
  cast: { origin: Vec; destination: Vec },
  skill: { kind?: string; radius?: number },
  target: Vec,
  padding = 0,
): boolean {
  const start = cast.origin
  const end = cast.destination
  const radius = skill.radius ?? 0
  if (skill.kind !== 'beam') return distance(end, target) <= radius + padding
  // Closest point on the locked beam segment.
  const dx = end.x - start.x
  const dy = end.y - start.y
  const dot = (target.x - start.x) * dx + (target.y - start.y) * dy
  const lenSq = dx * dx + dy * dy
  const t = lenSq ? Math.min(1, Math.max(0, dot / lenSq)) : 0
  const nearest = { x: start.x + t * dx, y: start.y + t * dy }
  return distance(nearest, target) <= radius + padding
}

export function pushAway(
  origin: Vec,
  state: Vec,
  amount: number,
  walkable: (candidate: Vec) => boolean,
): Vec {
  let dx = state.x - origin.x
  let dy = state.y - origin.y
  if (!dx && !dy) dx = 1
  const length = Math.hypot(dx, dy)
  let dest = point(state)
  for (let step = 1; step <= amount; step++) {
    const candidate = { x: state.x + (step * dx) / length, y: state.y + (step * dy) / length }
    if (!walkable(candidate)) break
    dest = candidate
  }
  return dest
}
