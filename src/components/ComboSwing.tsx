import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { Vec } from '../game/types'
import { useReducedMotion } from 'framer-motion'
import { swingAt, swingOf } from '../game/combo'
import { Weapon, weaponFor } from '../game/weapons'
import { HeldShield, HeldWeapon } from './SkinShape'
import { KITS } from '../game/arena'

const FEET = 12
// The paw grips closer in than the skeleton's long arm would, to suit a chibi cat.
const REACH = .6

/** A Fighter's own cat acting out the combo: it turns, steps and leans with the blade. `cue` is as for WeaponSwing. */
export function ComboSwing({ cue, weapon, shield, skin, cat }:
  { cue: number; weapon?: number; shield?: number; skin: number; cat: (dir?: Vec, frame?: number) => ReactNode }) {
  const reduced = useReducedMotion()
  const id = Math.abs(cue) - 1, flip = Math.sign(cue)
  const [now, setNow] = useState(() => performance.now())
  const swing = swingOf({ id, attacker: '' })
  const { t, pose, done } = swingAt(swing, now)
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
  if (done || reduced || blade < 0) return <>{cat()}<HeldWeapon choice={weapon} skin={skin}/><HeldShield choice={shield} skin={skin}/></>
  const { x = 0, fx = 11, fy = -21, sa = 0, yaw = 0, wl = 1, lean = 0, crouch = 0 } = pose
  const turn = Math.cos(yaw), depth = Math.sin(yaw)
  // The sheet's own directions: a spin really turns the cat through them.
  const dir = { x: turn * flip, y: depth + (t < 0 ? .8 : .35) }
  // Its walking poses double as the step into the blow.
  const frame = t < 0 ? 2 : t < .3 ? 4 : 0
  const angle = Math.atan2(Math.sin(sa), Math.cos(sa) * turn) * 180 / Math.PI + 90
  const hand: [number, number] = [fx * REACH * turn, FEET + fy * REACH]
  const arm = `M${5 * turn} -1L${hand[0]} ${hand[1]}`
  const sword = <g>
    <path d={arm} stroke="#1b1230" strokeWidth="4.4" strokeLinecap="round"/>
    <path d={arm} stroke="#a9bde6" strokeWidth="2.4" strokeLinecap="round"/>
    <g transform={`translate(${hand[0]} ${hand[1]}) rotate(${angle}) scale(1 ${wl})`}><Weapon id={blade}/></g>
    <circle cx={hand[0]} cy={hand[1]} r="2" fill="#fff0d8" stroke="#1b1230" strokeWidth="1"/>
  </g>
  return <g data-swing pointerEvents="none" transform={`scale(${flip} 1) translate(${x * 1.2} 0)`}>
    {depth < -.3 && sword}
    <g transform={`translate(0 ${FEET}) rotate(${lean * 2.2}) scale(${1 + crouch * .015} ${1 - crouch * .025}) translate(0 ${-FEET}) scale(${flip} 1)`}>{cat(dir, frame)}</g>
    <HeldShield choice={shield} skin={skin}/>
    {depth >= -.3 && sword}
  </g>
}
