import http from 'node:http'
import crypto from 'node:crypto'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { WebSocket, WebSocketServer } from 'ws'
import { EMOTE_INTERVAL, validEmote } from './server/emotes.ts'
import { NeighborhoodEvent } from './server/neighborhood.ts'
import { ARENA_ROOM, RESPAWN_SECONDS, Arena, Fighter, newFighter } from './server/arena.ts'
import type { ArenaPlayer } from './server/arena.ts'
import { FINAL_WAVE, FLOORS, ROSTERS } from './server/waves.ts'
import { COMMONS, Field, RULES, clock } from './server/field.ts'
import { mono } from './server/boss.ts'
import type { MoveState } from './server/kits.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 3000)
const IS_PROD = process.env.NODE_ENV === 'production'

// --- Config -----------------------------------------------------------------

const WORLD_W = 800
const WORLD_H = 500
const ROOM_IDS = new Set(['umtc-campus', 'volcano', 'ice', ARENA_ROOM])
const MAX_PLAYERS_PER_ROOM = 30
const MAX_MESSAGE_CHARS = 256
const MIN_UPDATE_INTERVAL = 1 / 30
const MAX_SIGNAL_CHARS = 8000
const SIGNAL_LIMIT = 100
const SIGNAL_WINDOW = 5.0
const PING = '{"type":"ping"}'
const SKIN_COUNT = 8
const MAX_NAME_CHARS = 16
const IDLE_TIMEOUT_MS = Number(process.env.IDLE_TIMEOUT || 30) * 1000
const MAX_STRIKES = 20

const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS ?? 'http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173,https://guild-bound.vercel.app')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
)

function originAllowed(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return true
  if (ALLOWED_ORIGINS.has(origin)) return true
  if (!host) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

// --- Validation -------------------------------------------------------------

function cleanSkin(raw: string | null): number {
  if (raw === null) return 0
  const n = Number(raw)
  return Number.isInteger(n) && n >= 0 && n < SKIN_COUNT ? n : 0
}

function cleanName(raw: string | null): string | null {
  if (!raw) return null
  const stripped = Array.from(raw)
    .filter((ch) => {
      const code = ch.charCodeAt(0)
      return code >= 0x20 && code !== 0x7f
    })
    .join('')
    .split(/\s+/)
    .join(' ')
    .trim()
    .slice(0, MAX_NAME_CHARS)
    .trim()
  return stripped || null
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

function parseMove(raw: string, roomId: string): MoveState | null {
  if (raw.length > MAX_MESSAGE_CHARS) return null
  let msg: Record<string, unknown>
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    msg = parsed as Record<string, unknown>
  } catch {
    return null
  }
  if (msg.type !== 'move') return null
  const direction = msg.dir
  if (!direction || typeof direction !== 'object' || Array.isArray(direction)) return null
  const d = direction as Record<string, unknown>
  const { x, y } = msg
  const { x: dx, y: dy } = d
  if (!isFiniteNumber(x) || !isFiniteNumber(y) || !isFiniteNumber(dx) || !isFiniteNumber(dy)) {
    return null
  }
  const width = roomId === 'umtc-campus' ? COMMONS.width : WORLD_W
  const height = roomId === 'umtc-campus' ? COMMONS.height : WORLD_H
  if (x < 0 || x > width || y < 0 || y > height) return null
  if (Math.abs(dx) > 1.01 || Math.abs(dy) > 1.01) return null
  return { x, y, dir: { x: dx, y: dy } }
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload))
  }
}

// --- Connection Management --------------------------------------------------

interface Player extends ArenaPlayer {
  ws: WebSocket
  name: string
  outfit: number
  weapon: number
  shield: number
  lastUpdate: number
  lastEmote: number
  lastEventClaim: number
  lastArenaToggle: number
  ultimateUntil: number
  lastArenaAction: number
  dashId: number | null
  sigWindow: number
  sigCount: number
}

class ConnectionManager {
  rooms = new Map<string, Map<string, Player>>()

  add(roomId: string, ws: WebSocket, name: string | null, skin = 0): [string, Player] | null {
    let room = this.rooms.get(roomId)
    if (!room) {
      room = new Map()
      this.rooms.set(roomId, room)
    }
    if (room.size >= MAX_PLAYERS_PER_ROOM) {
      if (room.size === 0) this.rooms.delete(roomId)
      return null
    }
    const guestId = `Guest-${crypto.randomBytes(4).toString('hex')}`
    const player: Player = {
      ws,
      name: name ?? guestId,
      skin,
      state: null,
      outfit: 0,
      weapon: -1,
      shield: -1,
      fieldReady: {},
      lastUpdate: 0,
      lastEmote: -EMOTE_INTERVAL,
      lastEventClaim: -1,
      fighter: null,
      lastArenaToggle: -10,
      ultimateUntil: 0,
      lastArenaAction: -10,
      dashId: null,
      raidKey: '',
      sigWindow: 0,
      sigCount: 0,
    }
    room.set(guestId, player)
    return [guestId, player]
  }

  remove(roomId: string, guestId: string) {
    const room = this.rooms.get(roomId)
    if (!room) return
    room.delete(guestId)
    if (room.size === 0) this.rooms.delete(roomId)
  }

  count(roomId: string): number {
    return this.rooms.get(roomId)?.size ?? 0
  }

  snapshot(roomId: string, exclude: string) {
    const room = this.rooms.get(roomId)
    if (!room) return []
    const list: Array<Record<string, unknown>> = []
    for (const [gid, p] of room) {
      if (gid !== exclude && p.state !== null) {
        list.push({
          guest_id: gid,
          name: p.name,
          skin: p.skin,
          outfit: p.outfit,
          weapon: p.weapon,
          shield: p.shield,
          ...p.state,
        })
      }
    }
    return list
  }

  broadcast(roomId: string, message: unknown, exclude?: string) {
    const room = this.rooms.get(roomId)
    if (!room) return
    const encoded = JSON.stringify(message)
    for (const [gid, p] of Array.from(room)) {
      if (gid === exclude) continue
      try {
        if (p.ws.readyState === WebSocket.OPEN) {
          p.ws.send(encoded)
        }
      } catch {
        this.remove(roomId, gid)
      }
    }
  }
}

const manager = new ConnectionManager()
const neighborhood = new NeighborhoodEvent()
const fields = new Map<string, Field>()
for (const room of Object.keys(RULES.spawns)) {
  fields.set(room, new Field(room))
}
const arenas = new Map<string, Arena>()
for (const room of Object.keys(ROSTERS)) {
  arenas.set(room, new Arena(room, fields.get(room)))
}

function getRoom(roomId: string): Map<string, Player> {
  return manager.rooms.get(roomId) ?? new Map()
}

function broadcastArena(arena: Arena) {
  manager.broadcast(arena.roomId, {
    type: 'arena_state',
    arena: arena.snapshot(getRoom(arena.roomId)),
  })
}

function broadcastNeighborhood() {
  const message = { type: 'neighborhood_event', event: neighborhood.snapshot() }
  for (const roomId of Array.from(manager.rooms.keys())) {
    manager.broadcast(roomId, message)
  }
}

function scheduleRespawn(arena: Arena, guestId: string, player: Player, fighter: Fighter) {
  const roomId = arena.roomId
  setTimeout(() => {
    if (manager.rooms.get(roomId)?.get(guestId) !== player) return
    const state = arena.respawn(player, fighter)
    if (!state) return
    try {
      sendJson(player.ws, { type: 'arena_respawn', x: state.x, y: state.y })
    } catch {
      /* socket may be closing */
    }
    if (ROOM_IDS.has(roomId)) {
      manager.broadcast(
        roomId,
        {
          type: 'player_update',
          guest_id: guestId,
          name: player.name,
          skin: player.skin,
          outfit: player.outfit,
          weapon: player.weapon,
          shield: player.shield,
          data: state,
        },
        guestId,
      )
    }
    broadcastArena(arena)
  }, RESPAWN_SECONDS * 1000)
}

function handleCombat(roomId: string, guestId: string, player: Player, packet: Record<string, unknown>) {
  const arena = arenas.get(roomId)
  if (!arena) return
  const now = mono()
  if (packet.type === 'arena_join') {
    const join = packet.join
    const mode = typeof packet.mode === 'string' ? packet.mode : 'pvp'
    if (mode !== 'pvp' && mode !== 'raid') return
    if (join === true) {
      const skin = packet.skin === undefined ? player.skin : packet.skin
      if (typeof skin !== 'number' || !Number.isInteger(skin) || skin < 0 || skin >= SKIN_COUNT) {
        return
      }
      const room = getRoom(roomId)
      if (mode === 'raid') {
        if (!arena.joinRaid(room, player, skin)) {
          sendJson(player.ws, { type: 'arena_state', arena: arena.snapshot(room) })
          return
        }
      } else if (
        player.fighter &&
        player.fighter.mode === 'roam' &&
        arena.inBounds(player.state) &&
        now - player.lastArenaToggle >= 0.25
      ) {
        player.fighter = newFighter(mode, skin)
      } else {
        return
      }
      player.fighter!.cooldowns.ultimate = player.ultimateUntil
      player.lastArenaToggle = now
      arena.changed()
      broadcastArena(arena)
    } else if (join === false && player.fighter && player.fighter.mode !== 'roam') {
      player.fighter = newFighter('roam', player.skin)
      player.fighter.cooldowns.ultimate = player.ultimateUntil
      player.lastArenaToggle = now
      arena.changed()
      broadcastArena(arena)
    } else {
      sendJson(player.ws, { type: 'arena_state', arena: arena.snapshot(getRoom(roomId)) })
    }
    return
  }

  const clash = arena.clashFor(guestId)
  const canBurst =
    now - player.lastArenaAction >= 0.09 ||
    (packet.move === 'ultimate' && clash && clash.phase === 'execute' && clash.winner === guestId) ||
    (packet.move === 'dodge' && player.fighter && player.fighter.dashSpent)
  if (!canBurst) return

  let direction: { x: number; y: number } | null = null
  if (packet.move === 'dodge' && packet.dir !== undefined && packet.dir !== null) {
    if (typeof packet.dir !== 'object' || Array.isArray(packet.dir)) return
    const d = packet.dir as Record<string, unknown>
    if (
      !isFiniteNumber(d.x) ||
      !isFiniteNumber(d.y) ||
      Math.abs(d.x) > 1.01 ||
      Math.abs(d.y) > 1.01
    ) {
      return
    }
    direction = { x: d.x, y: d.y }
  }
  player.lastArenaAction = now
  const players = getRoom(roomId)
  let aimAt: { x: number; y: number } | null = null
  if (packet.aimAt && typeof packet.aimAt === 'object' && !Array.isArray(packet.aimAt)) {
    const a = packet.aimAt as Record<string, unknown>
    if (isFiniteNumber(a.x) && isFiniteNumber(a.y) && arena.inBounds({ x: a.x, y: a.y })) {
      aimAt = { x: a.x, y: a.y }
    }
  }
  const effect = arena.act(players, guestId, packet.move, direction, aimAt)
  if (!effect) return
  if (effect.outcome === 'dash' && direction !== null) {
    player.dashId = effect.id as number
  }
  if (effect.outcome === 'charge' && player.fighter) {
    player.ultimateUntil = player.fighter.cooldowns.ultimate ?? 0
  }
  if (effect.ko && typeof effect.target === 'string') {
    const target = players.get(effect.target)
    if (target && target.fighter && target.fighter.mode === 'pvp') {
      scheduleRespawn(arena, effect.target, target, target.fighter)
    }
  }
  manager.broadcast(roomId, { type: 'arena_effect', effect })
  broadcastArena(arena)
}

// --- Server Boss Loop (10 Hz) -----------------------------------------------

for (const arena of arenas.values()) {
  const roomId = arena.roomId
  setInterval(() => {
    const players = getRoom(roomId)
    if (players.size === 0 && !arena.wave) return
    const wasActive = Boolean(arena.wave)
    arena.syncBoss(players)
    const active = Boolean(arena.wave)
    const events = arena.tickClashes(players)
    events.push(...arena.tickCasts(players))
    let charging = false
    for (const p of players.values()) {
      if (p.fighter && (p.fighter.cast || p.fighter.pending)) {
        charging = true
        break
      }
    }
    if (!(active || events.length > 0 || charging || arena.clashes.size > 0 || (wasActive && !active))) {
      return
    }
    events.push(...arena.tickBoss(players))
    for (const effect of events) {
      if (effect.ko && typeof effect.target === 'string') {
        const target = players.get(effect.target)
        if (target && target.fighter && target.fighter.mode === 'pvp') {
          scheduleRespawn(arena, effect.target, target, target.fighter)
        }
      }
      manager.broadcast(roomId, { type: 'arena_effect', effect })
    }
    broadcastArena(arena)
  }, 100)
}

// --- Room Socket (/ws/:roomId) ----------------------------------------------

function handleRoomSocket(ws: WebSocket, roomId: string, params: URLSearchParams) {
  if (!ROOM_IDS.has(roomId)) {
    ws.close(1008)
    return
  }
  const joined = manager.add(roomId, ws, cleanName(params.get('name')), cleanSkin(params.get('skin')))
  if (!joined) {
    ws.close(1008)
    return
  }
  const [guestId, player] = joined
  player.fighter = newFighter('roam', player.skin)
  const profile = params.get('raidKey') ?? ''
  player.raidKey =
    profile.length === 32 && /^[a-zA-Z0-9]+$/.test(profile)
      ? 'id:' + profile
      : 'name:' + player.name.toLowerCase()

  const arena = arenas.get(roomId)
  const meadow = fields.get(roomId)

  let idleTimer: ReturnType<typeof setTimeout> | undefined
  const resetIdle = () => {
    clearTimeout(idleTimer)
    idleTimer = setTimeout(() => ws.close(1001), IDLE_TIMEOUT_MS)
  }
  resetIdle()

  sendJson(ws, {
    type: 'welcome',
    guest_id: guestId,
    name: player.name,
    skin: player.skin,
    room_id: roomId,
    online_count: manager.count(roomId),
    players: manager.snapshot(roomId, guestId),
    neighborhood_event: neighborhood.snapshot(),
    field: meadow ? meadow.snapshot(clock()) : null,
    arena: arena ? arena.snapshot(getRoom(roomId)) : null,
  })
  manager.broadcast(
    roomId,
    {
      type: 'player_joined',
      guest_id: guestId,
      name: player.name,
      skin: player.skin,
      online_count: manager.count(roomId),
    },
    guestId,
  )

  let strikes = 0
  ws.on('message', (data) => {
    resetIdle()
    const raw = typeof data === 'string' ? data : data.toString('utf8')
    if (raw === PING) {
      sendJson(ws, { type: 'neighborhood_event', event: neighborhood.snapshot() })
      if (arena) {
        sendJson(ws, { type: 'arena_state', arena: arena.snapshot(getRoom(roomId)) })
      }
      return
    }

    let packet: Record<string, unknown> | null = null
    if (raw.length <= MAX_MESSAGE_CHARS) {
      try {
        const parsed = JSON.parse(raw)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          packet = parsed as Record<string, unknown>
        }
      } catch {
        packet = null
      }
      if (packet) {
        if (packet.type === 'field_attack') {
          if (meadow && player.fighter && !player.fighter.cast && player.fighter.stunUntil <= mono()) {
            const event = meadow.attack(guestId, player, packet, clock())
            if (event) manager.broadcast(roomId, { type: 'field_hit', field: event })
          }
          return
        }
        if (packet.type === 'arena_join' || packet.type === 'arena_action') {
          handleCombat(roomId, guestId, player, packet)
          return
        }
        if (packet.type === 'neighborhood_claim') {
          const now = mono()
          if (now - player.lastEventClaim < 0.35) return
          player.lastEventClaim = now
          if (neighborhood.claim(packet.slot, packet.item, roomId, player.state)) {
            sendJson(ws, { type: 'neighborhood_claimed', slot: packet.slot, id: packet.item })
            broadcastNeighborhood()
          } else {
            sendJson(ws, { type: 'neighborhood_event', event: neighborhood.snapshot() })
          }
          return
        }
        if (packet.type === 'emote') {
          const key = validEmote(packet)
          const now = mono()
          if (key !== null && now - player.lastEmote >= EMOTE_INTERVAL) {
            player.lastEmote = now
            manager.broadcast(roomId, { type: 'emote', guest_id: guestId, emote: key }, guestId)
          }
          return
        }
      }
    }

    if (raw.startsWith('{"type":"signal"')) {
      const now = mono()
      if (now - player.sigWindow > SIGNAL_WINDOW) {
        player.sigWindow = now
        player.sigCount = 0
      }
      player.sigCount += 1
      if (raw.length > MAX_SIGNAL_CHARS || player.sigCount > SIGNAL_LIMIT) return
      let msg: Record<string, unknown>
      try {
        msg = JSON.parse(raw)
      } catch {
        return
      }
      const to = msg.to
      const signalData = msg.data
      const target = typeof to === 'string' ? getRoom(roomId).get(to) : undefined
      if (!target || to === guestId || !signalData || typeof signalData !== 'object') return
      try {
        sendJson(target.ws, { type: 'signal', from: guestId, data: signalData })
      } catch {
        /* target gone */
      }
      return
    }

    const now = mono()
    if (now - player.lastUpdate < MIN_UPDATE_INTERVAL) return
    const state = parseMove(raw, roomId)
    if (!state) {
      strikes += 1
      if (strikes >= MAX_STRIKES) ws.close(1008)
      return
    }
    if (player.dashId !== null && packet?.dashId !== player.dashId) return
    if (
      player.fighter &&
      (player.fighter.hp <= 0 ||
        player.fighter.raidResult ||
        player.fighter.stunUntil > now ||
        player.fighter.cast ||
        arena?.clashFor(guestId))
    ) {
      return
    }
    if (arena && !arena.inBounds(state)) return
    if (typeof packet?.outfit === 'number' && Number.isInteger(packet.outfit) && packet.outfit >= 0 && packet.outfit <= 2) {
      player.outfit = packet.outfit
    }
    if (typeof packet?.weapon === 'number' && Number.isInteger(packet.weapon) && packet.weapon >= -1 && packet.weapon < 22) {
      player.weapon = packet.weapon
    }
    if (typeof packet?.shield === 'number' && Number.isInteger(packet.shield) && packet.shield >= -1 && packet.shield < 9) {
      player.shield = packet.shield
    }
    if (
      player.fighter &&
      player.fighter.mode === 'roam' &&
      typeof packet?.skin === 'number' &&
      Number.isInteger(packet.skin) &&
      packet.skin >= 0 &&
      packet.skin < SKIN_COUNT &&
      player.skin !== packet.skin
    ) {
      player.skin = packet.skin
      player.fighter.equip(player.skin)
      arena?.changed()
      if (arena) broadcastArena(arena)
    }
    player.lastUpdate = now
    player.state = state
    manager.broadcast(
      roomId,
      {
        type: 'player_update',
        guest_id: guestId,
        name: player.name,
        skin: player.skin,
        outfit: player.outfit,
        weapon: player.weapon,
        shield: player.shield,
        data: state,
      },
      guestId,
    )
  })

  ws.on('close', () => {
    clearTimeout(idleTimer)
    const wasFighter = player.fighter !== null
    player.fighter = null
    manager.remove(roomId, guestId)
    if (wasFighter && arena) {
      arena.changed()
      broadcastArena(arena)
    }
    manager.broadcast(roomId, {
      type: 'player_left',
      guest_id: guestId,
      online_count: manager.count(roomId),
    })
  })
}

// --- Plaza Socket (/plaza/:zone) --------------------------------------------

const plazaRooms: Record<string, Map<WebSocket, Record<string, unknown>>> = {
  garden: new Map(),
  market: new Map(),
}

function appearance(msg: Record<string, unknown>, garden: boolean) {
  const bounded = (key: string, low: number, high: number) => {
    const n = msg[key]
    return typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 10000
      ? Math.max(low, Math.min(high, n))
      : low
  }
  const rawName = garden ? 'Visitor' : String(msg.name ?? 'Cat')
  const name = Array.from(rawName)
    .filter((ch) => {
      const code = ch.charCodeAt(0)
      return code >= 0x20 && code !== 0x7f
    })
    .join('')
    .slice(0, 16)
  return {
    name,
    weapon: 'weapon' in msg ? Math.trunc(bounded('weapon', -1, 21)) : -1,
    shield: 'shield' in msg ? Math.trunc(bounded('shield', -1, 8)) : -1,
    skin: Math.trunc(bounded('skin', 0, 7)),
    outfit: Math.trunc(bounded('outfit', 0, 2)),
    hair: Math.trunc(bounded('hair', 0, 3)),
    accessory: Math.trunc(bounded('accessory', 0, 3)),
    x: bounded('x', 0, 800),
    y: bounded('y', 0, 500),
    dx: bounded('dx', -1, 1),
    dy: bounded('dy', -1, 1),
  }
}

function broadcastPlaza(peers: Map<WebSocket, Record<string, unknown>>, sender: WebSocket, message: unknown) {
  const encoded = JSON.stringify(message)
  for (const peer of Array.from(peers.keys())) {
    if (peer === sender) continue
    try {
      if (peer.readyState === WebSocket.OPEN) peer.send(encoded)
    } catch {
      /* ignore dead peers */
    }
  }
}

function handlePlazaSocket(ws: WebSocket, zone: string) {
  const peers = plazaRooms[zone]
  if (!peers) {
    ws.close(1008)
    return
  }
  const garden = zone === 'garden'
  const arena = arenas.get(zone)
  const [left, top, right, bottom] = FLOORS[zone]
  let first = true
  let uid: string | null = null
  let player: Player | null = null
  let last = 0

  let idleTimer: ReturnType<typeof setTimeout> | undefined
  const resetIdle = () => {
    clearTimeout(idleTimer)
    idleTimer = setTimeout(() => ws.close(1001), first ? 8000 : 30000)
  }
  resetIdle()

  ws.on('message', (data) => {
    resetIdle()
    const raw = typeof data === 'string' ? data : data.toString('utf8')
    if (raw.length > 500) {
      ws.close()
      return
    }
    let msg: Record<string, unknown>
    try {
      const parsed = JSON.parse(raw)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        ws.close()
        return
      }
      msg = parsed as Record<string, unknown>
    } catch {
      ws.close()
      return
    }
    const now = mono()
    if ('type' in msg) {
      if (!first && arena && player && uid && (msg.type === 'arena_join' || msg.type === 'arena_action')) {
        handleCombat(zone, uid, player, msg)
      }
      return
    }
    if (now - last < 0.065) return
    last = now
    const state = appearance(msg, garden) as Record<string, unknown> & {
      x: number
      y: number
      dx: number
      dy: number
      skin: number
    }
    const valid = arena
      ? arena.inBounds(state)
      : left <= state.x && state.x <= right && top <= state.y && state.y <= bottom
    if (!valid) {
      if (first) ws.close()
      return
    }
    if (first) {
      if (peers.size >= 30) {
        ws.close()
        return
      }
      const hello: Record<string, unknown> = { players: Array.from(peers.values()) }
      if (garden) {
        uid = 'Visitor-' + crypto.randomBytes(4).toString('hex')
      } else {
        const joined = manager.add(zone, ws, null)
        if (!joined) {
          ws.close()
          return
        }
        uid = joined[0]
        player = joined[1]
        const key = msg.raidKey
        player.raidKey = typeof key === 'string' && key.length === 32 ? key : uid
        player.fighter = newFighter('roam', state.skin)
        player.skin = state.skin
        hello.arena = arena!.snapshot(getRoom(zone))
      }
      sendJson(ws, { ...hello, self: uid })
      first = false
    }
    if (arena && player && uid && player.fighter) {
      const f = player.fighter
      if (!f.hp || f.cast || f.raidResult || f.stunUntil > now || arena.clashFor(uid)) return
      if (f.mode === 'roam' && player.skin !== state.skin) {
        player.skin = state.skin
        f.equip(player.skin)
        arena.changed()
        broadcastArena(arena)
      }
      player.state = { x: state.x, y: state.y, dir: { x: state.dx, y: state.dy } }
    }
    state.id = uid
    peers.set(ws, state)
    broadcastPlaza(peers, ws, state)
  })

  ws.on('close', () => {
    clearTimeout(idleTimer)
    if (arena && uid) {
      manager.remove(zone, uid)
      arena.changed()
      broadcastArena(arena)
    }
    if (peers.delete(ws)) {
      broadcastPlaza(peers, ws, { leave: uid })
    }
  })
}

// --- Express + HTTP + WebSocket Upgrade + Vite Middleware -------------------

async function start() {
  const app = express()

  app.get('/health', (_req, res) => {
    res.json({
      status: 'healthy',
      waves: FINAL_WAVE,
      combatZones: Object.keys(ROSTERS).length,
      revision: (process.env.RENDER_GIT_COMMIT ?? 'local').slice(0, 8),
    })
  })

  if (IS_PROD && fs.existsSync(path.resolve(__dirname, 'dist'))) {
    const distDir = path.resolve(__dirname, 'dist')
    app.use(express.static(distDir))
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'))
    })
  } else {
    const { createServer: createViteServer } = await import('vite')
    const vite = await createViteServer({
      server: { middlewareMode: true, host: '0.0.0.0', port: PORT, allowedHosts: true },
      appType: 'spa',
    })
    app.use(vite.middlewares)
  }

  const server = http.createServer(app)
  const wss = new WebSocketServer({ noServer: true })

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
    const pathname = url.pathname
    if (!pathname.startsWith('/ws/') && !pathname.startsWith('/plaza/')) {
      return
    }
    if (!originAllowed(req.headers.origin, req.headers.host)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n')
      socket.destroy()
      return
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      if (pathname.startsWith('/ws/')) {
        const roomId = decodeURIComponent(pathname.slice('/ws/'.length))
        handleRoomSocket(ws, roomId, url.searchParams)
      } else if (pathname.startsWith('/plaza/')) {
        const zone = decodeURIComponent(pathname.slice('/plaza/'.length))
        handlePlazaSocket(ws, zone)
      }
    })
  })

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Guild Bound server listening on http://0.0.0.0:${PORT}`)
  })
}

start().catch((err) => {
  console.error(err)
  process.exit(1)
})
