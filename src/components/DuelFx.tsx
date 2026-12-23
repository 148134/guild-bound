import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { useReducedMotion } from 'framer-motion'
import { KITS } from '../game/arena'
import { SHIELD_COLOR, shieldFor, WEAPON_COLOR, weaponFor } from '../game/weapons'
import sheets from '../game/slashSheets.json'
import type { ArenaEffect } from '../game/arena'
import type { ClashLens } from '../game/clashMotion'

const LIFE = 520
const isLowFx = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900)

// The player's own legendary skill art, by equipment id.
const WEAPON_SKILL: Record<number, string> = { 12: 'blade-void', 13: 'blade-sun', 14: 'blade-ember', 15: 'staff-void', 16: 'staff-sun', 17: 'staff-frost', 18: 'book-0-cast', 19: 'book-1-cast', 20: 'book-2-cast', 21: 'book-3-cast' }
const SHIELD_SKILL: Record<number, string> = { 6: 'shield-void', 7: 'shield-wing', 8: 'shield-ember' }
export type Gear = { weapon?: number; shield?: number }

/** A legendary burst: swells out of the impact, turns a little, and fades. */
function Skill({ name, t, size = 100 }: { name: string | undefined; t: number; size?: number }) {
  if (!name || t < 0 || t >= 560) return null
  const k = t / 560, grow = size * (.55 + .5 * ease(k * 2.2))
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
    const maxPts = isLowFx() ? 16 : 28
    const selector = `[data-cat="${CSS.escape(id)}"]`
    let el: Element | null = null
    let raf = 0
    let last = 0
    const step = isLowFx() ? 33 : 16
    const tick = (now: number) => {
      if (now - last >= step) {
        last = now
        if (!el || !el.isConnected) el = document.querySelector(selector)
        const at = el?.getAttribute('transform')?.match(/translate\(([-\d.]+)[ ,]+([-\d.]+)/)
        const { from, until } = span.current
        if (at && now >= from && now < until) points.push(`${at[1]},${Number(at[2]) - 8}`)
        else points.shift()
        if (points.length > maxPts) points.shift()
        const mid = Math.floor(maxPts * 0.4)
        const tip = Math.floor(maxPts * 0.72)
        lines.current?.childNodes.forEach((line, i) => (line as SVGElement).setAttribute('points', points.slice([0, mid, tip][i]).join(' ')))
      }
      if (now < span.current.until + 260) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [id])
  return <g ref={lines} fill="none" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
    <polyline stroke={color} strokeWidth="26" opacity=".24"/>
    <polyline stroke={color} strokeWidth="14" opacity=".55"/>
    <polyline stroke="#fff" strokeWidth="6" opacity=".88"/>
  </g>
}

type Sheet = keyof typeof sheets
const ROLE_SHEET: Record<string, Sheet> = { Fighter: 'frost', Tank: 'ember', Mage: 'violet', Healer: 'frost' }

/** One pass of a pixel slash from the sheet without expensive SVG feColorMatrix filters. */
function Slash({ sheet, anim, t, scale = 1 }: { sheet: Sheet; anim: string; t: number; scale?: number }) {
  const { size, anims } = sheets[sheet]
  if (t < 0) return null
  let left = t
  const frame = (anims as unknown as Record<string, number[][]>)[anim].find(f => (left -= f[2]) < 0)
  if (!frame) return null
  return (
    <svg x={-40 * scale} y={-32 * scale} width={80 * scale} height={64 * scale} viewBox={`${frame[0]} ${frame[1]} 80 64`}>
      <image href={`${import.meta.env.BASE_URL}fx/slash/${sheet}.png`} width={size[0]} height={size[1]} style={{ imageRendering: 'pixelated' }} />
    </svg>
  )
}

function swingAnim(skin: number, id: number) {
  const role = KITS[skin].role
  return role === 'Tank' ? 'slash-cleave' : role === 'Mage' ? 'slash-arc' : role === 'Healer' ? 'slash-sweep'
    : id % 2 ? 'slash-diag' : 'slash-uppercut'
}

const CLASH_LIFE = 1750
const ease = (v: number) => 1 - (1 - Math.max(0, Math.min(1, v))) ** 3
const rand = (seed: number) => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v) }
const needle = 'M-60 0 0-3.5 60 0 0 3.5Z'
const star = 'M0-60 3-5 90 0 3 5 0 60-3 5-90 0-3-5Z'

/** Lighter anime blade exchange using plain SVG paths only for smooth mobile framerates. */
function Exchange({ t, seed, a, b, low }: { t: number; seed: number; a: string; b: string; low: boolean }) {
  const cutCount = low ? 10 : 18
  const debrisCount = low ? 4 : 7
  const lineCount = low ? 8 : 12
  const arcColors = low ? [a, b, '#fff'] : [a, b, '#fff', a, b]
  const flash = (at: number, size: number) => t >= at && t < at + 210 && <g opacity={1 - (t - at) / 210}>
    <circle r={(20 + 50 * ease((t - at) / 210)) * size} fill="#fff" opacity=".32"/>
    <path d={star} fill="#fff" transform={`rotate(${at / 9 - 12}) scale(${(.4 + ease((t - at) / 90)) * size})`}/>
  </g>
  const burst = (at: number, length: number, size: number) => {
    const k = (t - at) / length
    if (k < 0 || k >= 1) return null
    return <g opacity={1 - k}>
      <ellipse cy="26" rx={(20 + 105 * ease(k)) * size} ry={(6 + 28 * ease(k)) * size} fill="none" stroke="#fff" strokeWidth={5 * (1 - k)}/>
      <circle r={(12 + 76 * ease(k)) * size} fill="none" stroke={a} strokeWidth={8 * (1 - k)}/>
      <circle r={(6 + 52 * ease(k)) * size} fill="none" stroke={b} strokeWidth={5 * (1 - k)}/>
      {Array.from({ length: debrisCount }, (_, n) => <rect key={n} width="5" height="5" fill={n % 2 ? '#8a6a48' : '#5b4632'}
        x={(rand(seed + n + at) - .5) * 210 * ease(k) * size} y={24 - Math.sin(Math.PI * k) * (22 + 54 * rand(seed + n))}/>)}
    </g>
  }
  const sparks = (at: number, count: number) => {
    const k = (t - at) / 560
    return k >= 0 && k < 1 && Array.from({ length: count }, (_, n) => {
      const turn = rand(seed + n + at + 53) * Math.PI * 2, reach = (32 + 95 * rand(seed + n + at + 91)) * ease(k)
      const x = Math.cos(turn) * reach, y = Math.sin(turn) * reach * .7 + 50 * k * k
      return <path key={n} d={`M${x} ${y}l${-Math.cos(turn) * 10 * (1 - k)} ${-Math.sin(turn) * 6 * (1 - k)}`}
        stroke={n % 3 ? '#ffd766' : '#fff'} strokeWidth="2.4" opacity={1 - k}/>
    })
  }
  return <g>
    {flash(0, 1)}{flash(620, .9)}{flash(1220, 1.25)}
    {Array.from({ length: cutCount }, (_, n) => {
      const k = (t - 50 - n * (low ? 95 : 55)) / 180
      if (k < 0 || k >= 1) return null
      const spread = 1.2 + n / 10
      const x = (rand(seed + n) - .5) * 56 * spread, y = (rand(seed + n + 31) - .5) * 40 * spread
      return <g key={n} transform={`translate(${x} ${y})`} opacity={1 - k * k}>
        <g transform={`rotate(${rand(seed + n + 7) * 180}) scale(${.6 + 1.5 * ease(k)} ${2 - 1.4 * k})`}>
          <path d={needle} fill={n % 2 ? a : b}/>
        </g>
        <path d={star} fill="#fff7c2" transform={`scale(${.22 * (1 - k)})`}/>
      </g>
    })}
    {t > 90 && t < 1200 && Math.floor(t / 70) % 2 === 0 && arcColors.map((color, n) => {
      const turn = rand(seed + n * 13 + Math.floor(t / 120)) * 360
      return <polyline key={n} fill="none" stroke={color} strokeWidth="3.2" transform={`rotate(${turn}) scale(${1.4 + n * .22})`} points="6,0 18,-7 27,3 41,-6 56,1"/>
    })}
    {sparks(0, low ? 10 : 16)}{sparks(620, low ? 10 : 18)}{sparks(1220, low ? 16 : 26)}
    {burst(0, 360, .7)}{burst(620, 400, 1)}{burst(1220, 560, 1.55)}
    {[0, 620, 1220].map(at => t >= at && t < at + 260 && <g key={at} opacity={1 - (t - at) / 260}>
      {Array.from({ length: lineCount }, (_, n) => <path key={n} d={needle} fill={n % 3 === 2 ? '#fff' : n % 3 ? b : a}
        transform={`rotate(${n * (360 / lineCount) + rand(seed + n + at) * 12}) translate(${68 + 120 * ease((t - at) / 260)} 0) scale(${.7 + rand(seed + n)} 1.2)`}/>)}
    </g>)}
  </g>
}

const IMPACTS = [0, 620, 1220]
const PASS_ANGLE = [0, 2.35, -.8]
type Spot = { x: number; y: number }

function shadowAt(t: number, side: number, mid: Spot, end: Spot) {
  for (const [n, hit] of IMPACTS.entries()) {
    const k = t - hit
    if (k < -150 || k >= 190) continue
    const dx = -side * Math.cos(PASS_ANGLE[n]), dy = -side * Math.sin(PASS_ANGLE[n]) * .6
    if (n === 2 && k > 0) {
      const u = ease(k / 190)
      return { x: mid.x + (end.x - mid.x) * u, y: mid.y + (end.y - mid.y) * u, dx: Math.sign(end.x - mid.x), dy: 0 }
    }
    const away = k < 0 ? 12 - k / 150 * 100 : 12 + ease(k / 190) * 90
    return { x: mid.x + dx * away, y: mid.y + dy * away, dx: k < 0 ? -dx : dx, dy: k < 0 ? -dy : dy }
  }
  return null
}

/** Lightweight silhouette streaks without CSS filter: brightness(0) on full sprites. */
function Streaks({ t, side, mid, end, color, low }: { t: number; side: number; mid: Spot; end: Spot; color: string; low: boolean }) {
  const lags = low ? [0] : [45, 0]
  return <>{lags.map(lag => {
    const at = shadowAt(t - lag, side, mid, end)
    if (!at) return null
    return <g key={lag} transform={`translate(${at.x} ${at.y - 6})`} opacity={lag ? .4 : .9}>
      <path d={`M0 0L${-at.dx * 72} ${-at.dy * 72}`} stroke={color} strokeWidth={lag ? 5 : 8} strokeLinecap="round" opacity=".65"/>
      <ellipse rx="14" ry="18" fill="#120b24" stroke={color} strokeWidth="2"/>
    </g>
  })}</>
}

type Props = { effect: ArenaEffect; myId: string | null; lens: RefObject<ClashLens | null>; gear: (id: string | null | undefined) => Gear }

export function DuelFx({ effect: e, myId, lens, gear }: Props) {
  const [age, setAge] = useState(0)
  const reduced = useReducedMotion()
  const low = isLowFx()
  const clash = e.outcome === 'clash'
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
    let lastDraw = 0
    const frameGap = low ? 33 : 16
    let own: ClashLens | null = null
    const draw = (now: number) => {
      const t = now - start
      if (t >= life) {
        setAge(life)
        if (lens.current === own) lens.current = null
        return
      }
      if (now - lastDraw >= frameGap) {
        lastDraw = now
        setAge(t)
        if (clash && local) {
          const punch = ease(t / 90) * (1 - ease((t - 1350) / 280))
          const shake = t < 1220 ? (low ? 4 : 6) : (low ? 9 : 14) * Math.max(0, 1 - (t - 1220) / 360)
          own = t < 1640 ? { x, y, zoom: 1 + (low ? .09 : .14) * punch, kickX: Math.sin(t * .09) * shake, kickY: Math.sin(t * .11) * shake * .6 } : null
          lens.current = own
        }
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); if (lens.current === own) lens.current = null }
  }, [reduced, clash, local, lens, x, y, life, low])

  if (reduced || age >= life) return null
  const face = e.destination.x < e.origin.x ? -1 : 1
  const skin = e.skin ?? 0, foe = e.foeSkin ?? skin
  const sheet = (n: number) => ROLE_SHEET[KITS[n].role]
  const mine = colorOf(e.attacker, skin), theirs = colorOf(e.target, foe)
  if (e.slash) return <g pointerEvents="none" transform={`translate(${e.destination.x} ${e.destination.y - 14}) scale(${face} 1)`}>
    <Slash sheet="basic" anim="slash" t={age} scale={1.9}/>
  </g>
  if (clash) {
    const mid = { x, y: y + 17 }
    const end = (id: string | null | undefined, from: Spot) => (id && e.pushes?.[id]) || from
    return <g pointerEvents="none">
      <Streaks t={age} side={1} mid={mid} end={end(e.attacker, e.origin)} color={mine} low={low}/>
      <Streaks t={age} side={-1} mid={mid} end={end(e.target, e.destination)} color={theirs} low={low}/>
      <g transform={`translate(${x} ${y})`}>
        <g transform={`scale(${face} 1)`}>
          <Slash sheet={sheet(skin)} anim="slash-cross" t={age - 1220} scale={1.9}/>
          {!low && <g transform="scale(-1 1)"><Slash sheet={sheet(foe)} anim="slash-cross" t={age - 1220} scale={1.9}/></g>}
          <Slash sheet="basic" anim="hit" t={age} scale={1.8}/>
        </g>
        {!low && <g transform="translate(-32 -6)"><Skill name={artOf(e.attacker, skin)} t={age - 1220} size={110}/></g>}
        <g transform="translate(0 -6)"><Skill name={artOf(e.target, foe)} t={age - 1220} size={112}/></g>
        <Exchange t={age} seed={e.id} a={mine} b={theirs} low={low}/>
      </g>
    </g>
  }
  if (e.outcome === 'heal') {
    const book = weaponFor(gear(e.attacker).weapon, KITS[skin].role)
    return <g pointerEvents="none" transform={`translate(${e.destination.x} ${e.destination.y - 22})`}>
      <Skill name={book >= 18 ? `book-${book - 18}-heal` : undefined} t={age} size={90}/>
    </g>
  }
  if (e.move === 'block') return <g pointerEvents="none" transform={`translate(${e.origin.x} ${e.origin.y - 12})`}>
    <Skill name={SHIELD_SKILL[shieldFor(gear(e.attacker).shield, KITS[skin].role)]} t={age} size={86}/>
  </g>
  if (e.outcome !== 'windup' && e.outcome !== 'miss') return null
  const k = Math.min(1, age / LIFE)
  return <g pointerEvents="none" transform={`translate(${e.origin.x + 28 * face} ${e.origin.y - 14}) scale(${face} 1)`}>
    <Slash sheet={sheet(skin)} anim={swingAnim(skin, e.id)} t={age} scale={1.85}/>
    {!low && <g transform="translate(18 0)"><Skill name={artOf(e.attacker, skin)} t={age}/></g>}
    {e.flewFrom && <path d={`M0 0L${(e.flewFrom.x - e.origin.x) * face - 28} ${e.flewFrom.y - e.origin.y}`}
      stroke={mine} strokeWidth={12 * (1 - k)} strokeLinecap="round" opacity={.8 * (1 - k)}/>}
  </g>
}
