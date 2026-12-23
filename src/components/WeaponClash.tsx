import { memo, useId, useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { useReducedMotion } from 'framer-motion'
import { clashFrame, RETURN_MS } from '../game/clashMotion'
import type { Approach, ClashLens, ClashMotion, ClashPose } from '../game/clashMotion'
import type { Soundtrack } from '../game/sound'
import { isBoss, KITS, roleLight } from '../game/arena'
import type { ArenaState, ClashState } from '../game/arena'
import type { Vec } from '../game/types'
import { GuardianFigure } from './BossLayer'
import { SkinShape } from './SkinShape'

type Look = { hair?: number; accessory?: number }
type Props = {
  clash: ClashState; a: Vec; b: Vec; fighters: ArenaState['fighters']
  boss?: ArenaState['boss']; bossHit?: number
  width: number; height: number
  lens: RefObject<ClashLens | null>; audio: Soundtrack
  myId: string | null; look: Look; peers?: (Look & { id: string })[]
}
const isLowFx = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900)
const sparksFull = Array.from({ length: 7 }, (_, i) => i)
const sparksLow = Array.from({ length: 3 }, (_, i) => i * 2)

// Move only the rendered sprites into a paired stance. Network positions
// stay fixed, even when both players attacked from the very same tile.
function paired(c: ClashState) {
  // A ranged KO can also unlock Execute. Keep those cats at their actual distance.
  return c.infinite && (c.phase === 'fight' || (c.phase === 'execute' && c.round > 1))
}
export function posedFighters(arena: ArenaState | null, showBoss: boolean) {
  return new Set(arena?.clashes.flatMap(c => paired(c) ? [c.a, c.b] : !c.infinite && showBoss ? [c.a, c.b] : []))
}

// Draw each combatant's half independently so both role signatures stay visible.
function Edge({ role, side, pressure }: { role: string; side: number; pressure: number }) {
  const light = roleLight[role]
  const id = useId()
  const shard = role === 'Tank' ? 'M0 0 5-4 10 1 6 5Z'
    : role === 'Healer' ? 'M0 0Q5-7 12 0Q5 7 0 0'
    : role === 'Mage' ? 'M0 0 6-2 8-7 9-2 15 0 9 1 8 6 6 1Z'
    : 'M0 0 17-2 23 0 16 1Z'
  return <g transform={`scale(${side} 1)`} color={light}>
    <defs>
      <radialGradient id={id}>
        <stop stopColor={light} stopOpacity=".75" />
        <stop offset="1" stopColor={light} stopOpacity="0" />
      </radialGradient>
    </defs>
    <ellipse cx="40" rx="80" ry="54" fill={`url(#${id})`} className="clash-halo" />
    <g transform={`scale(${1 + pressure * .035})`}>
      <g className={side > 0 ? 'clash-swing' : 'clash-swing reverse'}>
        <path fill={light} d="M-50 27Q-7-5 60-27L46-26Q82-40 104-56Q89-32 54-19L72-23Q27-13-50 27" />
        <path fill="white" d="M-35 18Q17-9 80-32Q22-7-35 18" />
        <path fill={light} d="M-13 5Q94-19 72-52Q105-22-13 5M30-20Q97-36 105-65Q101-38 30-20" />
      </g>
      {role === 'Fighter' && <g fill="none" stroke={light} strokeWidth="3" className="clash-bolt">
        <path d="M0 1 24 10 21 5 49 25 46 14 83 32 78 26 110 42M49 25 50 33 74 46"/>
        <path stroke="white" strokeWidth="1" d="M0 1 24 10 21 5 49 25 46 14 83 32 78 26 110 42" />
      </g>}
      {role === 'Tank' && <g className="clash-ward" stroke={light} fill="#4e281e" fillOpacity=".28">
        {[20, 33, 46].map(x => <path key={x} strokeWidth="3" d={`M${x} -40l14 7 13 33-13 33-14 7 17-40Z`} />)}
      </g>}
      {role === 'Mage' && <g transform="translate(47 0) scale(.6 1)">
        <g className="clash-orbit" fill="none" stroke={light} strokeWidth="2">
          <circle r="42" strokeDasharray="14 4 2 4"/>
          <path d="M0-38 33 19-33 19ZM0 38-33-19 33-19Z"/>
          <circle r="28" stroke="white" strokeWidth="1" strokeDasharray="2 5"/>
        </g>
      </g>}
      {role === 'Healer' && <g className="clash-ward">
        {[-38,-19,0,19,38].map(deg => <path key={deg} transform={`rotate(${deg})`}
          d="M12 0Q45-16 82-11Q57 9 12 0" fill={light} fillOpacity=".32" stroke="#fff4af"/>)}
      </g>}
      {role === 'Guardian' && <path className="clash-bolt" fill={light}
        d="M0 0 44-10 34-17 97-2 58-2 85 9 53 7 82 25 22 9 33 7Z"/>}
    </g>
    {(isLowFx() ? sparksLow : sparksFull).map(i => <g key={i} transform={`rotate(${i * 13 - 78}) translate(${10 + i % 4 * 5} 0)`}>
      <path className="clash-shard" d={shard} fill={i % 4 ? light : '#fff'}
        style={{ animationDelay: -i * .137 + 's', animationDuration: .34 + (i % 5) * .057 + 's' }} />
    </g>)}
  </g>
}

const Blade = memo(Edge)
const Cat = memo(SkinShape)
const shots = Array.from({length: 12}, (_, i) => i)
const Shards = memo(function Shards({ first, second }: { first: string; second: string }) {
  return <>{shots.map(i =>
    <g key={i} transform={`rotate(${i*15 + i%4*3})`}>
      <path fill={i%3 === 0 ? '#fff' : i%2 ? first : second}
        d={`M${21+i%4*8} 0L${72+i%5*17} -2L${87+i%3*11} 1Z`}/>
      <rect x={57+i%4*10} y="4" width="4" height="3" fill={i%2 ? second : first}/>
    </g>)}</>
})

function Impact({ motion: m, ac, bc }: { motion: ClashMotion; ac: string; bc: string }) {
  if (m.burst === 1) return null
  const size = m.t < RETURN_MS ? .86 : 1.15
  const light = m.beat % 2 ? ac : bc
  return <g opacity={1 - m.burst} transform={`scale(${size})`}>
    <ellipse cy="22" rx={116*m.ring} ry={31*m.ring} fill="none" stroke={light} strokeWidth={6-5*m.burst} />
    <circle r={7+66*m.ring} fill="none" stroke="#fff" strokeWidth={3*(1-m.burst)} />
    <circle r={4+82*m.ring} fill="none" stroke={ac} strokeDasharray="36 9 7 4" strokeWidth="2" />
    <g transform={`rotate(${17*m.beat+8*m.ring}) scale(${.18 + m.ring})`}>
      <Shards first={ac} second={bc}/>
    </g>
    <g transform={`rotate(${-24*m.side}) scale(${1-m.burst})`}>
      <path fill={bc} d="M-144 0-7-5 3-53 7-5 133 0 6 5-4 68-6 6Z"/>
      <path fill="white" d="M-112 0-5-3 2-47 5-3 126 0 4 4-2 49-4 3Z"/>
    </g>
  </g>
}

type Track = { round: number; start: number; side: number; from?: Approach }
function sample(track: Track, duel: boolean, now: number, low = false) {
  const at = (ago: number) => clashFrame(now - track.start - ago, duel, track.side, track.round, track.from)
  const frame = at(0)
  const trailLen = low ? 4 : 6
  const trail = frame.motion.run > .02 || frame.motion.closing
    ? Array.from({ length: trailLen }, (_, i) => at((i + 1) * (low ? 26 : 20))) : []
  return { ...frame, trail }
}

// Draw the wake through actual positions on the bend. Shortening the
// brighter strokes toward the head keeps the direction of travel readable.
function Wake({ path, color, intensity }: { path: ClashPose[]; color: string; intensity: number }) {
  if (!path.length || intensity < .03) return null
  const points = path.map(p => p.x.toFixed(1) + ',' + (p.y-p.height-4).toFixed(1))
  const line = points.join(' ')
  return <g opacity={intensity} fill="none" stroke={color} strokeLinejoin="round">
    <polyline points={line} strokeWidth="13" opacity=".21"/>
    <polyline points={line} strokeWidth="3.5" />
    <polyline points={points.slice(0, 6).join(' ')} stroke="white" strokeWidth="1.7"/>
    <polyline points={line} transform="translate(0 9)" strokeWidth="1.6" strokeDasharray="18 3 4 6"/>
    <polyline points={line} transform="translate(0 -8)" stroke="#fff" opacity=".7" strokeDasharray="5 7 12 4"/>
    {path.slice(2,8).map((p,i) => <path key={i} fill={i%2 ? color : 'white'} stroke="none"
      transform={`translate(${p.x} ${p.y-p.height+(i%2 ? 9 : -14)}) scale(${1-i*.11})`}
      d="M-5 0-1-1 0-4 1-1 5 0 1 1 0 4-1 1Z"/>)}
  </g>
}

const forward = { x: 1, y: 0 }, near = { x: 1, y: 1 }, far = { x: 1, y: -1 }
function CombatCat({ skin, sign, mine, style, path, motion: m, down }: {
  skin: number; sign: number; mine: boolean; style?: Look; path: ClashPose[]; motion: ClashMotion; down: boolean
}) {
  const color = roleLight[KITS[skin].role]
  const spriteId = useId()
  const [p, prev = p] = path
  const dx = p.x - prev.x, dy = p.y - prev.y
  const running = m.run > .05 && (sign !== m.side || m.sweep > 0)
  const flying = m.side === sign && m.sweep === 0
  const inward = m.across * sign < 0 ? 1 : -1
  const facing = running && Math.abs(dx) > 1.2 ? Math.sign(dx) : inward
  const dir = running && Math.abs(dy) > .48*Math.abs(dx) ? dy > 0 ? near : far : forward
  const squash = flying ? m.landing : 0
  const swing = !down && m.contact > .98
  const drop = down ? -69 : running ? 12*m.run : flying ? -m.spin + 24*Math.sin(Math.PI*m.rush) : m.brace*16
  const speed = Math.min(1, Math.hypot(dx, dy)/9)
  const stretch = .14*speed
  const step = running ? 1 + Math.floor(m.t/44)%8 : swing ? 2 : flying ? 5 : 0
  const place = (v: ClashPose) => `translate(${v.x} ${v.y+13-v.height}) scale(${facing*v.scale} ${v.scale})`
  return <g>
    <g transform={`translate(${p.x} ${p.y+25}) scale(${facing*p.scale} ${p.scale})`}>
      <ellipse rx={21-p.height*.22} ry={5-p.height*.04} fill="#110b2c" opacity={.52-p.height*.006} stroke={color}/>
      {squash > 0 && <g opacity={squash}>
        <path d="M-43 0-27-5-31-11-12-4-10-12 1-2 10-6 25 0Z" fill="#ffedc3"/>
        <path d="M-32-13l5-1 3 4-5 1ZM-21-10l-4-6 4-4 4 6ZM17-5l6-6 3 4-5 3Z" fill="#753f48"/>
      </g>}
    </g>
    <Wake path={path} color={color} intensity={speed*(.72+.28*m.trail)}/>
    {speed > .4 && path[2] && <ellipse transform={place(path[2])} cy="4" rx="13" ry="19" fill={color} opacity={speed * .24}/>}
    <g transform={place(p)}>
      <g id={spriteId} transform={`rotate(${drop} 0 9) translate(0 ${squash*3}) scale(${1+stretch+squash*.12} ${1-stretch*.65-squash*.22})`}>
        <g className={swing ? 'duel-lunge' : undefined} opacity={down ? .68 : 1}>
          <Cat skin={skin} hair={style?.hair} accessory={style?.accessory} dir={dir} frame={step}/>
        </g>
      </g>
      {mine && <path fill={color} stroke="#120b20" d="M-5-47H5L0-41Z"/>}
    </g>
  </g>
}

export function WeaponClash(props: Props) {
  const { clash } = props
  if (clash.phase !== 'fight' && !paired(clash)) return null
  return <Exchange {...props} />
}

function Exchange({ clash, a, b, fighters, myId, look, peers, lens, audio, boss, bossHit, width, height }: Props) {
  const vignette = useId()
  const duel = clash.infinite
  const left = a.x <= b.x ? clash.a : clash.b
  const right = left === clash.a ? clash.b : clash.a
  const side = clash.launched === left ? -1 : 1
  // Give the runners room to turn even when a duel starts at a wall.
  const x = duel ? Math.max(179, Math.min(width-179, (a.x+b.x)/2)) : b.x
  const y = duel ? Math.max(104, Math.min(height-80, (a.y+b.y)/2-17)) : b.y-17
  const local = myId === clash.a || myId === clash.b
  const { round, flightAt } = clash
  const reduced = useReducedMotion()
  const low = isLowFx()
  const playing = clash.phase === 'fight' && !reduced
  const track = useRef<Track>({ round, start: flightAt, side })
  const [frame, paint] = useState(() => sample({ round, start: flightAt, side }, duel, performance.now(), low))
  const scene = playing ? frame : sample({ round, start: 0, side }, duel, 0, low)
  const m = scene.motion

  // Only a new breakthrough can reset the animation. Incoming pressure
  // packets carry slightly different clock estimates even during one lap.
  useLayoutEffect(() => {
    const old = track.current
    if (old.round === round) return
    const now = performance.now()
    const { left, right } = clashFrame(now-old.start, duel, old.side, old.round, old.from)
    track.current = { round, start: flightAt, side, from: { left, right } }
  }, [round, flightAt, side, duel])

  useLayoutEffect(() => {
    if (!playing) return
    let raf = 0
    let lastCue = ''
    let lastDraw = 0
    const frameGap = low ? 33 : 16
    const draw = (now: number) => {
      if (now - lastDraw >= frameGap) {
        lastDraw = now
        const next = sample(track.current, duel, now, low)
        paint(next)
        const s = next.motion
        const cue = s.beat + ':' + s.cueAt
        if (local && !s.closing && cue !== lastCue) {
          if (s.t-s.cueAt < 120) audio.clashCue(s.cue)
          lastCue = cue
        }
      }
      raf = requestAnimationFrame(draw)
    }
    draw(performance.now())
    return () => cancelAnimationFrame(raf)
  }, [playing, duel, round, local, audio, low])

  useLayoutEffect(() => {
    if (!playing || !local) return
    lens.current = {
      x: x + (duel ? (scene.left.x+scene.right.x)*.42 : m.contactX*.65),
      y: y - m.height*.28, zoom: m.zoom, kickX: m.kickX, kickY: m.kickY,
    }
    return () => { lens.current = null }
  }, [playing, local, scene, lens, m, x, y])

  const role = (id: string) => isBoss(id) ? 'Guardian' : KITS[fighters[id]?.skin ?? 0].role
  const stance = (id: string, sign: number) => {
    if (isBoss(id)) return boss && <g key={id} transform="translate(0 17)">
      <GuardianFigure boss={boss} hitId={bossHit} facing={m.across * sign < 0 ? 1 : -1}/>
    </g>
    const key = sign < 0 ? 'left' : 'right'
    return <CombatCat key={id} skin={fighters[id]?.skin ?? 0} sign={sign} mine={id === myId}
      path={[scene[key], ...scene.trail.map(f => f[key])]} down={id === clash.loser}
      style={id === myId ? look : peers?.find(p => p.id === id)} motion={m}/>
  }
  const pressure = Math.max(-5, Math.min(5, clash.aHits - clash.bHits)) * (left === clash.a ? 1 : -1)
  const actors = [stance(left,-1), stance(right,1)]
  if (scene.left.y > scene.right.y) actors.reverse()
  const swapped = m.across < 0
  const screenPressure = swapped ? -pressure : pressure
  const first = role(swapped ? right : left), second = role(swapped ? left : right)
  const point = `translate(${m.contactX} 0)`
  return <g transform={`translate(${x} ${y})`} pointerEvents="none" aria-hidden="true" className="weapon-clash">
    {playing && local && !low && m.zoom > 1.01 && <g transform={point} opacity={(m.zoom-1)*2.3}>
      <defs>
        <radialGradient id={vignette} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="198" gradientTransform="scale(1 .74)">
          <stop offset=".22" stopColor="#100824" stopOpacity="0"/>
          <stop offset="1" stopColor="#100824"/>
        </radialGradient>
      </defs>
      <rect x="-800" y="-500" width="1600" height="1000" fill={`url(#${vignette})`}/>
      {shots.map(i => <path key={i} transform={`rotate(${i*15})`}
        fill={i%3 ? '#fff' : roleLight[first]} opacity=".66"
        d={`M${88+(i%4)*13} 0L333 -5L333 3Z`} />)}
    </g>}
    <g transform={`translate(${duel ? pressure * 2 * m.across * m.contact : 0} 0)`}>
      {clash.phase === 'fight' && <g transform={point} opacity={m.contact}>
        <Blade role={first} side={-1} pressure={screenPressure}/>
        <Blade role={second} side={1} pressure={-screenPressure}/>
      </g>}
      {actors}
      {clash.phase === 'fight' && <g transform={point}>
        <g opacity={m.contact}>
          <circle r="9" fill="#fffad2" className="clash-core"/>
          <path className="clash-star" fill="white" d="M0-36 4-6 34 0 5 4 0 36-5 5-34 0-5-5Z"/>
          <g key={clash.aHits+clash.bHits}>
            <ellipse rx="48" ry="34" stroke="white" strokeWidth="2" fill="none" className="clash-ripple" />
          </g>
        </g>
        {playing && <Impact motion={m} ac={roleLight[first]} bc={roleLight[second]} />}
      </g>}
    </g>
  </g>
}
