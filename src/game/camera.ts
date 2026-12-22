import type { ArenaEffect } from './arena'
import { isBoss } from './arena'
import { WORLD_W, WORLD_H } from './constants'

// One world scale for a ~43-unit sprite in every lobby, including the two plazas.
export function cameraSize(width: number, height: number) {
  const aspect = width > 0 && height > 0 ? width / height : WORLD_W / WORLD_H
  const viewW = Math.min(WORLD_W, Math.max(470, 212 * aspect))
  return { viewW, viewH: Math.min(WORLD_H, viewW / aspect) }
}

export function combatImpulse(e: ArenaEffect, myId: string | null, raiding: boolean, distance: number) {
  if (!myId || e.outcome === 'charge' || e.outcome === 'heal') return null
  if (e.outcome === 'execute' && (e.attacker === myId || e.target === myId)) return { amp: 12, dur: .62 }
  if (e.outcome === 'breakthrough' && (e.attacker === myId || e.target === myId)) return { amp: 10, dur: .46 }
  if (e.outcome === 'clash' && (e.attacker === myId || e.target === myId)) return { amp: 3.4, dur: .14 }
  if (e.outcome === 'recoil' && e.attacker === myId) return { amp: 7, dur: .3 }
  if (raiding && e.move === 'blast' && !e.target && distance < 205) return { amp: 9, dur: .44 }
  if (e.move === 'ultimate' && (e.attacker === myId || e.target === myId) &&
      (e.outcome === 'release' || e.damage > 0)) return { amp: 8, dur: .34 }
  if (raiding && isBoss(e.attacker) && !e.target && distance < 205) {
    return { amp: e.move === 'slap' ? 4.4 : 3.2, dur: .23 }
  }
  if (e.attacker !== myId && e.target !== myId) return null
  if (e.ko) return { amp: 8, dur: .36 }
  if (e.outcome === 'blocked' || e.outcome === 'shield') return { amp: 2.5, dur: .15 }
  if (e.damage > 0) return { amp: isBoss(e.attacker) || e.damage >= 20 ? 6 : 4.8, dur: .22 }
  if (e.attacker === myId && e.outcome === 'miss') return { amp: 1.6, dur: .115 }
  return null
}

export type Shake = { t: number; dur: number; amp: number; ox: number; oy: number }
export function advanceShake(s: Shake, dt: number) {
  s.t = Math.max(0, s.t - dt)
  const elapsed = s.dur - s.t
  const amplitude = s.amp * (s.t / s.dur) ** 1.5
  // Time-based kick and recoil, consistent at different display refresh rates.
  s.ox = Math.cos(elapsed * 88) * amplitude
  s.oy = Math.sin(elapsed * 105) * amplitude * .8
}

export type CastClock = { start: number; total: number }
export const REVEAL_MS = 350

function ease(from: number, to: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

// Compose the foreground portrait inside the normal clamped zoom. Leave the
// last 350 ms to the world camera, so even fast ultimates show their impact.
export function ultimatePortrait(clock: CastClock, now: number,
  view: { x: number; y: number; w: number; h: number }, player: { x: number; y: number }) {
  const duration = clock.total - REVEAL_MS
  const elapsed = now - clock.start
  if (duration <= 0 || elapsed < 0 || elapsed >= duration) return undefined
  const push = ease(0, Math.min(300, duration * .35), elapsed)
  const pull = ease(duration - Math.min(220, duration * .3), duration, elapsed)
  const amount = push * (1 - pull)
  const drift = ease(.2, .9, elapsed / duration)
  const x = view.x + view.w * (.40 - .035 * drift)
  const y = view.y + view.h * .66
  return {
    x: (x - player.x) * amount,
    y: (y - player.y) * amount,
    scale: Math.pow(view.h / (68 - 7 * drift), amount),
    focus: ease(.05, .62, amount),
  }
}
