// The Fighter's three-hit combo, timed from the PixelFX acts: wind-up, snap, freeze on contact, recovery.
// The cat's swing and the slash read the same clock, so blade and arc stay together.
import { lerpPose } from '../vendor/pixelfx/core/index.js'
import type { ArenaEffect } from './arena'

export type Pose = { x?: number; fx?: number; fy?: number; sa?: number; yaw?: number; wl?: number; lean?: number; crouch?: number }
type Act = { poses: [number, Pose, string?][]; hits: { t: number; stop?: number }[] }
const mods = import.meta.glob<{ act: Act; meta: { duration: number } }>(
  '../vendor/pixelfx/fx/melee/{sword-slash,double-slash,spin-slash}.js', { eager: true })
const HITS = (['sword-slash', 'double-slash', 'spin-slash'] as const).map((name, i) => {
  const mod = mods[`../vendor/pixelfx/fx/melee/${name}.js`]
  return { art: (['combo-1', 'combo-2', 'combo-3'] as const)[i], act: mod.act, duration: mod.meta.duration }
})

// The act's slow wind-up is squeezed, so a press answers at once.
const WINDUP_S = .11
const RESET_MS = 1600
const chains = new Map<string, { step: number; at: number }>()
const swings = new Map<number, { step: number; start: number }>()

// A swinging cat keeps its feet planted this long, so the blow and its follow-through read.
const ROOT_MS = 500
const rooted = new Map<string, number>()
/** Whether this player is mid-swing and shouldn't walk. */
export const isRooted = (attacker: string) => (rooted.get(attacker) ?? 0) > performance.now()

/** Which hit this press is, and when it began. */
export function swingOf(e: Pick<ArenaEffect, 'id' | 'attacker'>) {
  let swing = swings.get(e.id)
  if (!swing) {
    const now = performance.now(), last = chains.get(e.attacker)
    const step = last && now - last.at < RESET_MS ? (last.step + 1) % HITS.length : 0
    chains.set(e.attacker, { step, at: now })
    rooted.set(e.attacker, now + ROOT_MS)
    swings.set(e.id, swing = { step, start: now })
    if (swings.size > 100) swings.delete(swings.keys().next().value!)
  }
  return { ...swing, ...HITS[swing.step] }
}

/** Where a swing is at `now`: act time in seconds (negative while winding up), the pose, and whether it is over. */
export function swingAt({ act, duration, start }: ReturnType<typeof swingOf>, now: number) {
  const first = act.poses[0][0], last = Math.max(duration, act.poses[act.poses.length - 1][0])
  let real = (now - start) / 1000 - WINDUP_S
  let t = real < 0 ? first * (-real / WINDUP_S) : real
  for (const hit of act.hits) {
    if (real <= hit.t) break
    const stop = (hit.stop ?? 0) * .6
    t = Math.max(hit.t, real - stop)
    real = t
  }
  return { t, pose: poseAt(act.poses, t), done: t >= last }
}

// Unlike the library's own, this moves on every screen frame rather than in 12 fps drawings.
function poseAt(track: Act['poses'], t: number): Pose {
  for (let i = 0; i < track.length - 1; i++) {
    const [t0, a] = track[i], [t1, b, how] = track[i + 1]
    if (t >= t1) continue
    const u = Math.max(0, (t - t0) / (t1 - t0))
    // A "snap" key is a fast whip into place rather than a jump.
    const eased = how === 'snap' ? u ** 4 : how === 'in' ? u * u : how === 'out' ? 1 - (1 - u) ** 2 : u * u * (3 - 2 * u)
    return lerpPose(a, b, eased)
  }
  return track[track.length - 1][1]
}
