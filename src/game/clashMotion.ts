// Time since the server's last breakthrough, in ms. Positions are relative
// to the arena midpoint (or to the guardian's feet), in world units.
const unit = (v: number) => Math.max(0, Math.min(1, v))
const ease = (v: number) => {
  const k = unit(v)
  return k*k*(3-2*k)
}
export const RETURN_MS = 300
export const RUSH_MS = 300
export const DUEL_CYCLE = 3000
export const BOSS_CYCLE = 1540
export const COUNTER_MS = 1900
const RAID_COUNTER_MS = 1350
const BREAK_IN_MS = 90
export type ClashLens = { x: number; y: number; zoom: number; kickX: number; kickY: number }
export type ClashPose = { x: number; y: number; height: number; scale: number }
export type Approach = { left: ClashPose; right: ClashPose }

// A six-tap lead can arrive mid-stride. Close the gap from the last displayed
// poses and keep the side each duelist had earned, even across repeated hits.
export function clashMotion(elapsed: number, duel: boolean, firstSide: number, round: number, from?: Approach) {
  const cycle = duel ? DUEL_CYCLE : BOSS_CYCLE
  const mirror = from && from.left.x > from.right.x ? -1 : 1
  const lead = from ? BREAK_IN_MS : 0
  const clock = Math.max(0, elapsed - lead)
  const beat = Math.floor(clock / cycle)
  const t = clock % cycle
  const side = duel && beat % 2 ? -firstSide : firstSide
  const variant = (beat + round - 1) % 3
  const arc = unit((t - 52) / 284)
  const rush = unit((t - RUSH_MS) / (RETURN_MS - RUSH_MS || 1))
  const landing = ease((t - 298) / 65) * (1 - ease((t - 369) / 65))
  const separation = (1 - (1-arc)**2) * (1-rush*rush)
  const distance = separation * ((duel ? 200 : 120) + 8 * variant)
  const height = (34 + variant * 6) * 4 * arc * (1-arc) + 10 * 4 * rush * (1-rush)
  const angle = 46 * (ease(arc) - ease((arc-.48)/.52))
  const airborne = ease((t-52)/76) * (1-ease((t-289)/60))

  // Circle in opposite lanes. One fighter is thrown across the far arc
  // while the pursuer runs through the foreground. A wider second pass
  // brings them home. The last raid exchange ends before another lap fits.
  const counter = duel ? COUNTER_MS : RAID_COUNTER_MS
  const secondPass = duel || beat % 2 === 0
  const loop = secondPass ? unit((t - 720)/(counter - 720)) : 0
  const firstTurn = ease((t - 100) / 316)
  const secondTurn = ease((loop - .12) / .73)
  // Feint toward the camera on the final launch. Reversing at the
  // guardian's flank leaves the player on the original side at timeout.
  const turn = secondPass ? Math.PI * (firstTurn + secondTurn) : -1.37 * Math.sin(Math.PI*firstTurn)
  const across = mirror * Math.cos(turn)
  const depth = -side * Math.sin(turn)
  const sweep = ease(loop/.24) * (1-ease((loop-.77)/.23))
  const run = Math.max(sweep, separation)
  const center = duel ? mirror * side * (23*ease(t/480) - 49*secondTurn + 26*ease((t-counter)/370)) : 0
  const contactX = duel ? center : side*across*34
  const contact = 1 - ease(run * 3.1)
  const closing = lead ? 1-ease(elapsed / lead) : 0
  const countering = secondPass && t >= counter
  const since = countering ? t-counter : t < RETURN_MS ? t : t-RETURN_MS
  const burst = closing ? 1 : unit(since / (countering ? 280 : t < RETURN_MS ? 255 : 405))
  const ring = 1-(1-burst)**3
  const kick = (1-unit(since/235))**2 * (t < RETURN_MS ? 4 : 6) * (1-closing)
  const zoom = 1 + .265 * (1-ease(t / 240)) * (1-closing)
    + .29 * ease((t-482)/75) * (1-ease((t-629)/396))
    + (secondPass ? .19 * ease((t-counter+75)/75) * (1-ease((t-counter-32)/155)) : 0)
  const cueAt = secondPass && t >= counter-160 ? (countering ? counter : counter-160)
    : t >= RETURN_MS ? RETURN_MS : t >= RUSH_MS ? RUSH_MS : 0
  const cue = (cueAt === 0 ? 0 : cueAt === RETURN_MS || countering ? 2 : 1) as 0 | 1 | 2
  return {
    beat, t, side, distance, height, landing, airborne, rush, burst, ring, zoom,
    duel, across, depth, center, contactX, run, sweep, closing, variant, cueAt, cue,
    contact: contact * (1-closing),
    spin: variant === 2 ? ease(arc)*360 : angle + 11*airborne,
    brace: Math.sin(Math.PI*arc) - .68*landing + Math.sin(Math.PI*rush),
    trail: Math.max(airborne*.65, Math.sin(Math.PI*rush), sweep),
    kickX: Math.cos(since * .091) * kick * side * mirror,
    kickY: Math.sin(since * .115) * kick * .62,
  }
}
export type ClashMotion = ReturnType<typeof clashMotion>

// Sign identifies a cat, not its current screen side. The near and far
// arcs use independent radii so they look like a pursuit, not a turntable.
export function clashPose(m: ClashMotion, sign: number, from?: Approach): ClashPose {
  const launched = sign === m.side
  const lane = sign * m.depth
  const travel = launched ? m.distance : 65*m.run - 9*m.brace
  const radius = (m.duel ? 33 : 67) + (m.sweep ? m.sweep * (78 + 9*m.variant + sign*9) : travel)
  const height = launched && !m.sweep ? m.height : 2.6 * m.run * Math.abs(Math.sin(m.t*.034))
  const pose = {
    x: m.center + sign * m.across * radius,
    y: lane * (lane < 0 && !m.sweep ? 29 : m.duel ? 49 : 52),
    height, scale: 1 + lane*.16,
  }
  if (!m.closing || !from) return pose
  const prior = sign < 0 ? from.left : from.right
  return {
    x: pose.x + (prior.x - pose.x)*m.closing, y: prior.y*m.closing,
    height: prior.height*m.closing, scale: 1 + (prior.scale-1)*m.closing,
  }
}

export function clashFrame(elapsed: number, duel: boolean, side: number, round: number, from?: Approach) {
  const motion = clashMotion(elapsed, duel, side, round, from)
  return { motion, left: clashPose(motion, -1, from), right: clashPose(motion, 1, from) }
}

// Duel camera: snap-zoom between hits instead of easing. Each row is
// [time in the cycle, zoom, focus], where focus -1/1 whips onto one cat.
const PUNCHES = [
  [0, 1.95, 0], [110, 1.1, 0], [200, 1.5, 1], [RETURN_MS, 2.15, 0], [400, 1.05, 0],
  [500, 1.75, -1], [640, 1, 0], [880, 1.6, 1], [1010, 1.05, 0], [1250, 1.7, -1],
  [1370, 1.15, 0], [1600, 1.55, 1], [1730, 1.05, 0], [COUNTER_MS, 2.2, 0],
  [2000, 1.1, 0], [2180, 1.75, -1], [2300, 1.15, 0], [2550, 1.6, 1], [2700, 1.1, 0],
] as const
const SNAP_MS = 55

export function chaosLens(m: ClashMotion, left: ClashPose, right: ClashPose) {
  let i = PUNCHES.length - 1
  while (PUNCHES[i][0] > m.t) i--
  const [at, zoom, focus] = PUNCHES[i]
  // The very first hit cuts straight in from the resting camera.
  const [, fromZoom, fromFocus] = PUNCHES[i ? i-1 : PUNCHES.length-1]
  const prior = m.beat || i ? fromZoom : 1
  const snap = 1 - (1 - unit((m.t-at) / SNAP_MS))**3
  const aim = (f: number) => f < 0 ? left.x - m.contactX : f > 0 ? right.x - m.contactX : 0
  const shake = (1 - unit((m.t-at) / 190))**2 * (zoom > 1.4 ? 13 : 6)
  return {
    zoom: prior + (zoom-prior)*snap,
    kickX: aim(fromFocus) + (aim(focus)-aim(fromFocus))*snap + Math.sin(m.t*.19)*shake,
    kickY: Math.cos(m.t*.23)*shake*.7,
  }
}
