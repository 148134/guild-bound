import type { Vec } from './types'

export const ARENA_ROOM = 'umtc-court'
export const BOSS_ID = 'prof-el-jay'
export type ArenaMode = 'pvp' | 'raid'
export type BossState = Vec & {
  facing?: -1 | 1; hp: number; maxHp: number; phase: 1 | 2; stage: 'idle' | 'warning' | 'recover' | 'cleared'
  attack: 'sweep' | 'orbs'; warningMs: number; radius: number
  orbs: (Vec & { id: number })[]
}
export const ARENA_MOVES = [
  { id: 'slap', title: 'Slap', icon: '🐾', key: 'F', description: '18 damage · close range' },
  { id: 'slipper', title: 'Tsinelas', icon: '🩴', key: 'G', description: '14 damage · ranged' },
  { id: 'meme', title: 'Meme', icon: '😹', key: 'Q', description: '8 damage + stun' },
  { id: 'block', title: 'Block', icon: '🛡️', key: 'R', description: 'Reduce damage for 1 second' },
  { id: 'dodge', title: 'Dodge', icon: '💨', key: 'Space', description: 'Quick escape + temporary immunity' },
] as const
export type ArenaMove = typeof ARENA_MOVES[number]['id']
export const ARENA_KEYS: Record<string, ArenaMove | undefined> = { f: 'slap', g: 'slipper', q: 'meme', r: 'block', ' ': 'dodge' }
export type Fighter = {
  mode: ArenaMode
  hp: number; wins: number; losses: number
  blockUntil: number; dodgeUntil: number; stunUntil: number; downUntil: number; shieldUntil: number
  cooldowns: Partial<Record<ArenaMove, number>>
}
export type ArenaState = { revision: number; fighters: Record<string, Fighter>; boss: BossState | null }
export type ArenaEffect = {
  id: number; attacker: string; target: string | null; move: ArenaMove; damage: number
  origin: Vec; destination: Vec; outcome: 'miss' | 'hit' | 'blocked' | 'dodged' | 'shield' | 'guard' | 'dash'; ko: boolean
}
const count = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0
const vec = (v: unknown): v is Vec => !!v && typeof v === 'object' && Number.isFinite((v as Vec).x) && Number.isFinite((v as Vec).y)
export function decodeArena(value: unknown): ArenaState | null {
  if (!value || typeof value !== 'object') return null
  const state = value as { revision?: unknown; fighters?: unknown; boss?: unknown }
  if (typeof state.revision !== 'number' || !Number.isSafeInteger(state.revision) || !state.fighters || typeof state.fighters !== 'object') return null
  const fighters: Record<string, Fighter> = Object.create(null)
  const now = performance.now()
  for (const [id, raw] of Object.entries(state.fighters)) {
    if (!raw || typeof raw !== 'object') continue
    const f = raw as Record<string, unknown>
    const deadlines = f.cooldowns && typeof f.cooldowns === 'object' ? f.cooldowns as Record<string, unknown> : {}
    const cooldowns: Fighter['cooldowns'] = {}
    for (const m of ARENA_MOVES) cooldowns[m.id] = now + count(deadlines[m.id])
    fighters[id] = {
      mode: f.mode === 'raid' ? 'raid' : 'pvp', hp: Math.min(100, count(f.hp)), wins: count(f.wins), losses: count(f.losses),
      blockUntil: now + count(f.blockMs), dodgeUntil: now + count(f.dodgeMs),
      stunUntil: now + count(f.stunMs), downUntil: now + count(f.downMs),
      shieldUntil: now + count(f.shieldMs), cooldowns,
    }
  }
  return { revision: state.revision, fighters, boss: decodeBoss(state.boss) }
}
export function decodeArenaEffect(value: unknown): ArenaEffect | null {
  if (!value || typeof value !== 'object') return null
  const e = value as ArenaEffect
  if (!Number.isSafeInteger(e.id) || typeof e.attacker !== 'string' || (e.target !== null && typeof e.target !== 'string') ||
    !ARENA_MOVES.some(m => m.id === e.move) || !vec(e.origin) || !vec(e.destination) ||
    !['miss', 'hit', 'blocked', 'dodged', 'shield', 'guard', 'dash'].includes(e.outcome)) return null
  return { ...e, damage: count(e.damage), ko: e.ko === true }
}

function decodeBoss(value: unknown): BossState | null {
  if (!vec(value)) return null
  const b = value as BossState
  if (!Number.isFinite(b.maxHp) || b.maxHp <= 0 || !Number.isFinite(b.hp) ||
      !['idle', 'warning', 'recover', 'cleared'].includes(b.stage) ||
      !['sweep', 'orbs'].includes(b.attack) || (b.phase !== 1 && b.phase !== 2)) return null
  return { ...b, facing: b.facing === -1 || b.facing === 1 ? b.facing : undefined, hp: Math.min(b.maxHp, count(b.hp)), warningMs: count(b.warningMs),
    radius: Math.max(20, Math.min(150, count(b.radius))),
    orbs: Array.isArray(b.orbs) ? b.orbs.filter(o => vec(o) && Number.isSafeInteger(o.id)).slice(0,100) : [] }
}
