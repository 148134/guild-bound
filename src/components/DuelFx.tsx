import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import { useReducedMotion } from 'framer-motion'
import { KITS, roleLight } from '../game/arena'
import type { ArenaEffect } from '../game/arena'
import type { ClashLens } from '../game/clashMotion'
import { Flashes } from './WeaponClash'

const LIFE = 520

/** A sword about twice the height of a cat, hilt at 0,0 and pointing up. */
export function Sword({ color }: { color: string }) {
  return <g stroke="#1b1230" strokeWidth="1.5" strokeLinejoin="round">
    <path d="M-5-12-7-78 0-96 7-78 5-12Z" fill="#eef4ff"/>
    <path d="M0-16V-84" stroke={color} strokeWidth="2.5" fill="none"/>
    <path d="M-14-13H14L10-7H-10Z" fill={color}/>
    <path d="M-3-7H3V7H-3Z" fill="#5b3a29"/>
  </g>
}

// One big swing: the blade sweeps through 200 degrees leaving a crescent.
// Mages throw the same arc as raw power.
function Swing({ k, flip, skin }: { k: number; flip: boolean; skin: number }) {
  const role = KITS[skin].role, color = roleLight[role]
  const swing = 1 - (1 - Math.min(1, k * 2.2)) ** 3
  const fade = Math.max(0, 1 - Math.max(0, k - .35) / .65)
  return <g transform={`scale(${flip ? -1 : 1} 1)`} opacity={fade}>
    <g transform={`rotate(${-70 + 100 * swing})`}>
      <path fill={color} opacity=".6" d="M0-112C74-106 118-46 100 34 98-26 58-74 0-80Z" transform="rotate(-38)"/>
      <path fill="#fff" d="M8-104C66-92 98-44 94 14 82-34 52-70 8-90Z" transform="rotate(-30)"/>
    </g>
    {role === 'Mage'
      ? <g transform={`rotate(${-60 + 200 * swing}) translate(0 -74)`}>
          <circle r="20" fill={color} opacity=".55"/><circle r="10" fill="#fff"/>
        </g>
      : <g transform={`rotate(${-60 + 200 * swing})`}><Sword color={color}/></g>}
  </g>
}

type Props = { effect: ArenaEffect; myId: string | null; lens: RefObject<ClashLens | null> }

export function DuelFx({ effect: e, myId, lens }: Props) {
  const [age, setAge] = useState(0)
  const reduced = useReducedMotion()
  const clash = e.outcome === 'clash'
  const local = !!myId && (e.attacker === myId || e.target === myId)
  const x = (e.origin.x + e.destination.x) / 2, y = (e.origin.y + e.destination.y) / 2 - 17

  useEffect(() => {
    if (reduced) return
    const start = performance.now()
    let raf = 0
    let own: ClashLens | null = null
    const draw = (now: number) => {
      const t = now - start
      setAge(t)
      // A short punch-in on your own clashes; the camera is left alone otherwise.
      if (clash && local) {
        const k = Math.min(1, t / 380), punch = Math.sin(Math.PI * k) * (1 - k * .5)
        own = k < 1 ? { x, y, zoom: 1 + .5 * punch, kickX: Math.sin(t * .09) * 5 * (1 - k), kickY: Math.sin(t * .11) * 3 * (1 - k) } : null
        lens.current = own
      }
      if (t < LIFE) raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); if (lens.current === own) lens.current = null }
  }, [reduced, clash, local, lens, x, y])

  if (reduced || age >= LIFE) return null
  const k = age / LIFE
  const flip = e.destination.x < e.origin.x
  const color = roleLight[KITS[e.skin ?? 0].role]
  const foe = roleLight[KITS[e.foeSkin ?? e.skin ?? 0].role]
  if (e.slash) return <g transform={`translate(${e.destination.x} ${e.destination.y - 17}) rotate(${flip ? 35 : -35})`} opacity={1 - k}>
    <path fill={color} d="M-52 0 0-7 52 0 0 7Z" transform={`scale(${.5 + k} ${1 - k})`}/>
    <path fill="#fff" d="M-40 0 0-3 40 0 0 3Z" transform={`scale(${.5 + k} ${1 - k})`}/>
  </g>
  if (clash) return <g pointerEvents="none">
    <g transform={`translate(${e.origin.x} ${e.origin.y - 17})`}><Swing k={k} flip={flip} skin={e.skin ?? 0}/></g>
    <g transform={`translate(${e.destination.x} ${e.destination.y - 17})`}><Swing k={k} flip={!flip} skin={e.foeSkin ?? 0}/></g>
    <g transform={`translate(${x} ${y})`}><Flashes motion={{ t: age, beat: e.id }} ac={color} bc={foe}/></g>
  </g>
  if (e.outcome !== 'windup' && e.outcome !== 'miss') return null
  return <g pointerEvents="none" transform={`translate(${e.origin.x} ${e.origin.y - 17})`}>
    <Swing k={k} flip={flip} skin={e.skin ?? 0}/>
  </g>
}
