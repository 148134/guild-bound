/** Server-owned opt-in raids and paired duels. */
import { BOSS_ID, Boss, mono } from './boss.ts'
import { COMMONS, Field, clock } from './field.ts'
import { KITS, aim, distance, inBlast, point, pushAway } from './kits.ts'
import type { MoveState, Vec } from './kits.ts'
import { DEFAULT_FLOOR, FINAL_WAVE, FLOORS, Monster, spawnPack } from './waves.ts'

export const ARENA_ROOM = 'underground'
export const RESPAWN_SECONDS = 3.0
const DASH_RECHARGE_SECONDS = 0.5
const DASH_DISTANCE = 84
const MAX_HP = 100
const CLASH_WINDOW = 0.22
const CLASH_SECONDS = 2.6
const CLASH_BREAK_DAMAGE = 30
const EXECUTE_WINDOW = 15.0
const FINISH_SECONDS = 2.8
const PVP_HP_SCALE = 3
const PVP_BLADE_RANGE = 80
const PVP_LIFESTEAL = 8
const DASH_SLASH_DAMAGE = 8
const DASH_SLASH_REACH = 34
const CLASH_PUSH = 75
const BOOST_SECONDS = 4.0
const RECONNECT_RANGE = 420
const RECONNECT_GAP = 40
const ULT_SLOW_AFTER = 0.5

export const MOVES = ['slap', 'slipper', 'meme', 'block', 'dodge', 'ultimate'] as const
export type ArenaMove = (typeof MOVES)[number]

const SPAWNS: Array<[number, number]> = [
  [178, 345],
  [400, 360],
  [638, 345],
  [205, 235],
  [600, 342],
]

export interface CastState {
  origin: Vec
  destination: Vec
  deadline: number
}

export interface PendingStrike {
  target: string
  origin: Vec
  destination: Vec
  deadline: number
}

export interface ClashState {
  id: string
  a: string
  b: string
  started: number
  impact: number
  launched: string
  deadline: number
  hits: Record<string, number>
  phase: 'fight' | 'execute' | 'finishing'
  round: number
  winner?: string
  loser?: string
}

export interface ArenaPlayer {
  skin: number
  state: MoveState | null
  fieldReady: Record<string, number>
  fighter: Fighter | null
  raidKey: string
}

export class Fighter {
  mode: string
  rival: string | null = null
  hp: number
  wins = 0
  losses = 0
  cooldowns: Record<string, number> = {}
  blockUntil = 0
  dodgeUntil = 0
  stunUntil = 0
  downUntil = 0
  shieldUntil = 0
  skin: number
  boostUntil = 0
  slowUntil = 0
  dashSpent = false
  cast: CastState | null = null
  pending: PendingStrike | null = null
  wardUntil = 0
  raidHitUntil = 0
  raidResult: string | null = null

  constructor(mode = 'pvp', skin = 0, shieldUntil = 0) {
    this.mode = mode
    this.skin = skin
    this.shieldUntil = shieldUntil
    this.hp = this.maxHp
  }

  get maxHp(): number {
    return (KITS[this.skin]?.hp ?? MAX_HP) * (this.mode === 'pvp' ? PVP_HP_SCALE : 1)
  }

  equip(skin: number) {
    const oldMax = this.maxHp
    this.skin = skin
    if (this.hp) {
      this.hp = Math.max(1, Math.floor((this.hp * this.maxHp) / oldMax))
    }
  }

  get inRaid(): boolean {
    return this.mode === 'raid' && this.raidResult === null
  }
}

export function newFighter(mode = 'pvp', skin = 0): Fighter {
  return new Fighter(mode, skin, mono() + 1.5)
}

function remaining(deadline: number, now: number): number {
  return Math.max(0, Math.round((deadline - now) * 1000))
}

export function fighterWire(f: Fighter, now: number) {
  const cooldowns: Record<string, number> = {}
  for (const key of MOVES) {
    cooldowns[key] = remaining(f.cooldowns[key] ?? 0, now)
  }
  return {
    hp: f.hp,
    maxHp: f.maxHp,
    skin: f.skin,
    dashes: (f.cooldowns.dodge ?? 0) > now ? 0 : f.dashSpent ? 1 : 2,
    cast: f.cast
      ? {
          origin: f.cast.origin,
          destination: f.cast.destination,
          remainingMs: remaining(f.cast.deadline, now),
        }
      : null,
    mode: f.mode,
    rival: f.rival,
    raidResult: f.raidResult,
    wins: f.wins,
    losses: f.losses,
    blockMs: remaining(f.blockUntil, now),
    dodgeMs: remaining(f.dodgeUntil, now),
    stunMs: remaining(f.stunUntil, now),
    boostMs: remaining(f.boostUntil, now),
    slowMs: remaining(f.slowUntil, now),
    downMs: remaining(f.downUntil, now),
    shieldMs: remaining(Math.max(f.shieldUntil, f.wardUntil), now),
    cooldowns,
  }
}

export class Arena {
  meadow?: Field
  roomId: string
  bossId = BOSS_ID
  floor: [number, number, number, number]
  wave = 0
  pack = new Map<string, Monster>()
  nextWave = 0
  lastTick = mono()
  revision = 0
  boss: Boss | null = null
  raidEntries = new Set<string>()
  clashes = new Map<string, ClashState>()

  constructor(roomId = ARENA_ROOM, meadow?: Field) {
    this.meadow = meadow
    this.roomId = roomId
    this.floor = FLOORS[roomId] ?? DEFAULT_FLOOR
  }

  inBounds = (state: Vec | null | undefined): boolean => {
    if (!state) return false
    const { x, y } = state
    let [left, top, right, bottom] = this.floor
    if (this.roomId === 'market' && Math.abs(x - 400) <= 47) {
      bottom = 487
    }
    return left <= x && x <= right && top <= y && y <= bottom
  }

  pair(players: Map<string, ArenaPlayer>) {
    this.clearOrphanedClashes(players)
    let waiting: string | null = null
    for (const [gid, p] of players) {
      const f = p.fighter
      if (!f || f.mode !== 'pvp') continue
      const rival = f.rival ? players.get(f.rival) : undefined
      if (rival && rival.fighter && rival.fighter.mode === 'pvp' && rival.fighter.rival === gid) {
        continue
      }
      f.rival = null
      f.pending = null
      if (!f.hp) continue
      if (waiting) {
        f.rival = waiting
        players.get(waiting)!.fighter!.rival = gid
        waiting = null
      } else {
        waiting = gid
      }
    }
  }

  changed() {
    this.revision += 1
  }

  syncBoss(players: Map<string, ArenaPlayer>) {
    const raiders: ArenaPlayer[] = []
    for (const p of players.values()) {
      if (p.fighter && p.fighter.inRaid) raiders.push(p)
    }
    const alive = raiders.filter((p) => p.fighter!.hp > 0)
    const won = this.wave === FINAL_WAVE && this.pack.size === 0 && !(this.boss && this.boss.hp > 0)
    if (alive.length > 0 && !won) {
      const now = mono()
      if (this.pack.size > 0 || (this.boss && this.boss.hp > 0)) return
      if (this.wave && !this.nextWave) {
        this.nextWave = now + 2.5
        for (const p of alive) {
          p.fighter!.hp = Math.min(p.fighter!.maxHp, p.fighter!.hp + 20)
        }
      } else if (now >= this.nextWave) {
        this.wave += 1
        this.nextWave = 0
        const [pack, boss] = spawnPack(this.roomId, this.wave, alive[0].state ?? { x: 400, y: 310 })
        this.pack = pack
        this.boss = boss
        this.lastTick = now
        this.changed()
      }
      return
    }
    if (this.wave || this.raidEntries.size > 0) {
      for (const p of raiders) {
        p.fighter!.raidResult = won ? 'won' : 'lost'
        p.fighter!.cast = null
      }
      this.raidEntries.clear()
      this.wave = 0
      this.nextWave = 0
      this.boss = null
      this.pack.clear()
      this.changed()
    }
  }

  joinRaid(players: Map<string, ArenaPlayer>, player: ArenaPlayer, skin: number): boolean {
    this.syncBoss(players)
    if (
      this.raidEntries.has(player.raidKey) ||
      !this.inBounds(player.state) ||
      (player.fighter && player.fighter.mode !== 'roam' && !player.fighter.raidResult)
    ) {
      return false
    }
    this.raidEntries.add(player.raidKey)
    player.fighter = newFighter('raid', skin)
    this.syncBoss(players)
    this.changed()
    return true
  }

  snapshot(players: Map<string, ArenaPlayer>) {
    this.syncBoss(players)
    this.pair(players)
    const now = mono()
    const fighters: Record<string, ReturnType<typeof fighterWire>> = {}
    const raidLocked: string[] = []
    for (const [gid, p] of players) {
      if (this.raidEntries.has(p.raidKey)) raidLocked.push(gid)
      if (p.fighter) fighters[gid] = fighterWire(p.fighter, now)
    }
    return {
      wave: this.wave,
      nextMs: remaining(this.nextWave, now),
      mobs: Array.from(this.pack, ([key, m]) => m.wire(key, now)),
      revision: this.revision,
      kits: true,
      raidLocked,
      boss: this.boss ? this.boss.wire(now) : null,
      clashes: Array.from(this.clashes.values(), (c) => this.clashWire(c, now)),
      fighters,
    }
  }

  clashWire(clash: ClashState, now: number) {
    const hits: Record<string, number> = { ...clash.hits }
    if (clash.b === this.bossId) {
      hits[this.bossId] = Math.min(11, Math.floor((now - clash.started) / 0.24))
    }
    return {
      id: clash.id,
      a: clash.a,
      b: clash.b,
      launched: clash.launched,
      flightMs: Math.round((now - clash.impact) * 1000),
      aHits: hits[clash.a] ?? 0,
      bHits: hits[clash.b] ?? 0,
      remainingMs: remaining(clash.deadline, now),
      infinite: clash.b !== this.bossId,
      phase: clash.phase,
      winner: clash.winner ?? null,
      loser: clash.loser ?? null,
      round: clash.round,
    }
  }

  clashFor(gid: string): ClashState | null {
    for (const c of this.clashes.values()) {
      if (c.a === gid || c.b === gid) return c
    }
    return null
  }

  clearOrphanedClashes(players: Map<string, ArenaPlayer>) {
    for (const [key, clash] of Array.from(this.clashes)) {
      const { a, b } = clash
      const first = players.get(a)?.fighter ?? null
      if (b === this.bossId) {
        if (first && first.inRaid && first.hp && this.boss && this.boss.stage === 'clashing') {
          continue
        }
        if (this.boss && this.boss.stage === 'clashing') {
          this.boss.stage = 'idle'
          this.boss.deadline = mono() + 0.65
        }
      } else {
        const second = players.get(b)?.fighter ?? null
        if (
          first &&
          second &&
          first.mode === 'pvp' &&
          second.mode === 'pvp' &&
          first.rival === b &&
          second.rival === a
        ) {
          continue
        }
        const loser = clash.loser ? players.get(clash.loser) : undefined
        if (loser && loser.fighter && loser.fighter.mode === 'pvp') {
          loser.fighter.hp = loser.fighter.maxHp
        }
      }
      this.clashes.delete(key)
      this.changed()
    }
  }

  lockPair(players: Map<string, ArenaPlayer>, a: string, b: string, now: number): ClashState {
    const key = [a, b].sort().join(':')
    const clash: ClashState = {
      id: key,
      a,
      b,
      started: now,
      impact: now,
      launched: b === this.bossId ? a : b,
      deadline: b === this.bossId ? now + CLASH_SECONDS : 0,
      hits: { [a]: 1, [b]: b !== this.bossId ? 1 : 0 },
      phase: 'fight',
      round: 1,
    }
    this.clashes.set(key, clash)
    for (const gid of [a, b]) {
      const f = players.get(gid)?.fighter
      if (f) {
        f.pending = null
        f.cast = null
        delete f.cooldowns.slap
      }
    }
    return clash
  }

  beginClash(players: Map<string, ArenaPlayer>, a: string, b: string, now: number) {
    const clash = this.lockPair(players, a, b, now)
    if (b === this.bossId && this.boss) {
      this.boss.stage = 'clashing'
      this.boss.deadline = clash.deadline
      this.boss.orbs = []
    }
    const pa = point(players.get(a)!.state!)
    const pb = b === this.bossId ? { x: this.boss!.x, y: this.boss!.y } : point(players.get(b)!.state!)
    return this.effect(a, 'slap', pa, pb, 'clash', b, {
      clashId: clash.id,
      skin: players.get(a)!.fighter!.skin,
    })
  }

  awaitExecution(players: Map<string, ArenaPlayer>, winner: string, loser: string, now: number) {
    const clash = this.clashFor(winner) ?? this.lockPair(players, winner, loser, now)
    clash.phase = 'execute'
    clash.winner = winner
    clash.loser = loser
    clash.deadline = now + EXECUTE_WINDOW
    for (const gid of [winner, loser]) {
      const f = players.get(gid)!.fighter!
      f.stunUntil = 0
      f.blockUntil = 0
      f.dodgeUntil = 0
      f.cast = null
      f.pending = null
    }
  }

  duelClash(players: Map<string, ArenaPlayer>, a: string, b: string, now: number) {
    const pa = point(players.get(a)!.state!)
    const pb = point(players.get(b)!.state!)
    const pushes: Record<string, Vec> = {}
    for (const [gid, otherOrig] of [
      [a, pb],
      [b, pa],
    ] as Array<[string, Vec]>) {
      const p = players.get(gid)!
      const f = p.fighter!
      const state = p.state!
      const other =
        distance(state, otherOrig) < 1
          ? { x: state.x + (gid === a ? 1 : -1), y: state.y }
          : otherOrig
      pushes[gid] = pushAway(other, state, CLASH_PUSH, this.inBounds)
      f.pending = null
      f.cast = null
      f.stunUntil = now + 1.4
      f.cooldowns.slap = now + 1.4
      f.boostUntil = now + 1.4 + BOOST_SECONDS
    }
    for (const [gid, pos] of Object.entries(pushes)) {
      const p = players.get(gid)!
      p.state = { ...p.state!, x: pos.x, y: pos.y }
    }
    return this.effect(a, 'slap', pa, pb, 'clash', b, {
      skin: players.get(a)!.fighter!.skin,
      foeSkin: players.get(b)!.fighter!.skin,
      pushes,
      duel: true,
    })
  }

  executeDuelist(players: Map<string, ArenaPlayer>, clash: ClashState, gid: string, now: number) {
    if (clash.phase !== 'execute' || clash.winner !== gid || now >= clash.deadline) {
      return null
    }
    clash.phase = 'finishing'
    clash.deadline = now + FINISH_SECONDS
    const loser = clash.loser!
    return this.effect(gid, 'ultimate', point(players.get(gid)!.state!), point(players.get(loser)!.state!), 'execute', loser, {
      skin: players.get(gid)!.fighter!.skin,
      clashId: clash.id,
    })
  }

  finishDuel(players: Map<string, ArenaPlayer>, clash: ClashState, now: number) {
    const gid = clash.winner!
    const loser = clash.loser!
    const pWin = players.get(gid)!
    const pLose = players.get(loser)!
    const attacker = pWin.fighter!
    const target = pLose.fighter!
    const origin = point(pWin.state!)
    const destination = point(pLose.state!)
    target.downUntil = now + RESPAWN_SECONDS
    target.losses += 1
    attacker.wins += 1
    this.clashes.delete(clash.id)
    for (const [key, f] of [
      [gid, attacker],
      [loser, target],
    ] as Array<[string, Fighter]>) {
      const fresh = newFighter('roam', f.skin)
      if ('ultimate' in f.cooldowns) fresh.cooldowns.ultimate = f.cooldowns.ultimate
      players.get(key)!.fighter = fresh
    }
    return this.effect(gid, 'ultimate', origin, destination, 'hit', loser, {
      skin: attacker.skin,
      clashId: clash.id,
      ko: true,
      duel: true,
    })
  }

  effect(
    gid: string,
    move: string,
    origin: Vec,
    destination: Vec,
    outcome = 'miss',
    target: string | null = null,
    extra: Record<string, unknown> = {},
  ): Record<string, unknown> {
    this.changed()
    return {
      id: this.revision,
      attacker: gid,
      move,
      target,
      origin,
      destination,
      outcome,
      damage: 0,
      ko: false,
      ...extra,
    }
  }

  enemies(players: Map<string, ArenaPlayer>, gid: string): Array<[string, Vec]> {
    const f = players.get(gid)!.fighter!
    const list: Array<[string, Vec]> = []
    if (f.mode === 'raid') {
      if (this.boss && this.boss.hp > 0) list.push([this.bossId, { x: this.boss.x, y: this.boss.y }])
      for (const [key, mob] of this.pack) {
        list.push([key, point(mob)])
      }
    } else if (f.mode === 'roam' && this.meadow) {
      return this.meadow.targets(clock())
    } else if (f.mode === 'pvp') {
      this.pair(players)
      const rival = f.rival ? players.get(f.rival) : undefined
      if (rival && rival.fighter && rival.fighter.hp > 0 && this.inBounds(rival.state)) {
        list.push([f.rival!, point(rival.state!)])
      }
    }
    return list
  }

  allies(players: Map<string, ArenaPlayer>, gid: string, radius: number): string[] {
    const player = players.get(gid)!
    const list: string[] = []
    for (const [key, other] of players) {
      if (
        key === gid ||
        (player.fighter!.mode === 'raid' &&
          other.fighter &&
          other.fighter.inRaid &&
          other.fighter.hp > 0 &&
          this.inBounds(other.state) &&
          player.state &&
          distance(player.state, other.state!) <= radius)
      ) {
        list.push(key)
      }
    }
    return list
  }

  mend(
    players: Map<string, ArenaPlayer>,
    gid: string,
    target: string,
    move: string,
    skill: { heal?: number; shield?: number },
    now: number,
  ) {
    const f = players.get(target)!.fighter!
    const heal = Math.min(f.maxHp - f.hp, skill.heal ?? 0)
    f.hp += heal
    f.wardUntil = Math.max(f.wardUntil, now + (skill.shield ?? 0))
    return this.effect(
      gid,
      move,
      point(players.get(gid)!.state!),
      point(players.get(target)!.state!),
      'heal',
      target,
      { heal, skin: players.get(gid)!.fighter!.skin },
    )
  }

  strike(
    players: Map<string, ArenaPlayer>,
    gid: string,
    target: string,
    move: string,
    skill: { power: number; stun?: number; bossStun?: number },
    origin: Vec,
    dest: Vec,
    now: number,
  ) {
    const attacker = players.get(gid)?.fighter ?? null
    const e = this.effect(gid, move, origin, dest, 'hit', target, {
      skin: attacker ? attacker.skin : null,
    })
    if (this.clashFor(target)) {
      e.outcome = 'shield'
      return e
    }
    let damage = skill.power
    if (this.meadow && target.startsWith('wild-')) {
      const i = Number(target.slice(5))
      const hit = this.meadow.hit(gid, players.get(gid)!, i, clock(), dest, move, damage)
      e.field = hit
      e.damage = hit.damage
      e.ko = !hit.hits[i]?.hp
      return e
    }
    if (this.pack.has(target)) {
      const mob = this.pack.get(target)!
      const dealt = Math.min(mob.hp, damage)
      e.damage = dealt
      mob.hp -= dealt
      mob.stun = Math.max(mob.stun, now + (skill.stun ?? 0))
      if (!mob.hp) {
        this.pack.delete(target)
        e.ko = true
      }
      return e
    }
    if (target === this.bossId && this.boss) {
      const bonus = this.boss.stage === 'recover' || this.boss.stage === 'exhausted' ? 6 : 0
      const dealt = Math.min(this.boss.hp, damage + bonus)
      e.damage = dealt
      this.boss.hp -= dealt
      if (this.boss.hp === 0) {
        this.boss.defeat()
        e.ko = true
      } else if (move === 'ultimate' && skill.bossStun) {
        this.boss.knockDown(now, skill.bossStun)
        e.stun = true
      }
      return e
    }
    const player = players.get(target)
    if (!player || !player.fighter || !player.state) return e
    const f = player.fighter
    if (Math.max(f.shieldUntil, f.wardUntil) > now) {
      e.outcome = 'shield'
      return e
    }
    if (f.dodgeUntil > now) {
      e.outcome = 'dodged'
      return e
    }
    const blocked = f.blockUntil > now
    if (blocked) {
      damage = Math.max(1, Math.round(damage * (KITS[f.skin].role === 'Tank' ? 0.18 : 0.35)))
      e.outcome = 'blocked'
    }
    const dealt = Math.min(f.hp, damage)
    e.damage = dealt
    f.hp -= dealt
    if (attacker && attacker.mode === 'pvp' && f.mode === 'pvp' && dealt && attacker.hp) {
      const heal = Math.min(PVP_LIFESTEAL, attacker.maxHp - attacker.hp)
      e.heal = heal
      attacker.hp += heal
    }
    if (!f.hp) {
      if (f.mode === 'pvp' && attacker && attacker.rival === target) {
        this.awaitExecution(players, gid, target, now)
        return e
      }
      f.downUntil = 0
      f.stunUntil = 0
      f.blockUntil = 0
      f.dodgeUntil = 0
      f.cast = null
      f.losses += 1
      if (attacker) attacker.wins += 1
      e.ko = true
    } else if (move === 'blast') {
      const push = pushAway(origin, player.state, blocked ? 18 : 78, this.inBounds)
      e.push = push
      player.state = { ...player.state, x: push.x, y: push.y }
      f.cast = null
      f.stunUntil = now + 0.26
    } else if (!blocked && skill.stun) {
      f.stunUntil = Math.max(f.stunUntil, now + skill.stun)
      f.cast = null
      e.stun = true
    }
    return e
  }

  blink(state: MoveState, direction: Vec): Vec {
    let dx = direction.x
    let dy = direction.y
    let length = Math.hypot(dx, dy)
    if (!length) {
      dx = 0
      dy = 1
      length = 1
    }
    dx /= length
    dy /= length
    let landing = point(state)
    for (let step = 1; step <= DASH_DISTANCE; step++) {
      const candidate = { x: state.x + step * dx, y: state.y + step * dy }
      if (!this.inBounds(candidate)) break
      landing = candidate
    }
    state.x = landing.x
    state.y = landing.y
    state.dir = { x: dx, y: dy }
    return landing
  }

  act(
    players: Map<string, ArenaPlayer>,
    gid: string,
    move: unknown,
    direction: Vec | null = null,
    aimAt: Vec | null = null,
  ): Record<string, unknown> | null {
    const player = players.get(gid)
    if (
      typeof move !== 'string' ||
      !(MOVES as readonly string[]).includes(move) ||
      !player ||
      !this.inBounds(player.state)
    ) {
      return null
    }
    const f = player.fighter
    const now = mono()
    if (!f || f.raidResult || f.stunUntil > now) return null
    this.clearOrphanedClashes(players)
    const clash = this.clashFor(gid)
    if (!f.hp && !clash) return null
    if (clash) {
      if (clash.phase !== 'fight') {
        return move === 'ultimate' ? this.executeDuelist(players, clash, gid, now) : null
      }
      if (!f.hp || move !== 'slap') return null
      clash.hits[gid] = (clash.hits[gid] ?? 0) + 1
      const other = clash.a === gid ? clash.b : clash.a
      const origin = point(player.state!)
      const dest =
        other === this.bossId
          ? { x: this.boss!.x, y: this.boss!.y }
          : point(players.get(other)!.state!)
      delete f.cooldowns.slap
      return this.effect(gid, move, origin, dest, 'clash', other, {
        skin: f.skin,
        clashId: clash.id,
      })
    }
    if (
      (f.cooldowns[move] ?? 0) > now ||
      (f.pending && move === 'slap') ||
      (f.cast && move !== 'dodge') ||
      (move === 'dodge' && f.slowUntil > now) ||
      (f.mode === 'raid' && !this.wave)
    ) {
      return null
    }
    let cameFrom: Vec | null = null
    if (move === 'slap' && f.mode === 'pvp' && f.boostUntil > now) {
      cameFrom = this.reconnect(players, gid)
    }
    const origin = point(player.state!)
    const kit = KITS[f.skin]
    if (move === 'block') {
      f.cooldowns[move] = now + 3
      f.blockUntil = now + (kit.role === 'Tank' ? 1.55 : 1.15)
      return this.effect(gid, move, origin, origin, 'guard')
    }
    if (move === 'dodge') {
      f.cast = null
      f.pending = null
      f.dodgeUntil = now + 0.38
      if (f.dashSpent) {
        f.cooldowns[move] = now + DASH_RECHARGE_SECONDS
      }
      f.dashSpent = !f.dashSpent
      const dest = this.blink(player.state!, direction ?? player.state!.dir)
      const dash = this.effect(gid, move, origin, dest, 'dash', null, {
        skin: f.skin,
        dir: player.state!.dir,
      })
      if (f.mode === 'pvp') {
        this.dashSlash(players, gid, dash, now)
      }
      return dash
    }

    const skillKey = move as 'slap' | 'slipper' | 'meme' | 'ultimate'
    let skill = kit[skillKey]
    const duel = f.mode === 'pvp' && move === 'slap'
    if (duel) {
      skill = { ...skill, range: Math.max(skill.range, PVP_BLADE_RANGE) }
    }
    f.cooldowns[move] = now + skill.cd
    if (!skill.power) {
      const candidates = this.allies(players, gid, skill.range)
      candidates.sort((a, b) => {
        const fa = players.get(a)!.fighter!
        const fb = players.get(b)!.fighter!
        const ra = fa.hp / fa.maxHp
        const rb = fb.hp / fb.maxHp
        if (ra !== rb) return ra - rb
        const sa = a !== gid ? 1 : 0
        const sb = b !== gid ? 1 : 0
        if (sa !== sb) return sa - sb
        return a.localeCompare(b)
      })
      const target = candidates[0]
      return this.mend(players, gid, target, move, skill, now)
    }
    f.shieldUntil = 0
    let target: string | null = null
    let pos: Vec | null = null
    let bestDist = Infinity
    for (const [key, enemyPos] of this.enemies(players, gid)) {
      const d = distance(origin, enemyPos)
      if (d <= skill.range + (key === this.bossId ? 26 : 0) && d < bestDist) {
        bestDist = d
        target = key
        pos = enemyPos
      }
    }
    if (
      f.mode === 'roam' &&
      this.roomId === 'market' &&
      aimAt &&
      distance(origin, aimAt) <= skill.range + 12
    ) {
      pos = aimAt
    }
    if (
      f.mode === 'roam' &&
      !pos &&
      move === 'ultimate' &&
      skill.range &&
      skill.kind !== 'beam'
    ) {
      pos = aim(player.state!, null, { range: Math.min(skill.range, 64) })
    }
    const dest = aim(player.state!, pos, skill)
    if (move === 'ultimate') {
      const wind = skill.wind ?? 1.2
      f.cast = { origin, destination: dest, deadline: now + wind }
      f.dodgeUntil = 0
      f.blockUntil = 0
      const rival = f.mode === 'pvp' && f.rival ? players.get(f.rival) : undefined
      if (rival && rival.fighter) {
        rival.fighter.slowUntil = now + wind + ULT_SLOW_AFTER
        rival.fighter.dodgeUntil = 0
      }
      return this.effect(gid, move, origin, dest, 'charge', null, { skin: f.skin })
    }
    if (
      move === 'slap' &&
      target === this.bossId &&
      this.boss &&
      this.boss.stage === 'warning' &&
      this.boss.attack === 'sweep' &&
      this.boss.deadline - now <= 0.45
    ) {
      delete f.cooldowns[move]
      return this.beginClash(players, gid, this.bossId, now)
    }
    if (move === 'slap' && target && f.mode === 'pvp') {
      const rival = players.get(target)!.fighter!
      const pending = rival.pending
      if (pending && pending.target === gid && pending.deadline >= now) {
        return this.duelClash(players, gid, target, now)
      }
      f.pending = { target, origin, destination: dest, deadline: now + CLASH_WINDOW }
      const extra: Record<string, unknown> = { skin: f.skin, duel: true }
      if (cameFrom) {
        extra.pushes = { [gid]: origin }
        extra.flewFrom = cameFrom
      }
      return this.effect(gid, move, origin, dest, 'windup', target, extra)
    }
    if (target) {
      return this.strike(players, gid, target, move, skill, origin, dest, now)
    }
    return this.effect(gid, move, origin, dest, 'miss', null, {
      skin: f.skin,
      ...(duel ? { duel: true } : {}),
    })
  }

  reconnect(players: Map<string, ArenaPlayer>, gid: string): Vec | null {
    const player = players.get(gid)!
    const rivalId = player.fighter!.rival
    const rival = rivalId ? players.get(rivalId) : undefined
    if (
      !rival ||
      !rival.fighter ||
      !rival.fighter.hp ||
      this.clashFor(rivalId!)
    ) {
      return null
    }
    const a = point(player.state!)
    const b = point(rival.state!)
    const gap = distance(a, b)
    if (!(gap > RECONNECT_GAP && gap <= RECONNECT_RANGE)) return null
    const share = RECONNECT_GAP / gap
    const dest = { x: b.x + (a.x - b.x) * share, y: b.y + (a.y - b.y) * share }
    if (!this.inBounds(dest)) return null
    player.state = { ...player.state!, x: dest.x, y: dest.y }
    player.fighter!.boostUntil = 0
    player.fighter!.stunUntil = mono() + 0.12
    return a
  }

  dashSlash(
    players: Map<string, ArenaPlayer>,
    gid: string,
    dash: Record<string, unknown>,
    now: number,
  ) {
    const f = players.get(gid)!.fighter!
    const rivalId = f.rival
    const rival = rivalId ? players.get(rivalId) : undefined
    if (
      !rival ||
      !rival.fighter ||
      !rival.fighter.hp ||
      !rival.state ||
      this.clashFor(rivalId!) ||
      this.clashFor(gid)
    ) {
      return
    }
    const a = dash.origin as Vec
    const b = dash.destination as Vec
    const c = rival.state
    const dx = b.x - a.x
    const dy = b.y - a.y
    const lenSq = dx * dx + dy * dy || 1
    const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / lenSq))
    if (distance({ x: a.x + t * dx, y: a.y + t * dy }, c) > DASH_SLASH_REACH) return
    f.shieldUntil = 0
    const hit = this.strike(
      players,
      gid,
      rivalId!,
      'slap',
      { power: DASH_SLASH_DAMAGE },
      dash.origin as Vec,
      point(c),
      now,
    )
    dash.id = hit.id
    dash.target = rivalId
    dash.damage = hit.damage
    dash.heal = hit.heal ?? 0
    dash.slash = true
  }

  tickClashes(players: Map<string, ArenaPlayer>): Array<Record<string, unknown>> {
    const now = mono()
    const events: Array<Record<string, unknown>> = []
    this.clearOrphanedClashes(players)
    for (const [gid, p] of Array.from(players)) {
      const f = p.fighter
      if (!f || !f.pending || now < f.pending.deadline) continue
      const pending = f.pending
      f.pending = null
      const target = players.get(pending.target)
      if (
        target &&
        target.fighter &&
        target.fighter.hp > 0 &&
        f.hp > 0 &&
        f.stunUntil <= now &&
        f.rival === pending.target &&
        target.fighter.rival === gid &&
        p.state &&
        target.state &&
        distance(p.state, target.state) <= Math.max(KITS[f.skin].slap.range, PVP_BLADE_RANGE) + 8
      ) {
        events.push(
          this.strike(
            players,
            gid,
            pending.target,
            'slap',
            KITS[f.skin].slap,
            pending.origin,
            point(target.state),
            now,
          ),
        )
      } else {
        events.push(this.effect(gid, 'slap', pending.origin, pending.destination, 'miss', null, { skin: f.skin }))
      }
    }
    for (const [key, clash] of Array.from(this.clashes)) {
      if (clash.b !== this.bossId) {
        if (clash.phase !== 'fight' && now >= clash.deadline) {
          events.push(this.finishDuel(players, clash, now))
        }
        continue
      }
      if (now < clash.deadline) continue
      this.clashes.delete(key)
      const { a, b } = clash
      const aHits = clash.hits[a] ?? 0
      const bHits = Math.min(11, Math.floor((now - clash.started) / 0.24))
      const [winner, loser] = aHits > bHits ? [a, b] : [b, a]
      const origin =
        winner === this.bossId
          ? { x: this.boss!.x, y: this.boss!.y }
          : point(players.get(winner)!.state!)
      const destination =
        loser === this.bossId
          ? { x: this.boss!.x, y: this.boss!.y }
          : point(players.get(loser)!.state!)
      const power = loser === this.bossId ? 42 : CLASH_BREAK_DAMAGE
      const event = this.strike(players, winner, loser, 'slap', { power }, origin, destination, now)
      event.outcome = 'breakthrough'
      event.clashId = key
      events.push(event)
      if (this.boss && b === this.bossId && this.boss.hp > 0) {
        if (winner === a) {
          this.boss.knockDown(now, 1.25)
        } else {
          this.boss.stage = 'recover'
          this.boss.deadline = now + 0.85
        }
      }
    }
    return events
  }

  tickCasts(players: Map<string, ArenaPlayer>): Array<Record<string, unknown>> {
    const now = mono()
    const events: Array<Record<string, unknown>> = []
    for (const [gid, p] of players) {
      const f = p.fighter
      if (!f || !f.cast || now < f.cast.deadline) continue
      const cast = f.cast
      f.cast = null
      const skill = KITS[f.skin].ultimate
      events.push(this.effect(gid, 'ultimate', cast.origin, cast.destination, 'release', null, { skin: f.skin }))
      if (skill.heal || skill.shield) {
        for (const key of this.allies(players, gid, skill.radius ?? 0)) {
          events.push(this.mend(players, gid, key, 'ultimate', skill, now))
        }
      }
      for (const [key, dest] of this.enemies(players, gid)) {
        if (inBlast(cast, skill, dest, key === this.bossId ? 18 : 0)) {
          events.push(this.strike(players, gid, key, 'ultimate', skill, cast.origin, dest, now))
        }
      }
    }
    return events
  }

  tickBoss(players: Map<string, ArenaPlayer>): Array<Record<string, unknown>> {
    this.syncBoss(players)
    const boss = this.boss
    const now = mono()
    const dt = Math.min(0.18, now - this.lastTick)
    this.lastTick = now
    const events: Array<Record<string, unknown>> = []
    const living = new Map<string, ArenaPlayer>()
    for (const [gid, p] of players) {
      if (p.fighter && p.fighter.inRaid && p.fighter.hp > 0) living.set(gid, p)
    }
    for (const [key, mob] of this.pack) {
      if (living.size === 0) break
      const target = mob.advance(living, dt, now)
      if (target) {
        const p = living.get(target)!
        events.push(
          this.strike(players, key, target, 'slap', { power: mob.power }, point(mob), point(p.state!), now),
        )
        if (!p.fighter!.hp) living.delete(target)
      }
    }
    if (!boss || !boss.hp) {
      this.syncBoss(players)
      this.changed()
      return events
    }

    const hit = (gid: string, player: ArenaPlayer, damage: number, move: string) => {
      const f = player.fighter!
      if (!this.inBounds(player.state) || (move === 'slipper' && f.raidHitUntil > now)) return
      const e = this.strike(
        players,
        this.bossId,
        gid,
        move,
        { power: damage + 4 * boss.rank },
        { x: boss.x, y: boss.y },
        point(player.state!),
        now,
      )
      if (move === 'slipper' && (e.damage as number)) {
        f.raidHitUntil = now + 0.3
      }
      events.push(e)
    }

    const cast = (attack: string) => {
      const pos = { x: boss.x, y: boss.y }
      const move = ({ sweep: 'slap', orbs: 'meme', blast: 'blast' } as Record<string, string>)[attack]
      events.push(this.effect(this.bossId, move, pos, pos, 'miss', null, { radius: boss.blastRadius }))
    }

    boss.tick(players, now, hit, cast)
    this.syncBoss(players)
    this.changed()
    return events
  }

  respawn(player: ArenaPlayer, fighter: Fighter): MoveState | null {
    if (player.fighter !== fighter || fighter.mode !== 'pvp' || fighter.hp !== 0) return null
    let [x, y] = SPAWNS[(fighter.losses - 1) % SPAWNS.length]
    if (this.roomId === 'umtc-campus') {
      x += COMMONS.spawn.x - 400
      y += COMMONS.spawn.y - 310
    }
    fighter.hp = fighter.maxHp
    fighter.downUntil = 0
    fighter.stunUntil = 0
    fighter.blockUntil = 0
    fighter.dodgeUntil = 0
    fighter.shieldUntil = mono() + 1.8
    fighter.raidHitUntil = 0
    fighter.pending = null
    fighter.dashSpent = false
    fighter.wardUntil = 0
    fighter.cooldowns = 'ultimate' in fighter.cooldowns ? { ultimate: fighter.cooldowns.ultimate } : {}
    player.state = { x, y, dir: { x: 0, y: 1 } }
    this.changed()
    return player.state
  }
}
