import { useCallback, useEffect, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import { ACHIEVEMENTS, GRAB_RANGE, QUESTS, WORLD_EVENTS, loadProgress, localEvent } from './neighborhood'
import type { EventClaim, EventState, Progress, Spot } from './neighborhood'
import type { Vec } from './types'
import { UMTC_ROOM_ID } from './rooms'

export type Shot = { id: string; start: number }
export type Marker = Spot & { shared: boolean }
type Counter = 'huntWins' | 'caught' | 'emotes' | 'idle' | 'contributions' | 'brawlWins' | 'brawlLosses'

export function useNeighborhood(
  profileKey: string, room: string, posRef: MutableRefObject<Vec>,
  sharedEvent: EventState | null, lastClaim: EventClaim | null,
  claimShared: (item: string, slot: number) => boolean,
) {
  const key = 'barangay:quests:v1:' + profileKey
  const [progress, setProgress] = useState(() => loadProgress(key))
  const progressRef = useRef(progress)
  const [now, setNow] = useState(Date.now)
  const [offline, setOffline] = useState(() => localEvent(Date.now()))
  const offlineRef = useRef(offline)
  const [toast, setToast] = useState('')
  const toastTimer = useRef(0)
  const [shot, setShot] = useState<Shot | null>(null)
  const shotRef = useRef<Shot | null>(null)
  const handledClaim = useRef<EventClaim | null>(null)
  const idleTime = useRef(0)
  const idleAwarded = useRef(false)

  const announce = useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 3400)
  }, [])

  const update = useCallback((change: (prev: Progress) => Progress) => {
    const prev = progressRef.current
    const next = change(prev)
    if (next === prev) return
    progressRef.current = next
    setProgress(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* storage may be disabled */ }
    const unlocked = ACHIEVEMENTS.find(a => prev[a.stat] < a.target && next[a.stat] >= a.target)
    if (unlocked) announce('🏆 ' + unlocked.label + ' unlocked!')
  }, [key, announce])

  const bump = useCallback((counter: Counter, points = 0) => {
    update(p => ({ ...p, [counter]: p[counter] + 1, points: p.points + points }))
  }, [update])

  useEffect(() => {
    const timer = window.setInterval(() => {
      const time = Date.now()
      setNow(time)
      const next = localEvent(time)
      if (next.slot !== offlineRef.current.slot) {
        offlineRef.current = next
        setOffline(next)
      }
    }, 1000)
    return () => { window.clearInterval(timer); window.clearTimeout(toastTimer.current) }
  }, [])

  useEffect(() => {
    if (!lastClaim || lastClaim === handledClaim.current) return
    handledClaim.current = lastClaim
    announce('Bayanihan! +30 fun points')
    bump('contributions', 30)
  }, [lastClaim, bump, announce])

  const event = sharedEvent ?? offline
  const eventDef = WORLD_EVENTS.find(e => e.id === event.event) ?? WORLD_EVENTS[0]
  const eventComplete = eventDef.spots.every(s => event.collected.includes(s.id))
  const quest = QUESTS.find(q => q.id === progress.questId)
  const step = quest?.steps[progress.step]
  const markers: Marker[] = [
    ...(step && step.room === room ? [{ ...step, shared: false }] : []),
    ...eventDef.spots.filter(s => s.room === room && !event.collected.includes(s.id)).map(s => ({ ...s, shared: true })),
  ]

  const stopShot = () => {
    if (!shotRef.current) return
    shotRef.current = null
    setShot(null)
  }
  const select = (id: string) => {
    if (!QUESTS.some(q => q.id === id) || progressRef.current.questId === id) return
    stopShot()
    update(p => ({ ...p, questId: id, step: 0 }))
  }
  const abandon = () => {
    stopShot()
    update(p => ({ ...p, questId: '', step: 0 }))
  }
  const nearby = () => {
    const pos = posRef.current
    return markers.filter(s => Math.hypot(pos.x - s.x, pos.y - s.y) <= GRAB_RANGE)
      .sort((a, b) => Math.hypot(pos.x - a.x, pos.y - a.y) - Math.hypot(pos.x - b.x, pos.y - b.y))[0]
  }

  const advance = () => {
    const p = progressRef.current
    const q = QUESTS.find(v => v.id === p.questId)
    if (!q) return
    if (p.step === q.steps.length - 1) {
      announce(q.icon + ' ' + q.title + ' complete! +' + q.reward + ' fun points')
      update(prev => ({ ...prev, questId: '', step: 0, points: prev.points + q.reward, completed: prev.completed + 1, homework: prev.homework + (q.id === 'homework' ? 1 : 0) }))
    } else {
      announce('Nice! ' + (p.step + 1) + '/' + q.steps.length)
      update(prev => ({ ...prev, step: prev.step + 1 }))
    }
  }

  const useSpot = (marker: Marker) => {
    if (marker.room !== room || Math.hypot(posRef.current.x - marker.x, posRef.current.y - marker.y) > GRAB_RANGE) return
    if (marker.shared) {
      if (sharedEvent) {
        if (!claimShared(marker.id, event.slot)) announce('Reconnecting… try again shortly.')
      } else {
        const current = offlineRef.current
        if (current.slot !== event.slot || current.collected.includes(marker.id)) return
        const next = { ...current, collected: [...current.collected, marker.id] }
        offlineRef.current = next
        setOffline(next)
        announce('Found it! +30 fun points')
        bump('contributions', 30)
      }
      return
    }
    const p = progressRef.current
    const q = QUESTS.find(v => v.id === p.questId)
    if (q?.steps[p.step]?.id !== marker.id) return
    if (marker.action === 'emote') {
      announce('Use any emote while standing here!')
      return
    }
    if (marker.action === 'shoot') {
      if (!shotRef.current) {
        const next = { id: marker.id, start: performance.now() }
        shotRef.current = next
        setShot(next)
        return
      }
      if (shotRef.current.id !== marker.id) { stopShot(); return }
      const phase = ((performance.now() - shotRef.current.start) / 1400) % 2
      const position = phase <= 1 ? phase : 2 - phase
      if (position >= 0.34 && position <= 0.66) {
        stopShot()
        advance()
      } else {
        announce('Miss! Try the green zone.')
        const next = { id: marker.id, start: performance.now() }
        shotRef.current = next
        setShot(next)
      }
      return
    }
    advance()
  }

  const emote = (allowQuest: boolean) => {
    bump('emotes')
    if (!allowQuest) return
    const p = progressRef.current
    const q = QUESTS.find(v => v.id === p.questId)
    const s = q?.steps[p.step]
    if (s?.action === 'emote' && s.room === room && Math.hypot(posRef.current.x - s.x, posRef.current.y - s.y) <= GRAB_RANGE) advance()
  }

  const tick = (dt: number, moving: boolean, canPlay: boolean) => {
    if (shotRef.current && (!canPlay || !step || step.room !== room || Math.hypot(posRef.current.x - step.x, posRef.current.y - step.y) > GRAB_RANGE)) stopShot()
    if (moving || !canPlay || document.hidden || !document.hasFocus()) {
      idleTime.current = 0
      idleAwarded.current = false
    } else if (!idleAwarded.current) {
      idleTime.current += dt
      if (idleTime.current >= 300) {
        idleAwarded.current = true
        if (!progressRef.current.idle) bump('idle')
      }
    }
  }

  const markerHint = (spot: Spot) => {
    if (room !== UMTC_ROOM_ID || spot.room !== room) return 'Here'
    const dx = spot.x - posRef.current.x, dy = spot.y - posRef.current.y
    if (Math.hypot(dx, dy) <= GRAB_RANGE) return 'Here'
    const octant = Math.round(Math.atan2(dy, dx) * 4 / Math.PI)
    return ['→ E', '↘ SE', '↓ S', '↙ SW', '← W', '↖ NW', '↑ N', '↗ NE'][(octant + 8) % 8]
  }

  return { progress, quest, step, markers, markerHint, event, eventDef, eventComplete, shared: sharedEvent !== null, now, toast, shot, select, abandon, nearby, useSpot, emote, tick, bump, stopShot }
}
