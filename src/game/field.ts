import { useLayoutEffect, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import rules from '../../backend/app/field.json'
import { KITS } from './arena'
import type { ArenaEffect, Fighter } from './arena'
import { stepMove } from './physics'
import type { RoomDef, Vec } from './types'

export type FieldMove = 'slap' | 'slipper'
type Hit = Vec & { hp: number; since: number; until: number; members: string[] }
type Pack = Record<number, Hit>
type Attack = { index: number; attacker: string; skin: number; move: FieldMove; damage: number; origin: Vec }
export type FieldMessage = { fromSkill?:boolean; at: number; seq: number; hits: Pack } & Partial<Attack>
const sites: Record<string, number[][]> = rules.spawns
const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y)
const xpCost = (level: number) => 80 + 20 * (level - 1)
export function rank(total: number, skin = 0) {
  let level = 1
  while (total >= xpCost(level)) {
    total -= xpCost(level)
    level++
  }
  return { level, progress: total, goal: xpCost(level), maxHp: (KITS[skin].hp ?? 100) + 10 * (level - 1) }
}

export function patrol(spawn: number[], i: number, now: number) {
  const t = ((now % rules.period) * Math.PI * 2) / rules.period + i * 2.4
  return { x: spawn[1] + 22 * Math.sin(t), y: spawn[2] + 13 * Math.sin(2 * t) }
}

function population(room: string, pack: Pack, now: number) {
  return (sites[room] ?? []).flatMap((spawn, i) => {
    const active = pack[i]?.until > now ? pack[i] : undefined
    if (active?.hp === 0) return []
    const spec = rules.species[spawn[0]]
    const position = active ?? patrol(spawn, i, now)
    const age = active ? now - active.since : 0
    return [
      {
        i,
        kind: spawn[0],
        spec,
        x: position.x,
        y: position.y,
        hp: active?.hp ?? spec.hp,
        warn: active ? (age % rules.counter) / rules.counter : 0,
      },
    ]
  })
}
export type Monster = ReturnType<typeof population>[number]

export function useField(
  room: RoomDef,
  name: string,
  skin: number,
  enabled: boolean,
  pos: MutableRefObject<Vec>,
  dir: MutableRefObject<Vec>,
  target: MutableRefObject<Vec | null>,
  listener: MutableRefObject<((p: FieldMessage | null, id: string) => void) | null>,
  send: (i: number, m: FieldMove) => boolean,
) {
  const key = 'guildbound:field:' + name
  const [xp, setXp] = useState(() => {
    try {
      const n = Number(localStorage.getItem(key))
      return Number.isSafeInteger(n) && n >= 0 && n <= 1e9 ? n : 0
    } catch {
      return 0
    }
  })
  const xpRef = useRef(xp)
  const stats = rank(xp, skin)
  const [hp, setHp] = useState(stats.maxHp)
  const life = useRef(hp)
  const previousSkin = useRef(skin)
  useLayoutEffect(() => {
    if (previousSkin.current === skin) return
    const previousMax = rank(xp, previousSkin.current).maxHp
    previousSkin.current = skin
    // Carry the remaining health fraction across wardrobe changes.
    life.current = Math.max(1, Math.floor(life.current * stats.maxHp / previousMax))
    setHp(life.current)
  }, [skin, xp, stats.maxHp])
  const [effects, setEffects] = useState<ArenaEffect[]>([])
  const effectScope = useRef(room.id)
  const seq = useRef(0)
  const notice = useRef({ text: '', end: 0 })
  const lastDamage = useRef(0)
  const ready = useRef({ slap: 0, slipper: 0, dodge: 0 })
  const dash = useRef(0)
  const secondDash = useRef(false)
  const active = enabled && !!sites[room.id]
  const network = useRef({ clock: 0, self: 'me', seq: -1 })
  const saves = useRef<Record<string, Pack>>({})
  const pack = () => saves.current[room.id] ?? {}
  const time = () => Date.now() + network.current.clock
  const [now, paint] = useState(Date.now)
  const say = (text: string, ms = 1200) => {
    notice.current = { text, end: time() + ms }
  }
  const fx = (effect: Omit<ArenaEffect, 'id'>) => {
    const event = { ...effect, id: --seq.current }
    setEffects((prev) => [...prev, event].slice(-16))
  }
  const receive = (packet: FieldMessage | null, self: string) => {
    if (!packet) {
      network.current = { clock: 0, self: 'me', seq: -1 }
      delete saves.current[room.id]
      return
    }
    const { index, attacker, origin, damage, move } = packet
    if (!sites[room.id]) return
    const state = network.current
    if (index === undefined) {
      network.current = { clock: packet.at - Date.now(), self, seq: packet.seq }
    } else if (packet.seq <= state.seq) return
    else state.seq = packet.seq
    saves.current[room.id] = packet.hits
    paint(time())
    if (index === undefined || !attacker || !origin || !move || !damage) return
    const hit = packet.hits[index]
    if (!hit) return
    if (active && !packet.fromSkill)
      fx({
        attacker,
        origin,
        damage,
        move,
        skin: packet.skin,
        outcome: 'hit',
        target: 'mob' + index,
        destination: { x: hit.x, y: hit.y },
        ko: !hit.hp,
      })
    if (!hit.hp && hit.members.includes(self)) {
      const gain = rules.species[sites[room.id][index][0]].xp
      const before = rank(xpRef.current, skin)
      xpRef.current += gain
      const after = rank(xpRef.current, skin)
      setXp(xpRef.current)
      try {
        localStorage.setItem(key, String(xpRef.current))
      } catch {
        /* session only */
      }
      if (before.level !== after.level) {
        life.current = after.maxHp
        setHp(life.current)
        say('✦ Level ' + after.level + ' · +10 HP · +' + gain + ' XP', 2500)
      } else say('+' + gain + ' XP', 1600)
    }
  }
  listener.current = receive
  useLayoutEffect(() => {
    network.current = { clock: 0, self: 'me', seq: -1 }
    notice.current.end = 0
    paint(Date.now())
  }, [room.id])
  useLayoutEffect(() => {
    effectScope.current = room.id
    setEffects([])
  }, [room.id, enabled])
  useLayoutEffect(() => {
    if (!effects.length) return
    const timer = setTimeout(() => setEffects([]), 1800)
    return () => clearTimeout(timer)
  }, [effects])
  const tick = (fighter?:Fighter) => {
    if (!active) return
    const at = time()
    if (at - now >= 65 || at < now) paint(at)
    for (const m of population(room.id, pack(), at)) {
      const hit = pack()[m.i]
      if (!hit || !hit.members.includes(network.current.self) || hit.until <= at) continue
      const elapsed = at - hit.since
      if (
        elapsed < rules.counter ||
        elapsed % rules.counter > 180 ||
        at - lastDamage.current < 600 ||
        at - dash.current < 260 ||
        distance(m, pos.current) > m.spec.radius
      )
        continue
      lastDamage.current = at
      const nowMs = performance.now()
      if (fighter && (fighter.dodgeUntil > nowMs || fighter.shieldUntil > nowMs)) continue
      const damage = Math.ceil((18 + 8 * m.kind) * (fighter && fighter.blockUntil > nowMs ? (KITS[skin].role === 'Tank' ? .18 : .35) : 1))
      life.current -= damage
      target.current = null
      fx({
        attacker: 'mob' + m.i,
        target: network.current.self,
        origin: { x: m.x, y: m.y },
        destination: { ...pos.current },
        move: 'slap',
        damage,
        outcome: 'hit',
        ko: false,
      })
      if (life.current <= 0) {
        pos.current = { ...room.spawn }
        life.current = stats.maxHp
        say('Knocked out · Back at spawn', 2000)
      } else {
        const d = distance(pos.current, m) || 1
        const dx = (pos.current.x - m.x) / d,
          dy = (pos.current.y - m.y) / d
        for (let j = 0; j < 8; j++) pos.current = stepMove(pos.current, dx * 4, dy * 4, room)
      }
      setHp(life.current)
    }
    if (life.current < stats.maxHp && at - lastDamage.current > 5000) {
      life.current = Math.min(stats.maxHp, life.current + 10)
      lastDamage.current = at - 4000
      setHp(life.current)
    }
  }

  const act = (move: FieldMove | 'dodge', aim?: Vec, index?: number) => {
    const at = time()
    if (!active || at < ready.current[move]) return
    const origin = { ...pos.current }
    if (move === 'dodge') {
      const v = aim ?? dir.current
      if (!v.x && !v.y) return
      const usedBoth = secondDash.current && at - dash.current < 500
      secondDash.current = !usedBoth
      ready.current.dodge = at + (usedBoth ? 500 : 95)
      dash.current = at
      dir.current = v
      target.current = null
      for (let j = 0; j < 18; j++) pos.current = stepMove(pos.current, v.x * 4, v.y * 4, room)
      fx({
        attacker: network.current.self,
        move,
        skin,
        origin,
        destination: { ...pos.current },
        dir: v,
        damage: 0,
        target: null,
        ko: false,
        outcome: 'dash',
      })
      return
    }
    const mobs = population(room.id, pack(), at)
    const nearest = mobs
      .filter((m) => index == null || m.i === index)
      .sort((a, b) => distance(origin, a) - distance(origin, b))[0]
    const skill = KITS[skin][move]
    if (!nearest || distance(origin, nearest) > Math.max(72, skill.range)) {
      if (notice.current.end < at)
        say(move === 'slap' ? 'Move closer or use ' + KITS[skin].slipper.name : 'Move closer', 850)
      return
    }
    const { i, x, y } = nearest
    const d = distance(origin, nearest)
    if (d) dir.current = { x: (x - origin.x) / d, y: (y - origin.y) / d }
    const ranged = move === 'slipper'
    ready.current[move] = at + (ranged ? rules.shot : rules.swipe)
    if (send(i, move)) return
    // Local play, including the cold start of the multiplayer service.
    const damage = Math.min(nearest.hp, skill.power + (ranged ? 10 : 0))
    const hp = nearest.hp - damage
    const prev = pack()[i]
    const hit = {
      x,
      y,
      hp,
      since: prev?.until > at ? prev.since : at,
      until: at + (hp ? rules.reset : rules.respawn),
      members: ['me'],
    }
    receive(
      {
        seq: network.current.seq + 1,
        at,
        index: i,
        hits: { ...pack(), [i]: hit },
        move,
        skin,
        attacker: 'me',
        origin,
        damage,
      },
      'me',
    )
  }
  return {
    heal: (amount:number) => {
      life.current = Math.min(stats.maxHp, life.current + amount)
      setHp(life.current)
    },
    active,
    ...stats,
    hp,
    now,
    ready: ready.current,
    effects: effectScope.current === room.id ? effects : [],
    tick,
    act,
    mobs: active ? population(room.id, pack(), now) : [],
    message: notice.current.end > now ? notice.current.text : '',
  }
}
export type Field = ReturnType<typeof useField>
