import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useReducedMotion } from 'framer-motion'
import { swingAt, swingOf } from '../game/combo'
import { Weapon, weaponFor } from '../game/weapons'
import { HeldShield, HeldWeapon } from './SkinShape'
import { KITS } from '../game/arena'
import { catBody } from '../game/catBody'

const FEET = 12
// Skeleton pixels to world units: small enough for a chibi cat, big enough for the arms to read.
const BODY = .7
// Where the chin sits on the standing cat, so the head can ride the body's neck.
const CHIN: [number, number] = [0, -1]

/** A Fighter's cat acting out the combo: a posed body under its own head, gripping the weapon. `cue` is as for WeaponSwing. */
export function ComboSwing({ cue, weapon, shield, skin, head: face, children }:
  { cue: number; weapon?: number; shield?: number; skin: number; head: ReactNode; children: ReactNode }) {
  const reduced = useReducedMotion()
  const id = Math.abs(cue) - 1, flip = Math.sign(cue)
  const [now, setNow] = useState(() => performance.now())
  const swing = swingOf({ id, attacker: '' })
  const { pose, done } = swingAt(swing, now)
  useEffect(() => {
    let raf = 0
    const tick = (at: number) => {
      setNow(at)
      if (!swingAt(swingOf({ id, attacker: '' }), at).done) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [id])
  const blade = weaponFor(weapon, KITS[skin].role)
  if (done || reduced || blade < 0) return <>{children}<HeldWeapon choice={weapon} skin={skin}/><HeldShield choice={shield} skin={skin}/></>
  const { x = 0, sa = 0, yaw = 0, wl = 1 } = pose
  const body = catBody(pose)
  const angle = Math.atan2(Math.sin(sa), Math.cos(sa) * Math.cos(yaw)) * 180 / Math.PI + 90
  const hand = [body.hand[0] * BODY, FEET + body.hand[1] * BODY]
  const head = [body.neck[0] * BODY - CHIN[0], FEET + body.neck[1] * BODY - CHIN[1]]
  return <g pointerEvents="none" transform={`scale(${flip} 1) translate(${x} 0)`}>
    <image href={body.url} x={body.x * BODY} y={FEET + body.y * BODY} width={body.w * BODY} height={body.h * BODY} style={{ imageRendering: 'pixelated' }}/>
    <g transform={`translate(${head[0]} ${head[1]}) scale(${flip} 1)`}>{face}</g>
    <HeldShield choice={shield} skin={skin}/>
    <g transform={`translate(${hand[0]} ${hand[1]}) rotate(${angle}) scale(1 ${wl})`}><Weapon id={blade}/></g>
  </g>
}
