import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import { useReducedMotion } from 'framer-motion'
import { KITS } from '../game/arena'
import sheets from '../game/slashSheets.json'
import type { ArenaEffect } from '../game/arena'
import type { ClashLens } from '../game/clashMotion'

const LIFE = 560
type Sheet = keyof typeof sheets
const ROLE_SHEET: Record<string, Sheet> = { Fighter: 'frost', Tank: 'ember', Mage: 'violet', Healer: 'frost' }

/** One pass of a pixel slash from the sheet, centred on 0,0 and facing right. */
function Slash({ sheet, anim, t, scale = 1 }: { sheet: Sheet; anim: string; t: number; scale?: number }) {
  const { size, anims } = sheets[sheet]
  let left = t
  const frame = (anims as unknown as Record<string, number[][]>)[anim].find(f => (left -= f[2]) < 0)
  if (!frame) return null
  return <svg x={-40*scale} y={-32*scale} width={80*scale} height={64*scale} viewBox={`${frame[0]} ${frame[1]} 80 64`}>
    <image href={`${import.meta.env.BASE_URL}fx/slash/${sheet}.png`} width={size[0]} height={size[1]} style={{ imageRendering: 'pixelated' }}/>
  </svg>
}

function swingAnim(skin: number, id: number) {
  const role = KITS[skin].role
  return role === 'Tank' ? 'slash-cleave' : role === 'Mage' ? 'slash-arc' : role === 'Healer' ? 'slash-sweep'
    : id % 2 ? 'slash-diag' : 'slash-uppercut'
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
        own = k < 1 ? { x, y, zoom: 1 + .2 * punch, kickX: Math.sin(t * .09) * 3 * (1 - k), kickY: Math.sin(t * .11) * 2 * (1 - k) } : null
        lens.current = own
      }
      if (t < LIFE) raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); if (lens.current === own) lens.current = null }
  }, [reduced, clash, local, lens, x, y])

  if (reduced || age >= LIFE) return null
  const face = e.destination.x < e.origin.x ? -1 : 1
  const skin = e.skin ?? 0, foe = e.foeSkin ?? skin
  const sheet = (n: number) => ROLE_SHEET[KITS[n].role]
  if (e.slash) return <g pointerEvents="none" transform={`translate(${e.destination.x} ${e.destination.y - 14}) scale(${face} 1)`}>
    <Slash sheet="basic" anim="slash" t={age} scale={2}/>
  </g>
  if (clash) return <g pointerEvents="none">
    <g transform={`translate(${x} ${y}) scale(${face} 1)`}>
      <Slash sheet={sheet(skin)} anim="slash-cross" t={age} scale={.75}/>
      <g transform="scale(-1 1)"><Slash sheet={sheet(foe)} anim="slash-cross" t={age} scale={.75}/></g>
      <Slash sheet="basic" anim="hit" t={age}/>
    </g>
  </g>
  if (e.outcome !== 'windup' && e.outcome !== 'miss') return null
  return <g pointerEvents="none" transform={`translate(${e.origin.x + 28*face} ${e.origin.y - 14}) scale(${face} 1)`}>
    <Slash sheet={sheet(skin)} anim={swingAnim(skin, e.id)} t={age} scale={2}/>
  </g>
}
