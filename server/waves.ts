/** Room geometry and encounters, in shared world units. */
import { Boss, mono } from './boss.ts'
import type { BossPlayer } from './boss.ts'
import { COMMONS } from './field.ts'
import { distance } from './kits.ts'
import type { Vec } from './kits.ts'

export const FINAL_WAVE = 15

export const ROSTERS: Record<string, [first: number, names: [string, string, string]]> = {
  underground: [0, ['Iron Jailer', 'Gravecaller', 'The Hollow Wyrm']],
  volcano: [3, ['Cinderheart', 'Ashen Minotaur', 'Sunfire Phoenix']],
  ice: [6, ['Frostfang', 'Glacier Sentinel', 'Queen of Winter']],
  'umtc-campus': [0, ['Bell Keeper', 'Dean of Shadows', 'Midnight Drake']],
  market: [3, ['Forge Golem', 'Brass Baron', 'Gilded Phoenix']],
}

// left, top, right, bottom of the main walking surface
export const FLOORS: Record<string, [number, number, number, number]> = {
  market: [71, 174, 750, 404],
  garden: [20, 55, 780, 475],
  'umtc-campus': [...COMMONS.floor],
}
export const DEFAULT_FLOOR: [number, number, number, number] = [30, 202, 770, 432]

export function guardian(room: string, rank: number, x: number, y: number): Boss {
  const [first, names] = ROSTERS[room]
  const boss = new Boss(x, y)
  boss.rank = rank
  boss.art = first + rank
  boss.name = names[rank]
  const maxHp = [950, 1400, 1950][rank]
  boss.hp = maxHp
  boss.maxPower = maxHp
  boss.blastRadius += 10 * rank
  boss.bounds = FLOORS[room] ?? DEFAULT_FLOOR
  if (room === 'umtc-campus') {
    boss.worldSize = [COMMONS.width, COMMONS.height]
  }
  return boss
}

const r1 = (n: number) => Math.round(n * 10) / 10

export class Monster {
  x: number
  y: number
  kind: number
  hp: number
  maximum: number
  power: number
  ready: number
  warning = 0
  stun = 0

  constructor(
    x: number,
    y: number,
    kind: number,
    hp: number,
    maximum: number,
    power: number,
    ready: number,
  ) {
    this.x = x
    this.y = y
    this.kind = kind
    this.hp = hp
    this.maximum = maximum
    this.power = power
    this.ready = ready
  }

  wire(key: string, now: number) {
    return {
      id: key,
      kind: this.kind,
      x: r1(this.x),
      y: r1(this.y),
      hp: this.hp,
      maxHp: this.maximum,
      damage: this.power,
      warning: this.warning > 0,
      stunned: this.stun > now,
    }
  }

  advance<P extends BossPlayer>(living: Map<string, P>, dt: number, now: number): string | undefined {
    if (this.stun > now) {
      this.warning = 0
      return undefined
    }
    let targetId = ''
    let bestDist = Infinity
    for (const [gid, p] of living) {
      const d = distance(this, p.state!)
      if (d < bestDist) {
        bestDist = d
        targetId = gid
      }
    }
    if (!targetId) return undefined
    const state = living.get(targetId)!.state!
    const gap = distance(this, state)
    if (this.warning) {
      if (now >= this.warning) {
        this.warning = 0
        this.ready = now + 1.8
        if (gap <= 35) return targetId
      }
    } else if (gap > 23) {
      const speed = [31, 40, 49][this.kind]
      const step = Math.min(gap - 23, dt * speed) / gap
      this.x += (state.x - this.x) * step
      this.y += (state.y - this.y) * step
    } else if (now >= this.ready) {
      this.warning = now + 0.64
    }
    return undefined
  }
}

export function spawnPack(
  room: string,
  wave: number,
  origin: Vec,
): [Map<string, Monster>, Boss | null] {
  const [left, top, right, bottom] = FLOORS[room] ?? DEFAULT_FLOOR
  const x = Math.max(left + 100, Math.min(right - 100, origin.x))
  const y = Math.max(top + 72, Math.min(bottom - 72, origin.y))
  const now = mono()
  const pack = new Map<string, Monster>()
  const count = wave + 1
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + wave * 0.8
    const kind = i % Math.min(3, 1 + Math.floor(wave / 3))
    const hp = [12, 21, 34][kind] + wave
    const power = [3, 6, 10][kind] + Math.floor(wave / 4)
    pack.set(
      `mob-${wave}-${i}`,
      new Monster(
        x + 100 * Math.cos(angle),
        y + 72 * Math.sin(angle),
        kind,
        hp,
        hp,
        power,
        now + 0.8 + 0.1 * i,
      ),
    )
  }
  const boss = wave % 5 === 0 ? guardian(room, Math.floor(wave / 5) - 1, x, y - 62) : null
  return [pack, boss]
}
