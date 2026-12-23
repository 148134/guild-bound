/** Shared outdoor encounters. Idle patrols and respawns need no server tick. */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { KITS, distance, point } from './kits.ts'
import type { MoveState, Vec } from './kits.ts'

export interface FieldRules {
  species: Array<{ name: string; hp: number; xp: number; radius: number }>
  commons: {
    width: number
    height: number
    floor: [number, number, number, number]
    spawn: Vec
    events: Record<string, [number, number]>
  }
  spawns: Record<string, Array<[number, number, number]>>
  period: number
  respawn: number
  reset: number
  counter: number
  swipe: number
  shot: number
}

export interface FieldHit extends Vec {
  hp: number
  since: number
  until: number
  members: string[]
}

export interface FieldPlayer {
  skin: number
  state: MoveState | null
  fieldReady: Record<string, number>
  fighter: { mode: string } | null
}

const dir = path.dirname(fileURLToPath(import.meta.url))
export const RULES: FieldRules = JSON.parse(
  fs.readFileSync(path.resolve(dir, '../backend/app/field.json'), 'utf8'),
)
export const COMMONS = RULES.commons

export function clock(): number {
  return Date.now()
}

export class Field {
  spawns: Array<[number, number, number]>
  hits: Record<number, FieldHit> = {}
  sequence = 0

  constructor(room: string) {
    this.spawns = RULES.spawns[room]
  }

  snapshot(now: number) {
    const kept: Record<number, FieldHit> = {}
    for (const [k, m] of Object.entries(this.hits)) {
      if (m.until > now) kept[Number(k)] = m
    }
    this.hits = kept
    return { at: now, hits: { ...this.hits }, seq: this.sequence }
  }

  targets(now: number): Array<[string, Vec]> {
    const hits = this.snapshot(now).hits
    const result: Array<[string, Vec]> = []
    for (let i = 0; i < this.spawns.length; i++) {
      const [, x, y] = this.spawns[i]
      const active = hits[i]
      if (active && !active.hp) continue
      const t = ((now % RULES.period) * Math.PI * 2) / RULES.period + i * 2.4
      const pos = active
        ? point(active)
        : { x: x + 22 * Math.sin(t), y: y + 13 * Math.sin(2 * t) }
      result.push(['wild-' + i, pos])
    }
    return result
  }

  attack(gid: string, player: FieldPlayer, packet: Record<string, unknown>, now: number) {
    const i = packet.index
    const move = packet.move
    if (
      typeof i !== 'number' ||
      !Number.isInteger(i) ||
      i < 0 ||
      i >= this.spawns.length ||
      (move !== 'slap' && move !== 'slipper') ||
      !player.state ||
      (player.fighter && player.fighter.mode !== 'roam')
    ) {
      return undefined
    }
    const ranged = move === 'slipper'
    if (now < (player.fieldReady[move] ?? 0)) return undefined
    const target = this.targets(now).find(([id]) => id === 'wild-' + i)?.[1]
    if (!target) return undefined
    const skill = KITS[player.skin][move]
    if (distance(target, player.state) > Math.max(72, skill.range) + 12) return undefined
    player.fieldReady[move] = now + (ranged ? RULES.shot : RULES.swipe) - 45
    return this.hit(gid, player, i, now, target, move, skill.power + (ranged ? 10 : 0))
  }

  hit(
    gid: string,
    player: FieldPlayer,
    i: number,
    now: number,
    target: Vec,
    move: string,
    power: number,
  ) {
    const active = this.hits[i]
    const health = active ? active.hp : RULES.species[this.spawns[i][0]].hp
    const damage = Math.min(health, power)
    const hp = health - damage
    const members = active ? active.members : []
    this.hits[i] = {
      x: target.x,
      y: target.y,
      hp,
      since: active ? active.since : now,
      until: now + (hp ? RULES.reset : RULES.respawn),
      members: (members.includes(gid) ? members : [...members, gid]).slice(-30),
    }
    this.sequence += 1
    return {
      ...this.snapshot(now),
      index: i,
      attacker: gid,
      skin: player.skin,
      move,
      damage,
      origin: point(player.state!),
    }
  }
}
