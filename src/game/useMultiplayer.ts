import { useCallback, useEffect, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import { outfitId } from './skins'
import type { Outfit } from './skins'
import type { FieldMessage, FieldMove } from './field'
import type { Vec } from './types'
import type { EmoteId } from './emotes'
import { useEmotes } from './useEmotes'
import { decodeEvent } from './neighborhood'
import type { EventClaim, EventState } from './neighborhood'
import { savedShield, savedWeapon } from './weapons'
import { activeClash, clashAction, sentMove, isArena, decodeArena, decodeArenaEffect } from './arena'
import type { ArenaEffect, ArenaMode, ArenaMove, ArenaState } from './arena'

export interface RemotePlayer {
  id: string
  name: string
  skin: number
  outfit: Outfit
  weapon?: number
  shield?: number
  x: number
  y: number
  dir: Vec
}

interface Tracked extends RemotePlayer {
  tx: number
  ty: number
}

export type MultiplayerStatus = 'offline' | 'connecting' | 'online'

/** e.g. wss://your-backend.onrender.com (no trailing slash). Defaults to same-origin server. */
const WS_BASE: string =
  import.meta.env.VITE_WS_URL ||
  (typeof window !== 'undefined'
    ? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`
    : '')

const SEND_INTERVAL_MS = 80 // ~12 Hz
const LERP_RATE = 14 // higher = remote players catch up to their latest position faster
const PING_INTERVAL_MS = 10_000 // heartbeat so the server can tell live tabs from dead connections
const MAX_BACKOFF_MS = 10_000
/** How often `others` state is refreshed when only positions changed (voice chat reads these; rendering doesn't). */
const POSITION_PUBLISH_MS = 200

const r1 = (n: number) => Math.round(n * 10) / 10
const r2 = (n: number) => Math.round(n * 100) / 100

// Keep one raid life across room changes, page refreshes and socket reconnects.
export function raidKey() {
  try {
    const key = 'guildbound:raidKey'
    const saved = localStorage.getItem(key)
    if (saved && /^[a-f0-9]{32}$/.test(saved)) return saved
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('')
    localStorage.setItem(key, id)
    return id
  } catch {
    return '' // The server falls back to the guest name without browser storage.
  }
}

/**
 * One WebSocket per game room. Reconnects when `roomId` changes (door transitions)
 * and with backoff if the connection drops.
 *
 * `remotesRef` holds the live, smoothed positions (updated every frame, no React renders) and is what
 * the renderer should read. `others` is React state: it updates immediately when players join, leave
 * or change name/skin, and only ~5x/second when they merely move.
 */
export function useMultiplayer(
  roomId: string,
  name: string,
  skin: number,
  outfit: Outfit,
  posRef: MutableRefObject<Vec>,
  dirRef: MutableRefObject<Vec>,
) {
  const appearance = useRef({skin,outfit,weapon:savedWeapon(),shield:savedShield()})
  appearance.current = {skin,outfit,weapon:savedWeapon(),shield:savedShield()}
  const fieldRef = useRef<((packet: FieldMessage | null, id: string) => void) | null>(null)
  const fieldReady = useRef(false)
  const wsRef = useRef<WebSocket | null>(null)
  const emotes = useEmotes(roomId)
  const { receive, trigger } = emotes
  /** Set by the voice hook to receive WebRTC signaling relayed by the server. */
  const signalRef = useRef<((from: string, data: any) => void) | null>(null)
  const remotesRef = useRef<Map<string, RemotePlayer>>(new Map())
  const [neighborhoodEvent, setNeighborhoodEvent] = useState<EventState | null>(null)
  const [eventClaim, setEventClaim] = useState<EventClaim | null>(null)
  const [scope, setScope] = useState(roomId)
  const [arena, setArena] = useState<ArenaState | null>(null)
  const [arenaEffects, setArenaEffects] = useState<ArenaEffect[]>([])
  const [myId, setMyId] = useState<string | null>(null)
  const [others, setOthers] = useState<RemotePlayer[]>([])
  const [online, setOnline] = useState<number | null>(null)
  const [status, setStatus] = useState<MultiplayerStatus>(WS_BASE ? 'connecting' : 'offline')

  useEffect(() => {
    if (!WS_BASE) return

    let cancelled = false
    let ws: WebSocket | null = null
    let retry = 0
    let connectTimer = 0
    let sendTimer = 0
    let pingTimer = 0
    let raf = 0
    let cleanupFx = 0
    let lastSent = ''
    let dashId: number | undefined
    let structDirty = true // players added/removed/renamed: publish to React right away
    let posDirty = false // only positions moved: publish at a throttled rate
    let lastPublish = 0
    const remotes = new Map<string, Tracked>()
    remotesRef.current = remotes

    fieldReady.current = false
    setScope(roomId)
    setOthers([])
    setArena(null)
    setArenaEffects([])
    setOnline(null)
    setMyId(null)
    setStatus('connecting')

    const upsert = (id: string, name: string, skin: number, x: number, y: number, dir: Vec, snap: boolean, outfit: Outfit, weapon?: number, shield?: number) => {
      const existing = remotes.get(id)
      if (existing && !snap) {
        existing.tx = x
        existing.ty = y
        existing.dir = dir
        if (existing.name !== name || existing.skin !== skin || existing.outfit !== outfit || existing.weapon !== weapon || existing.shield !== shield) structDirty = true
        existing.name = name
        existing.skin = skin
        existing.outfit = outfit
        existing.weapon = weapon
        existing.shield = shield
      } else {
        remotes.set(id, { id, name, skin, outfit, weapon, shield, x, y, dir, tx: x, ty: y })
        structDirty = true
      }
    }

    const send = () => {
      if (!ws || ws.readyState !== WebSocket.OPEN) return
      const p = posRef.current
      const d = dirRef.current
      const msg = JSON.stringify({ type: 'move', x: r1(p.x), y: r1(p.y), dir: { x: r2(d.x), y: r2(d.y) }, dashId, ...appearance.current })
      if (msg === lastSent) return // standing still: send nothing
      lastSent = msg
      ws.send(msg)
    }

    // Expire a whole burst together, including multi-target ultimates.
    const expireEffects = () => {
      window.clearTimeout(cleanupFx)
      cleanupFx = window.setTimeout(() => setArenaEffects([]), 2100)
    }

    const connect = () => {
      if (cancelled) return
      const key = isArena(roomId) ? '&raidKey=' + raidKey() : ''
      const socket = new WebSocket(`${WS_BASE}/ws/${encodeURIComponent(roomId)}?name=${encodeURIComponent(name)}&skin=${appearance.current.skin}${key}`)
      ws = socket
      wsRef.current = socket
      let myId: string | null = null

      socket.onopen = () => {
        retry = 0
        dashId = undefined
        lastSent = ''
        send() // announce spawn position immediately
        sendTimer = window.setInterval(send, SEND_INTERVAL_MS)
        pingTimer = window.setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) socket.send('{"type":"ping"}')
        }, PING_INTERVAL_MS)
      }

      socket.onmessage = (ev) => {
        if (cancelled || wsRef.current !== socket) return
        let msg: any
        try {
          msg = JSON.parse(ev.data)
        } catch {
          return
        }
        switch (msg.type) {
          case 'welcome':
            myId = msg.guest_id
            fieldReady.current = !!msg.field
            if (msg.field) fieldRef.current?.(msg.field, msg.guest_id)
            setStatus('online')
            setMyId(msg.guest_id)
            setArena(isArena(roomId) ? decodeArena(msg.arena) : null)
            setOnline(msg.online_count)
            setNeighborhoodEvent(decodeEvent(msg.neighborhood_event))
            for (const p of msg.players ?? []) upsert(p.guest_id, p.name ?? p.guest_id, p.skin ?? 0, p.x, p.y, p.dir, true, outfitId(p.outfit), p.weapon, p.shield)
            break
          case 'player_joined':
          case 'player_left':
            if (typeof msg.online_count === 'number') setOnline(msg.online_count)
            if (msg.type === 'player_left' && remotes.delete(msg.guest_id)) structDirty = true
            break
          case 'field_hit':
            if (myId && msg.field) fieldRef.current?.(msg.field, myId)
            break
          case 'arena_state': {
            if (!isArena(roomId)) break
            const next = decodeArena(msg.arena)
            if (next) setArena(old => !old || next.revision >= old.revision ? next : old)
            break
          }
          case 'arena_effect': {
            if (!isArena(roomId)) break
            const effect = decodeArenaEffect(msg.effect)
            if (!effect) break
            if (myId && msg.effect.field) fieldRef.current?.({...msg.effect.field,fromSkill:true},myId)
            setArenaEffects(old => old.some(e => e.id === effect.id) ? old : [...old, effect].slice(-48))
            expireEffects()
            // Snap every viewer to the same landing, bypassing walking interpolation.
            if (effect.outcome === 'dash' && effect.dir) {
              const { x, y } = effect.destination
              if (effect.attacker === myId) {
                posRef.current = { x, y }
                dirRef.current = effect.dir
                dashId = effect.id
              } else {
                const remote = remotes.get(effect.attacker)
                if (remote) {
                  Object.assign(remote, { x, y, tx: x, ty: y, dir: effect.dir })
                  posDirty = true
                }
              }
            }
            if (effect.outcome === 'charge' && effect.attacker === myId) {
              posRef.current = { ...effect.origin }
              lastSent = ''
            }
            for (const [id, pos] of Object.entries(effect.pushes ?? {})) {
              if (id === myId) {
                posRef.current = { ...pos }
                lastSent = ''
              } else {
                const remote = remotes.get(id)
                if (remote) { remote.tx = pos.x; remote.ty = pos.y; posDirty = true }
              }
            }
            if (effect.push && effect.target) {
              if (effect.target === myId) {
                posRef.current = { ...effect.push }
                lastSent = ''
              } else {
                const remote = remotes.get(effect.target)
                if (remote) { remote.tx = effect.push.x; remote.ty = effect.push.y; posDirty = true }
              }
            }
            if (effect.target === myId && (effect.ko || effect.stun || (effect.move === 'meme' && effect.outcome === 'hit'))) {
              posRef.current = { ...effect.destination }
              lastSent = ''
            }
            break
          }
          case 'arena_respawn':
            if (isArena(roomId) && Number.isFinite(msg.x) && Number.isFinite(msg.y)) {
              posRef.current = { x: msg.x, y: msg.y }
              dirRef.current = { x: 0, y: 1 }
              lastSent = ''
              send()
            }
            break
          case 'neighborhood_event': {
            const event = decodeEvent(msg.event)
            if (event) setNeighborhoodEvent(old => !old || event.slot > old.slot ? event : event.slot === old.slot ? { ...event, collected: [...new Set([...old.collected, ...event.collected])] } : old)
            break
          }
          case 'neighborhood_claimed':
            if (Number.isSafeInteger(msg.slot) && typeof msg.id === 'string') {
              setEventClaim({ slot: msg.slot, id: msg.id })
              setNeighborhoodEvent(old => old && old.slot === msg.slot ? { ...old, collected: [...new Set([...old.collected, msg.id as string])] } : old)
            }
            break
          case 'emote':
            if (msg.guest_id !== myId) receive(msg.guest_id, msg.emote)
            break
          case 'signal':
            if (typeof msg.from === 'string' && msg.data) signalRef.current?.(msg.from, msg.data)
            break
          case 'player_update': {
            if (msg.guest_id === myId) break
            const d = msg.data
            if (d) upsert(msg.guest_id, msg.name ?? msg.guest_id, msg.skin ?? 0, d.x, d.y, d.dir, false, outfitId(msg.outfit), msg.weapon, msg.shield)
            break
          }
        }
      }

      socket.onclose = () => {
        window.clearInterval(sendTimer)
        window.clearInterval(pingTimer)
        if (cancelled) return
        if (fieldReady.current) fieldRef.current?.(null, '')
        fieldReady.current = false
        remotes.clear()
        structDirty = true
        wsRef.current = null
        setMyId(null)
        setOnline(null)
        setStatus('connecting')
        setArena(null)
        setArenaEffects([])
        const delay = Math.min(500 * 2 ** retry, MAX_BACKOFF_MS)
        retry += 1
        connectTimer = window.setTimeout(connect, delay)
      }

      socket.onerror = () => socket.close()
    }

    // Smoothly move remote players toward their latest reported position (mutates `remotes` in place,
    // which the renderer reads every frame via remotesRef).
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      const k = 1 - Math.exp(-LERP_RATE * dt)
      for (const r of remotes.values()) {
        const dx = r.tx - r.x
        const dy = r.ty - r.y
        if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
          r.x += dx * k
          r.y += dy * k
          posDirty = true
        } else if (dx !== 0 || dy !== 0) {
          r.x = r.tx
          r.y = r.ty
          posDirty = true
        }
      }
      if (structDirty || (posDirty && now - lastPublish >= POSITION_PUBLISH_MS)) {
        structDirty = false
        posDirty = false
        lastPublish = now
        setOthers(Array.from(remotes.values(), ({ id, name, skin, outfit, weapon, shield, x, y, dir }) => ({ id, name, skin, outfit, weapon, shield, x, y, dir })))
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    // Deferred so React StrictMode's mount/unmount/mount (and quick door hops) don't open throwaway sockets.
    connectTimer = window.setTimeout(connect, 0)

    return () => {
      cancelled = true
      window.clearTimeout(cleanupFx)
      wsRef.current = null
      window.clearTimeout(connectTimer)
      window.clearInterval(sendTimer)
      window.clearInterval(pingTimer)
      cancelAnimationFrame(raf)
      if (ws) {
        ws.onopen = null
        ws.onclose = null
        ws.onerror = null
        ws.onmessage = null
        ws.close()
      }
    }
  }, [roomId, name, posRef, dirRef, receive])

  const attackField = (index: number, move: FieldMove) => {
    const w = wsRef.current
    if (!fieldReady.current || !w || w.readyState !== WebSocket.OPEN) return false
    w.send(JSON.stringify({type:'field_attack', index, move}))
    return true
  }

  const sendSignal = useCallback((to: string, data: unknown) => {
    const w = wsRef.current
    if (w && w.readyState === WebSocket.OPEN) w.send(JSON.stringify({ type: 'signal', to, data }))
  }, [])

  const sendEmote = useCallback((id: EmoteId) => {
    trigger(id, key => {
      const w = wsRef.current
      if (w && w.readyState === WebSocket.OPEN) w.send(JSON.stringify({ type: 'emote', emote: key }))
    })
  }, [trigger])

  const claimNeighborhood = useCallback((item: string, slot: number) => {
    const w = wsRef.current
    if (!w || w.readyState !== WebSocket.OPEN || !neighborhoodEvent || neighborhoodEvent.slot !== slot) return false
    w.send(JSON.stringify({ type: 'neighborhood_claim', item, slot }))
    return true
  }, [neighborhoodEvent])

  const joinArena = useCallback((join: boolean, mode: ArenaMode = 'pvp', avatar?: number) => {
    const w = wsRef.current
    if (!isArena(roomId) || scope !== roomId || !arena || !w || w.readyState !== WebSocket.OPEN) return false
    w.send(JSON.stringify({ type: 'arena_join', join, mode, skin: avatar }))
    return true
  }, [roomId, scope, arena])

  const actArena = useCallback((move: ArenaMove, dir?: Vec) => {
    const w = wsRef.current
    const fighter = myId ? arena?.fighters[myId] : undefined
    if (!isArena(roomId) || scope !== roomId || !w || w.readyState !== WebSocket.OPEN || !fighter || fighter.hp <= 0 || fighter.raidResult) return false
    const now = performance.now()
    const clash = activeClash(arena, myId)
    if (clash ? clashAction(clash, myId) !== move
      : (fighter.cast && move !== 'dodge') || fighter.stunUntil > now || (fighter.cooldowns[move] ?? 0) > now) return false
    w.send(JSON.stringify({ type: 'arena_action', move: sentMove(clash, move), dir }))
    return true
  }, [roomId, scope, arena, myId])

  // Never expose the old room's sprites, identity or fight state on the first render after a door.
  const current = scope === roomId
  return {
    fieldRef, attackField, others: current ? others : [], online: current ? online : null,
    status: current ? status : WS_BASE ? 'connecting' as const : 'offline' as const,
    myId: current ? myId : null, sendSignal, signalRef, remotesRef, emotes, sendEmote, neighborhoodEvent, eventClaim, claimNeighborhood,
    arena: current ? arena : null, arenaEffects: current ? arenaEffects : [], joinArena, actArena,
  }
}
