import data from '../../backend/app/kits.json'
import { clampSkin } from './skins'
import type { Vec } from './types'

export const isArena = (room: string) => ['umtc-campus','underground','ice','volcano','market'].includes(room)
export const BOSS_ID = 'guardian'
export const isBoss = (id: string | null) => id === BOSS_ID
export type RaidMob = Vec & { id:string; kind:number; hp:number; maxHp:number; damage:number; warning:boolean; stunned:boolean }
export type ArenaMode = 'pvp' | 'raid'
export type BossState = Vec & {
  id: string; art: number; name: string
  facing?: -1 | 1; hp: number; maxHp: number; phase: 1 | 2; stage: 'idle' | 'warning' | 'recover' | 'exhausted' | 'knocked' | 'clashing' | 'cleared'
  attack: 'sweep' | 'orbs'; warningMs: number; radius: number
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
  heal?: number; shield?: number; stun?: number; bossStun?: number
}
export const KITS = data
/** Mages and healers cast their U as a spell; the others swing what they hold. */
/** Fighters attack with a melee combo: no weapon swing, no throw. */
export const brawls = (skin: number) => KITS[skin].role === 'Fighter'
export const casts = (skin: number) => ['Mage', 'Healer'].includes(KITS[skin].role)
export type Cast = { origin: Vec; destination: Vec; remainingMs: number }
export type Fighter = {
  skin?: number
  dashes: number
  cast?: Cast
  mode: ArenaMode | 'roam'; rival?: string
  raidResult?: 'won' | 'lost'
  hp: number; maxHp: number; wins: number; losses: number
  blockUntil: number; dodgeUntil: number; stunUntil: number; boostUntil?: number; slowUntil?: number; downUntil: number; shieldUntil: number
  cooldowns: Partial<Record<ArenaMove, number>>
}
export type ClashState = {
  id:string; a:string; b:string; aHits:number; bHits:number; remainingMs:number
  launched: string; flightAt: number
  infinite:boolean; phase:'fight'|'execute'|'finishing'; winner?:string; loser?:string; round:number
}
export function activeClash(arena: ArenaState | null, id: string | null) {
  return arena?.clashes.find(c => c.a === id || c.b === id)
}

export function clashAction(clash: ClashState, id: string | null): ArenaMove | undefined {
  // The finisher sits on the same button the fighters were already spamming.
  if (clash.phase === 'fight' || (clash.phase === 'execute' && clash.winner === id)) return 'slap'
}
/** What the server should receive for a pressed move: U executes a beaten rival. */
export function sentMove(clash: ClashState | undefined, move: ArenaMove): ArenaMove {
  return clash?.phase === 'execute' && move === 'slap' ? 'ultimate' : move
}

export const roleLight: Record<string, string> = {
  Fighter: '#49deff', Tank: '#ffb334', Mage: '#c885ff', Healer: '#57ffd1', Guardian: '#ff5345',
}

export type ArenaState = { wave:number; nextMs:number; mobs:RaidMob[]; kits: boolean; revision: number; fighters: Record<string, Fighter>; boss: BossState | null; clashes:ClashState[]; raidLocked?: string[] }
export type ArenaEffect = {
  id: number; attacker: string; target: string | null; move: ArenaMove | 'blast'; damage: number
  origin: Vec; destination: Vec; outcome: 'miss' | 'hit' | 'blocked' | 'dodged' | 'shield' | 'guard' | 'dash' | 'charge' | 'release' | 'heal' | 'windup' | 'clash' | 'recoil' | 'breakthrough' | 'execute'; ko: boolean
  skin?: number; heal?: number; push?: Vec; dir?: Vec; stun?: boolean; radius?: number
  clashId?: string
  flewFrom?: Vec
  duel?: boolean; slash?: boolean; foeSkin?: number; pushes?: Record<string, Vec>
}
const count = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0
const vec = (v: unknown): v is Vec => !!v && typeof v === 'object' && Number.isFinite((v as Vec).x) && Number.isFinite((v as Vec).y)
export function decodeArena(value: unknown): ArenaState | null {
  if (!value || typeof value !== 'object') return null
  const state = value as { wave?:number; nextMs?:number; mobs?:RaidMob[]; kits?: unknown; revision?: unknown; fighters?: unknown; boss?: unknown; clashes?:unknown; raidLocked?: unknown }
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
    const maxHp = Math.min(1000, count(f.maxHp)) || 100
    fighters[id] = {
      skin: state.kits === true ? clampSkin(f.skin) : undefined,
      raidResult: f.raidResult === 'won' || f.raidResult === 'lost' ? f.raidResult : undefined,
      dashes: Math.min(2, count(f.dashes)),
      cast: cast && vec(cast.origin) && vec(cast.destination)
        ? { origin: cast.origin, destination: cast.destination, remainingMs: count(cast.remainingMs) } : undefined,
      mode: f.mode === 'raid' ? 'raid' : f.mode === 'pvp' ? 'pvp' : 'roam', rival: typeof f.rival === 'string' ? f.rival : undefined, maxHp, hp: Math.min(maxHp, count(f.hp)), wins: count(f.wins), losses: count(f.losses),
      blockUntil: now + count(f.blockMs), dodgeUntil: now + count(f.dodgeMs),
      stunUntil: now + count(f.stunMs), boostUntil: now + count(f.boostMs), slowUntil: now + count(f.slowMs), downUntil: now + count(f.downMs),
      shieldUntil: now + count(f.shieldMs), cooldowns,
    }
  }
  const raidLocked = Array.isArray(state.raidLocked) ? state.raidLocked.filter(id => typeof id === 'string') : []
  const mobs = Array.isArray(state.mobs) ? state.mobs.filter(m => vec(m) && m.hp > 0 && m.kind >= 0 && m.kind <= 2) : []
  const clashes = Array.isArray(state.clashes) ? state.clashes.flatMap(raw => {
    if (!raw || typeof raw !== 'object') return []
    const c = raw as Record<string,unknown>
    if (typeof c.id !== 'string' || typeof c.a !== 'string' || typeof c.b !== 'string') return []
    return [{id:c.id,a:c.a,b:c.b,aHits:count(c.aHits),bHits:count(c.bHits),remainingMs:count(c.remainingMs),
      launched:c.launched === c.a || isBoss(c.b) ? c.a : c.b, flightAt:now-count(c.flightMs),
      infinite:c.infinite===true,phase:c.phase==='finishing'?'finishing' as const:c.phase==='execute'?'execute' as const:'fight' as const,
      winner:typeof c.winner==='string'?c.winner:undefined,loser:typeof c.loser==='string'?c.loser:undefined,
      round:Math.max(1,count(c.round))}]
  }) : []
  return { mobs, wave:count(state.wave), nextMs:count(state.nextMs), kits: state.kits === true, revision: state.revision, fighters, boss: decodeBoss(state.boss), clashes, raidLocked }
}
export function decodeArenaEffect(value: unknown): ArenaEffect | null {
  if (!value || typeof value !== 'object') return null
  const e = value as ArenaEffect
  if (!Number.isSafeInteger(e.id) || typeof e.attacker !== 'string' || (e.target !== null && typeof e.target !== 'string') ||
    (e.move !== 'blast' && !ARENA_MOVES.some(m => m.id === e.move)) || !vec(e.origin) || !vec(e.destination) ||
    !['miss', 'hit', 'blocked', 'dodged', 'shield', 'guard', 'dash', 'charge', 'release', 'heal', 'windup', 'clash', 'recoil', 'breakthrough', 'execute'].includes(e.outcome)) return null
  return { ...e, flewFrom: vec(e.flewFrom) ? e.flewFrom : undefined, duel: e.duel === true, slash: e.slash === true,
    foeSkin: e.foeSkin == null ? undefined : clampSkin(e.foeSkin),
    pushes: e.pushes && typeof e.pushes === 'object' ? Object.fromEntries(Object.entries(e.pushes).filter(([, v]) => vec(v))) : undefined,
    skin: e.skin == null ? undefined : clampSkin(e.skin), heal: count(e.heal),
    dir: vec(e.dir) ? e.dir : undefined, push: vec(e.push) ? e.push : undefined,
    radius: Math.min(150, count(e.radius)), damage: count(e.damage), ko: e.ko === true }
}

function decodeBoss(value: unknown): BossState | null {
  if (!vec(value)) return null
  const b = value as BossState
  if (!Number.isFinite(b.maxHp) || b.maxHp <= 0 || !Number.isFinite(b.hp) ||
      !['idle', 'warning', 'recover', 'exhausted', 'knocked', 'clashing', 'cleared'].includes(b.stage) ||
      !['sweep', 'orbs'].includes(b.attack) || (b.phase !== 1 && b.phase !== 2)) return null
  return { ...b, id: BOSS_ID, art:Math.min(8,count(b.art)),
    facing: b.facing === -1 || b.facing === 1 ? b.facing : undefined, hp: Math.min(b.maxHp, count(b.hp)), warningMs: count(b.warningMs),
    radius: Math.max(20, Math.min(150, count(b.radius))),
    orbs: Array.isArray(b.orbs) ? b.orbs.filter(o => vec(o) && Number.isSafeInteger(o.id)).slice(0,100) : [] }
}
