import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { KITS, roleLight } from '../game/arena'
import type { ArenaEffect } from '../game/arena'
import { SkinShape } from './SkinShape'

type Look = { hair?: number; accessory?: number }
type Props = { effects: ArenaEffect[]; myId: string | null; look?: Look; peers?: (Look & { id: string })[] }
// Long enough that trading clashes never turns into a wall of cut-ins.
const REST_MS = 4000

/** Two close-ups slam in from the sides when your blades meet. Never blocks input. */
export function ClashCutIn({ effects, myId, look, peers }: Props) {
  const [shown, show] = useState<ArenaEffect | null>(null)
  const last = useRef(-REST_MS)
  const reduced = useReducedMotion()
  useEffect(() => {
    const e = effects.find(e => e.duel && e.outcome === 'clash' && (e.attacker === myId || e.target === myId))
    if (!e || reduced || performance.now() - last.current < REST_MS) return
    last.current = performance.now()
    show(e)
  }, [effects, myId, reduced])
  useEffect(() => {
    if (!shown) return
    const timer = window.setTimeout(() => show(null), 1200)
    return () => window.clearTimeout(timer)
  }, [shown])
  if (!shown) return null
  const mine = shown.attacker === myId
  const sides = [
    { id: myId, skin: (mine ? shown.skin : shown.foeSkin) ?? 0, dir: 1 },
    { id: mine ? shown.target : shown.attacker, skin: (mine ? shown.foeSkin : shown.skin) ?? 0, dir: -1 },
  ]
  return <div className="clash-cutin" aria-hidden="true" key={shown.id}>
    {sides.map(({ id, skin, dir }) => {
      const style = id === myId ? look : peers?.find(p => p.id === id)
      const color = roleLight[KITS[skin].role]
      return <div key={dir} className={dir > 0 ? 'left' : 'right'} style={{ borderColor: color }}>
        <svg viewBox="-20 -36 40 24" preserveAspectRatio="xMidYMid slice">
          <SkinShape skin={skin} hair={style?.hair} accessory={style?.accessory} dir={{ x: dir, y: 1 }}/>
          <path d={`M${-18 * dir} -12 ${15 * dir} -36`} stroke="#fff" strokeWidth="1.6"/>
          <path d={`M${-18 * dir} -11 ${15 * dir} -35`} stroke={color} strokeWidth=".8"/>
          <path className="glint" d="M0-31 1-25 8-24 1-23 0-17-1-23-8-24-1-25Z" fill="#fff"/>
        </svg>
      </div>
    })}
  </div>
}
