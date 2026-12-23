import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import { useReducedMotion } from 'framer-motion'
import { KITS, roleLight } from '../game/arena'
import sheets from '../game/slashSheets.json'
import type { ArenaEffect } from '../game/arena'
import type { ClashLens } from '../game/clashMotion'

const LIFE = 560
type Sheet = keyof typeof sheets
const ROLE_SHEET: Record<string, Sheet> = { Fighter: 'frost', Tank: 'ember', Mage: 'violet', Healer: 'frost' }

/** One pass of a pixel slash from the sheet, centred on 0,0 and facing right. */
function Slash({ sheet, anim, t, scale = 1 }: { sheet: Sheet; anim: string; t: number; scale?: number }) {
  const { size, anims } = sheets[sheet]
  if (t < 0) return null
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

const CLASH_LIFE = 1100
const ease = (v: number) => 1 - (1 - Math.max(0, Math.min(1, v))) ** 3
// Stable pseudo-random so every frame of one clash draws the same streaks.
const rand = (seed: number) => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v) }
const needle = 'M-60 0 0-3.5 60 0 0 3.5Z'
const star = 'M0-60 3-5 90 0 3 5 0 60-3 5-90 0-3-5Z'

/** Anime blade exchange: a glint, a flurry of cuts with sparks, then one big burst. Plain paths only. */
function Exchange({ t, seed, a, b }: { t: number; seed: number; a: string; b: string }) {
  const burst = (t - 560) / 480
  return <g>
    {t < 220 && <g opacity={1 - t / 220}>
      <circle r={20 + 55 * ease(t / 220)} fill="#fff" opacity=".35"/>
      <path d={star} fill="#fff" transform={`rotate(-12) scale(${.4 + ease(t / 90)})`}/>
    </g>}
    {Array.from({ length: 8 }, (_, n) => {
      const k = (t - 70 - n * 62) / 150
      if (k < 0 || k >= 1) return null
      const x = (rand(seed + n) - .5) * 46, y = (rand(seed + n + 31) - .5) * 34
      return <g key={n} transform={`translate(${x} ${y})`} opacity={1 - k * k}>
        <g transform={`rotate(${rand(seed + n + 7) * 180}) scale(${.35 + ease(k)} ${1.3 - k})`}>
          <path d={needle} fill={n % 2 ? a : b}/><path d={needle} fill="#fff" transform="scale(.75 .4)"/>
        </g>
        <path d={star} fill="#fff7c2" transform={`scale(${.22 * (1 - k)})`}/>
      </g>
    })}
    {t > 90 && t < 560 && Math.floor(t / 55) % 2 === 0 && [a, b].map((color, n) => {
      const turn = rand(seed + n + Math.floor(t / 110)) * 360
      return <polyline key={n} fill="none" stroke={color} strokeWidth="2.5" transform={`rotate(${turn})`} points="6,0 18,-7 27,3 41,-6 56,1"/>
    })}
    {t < 800 && Array.from({ length: 18 }, (_, n) => {
      const k = t / 800, turn = rand(seed + n + 53) * Math.PI * 2, reach = (35 + 75 * rand(seed + n + 91)) * ease(k)
      const x = Math.cos(turn) * reach, y = Math.sin(turn) * reach * .7 + 55 * k * k
      return <path key={n} d={`M${x} ${y}l${-Math.cos(turn) * 9 * (1 - k)} ${-Math.sin(turn) * 6 * (1 - k)}`}
        stroke={n % 3 ? '#ffd766' : '#fff'} strokeWidth="2.2" opacity={1 - k}/>
    })}
    {burst >= 0 && burst < 1 && <g opacity={1 - burst}>
      <ellipse cy="26" rx={20 + 100 * ease(burst)} ry={6 + 28 * ease(burst)} fill="none" stroke="#fff" strokeWidth={5 * (1 - burst)}/>
      <circle r={12 + 70 * ease(burst)} fill="none" stroke={a} strokeWidth={8 * (1 - burst)}/>
      {Array.from({ length: 10 }, (_, n) => <rect key={n} width="6" height="6" fill={n % 2 ? '#8a6a48' : '#5b4632'}
        x={(rand(seed + n + 11) - .5) * 190 * ease(burst)} y={24 - Math.sin(Math.PI * burst) * (25 + 45 * rand(seed + n))}/>)}
    </g>}
  </g>
}

type Props = { effect: ArenaEffect; myId: string | null; lens: RefObject<ClashLens | null> }

export function DuelFx({ effect: e, myId, lens }: Props) {
  const [age, setAge] = useState(0)
  const reduced = useReducedMotion()
  const clash = e.outcome === 'clash'
  const life = clash ? CLASH_LIFE : LIFE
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
      // Snap in, hold through the flurry, pull back out. Only for your own clashes.
      if (clash && local) {
        const punch = ease(t / 90) * (1 - ease((t - 700) / 300))
        const shake = (t < 560 ? 3 : 7 * Math.max(0, 1 - (t - 560) / 260))
        own = t < 1000 ? { x, y, zoom: 1 + .42 * punch, kickX: Math.sin(t * .09) * shake, kickY: Math.sin(t * .11) * shake * .6 } : null
        lens.current = own
      }
      if (t < life) raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); if (lens.current === own) lens.current = null }
  }, [reduced, clash, local, lens, x, y, life])

  if (reduced || age >= life) return null
  const face = e.destination.x < e.origin.x ? -1 : 1
  const skin = e.skin ?? 0, foe = e.foeSkin ?? skin
  const sheet = (n: number) => ROLE_SHEET[KITS[n].role]
  if (e.slash) return <g pointerEvents="none" transform={`translate(${e.destination.x} ${e.destination.y - 14}) scale(${face} 1)`}>
    <Slash sheet="basic" anim="slash" t={age} scale={2}/>
  </g>
  if (clash) return <g pointerEvents="none" transform={`translate(${x} ${y})`}>
    <g transform={`scale(${face} 1)`}>
      <Slash sheet={sheet(skin)} anim="slash-cross" t={age - 560} scale={.75}/>
      <g transform="scale(-1 1)"><Slash sheet={sheet(foe)} anim="slash-cross" t={age - 560} scale={.75}/></g>
      <Slash sheet="basic" anim="hit" t={age}/>
    </g>
    <Exchange t={age} seed={e.id} a={roleLight[KITS[skin].role]} b={roleLight[KITS[foe].role]}/>
  </g>
  if (e.outcome !== 'windup' && e.outcome !== 'miss') return null
  return <g pointerEvents="none" transform={`translate(${e.origin.x + 28*face} ${e.origin.y - 14}) scale(${face} 1)`}>
    <Slash sheet={sheet(skin)} anim={swingAnim(skin, e.id)} t={age} scale={2}/>
  </g>
}
