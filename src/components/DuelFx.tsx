import { SkinShape } from './SkinShape'
import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { useReducedMotion } from 'framer-motion'
import { KITS } from '../game/arena'
import { SHIELD_COLOR, shieldFor, WEAPON_COLOR, weaponFor } from '../game/weapons'
import sheets from '../game/slashSheets.json'
import type { ArenaEffect } from '../game/arena'
import type { ClashLens } from '../game/clashMotion'

const LIFE = 640
// The player's own legendary skill art, by equipment id.
const WEAPON_SKILL: Record<number, string> = { 12: 'blade-void', 13: 'blade-sun', 14: 'blade-ember', 15: 'staff-void', 16: 'staff-sun', 17: 'staff-frost', 18: 'book-0-cast', 19: 'book-1-cast', 20: 'book-2-cast', 21: 'book-3-cast' }
const SHIELD_SKILL: Record<number, string> = { 6: 'shield-void', 7: 'shield-wing', 8: 'shield-ember' }
export type Gear = { weapon?: number; shield?: number }

/** A legendary burst: swells out of the impact, turns a little, and fades. */
function Skill({ name, t, size = 100 }: { name: string | undefined; t: number; size?: number }) {
  if (!name || t < 0 || t >= 620) return null
  const k = t / 620, grow = size * (.55 + .55 * ease(k * 2.2))
  return <image href={`${import.meta.env.BASE_URL}fx/skills/${name}.png`} x={-grow / 2} y={-grow / 2} width={grow} height={grow}
    opacity={Math.min(1, (1 - k) * 2.5)} transform={`rotate(${-14 + 28 * k})`}/>
}

/** A streak that follows a boosted cat, read off wherever it is currently drawn. */
export function Trail({ id, from, until, color }: { id: string; from: number; until: number; color: string }) {
  const lines = useRef<SVGGElement>(null)
  const span = useRef({ from, until })
  span.current = { from, until }
  useEffect(() => {
    const points: string[] = []
    let raf = 0
    const tick = (now: number) => {
      const at = document.querySelector(`[data-cat="${CSS.escape(id)}"]`)?.getAttribute('transform')?.match(/translate\(([-\d.]+)[ ,]+([-\d.]+)/)
      const { from, until } = span.current
      if (at && now >= from && now < until) points.push(`${at[1]},${Number(at[2]) - 8}`)
      else points.shift()
      if (points.length > 34) points.shift()
      lines.current?.childNodes.forEach((line, i) => (line as SVGElement).setAttribute('points', points.slice([0, 12, 23][i]).join(' ')))
      if (now < span.current.until + 300) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [id])
  return <g ref={lines} fill="none" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
    <polyline stroke={color} strokeWidth="32" opacity=".25"/>
    <polyline stroke={color} strokeWidth="18" opacity=".6"/>
    <polyline stroke="#fff" strokeWidth="7" opacity=".9"/>
  </g>
}
type Sheet = keyof typeof sheets
const ROLE_SHEET: Record<string, Sheet> = { Fighter: 'frost', Tank: 'ember', Mage: 'violet', Healer: 'frost' }

/** One pass of a pixel slash from the sheet, centred on 0,0 and facing right. */
function Slash({ sheet, anim, t, scale = 1, tint }: { sheet: Sheet; anim: string; t: number; scale?: number; tint?: string }) {
  const { size, anims } = sheets[sheet]
  if (t < 0) return null
  let left = t
  const frame = (anims as unknown as Record<string, number[][]>)[anim].find(f => (left -= f[2]) < 0)
  if (!frame) return null
  const id = tint && 'tint-' + tint.slice(1)
  const [r, g, b] = tint ? [1, 3, 5].map(i => parseInt(tint.slice(i, i + 2), 16) / 255) : []
  return <>
    {tint && <filter id={id} colorInterpolationFilters="sRGB">
      <feColorMatrix type="matrix" values={[r, g, b].map(c => `${c * .6} ${c * 1.2} ${c * .2} 0 .08`).join(' ') + ' 0 0 0 1 0'}/>
    </filter>}
    <svg x={-40*scale} y={-32*scale} width={80*scale} height={64*scale} viewBox={`${frame[0]} ${frame[1]} 80 64`}>
    <image href={`${import.meta.env.BASE_URL}fx/slash/${sheet}.png`} width={size[0]} height={size[1]} style={{ imageRendering: 'pixelated' }} filter={id ? `url(#${id})` : undefined}/>
    </svg>
  </>
}

function swingAnim(skin: number, id: number) {
  const role = KITS[skin].role
  return role === 'Tank' ? 'slash-cleave' : role === 'Mage' ? 'slash-arc' : role === 'Healer' ? 'slash-sweep'
    : id % 2 ? 'slash-diag' : 'slash-uppercut'
}

const CLASH_LIFE = 1900
const ease = (v: number) => 1 - (1 - Math.max(0, Math.min(1, v))) ** 3
// Stable pseudo-random so every frame of one clash draws the same streaks.
const rand = (seed: number) => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v) }
const needle = 'M-60 0 0-3.5 60 0 0 3.5Z'
const star = 'M0-60 3-5 90 0 3 5 0 60-3 5-90 0-3-5Z'

/** Anime blade exchange: a glint, a flurry of cuts with sparks, then one big burst. Plain paths only. */
function Exchange({ t, seed, a, b }: { t: number; seed: number; a: string; b: string }) {
  const flash = (at: number, size: number) => t >= at && t < at + 220 && <g opacity={1 - (t - at) / 220}>
    <circle r={(20 + 55 * ease((t - at) / 220)) * size} fill="#fff" opacity=".35"/>
    <path d={star} fill="#fff" transform={`rotate(${at / 9 - 12}) scale(${(.4 + ease((t - at) / 90)) * size})`}/>
  </g>
  const burst = (at: number, length: number, size: number) => {
    const k = (t - at) / length
    if (k < 0 || k >= 1) return null
    return <g opacity={1 - k}>
      <ellipse cy="26" rx={(20 + 110 * ease(k)) * size} ry={(6 + 30 * ease(k)) * size} fill="none" stroke="#fff" strokeWidth={6 * (1 - k)}/>
      <circle r={(12 + 80 * ease(k)) * size} fill="none" stroke={a} strokeWidth={9 * (1 - k)}/>
      <circle r={(6 + 55 * ease(k)) * size} fill="none" stroke={b} strokeWidth={6 * (1 - k)}/>
      {Array.from({ length: 14 }, (_, n) => <rect key={n} width="6" height="6" fill={n % 2 ? '#8a6a48' : '#5b4632'}
        x={(rand(seed + n + at) - .5) * 230 * ease(k) * size} y={24 - Math.sin(Math.PI * k) * (25 + 60 * rand(seed + n))}/>)}
    </g>
  }
  const sparks = (at: number, count: number) => {
    const k = (t - at) / 650
    return k >= 0 && k < 1 && Array.from({ length: count }, (_, n) => {
      const turn = rand(seed + n + at + 53) * Math.PI * 2, reach = (35 + 100 * rand(seed + n + at + 91)) * ease(k)
      const x = Math.cos(turn) * reach, y = Math.sin(turn) * reach * .7 + 55 * k * k
      return <path key={n} d={`M${x} ${y}l${-Math.cos(turn) * 11 * (1 - k)} ${-Math.sin(turn) * 7 * (1 - k)}`}
        stroke={n % 3 ? '#ffd766' : '#fff'} strokeWidth="2.4" opacity={1 - k}/>
    })
  }
  return <g>
    {flash(0, 1)}{flash(620, .9)}{flash(1220, 1.3)}
    {/* Cuts from every side, each a little further out than the last. */}
    {Array.from({ length: 38 }, (_, n) => {
      const k = (t - 50 - n * 31) / 180
      if (k < 0 || k >= 1) return null
      const spread = 1.2 + n / 16
      const x = (rand(seed + n) - .5) * 60 * spread, y = (rand(seed + n + 31) - .5) * 42 * spread
      return <g key={n} transform={`translate(${x} ${y})`} opacity={1 - k * k}>
        <g transform={`rotate(${rand(seed + n + 7) * 180}) scale(${.6 + 1.7 * ease(k)} ${2.2 - 1.6 * k})`}>
          <path d={needle} fill={n % 2 ? a : b}/><path d={needle} fill="#fff" transform="scale(.75 .4)"/>
        </g>
        <path d={star} fill="#fff7c2" transform={`scale(${.26 * (1 - k)})`}/>
      </g>
    })}
    {t > 90 && t < 1200 && Math.floor(t / 55) % 2 === 0 && [a, b, '#fff', a, b, a, b, '#fff'].map((color, n) => {
      const turn = rand(seed + n * 13 + Math.floor(t / 110)) * 360
      return <polyline key={n} fill="none" stroke={color} strokeWidth="3.5" transform={`rotate(${turn}) scale(${1.4 + n * .2})`} points="6,0 18,-7 27,3 41,-6 56,1"/>
    })}
    {sparks(0, 30)}{sparks(310, 20)}{sparks(620, 34)}{sparks(920, 20)}{sparks(1220, 52)}
    {burst(0, 380, .7)}{burst(310, 300, .5)}{burst(920, 300, .6)}{burst(620, 420, 1)}{burst(1220, 620, 1.7)}{burst(1340, 500, 1.15)}
    {/* Speed lines torn outwards on every impact. */}
    {[0, 620, 1220].map(at => t >= at && t < at + 300 && <g key={at} opacity={1 - (t - at) / 300}>
      {Array.from({ length: 16 }, (_, n) => <path key={n} d={needle} fill={n % 3 === 2 ? '#fff' : n % 3 ? b : a}
        transform={`rotate(${n * 22.5 + rand(seed + n + at) * 14}) translate(${70 + 130 * ease((t - at) / 300)} 0) scale(${.7 + rand(seed + n)} 1.3)`}/>)}
    </g>)}
  </g>
}

// Impacts land with the glint flashes; between them the cats are too fast to see.
const IMPACTS = [0, 620, 1220]
const VANISH_MS = 1410
const PASS_ANGLE = [0, 2.35, -.8]
type Spot = { x: number; y: number }

/** Where one duelist's shadow is, or null while it is moving too fast to see. side is 1 or -1. */
function shadowAt(t: number, side: number, mid: Spot, end: Spot) {
  for (const [n, hit] of IMPACTS.entries()) {
    const k = t - hit
    if (k < -150 || k >= 190) continue
    const dx = -side * Math.cos(PASS_ANGLE[n]), dy = -side * Math.sin(PASS_ANGLE[n]) * .6
    if (n === 2 && k > 0) { // thrown clear, to where the server put them
      const u = ease(k / 190)
      return { x: mid.x + (end.x - mid.x) * u, y: mid.y + (end.y - mid.y) * u, dx: Math.sign(end.x - mid.x), dy: 0 }
    }
    const away = k < 0 ? 12 - k / 150 * 100 : 12 + ease(k / 190) * 90
    return { x: mid.x + dx * away, y: mid.y + dy * away, dx: k < 0 ? -dx : dx, dy: k < 0 ? -dy : dy }
  }
  return null
}

function Shadows({ t, skin, side, mid, end, color }: { t: number; skin: number; side: number; mid: Spot; end: Spot; color: string }) {
  return <>{[70, 35, 0].map(lag => {
    const at = shadowAt(t - lag, side, mid, end)
    if (!at) return null
    return <g key={lag} transform={`translate(${at.x} ${at.y})`} opacity={lag ? .45 - lag / 250 : 1}>
      {!lag && <path d={`M0-6L${-at.dx * 75} ${-6 - at.dy * 75}`} stroke={color} strokeWidth="7" strokeLinecap="round" opacity=".55"/>}
      <g style={{ filter: 'brightness(0)' }}><SkinShape skin={skin} dir={{ x: at.dx < 0 ? -1 : 1, y: 0 }}/></g>
    </g>
  })}</>
}

type Props = { effect: ArenaEffect; myId: string | null; lens: RefObject<ClashLens | null>; gear: (id: string | null | undefined) => Gear }

export function DuelFx({ effect: e, myId, lens, gear }: Props) {
  const [age, setAge] = useState(0)
  const reduced = useReducedMotion()
  const clash = e.outcome === 'clash'
  // A tank's "weapon" is its shield, so that supplies its colour and art.
  const colorOf = (id: string | null | undefined, skin: number) => {
    const role = KITS[skin].role
    return role === 'Tank' ? SHIELD_COLOR[shieldFor(gear(id).shield, role)] : WEAPON_COLOR[weaponFor(gear(id).weapon, role)]
  }
  const artOf = (id: string | null | undefined, skin: number) => {
    const role = KITS[skin].role
    return role === 'Tank' ? SHIELD_SKILL[shieldFor(gear(id).shield, role)] : WEAPON_SKILL[weaponFor(gear(id).weapon, role)]
  }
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
        const punch = ease(t / 90) * (1 - ease((t - 1400) / 300))
        const shake = t < 1220 ? 7 : 15 * Math.max(0, 1 - (t - 1220) / 380)
        own = t < 1700 ? { x, y, zoom: 1 + .15 * punch, kickX: Math.sin(t * .09) * shake, kickY: Math.sin(t * .11) * shake * .6 } : null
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
  const mine = colorOf(e.attacker, skin), theirs = colorOf(e.target, foe)
  if (e.slash) return <g pointerEvents="none" transform={`translate(${e.destination.x} ${e.destination.y - 14}) scale(${face} 1)`}>
    <Slash sheet="basic" anim="slash" t={age} scale={2}/>
  </g>
  if (clash) {
    const mid = { x, y: y + 17 }
    const end = (id: string | null | undefined, from: Spot) => (id && e.pushes?.[id]) || from
    // Hide the real cats (my own is drawn under the key "me") while their shadows fight.
    const hidden = [e.attacker, e.target].map(id => `[data-cat="${CSS.escape(id === myId ? 'me' : id ?? '')}"]`)
    return <g pointerEvents="none">
    {age < VANISH_MS && <style>{`${hidden.join(',')}{opacity:0}`}</style>}
    <Shadows t={age} skin={skin} side={1} mid={mid} end={end(e.attacker, e.origin)} color={mine}/>
    <Shadows t={age} skin={foe} side={-1} mid={mid} end={end(e.target, e.destination)} color={theirs}/>
    <g transform={`translate(${x} ${y})`}>
    <g transform={`scale(${face} 1)`}>
      <Slash sheet={sheet(skin)} anim="slash-cross" t={age - 1220} scale={2} tint={mine}/>
      <g transform="scale(-1 1)"><Slash sheet={sheet(foe)} anim="slash-cross" t={age - 1220} scale={2} tint={theirs}/></g>
      <Slash sheet="basic" anim="hit" t={age} scale={1.6} tint={mine}/>
      <Slash sheet="basic" anim="hit" t={age - 620} scale={2.3} tint={theirs}/>
      <Slash sheet="basic" anim="hit" t={age - 1220} scale={3.2} tint={mine}/>
    </g>
    <g transform="translate(-34 -6)"><Skill name={artOf(e.attacker, skin)} t={age - 1220} size={120}/></g>
    <g transform="translate(34 -6)"><Skill name={artOf(e.target, foe)} t={age - 1220} size={120}/></g>
    <Exchange t={age} seed={e.id} a={mine} b={theirs}/>
  </g>
  </g>
  }
  if (e.outcome === 'heal') {
    const book = weaponFor(gear(e.attacker).weapon, KITS[skin].role)
    return <g pointerEvents="none" transform={`translate(${e.destination.x} ${e.destination.y - 22})`}>
      <Skill name={book >= 18 ? `book-${book - 18}-heal` : undefined} t={age} size={95}/>
    </g>
  }
  if (e.move === 'block') return <g pointerEvents="none" transform={`translate(${e.origin.x} ${e.origin.y - 12})`}>
    <Skill name={SHIELD_SKILL[shieldFor(gear(e.attacker).shield, KITS[skin].role)]} t={age} size={90}/>
  </g>
  if (e.outcome !== 'windup' && e.outcome !== 'miss') return null
  const k = Math.min(1, age / LIFE)
  return <g pointerEvents="none" transform={`translate(${e.origin.x + 28*face} ${e.origin.y - 14}) scale(${face} 1)`}>
    <Slash sheet={sheet(skin)} anim={swingAnim(skin, e.id)} t={age} scale={2} tint={mine}/>
    {/* <g transform="translate(18 0)"><Skill name={artOf(e.attacker, skin)} t={age}/></g> */}
    {e.flewFrom && <path d={`M0 0L${(e.flewFrom.x - e.origin.x) * face - 28} ${e.flewFrom.y - e.origin.y}`}
      stroke={mine} strokeWidth={14 * (1 - k)} strokeLinecap="round" opacity={.8 * (1 - k)}/>}
  </g>
}
