import data from '../../backend/app/kits.json'
import { clampSkin } from './skins'
import type { Vec } from './types'

export const ARENA_ROOM = 'umtc-court'
export const CANTEEN = 'umtc-canteen'
export const isArena = (room: string) => room === ARENA_ROOM || room === CANTEEN
export const BOSS_ID = 'prof-el-jay'
export const MIMING_ID = 'miming-hitler'
export const isBoss = (id: string | null) => id === BOSS_ID || id === MIMING_ID
export type ArenaMode = 'pvp' | 'raid'
export type BossState = Vec & {
  id: typeof BOSS_ID | typeof MIMING_ID
  landing?: Vec; jump: number
  facing?: -1 | 1; hp: number; maxHp: number; phase: 1 | 2; stage: 'idle' | 'warning' | 'recover' | 'exhausted' | 'cleared'
  attack: 'sweep' | 'orbs' | 'pounce'; warningMs: number; radius: number
  orbs: (Vec & { id: number })[]
}
export const ARENA_MOVES = [
  { id: 'slap', title: 'Slap', icon: '🐾', key: 'U', description: '18 damage · close range' },
  { id: 'slipper', title: 'Tsinelas', icon: '🩴', key: 'I', description: '14 damage · ranged' },
  { id: 'meme', title: 'Meme', icon: '😹', key: 'O', description: '8 damage + stun' },
  { id: 'block', title: 'Block', icon: '🛡️', key: 'J', description: 'Reduce damage for 1 second' },
  { id: 'dodge', title: 'Dodge', icon: '💨', key: 'Space', description: 'Quick escape + temporary immunity' },
  { id: 'ultimate', title: 'Ultimate', icon: '🔥', key: 'L', description: 'Charge your signature move' },
] as const
export type ArenaMove = typeof ARENA_MOVES[number]['id']
export const ARENA_KEYS: Record<string, ArenaMove | undefined> = { u: 'slap', i: 'slipper', o: 'meme', j: 'block', l: 'ultimate', ' ': 'dodge' }
export type Skill = {
  name: string; icon: string; power: number; cd: number; range: number
  heal?: number; shield?: number; stun?: number
}
export const KITS = data
export type Cast = { origin: Vec; destination: Vec; remainingMs: number }
export type Fighter = {
  skin?: number
  dashes: number
  cast?: Cast
  mode: ArenaMode
  raidResult?: 'won' | 'lost'
  hp: number; wins: number; losses: number
  blockUntil: number; dodgeUntil: number; stunUntil: number; downUntil: number; shieldUntil: number
  cooldowns: Partial<Record<ArenaMove, number>>
}
export type ArenaState = { kits: boolean; revision: number; fighters: Record<string, Fighter>; boss: BossState | null; raidLocked?: string[] }
export type ArenaEffect = {
  id: number; attacker: string; target: string | null; move: ArenaMove | 'blast'; damage: number
  origin: Vec; destination: Vec; outcome: 'miss' | 'hit' | 'blocked' | 'dodged' | 'shield' | 'guard' | 'dash' | 'charge' | 'release' | 'heal'; ko: boolean
  skin?: number; heal?: number; push?: Vec; dir?: Vec; stun?: boolean; radius?: number
}
const count = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0
const vec = (v: unknown): v is Vec => !!v && typeof v === 'object' && Number.isFinite((v as Vec).x) && Number.isFinite((v as Vec).y)
export function decodeArena(value: unknown): ArenaState | null {
  if (!value || typeof value !== 'object') return null
  const state = value as { kits?: unknown; revision?: unknown; fighters?: unknown; boss?: unknown; raidLocked?: unknown }
  if (typeof state.revision !== 'number' || !Number.isSafeInteger(state.revision) || !state.fighters || typeof state.fighters !== 'object') return null
  const fighters: Record<string, Fighter> = Object.create(null)
  const now = performance.now()
  for (const [id, raw] of Object.entries(state.fighters)) {
    if (!raw || typeof raw !== 'object') continue
    const f = raw as Record<string, unknown>
    const deadlines = f.cooldowns && typeof f.cooldowns === 'object' ? f.cooldowns as Record<string, unknown> : {}
    const cooldowns: Fighter['cooldowns'] = {}
    for (const m of ARENA_MOVES) cooldowns[m.id] = now + count(deadlines[m.id])
    const cast = f.cast as Cast | undefined
    fighters[id] = {
      skin: state.kits === true ? clampSkin(f.skin) : undefined,
      raidResult: f.raidResult === 'won' || f.raidResult === 'lost' ? f.raidResult : undefined,
      dashes: Math.min(2, count(f.dashes)),
      cast: cast && vec(cast.origin) && vec(cast.destination)
        ? { origin: cast.origin, destination: cast.destination, remainingMs: count(cast.remainingMs) } : undefined,
      mode: f.mode === 'raid' ? 'raid' : 'pvp', hp: Math.min(100, count(f.hp)), wins: count(f.wins), losses: count(f.losses),
      blockUntil: now + count(f.blockMs), dodgeUntil: now + count(f.dodgeMs),
      stunUntil: now + count(f.stunMs), downUntil: now + count(f.downMs),
      shieldUntil: now + count(f.shieldMs), cooldowns,
    }
  }
  const raidLocked = Array.isArray(state.raidLocked) ? state.raidLocked.filter(id => typeof id === 'string') : []
  return { kits: state.kits === true, revision: state.revision, fighters, boss: decodeBoss(state.boss), raidLocked }
}
export function decodeArenaEffect(value: unknown): ArenaEffect | null {
  if (!value || typeof value !== 'object') return null
  const e = value as ArenaEffect
  if (!Number.isSafeInteger(e.id) || typeof e.attacker !== 'string' || (e.target !== null && typeof e.target !== 'string') ||
    (e.move !== 'blast' && !ARENA_MOVES.some(m => m.id === e.move)) || !vec(e.origin) || !vec(e.destination) ||
    !['miss', 'hit', 'blocked', 'dodged', 'shield', 'guard', 'dash', 'charge', 'release', 'heal'].includes(e.outcome)) return null
  return { ...e, skin: e.skin == null ? undefined : clampSkin(e.skin), heal: count(e.heal),
    dir: vec(e.dir) ? e.dir : undefined, push: vec(e.push) ? e.push : undefined,
    radius: Math.min(150, count(e.radius)), damage: count(e.damage), ko: e.ko === true }
}

function decodeBoss(value: unknown): BossState | null {
  if (!vec(value)) return null
  const b = value as BossState
  if (!Number.isFinite(b.maxHp) || b.maxHp <= 0 || !Number.isFinite(b.hp) ||
      !['idle', 'warning', 'recover', 'exhausted', 'cleared'].includes(b.stage) ||
      !['sweep', 'orbs', 'pounce'].includes(b.attack) || (b.phase !== 1 && b.phase !== 2)) return null
  return { ...b, id: b.id === MIMING_ID ? MIMING_ID : BOSS_ID,
    landing: vec(b.landing) ? b.landing : undefined,
    jump: Number.isFinite(b.jump) ? Math.min(1, Math.max(0, b.jump)) : 0,
    facing: b.facing === -1 || b.facing === 1 ? b.facing : undefined, hp: Math.min(b.maxHp, count(b.hp)), warningMs: count(b.warningMs),
    radius: Math.max(20, Math.min(150, count(b.radius))),
    orbs: Array.isArray(b.orbs) ? b.orbs.filter(o => vec(o) && Number.isSafeInteger(o.id)).slice(0,100) : [] }
}
