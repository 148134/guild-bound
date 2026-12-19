import type { ArenaEffect } from './arena'
import { BOSS_ID } from './arena'
import { WORLD_W, WORLD_H } from './constants'

// A 46-unit cat should occupy about 9.8% of the screen width (126px at 1289px).
const ZOOM = 1.7
export function cameraSize(width: number, height: number) {
  const aspect = width > 0 && height > 0 ? width / height : WORLD_W / WORLD_H
  // Keep enough vertical space for the boss and warning circle on very wide phones.
  const viewW = Math.min(WORLD_W, Math.max(WORLD_W / ZOOM, 160 * aspect))
  return { viewW, viewH: Math.min(WORLD_H, viewW / aspect) }
}

export function combatImpulse(e: ArenaEffect, myId: string | null, raiding: boolean, distance: number) {
  if (!myId || e.outcome === 'charge' || e.outcome === 'heal') return null
  if (raiding && e.move === 'blast' && !e.target && distance < 205) return { amp: 9, dur: .44 }
  if (e.move === 'ultimate' && (e.attacker === myId || e.target === myId) &&
      (e.outcome === 'release' || e.damage > 0)) return { amp: 8, dur: .34 }
  if (raiding && e.attacker === BOSS_ID && !e.target && distance < 205) {
    return { amp: e.move === 'slap' ? 4.4 : 3.2, dur: .23 }
  }
  if (e.attacker !== myId && e.target !== myId) return null
  if (e.ko) return { amp: 8, dur: .36 }
  if (e.outcome === 'blocked' || e.outcome === 'shield') return { amp: 2.5, dur: .15 }
  if (e.damage > 0) return { amp: e.attacker === BOSS_ID || e.damage >= 20 ? 6 : 4.8, dur: .22 }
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
