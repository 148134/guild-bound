import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useReducedMotion } from 'framer-motion'
import { swingAt, swingOf } from '../game/combo'
import { Weapon, weaponFor } from '../game/weapons'
import { HeldShield, HeldWeapon } from './SkinShape'
import { KITS } from '../game/arena'

const FEET = 12

/** A Fighter's cat leaning into the combo with its weapon following the blade path. `cue` is as for WeaponSwing. */
export function ComboSwing({ cue, weapon, shield, skin, children }:
  { cue: number; weapon?: number; shield?: number; skin: number; children: ReactNode }) {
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
  const { x = 0, fx = 11, fy = -21, sa = 0, yaw = 0, wl = 1, lean = 0, crouch = 0 } = pose
  const turn = Math.cos(yaw)
  const angle = Math.atan2(Math.sin(sa), Math.cos(sa) * turn) * 180 / Math.PI + 90
  return <g pointerEvents="none" transform={`scale(${flip} 1) translate(${x} 0)`}>
    <g transform={`translate(0 ${FEET}) rotate(${lean * 2}) scale(1 ${1 - crouch * .022}) translate(0 ${-FEET}) scale(${flip} 1)`}>{children}</g>
    <HeldShield choice={shield} skin={skin}/>
    <g transform={`translate(${fx * turn} ${FEET + fy}) rotate(${angle}) scale(1 ${wl})`}><Weapon id={blade}/></g>
  </g>
}
