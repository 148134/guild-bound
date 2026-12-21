import type { BossState } from './arena'
import type { Joint, Rig } from './guardianRigs'

const clamp = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v))
const tau = 2 * Math.PI

export function windupMs(boss: BossState) {
  return boss.stage === 'exhausted' ? 3000 : (boss.phase === 1 ? 1050 : 780) - 90 * (boss.art % 3)
}

// Match the 100 ms server position tween. Extra snapshots (damage, casts, etc.)
// must not restart a step, an attack or a hit reaction.
export function guardianClock(boss: BossState, now: number, hit?: number) {
  return {
    x: boss.x,
    y: boss.y,
    distance: 0,
    pending: 0,
    lastStep: -Infinity,
    stage: boss.stage,
    // A late join during recovery shouldn't replay the last attack.
    since: boss.stage === 'recover' ? now - 525 : now,
    deadline: now + boss.warningMs,
    warning: windupMs(boss),
    hit,
    hurt: -Infinity,
    blast: -Infinity,
    stoodUp: -Infinity,
    last: now,
    beat: 0,
    remaining: boss.warningMs,
  }
}
type Clock = ReturnType<typeof guardianClock>

export function advance(clock: Clock, boss: BossState, now: number, hit?: number) {
  const dt = Math.max(0, now - clock.last)
  clock.last = now
  // Speed up smoothly when the guardian enrages.
  clock.beat += dt * (boss.phase === 1 ? 0.0045 : 0.006)
  const delta = Math.hypot(boss.x - clock.x, boss.y - clock.y)
  if (delta > 0) {
    clock.distance += clock.pending
    clock.pending = Math.min(14, delta)
    clock.lastStep = now
    clock.x = boss.x
    clock.y = boss.y
  }
  if (hit !== undefined && clock.hit !== hit) {
    clock.hit = hit
    clock.hurt = now
  }
  if (clock.stage !== boss.stage) {
    if (clock.stage === 'exhausted' && boss.stage === 'idle') clock.blast = now
    if (clock.stage === 'knocked') clock.stoodUp = now
    clock.stage = boss.stage
    clock.since = now
    clock.warning = windupMs(boss)
    clock.deadline = now + boss.warningMs
  }
  // Correct for jitter using only fresh server countdowns, never a re-render.
  if (boss.warningMs !== clock.remaining) {
    clock.remaining = boss.warningMs
    clock.deadline = now + boss.warningMs
  }
}

// The mace, axe and ice blade are held on the left in the source art.
export function weaponSide(rig: Rig) {
  return rig.kind === 'knight' || rig.kind === 'bull' || rig.kind === 'guard' ? -1 : 1
}

export function poseAt(c: Clock, boss: BossState, rig: Rig, now: number) {
  const elapsed = now - c.since
  const progress = clamp(1 - (c.deadline - now) / c.warning)
  const cast = boss.stage === 'recover'
  const spent = boss.stage === 'exhausted'
  const fall = boss.stage === 'knocked' ? smooth(elapsed / 215) : 1 - smooth((now - c.stoodUp) / 230)
  const wind = boss.stage === 'warning' ? smooth(progress * 1.18) : cast ? 1 - smooth(elapsed / 115) : 0
  // Compress, strike, then settle back into guard. No release before the server cast.
  const strike = cast ? smooth(elapsed / 110) * (1 - smooth((elapsed - 135) / 390)) : 0
  const tired = spent ? smooth(progress * 7) * (1 - 0.52 * smooth((progress - 0.82) / 0.18)) : 0
  const blast = smooth((now - c.blast) / 90) * (1 - smooth((now - c.blast - 125) / 390))
  const recoil = Math.sin(Math.PI * clamp((now - c.hurt) / 195))
  const dying = boss.stage === 'cleared' ? smooth(elapsed / 420) : 0
  const sweep = boss.attack === 'sweep'
  const arm = sweep ? wind : 0
  const punch = sweep ? strike : 0
  const gather = sweep ? 0 : wind
  const release = (sweep ? 0 : strike) + blast
  const age = now - c.lastStep
  const stride = c.distance + c.pending * clamp(age / 100)
  const pace = (tau * stride) / (rig.kind === 'wolf' ? 34 : 44)
  const walk = (1 - smooth((age - 110) / 145)) * (1 - tired)
  const step = Math.sin(pace) * walk
  const swing = Math.cos(pace) * walk
  const t = c.beat
  const breath = Math.sin(t)
  const fly = rig.lift > 0
  const wolf = rig.kind === 'wolf'
  const flap = Math.sin(t * (rig.kind === 'bird' ? 2.05 : 1.32)) * (1 - 0.85 * tired) * (1 - fall)
  const bounce = fly ? 9 * Math.cos(t * 2.05) * (1 - fall) : Math.abs(step) * (wolf ? 13 : 7)
  const lead = weaponSide(rig)
  const shift = 4 * Math.cos(0.7 * t) + 5 * swing + lead * (20 * punch - 11 * arm - 9 * recoil)
  const rise =
    4 * breath +
    bounce +
    10 * gather +
    18 * release -
    22 * tired -
    13 * dying -
    (wolf ? 16 : 7) * arm +
    (wolf ? 12 : -5) * punch
  const lean =
    2 * Math.sin(0.7 * t) + 2.4 * step + lead * (8 * punch - 6 * arm - 4 * recoil) + 5 * tired + 14 * dying
  return {
    t,
    fall,
    step,
    swing,
    flap,
    walk,
    breath,
    rise,
    shift,
    lean,
    arm,
    punch,
    gather,
    release,
    tired,
    recoil,
    dying,
  }
}
type Pose = ReturnType<typeof poseAt>

// Rigid parts rotate about their own pivots. Feet counter the trunk movement
// during stance, and alternate lift and reach on the passing step.
export function transformJoint(rig: Rig, joint: Joint, pose: Pose) {
  const { bone, x, y } = joint
  const { t, step, swing, flap, breath, rise, shift, lean, arm, punch, gather, release, tired, recoil } = pose
  const side = bone.endsWith('L') ? -1 : 1
  const rotate = (degrees: number, dx = 0, dy = 0) =>
    `translate(${dx.toFixed(1)} ${dy.toFixed(1)}) rotate(${degrees.toFixed(1)} ${x} ${y})`
  const draw = arm * 16 - punch * 29
  const channel = gather * 16 + release * 30 - tired * 13
  switch (bone) {
    case 'legL':
    case 'legR':
    case 'pawL':
    case 'pawR': {
      if (rig.lift) return rotate(side * (6 * flap + 18 * punch) + 6 * breath)
      const paw = bone.startsWith('paw')
      // The wolf bounds with both forelegs leading. The drake crawls diagonally.
      const phase = rig.kind === 'wolf' ? (paw ? 1 : -1) : paw ? -side : side
      const reach = phase * swing
      const lift = Math.max(0, phase * step)
      const lunge = paw ? punch : side > 0 ? punch * 0.48 : 0
      const angle = -lean - (paw ? 16 : 13) * reach - 14 * lunge
      return rotate(angle, 5 * reach - shift * 0.48, rise * 0.68 - 19 * lift - 9 * lunge)
    }
    case 'head':
      return rotate(
        2.8 * breath - 7 * gather + 10 * tired + 7 * punch - 7 * recoil,
        2 * Math.cos(t) + 7 * punch,
        -2 * breath + 8 * tired - 4 * recoil,
      )
    case 'armL':
    case 'armR':
      return rotate(
        side * (4 * breath - channel + 12 * swing) + draw * (rig.kind === 'guard' ? -1 : side > 0 ? 1 : 0.32),
        3 * step * side,
        5 * tired - 6 * gather,
      )
    case 'axe':
    case 'mace':
      return rotate(
        -8 * swing - 5 * breath + 9 * gather + 24 * arm - 43 * punch - 9 * tired,
        -5 * punch,
        -7 * arm + 6 * tired,
      )
    case 'shield':
      return rotate(
        3 * breath - 7 * swing - 9 * arm + 12 * punch + 8 * tired,
        -7 * punch + 5 * arm,
        5 * tired - 5 * gather + 4 * step,
      )
    case 'staff':
      return rotate(
        3 * breath - 8 * arm + 14 * punch - 7 * gather + 9 * release,
        4 * Math.cos(t),
        6 * tired - 9 * gather,
      )
    case 'wingL':
    case 'wingR': {
      const amplitude = rig.kind === 'bird' ? 26 : rig.kind === 'drake' ? 10 : 5
      const beat = rig.kind === 'bird' ? 1 : 0.45
      return rotate(
        side * (amplitude * flap + beat * (18 * tired - 11 * (arm + gather) + 17 * punch - 16 * release)),
      )
    }
    case 'cloakL':
    case 'cloakR':
      return rotate(-side * (6 * Math.sin(1.4 * t + side) + channel * 0.32) + 3 * step)
    case 'tail':
      return rotate(12 * Math.sin(t * 1.65 - 0.7) + 10 * swing + 12 * arm - 14 * punch)
  }
}
