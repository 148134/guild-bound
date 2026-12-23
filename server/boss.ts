/** Server-simulated guardian hazards. */
import type { MoveState } from './kits.ts'

export const BOSS_ID = 'guardian'
export const MAX_POWER = 950

export function mono(): number {
  return performance.now() / 1000
}

export interface Orb {
  x: number
  y: number
  vx: number
  vy: number
  id: number
  expires: number
  spin: number
}

export interface BossPlayer {
  state: MoveState | null
  fighter: {
    inRaid: boolean
    hp: number
  } | null
}

export class Boss {
  bossId = BOSS_ID
  maxPower = MAX_POWER
  rank = 0
  art = 0
  name = 'Iron Jailer'
  bounds: [number, number, number, number] = [16, 188, 784, 446]
  worldSize: [number, number] = [800, 500]
  blastRadius = 128
  x: number
  facing = -1
  y: number
  hp = MAX_POWER
  stage = 'idle'
  deadline: number
  attack = 'sweep'
  turn = 0
  orbs: Orb[] = []
  nextOrb = 0
  lastTick: number

  constructor(x = 530, y = 310) {
    this.x = x
    this.y = y
    const now = mono()
    this.deadline = now + 1.8
    this.lastTick = now
  }

  get phase(): number {
    return this.hp <= this.maxPower / 2 ? 2 : 1
  }

  wire(now: number) {
    return {
      x: this.x,
      y: this.y,
      facing: this.facing,
      hp: this.hp,
      maxHp: this.maxPower,
      id: this.bossId,
      art: this.art,
      name: this.name,
      phase: this.phase,
      stage: this.stage,
      attack: this.attack,
      warningMs: Math.max(0, Math.round((this.deadline - now) * 1000)),
      radius: this.stage === 'exhausted' ? this.blastRadius : this.phase === 1 ? 88 : 108,
      orbs: this.orbs.map((o) => ({ id: o.id, x: o.x, y: o.y })),
    }
  }

  knockDown(now: number, duration: number) {
    this.orbs = []
    this.stage = 'knocked'
    this.deadline = now + duration
  }

  defeat() {
    this.hp = 0
    this.stage = 'cleared'
    this.orbs = []
  }

  approach(dx: number, dy: number, gap: number, dt: number) {
    if (gap > 55) {
      const step = Math.min(gap - 55, dt * ((this.phase === 1 ? 46 : 68) + this.rank * 12))
      const [left, top, right, bottom] = this.bounds
      this.x = Math.max(left, Math.min(right, this.x + (dx / gap) * step))
      this.y = Math.max(top, Math.min(bottom, this.y + (dy / gap) * step))
    }
  }

  windUp(now: number) {
    this.attack = this.turn % 2 === 0 ? 'sweep' : 'orbs'
    this.stage = 'warning'
    this.deadline = now + (this.phase === 1 ? 1.05 : 0.78) - 0.09 * this.rank
  }

  tick<P extends BossPlayer>(
    players: Map<string, P>,
    now: number,
    onHit: (gid: string, p: P, damage: number, move: string) => void,
    onCast: (attack: string) => void,
  ) {
    let dt = Math.min(0.18, Math.max(0, now - this.lastTick))
    this.lastTick = now
    if (this.stage === 'cleared' || this.stage === 'clashing') return
    if (this.stage === 'knocked') {
      if (now < this.deadline) return
      this.stage = 'idle'
      this.deadline = now + (this.phase === 1 ? 0.65 : 0.38)
      dt = 0
    }
    const alive: Array<[string, P]> = []
    for (const [gid, p] of players) {
      if (p.fighter && p.fighter.inRaid && p.fighter.hp > 0 && p.state) {
        alive.push([gid, p])
      }
    }
    if (this.stage === 'idle' && alive.length > 0) {
      let target = alive[0][1]
      let bestDist = Infinity
      for (const [, p] of alive) {
        const d = Math.hypot(p.state!.x - this.x, p.state!.y - this.y)
        if (d < bestDist) {
          bestDist = d
          target = p
        }
      }
      const dx = target.state!.x - this.x
      const dy = target.state!.y - this.y
      const gap = Math.hypot(dx, dy)
      if (Math.abs(dx) > 3) this.facing = dx > 0 ? 1 : -1
      this.approach(dx, dy, gap, dt)
      if (now >= this.deadline) this.windUp(now)
    } else if (this.stage === 'warning' && now >= this.deadline) {
      this.stage = 'recover'
      this.turn += 1
      this.deadline = now + (this.phase === 1 ? 1.7 : 1.22)
      onCast(this.attack)
      if (this.attack === 'sweep') {
        const radius = this.phase === 1 ? 88 : 108
        for (const [gid, p] of alive) {
          if (Math.hypot(p.state!.x - this.x, p.state!.y - this.y) <= radius) {
            onHit(gid, p, this.phase === 1 ? 24 : 29, 'slap')
          }
        }
      } else {
        const count = (this.phase === 1 ? 12 : 18) + this.rank * 4
        const speed = this.phase === 1 ? 130 : 178
        for (let i = 0; i < count; i++) {
          const angle = (i * Math.PI * 2) / count + this.turn * 0.19
          let cx = Math.cos(angle)
          let cy = Math.sin(angle)
          this.nextOrb += 1
          const family = Math.floor(this.art / 3)
          const spin = family === 0 ? (this.turn % 4 ? 0.72 : -0.72) : 0
          const speedFactor = family === 1 ? (i % 2 ? 0.68 : 1.16) : 1
          cx *= speedFactor
          cy *= speedFactor
          this.orbs.push({
            x: this.x + cx * 34,
            y: this.y + cy * 34,
            vx: cx * speed,
            vy: cy * speed,
            id: this.nextOrb,
            expires: now + 3.2,
            spin,
          })
        }
      }
    } else if (this.stage === 'recover' && now >= this.deadline) {
      if (this.turn % 2 === 0) {
        this.stage = 'exhausted'
        this.orbs = []
        this.deadline = now + 3.0
      } else {
        this.stage = 'idle'
        this.deadline = now + (this.phase === 1 ? 0.65 : 0.38)
      }
    } else if (this.stage === 'exhausted' && now >= this.deadline) {
      onCast('blast')
      for (const [gid, p] of alive) {
        if (Math.hypot(p.state!.x - this.x, p.state!.y - this.y) <= this.blastRadius) {
          onHit(gid, p, this.phase === 1 ? 32 : 38, 'blast')
        }
      }
      this.stage = 'idle'
      this.deadline = now + 1.5
    }

    const remaining: Orb[] = []
    for (const orb of this.orbs) {
      if (orb.spin) {
        const angle = orb.spin * dt
        const co = Math.cos(angle)
        const si = Math.sin(angle)
        const nvx = orb.vx * co - orb.vy * si
        const nvy = orb.vx * si + orb.vy * co
        orb.vx = nvx
        orb.vy = nvy
      }
      orb.x += orb.vx * dt
      orb.y += orb.vy * dt
      if (
        orb.expires <= now ||
        orb.x < 0 ||
        orb.x > this.worldSize[0] ||
        orb.y < 0 ||
        orb.y > this.worldSize[1]
      ) {
        continue
      }
      const hit = alive.find(
        ([, p]) =>
          p.fighter!.hp > 0 && Math.hypot(p.state!.x - orb.x, p.state!.y - orb.y) <= 21,
      )
      if (hit) {
        onHit(hit[0], hit[1], this.phase === 1 ? 12 : 16, 'slipper')
      } else {
        remaining.push(orb)
      }
    }
    this.orbs = remaining
  }
}
