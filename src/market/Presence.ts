import { raidKey } from '../game/useMultiplayer'
import { decodeArena, decodeArenaEffect } from '../game/arena'
import type { ArenaEffect, ArenaMove, ArenaState, ArenaMode } from '../game/arena'
import type { Vec } from '../game/types'
import { useEffect, useRef, useState } from 'react'
import { shop } from './api'
import type { Outfit } from '../game/skins'
export type Actor = {
  x: number
  y: number
  dx: number
  dy: number
  skin: number
  name: string
  outfit: Outfit
  hair: number
  accessory: number
  cart: number
}
export type Peer = Actor & { id: string; step: number }
const wsBase = import.meta.env.VITE_WS_URL ?? (import.meta.env.DEV ? 'ws://localhost:8000' : '')
export function usePresence(garden: boolean, player: Actor, account: number, relocate: (p: Vec) => void) {
  const [arena, setArena] = useState<ArenaState | null>(null)
  const [effects, setEffects] = useState<ArenaEffect[]>([])
  const [myId, identify] = useState<string | null>(null)
  const socket = useRef<WebSocket | undefined>(undefined)
  const apply = useRef(relocate)
  apply.current = relocate
  const sendCombat = (packet: object) => {
    if (socket.current?.readyState === 1) socket.current.send(JSON.stringify(packet))
  }
  const join = (mode?: ArenaMode) => sendCombat({ type: 'arena_join', join: !!mode, mode, skin: player.skin })
  const move = (move: ArenaMove, dir?: Vec, aimAt?: Vec) => sendCombat({ type: 'arena_action', move, dir, aimAt })
  useEffect(() => {
    if (!effects.length) return
    const id = setTimeout(() => setEffects([]), 2000)
    return () => clearTimeout(id)
  }, [effects])
  const current = useRef(player)
  current.current = player
  const [others, setOthers] = useState<Peer[]>([])
  const [online, setOnline] = useState(false)
  useEffect(() => {
    if (!wsBase) return
    let stopped = false,
      ws: WebSocket | undefined,
      retry = 0,
      timer = 0,
      backoff = 1000
    const visitors = new Map<string, Peer>()
    const reconnect = () => {
      clearInterval(timer)
      if (stopped) return
      setOnline(false)
      setArena(null)
      setEffects([])
      identify(null)
      visitors.clear()
      setOthers([])
      retry = window.setTimeout(connect, backoff)
      backoff = Math.min(15000, backoff * 2)
    }
    const connect = async () => {
      let ticket: string | undefined
      try {
        if (!garden) ticket = (await shop<{ ticket: string }>('pass', {}, undefined, account)).ticket
      } catch {
        reconnect()
        return
      }
      if (stopped) return
      const s = new WebSocket(wsBase + '/plaza/' + (garden ? 'garden' : 'market'))
      ws = socket.current = s
      let self = ''
      let last = '',
        time = 0
      function send() {
        if (s.readyState !== 1) return
        const packet = JSON.stringify(current.current)
        if (last === packet && Date.now() - time < 10000) return
        s.send(!last ? JSON.stringify({ ...current.current, ticket, raidKey: raidKey() }) : packet)
        ticket = undefined
        time = Date.now()
        last = packet
      }
      s.onopen = () => {
        send()
        timer = window.setInterval(send, 100)
      }
      s.onclose = reconnect
      s.onmessage = (e) => {
        if (stopped) return
        const m = JSON.parse(e.data)
        if (m.arena) {
          const next = decodeArena(m.arena)
          if (next) setArena((old) => (!old || next.revision >= old.revision ? next : old))
        }
        if (m.type === 'arena_respawn') apply.current(m)
        if (m.type === 'arena_effect') {
          const fx = decodeArenaEffect(m.effect)
          if (!fx) return
          if (fx.attacker === self && fx.outcome === 'dash') apply.current(fx.destination)
          if (fx.attacker === self && fx.outcome === 'charge') apply.current(fx.origin)
          if (fx.target === self && fx.push) apply.current(fx.push)
          setEffects((old) => [...old, fx].slice(-40))
        }
        if (m.type) return
        if (m.players) {
          self = m.self
          identify(self)
          backoff = 1000
          setOnline(true)
        }
        if (m.leave) visitors.delete(m.leave)
        else
          for (const p of (m.players ?? [m]) as Peer[]) {
            const old = visitors.get(p.id)
            visitors.set(p.id, { ...p, step: old && (old.x !== p.x || old.y !== p.y) ? (old.step % 8) + 1 : 0 })
          }
        setOthers(Array.from(visitors.values()))
      }
    }
    void connect()
    return () => {
      stopped = true
      ws?.close()
      clearInterval(timer)
      clearTimeout(retry)
    }
  }, [garden, account])
  return { others, online, arena, effects, myId, join, move }
}
