import { memo, useId, useLayoutEffect, useState } from 'react'
import type { RefObject } from 'react'
import { useReducedMotion } from 'framer-motion'
import { clashMotion, RETURN_MS, RUSH_MS } from '../game/clashMotion'
import type { ClashLens, ClashMotion } from '../game/clashMotion'
import type { Soundtrack } from '../game/sound'
import { isBoss, KITS, roleLight } from '../game/arena'
import type { ArenaState, ClashState } from '../game/arena'
import type { Vec } from '../game/types'
import { SkinShape } from './SkinShape'

type Look = { hair?: number; accessory?: number }
type Props = {
  clash: ClashState; a: Vec; b: Vec; fighters: ArenaState['fighters']
  lens: RefObject<ClashLens | null>; audio: Soundtrack
  myId: string | null; look: Look; peers?: (Look & { id: string })[]
}
const sparks = Array.from({ length: 13 }, (_, i) => i)

// Move only the rendered sprites into a paired stance. Network positions
// stay fixed, even when both players attacked from the very same tile.
function paired(c: ClashState) {
  // A ranged KO can also unlock Execute. Keep those cats at their actual distance.
  return c.infinite && (c.phase === 'fight' || (c.phase === 'execute' && c.round > 1))
}
export function posedFighters(arena: ArenaState | null, showBoss: boolean) {
  return new Set(arena?.clashes.flatMap(c => paired(c) ? [c.a, c.b] : !c.infinite && showBoss ? [c.a] : []))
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
    {sparks.map(i => <g key={i} transform={`rotate(${i * 13 - 78}) translate(${10 + i % 4 * 5} 0)`}>
      <path className="clash-shard" d={shard} fill={i % 4 ? light : '#fff'}
        style={{ animationDelay: -i * .137 + 's', animationDuration: .34 + (i % 5) * .057 + 's' }} />
    </g>)}
  </g>
}

const Blade = memo(Edge)
const Cat = memo(SkinShape)
const shots = Array.from({length: 24}, (_, i) => i)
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

function CombatCat({ skin, side, mine, style, motion: m, down }: {
  skin: number; side: number; mine: boolean; style?: Look; motion?: ClashMotion; down: boolean
}) {
  const color = roleLight[KITS[skin].role]
  const spriteId = useId()
  const flying = m && m.side === side ? m : null
  const x = side * (33 + (flying ? flying.distance : m ? -m.brace*9 : 0))
  const h = flying?.height ?? 0
  const squash = flying?.landing ?? 0
  const swing = m ? m.contact > .98 : false
  const drop = down ? -69 : flying ? -flying.spin + 24*Math.sin(Math.PI*flying.rush) : (m?.brace ?? 0)*16
  const stretch = flying ? .16*flying.trail : 0
  return <g transform={`translate(${x} 13) scale(${-side} 1)`}>
    <ellipse cy="12" rx={21-h*.22} ry={5-h*.04} fill="#110b2c" opacity={.52-h*.006} stroke={color}/>
    {squash > 0 && <g opacity={squash} transform="translate(0 12)">
      <path d="M-43 0-27-5-31-11-12-4-10-12 1-2 10-6 25 0Z" fill="#ffedc3"/>
      <path d="M-32-13l5-1 3 4-5 1ZM-21-10l-4-6 4-4 4 6ZM17-5l6-6 3 4-5 3Z" fill="#753f48"/>
    </g>}
    <g transform={`translate(0 ${-h})`}>
      {flying && flying.trail > .02 && <g opacity={flying.trail}>
        <g transform={`scale(${flying.rush > 0 ? -1 : 1} 1)`}>
          {[0,1,2,3,4,5].map(i => <path key={i} fill={i%2 ? color : 'white'}
            d={`M4 ${-23+i*5}l${34+i%3*19} -2 -${27+i%3*19} 4Z`}/>)}
        </g>
        {[1,2].map(i => <use key={i} href={`#${spriteId}`} x={i*(flying.rush > 0 ? -16 : 11)} opacity={.45/i} />)}
      </g>}
      <g id={spriteId} transform={`rotate(${drop} 0 9) translate(0 ${squash*3}) scale(${1+stretch+squash*.12} ${1-stretch*.65-squash*.22})`}>
        <g className={swing ? 'duel-lunge' : undefined} opacity={down ? .68 : 1}>
          <Cat skin={skin} hair={style?.hair} accessory={style?.accessory} dir={facing} frame={swing ? 2 : flying ? 5 : 0}/>
        </g>
      </g>
      {mine && <path fill={color} stroke="#120b20" d="M-5-47H5L0-41Z"/>}
    </g>
  </g>
}
const facing = { x: 1, y: 0 }

// Only a new round changes the time origin. Input packets and latency jitter
// must never keep the fighters suspended in the first part of their flight.
export function WeaponClash(props: Props) {
  const { clash } = props
  if (clash.phase !== 'fight' && !paired(clash)) return null
  return <Exchange key={clash.round + clash.phase} {...props} />
}

function Exchange({ clash, a, b, fighters, myId, look, peers, lens, audio }: Props) {
  const vignette = useId()
  const duel = clash.infinite
  const left = a.x <= b.x ? clash.a : clash.b
  const right = left === clash.a ? clash.b : clash.a
  const side = clash.launched === left ? -1 : 1
  // Keep the guardian on its real tile. Bring the cat to the weapon side.
  const x = duel ? (a.x+b.x)/2 : b.x + side * 34
  const y = (duel ? (a.y+b.y)/2 : b.y) - 17
  const local = myId === clash.a || myId === clash.b
  const round = clash.round
  const reduced = useReducedMotion()
  const playing = clash.phase === 'fight' && !reduced
  const [start] = useState(clash.flightAt)
  const [frame, paint] = useState(() => clashMotion(performance.now()-start, duel, side, round))
  const m = playing ? frame : clashMotion(1200, duel, side, round)

  useLayoutEffect(() => {
    if (!playing) return
    let raf = 0
    let previous = -1
    let lastCue = -1
    const draw = (now: number) => {
      const sample = clashMotion(now - start, duel, side, round)
      // CSS keeps the weapon exchange alive during the pause between flights.
      if (sample.t < 1060 || previous < 1060) {
        paint(sample)
        if (local) {
          lens.current = {
            x: x + sample.distance * sample.side * .26, y: y - sample.height*.22,
            zoom: sample.zoom, kickX: sample.kickX, kickY: sample.kickY,
          }
          const phase = sample.t < RUSH_MS ? 0 : sample.t < RETURN_MS ? 1 : 2
          const cue = sample.beat*3 + phase
          if (cue !== lastCue) {
            if (sample.t - [0, RUSH_MS, RETURN_MS][phase] < 120) audio.clashCue(phase)
            lastCue = cue
          }
        }
      }
      previous = sample.t
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      if (local) lens.current = null
    }
  }, [playing, start, duel, side, round, local, lens, audio, x, y])

  const role = (id: string) => isBoss(id) ? 'Guardian' : KITS[fighters[id]?.skin ?? 0].role
  const stance = (id: string, sign: number) => isBoss(id) ? null :
    <CombatCat skin={fighters[id]?.skin ?? 0} side={sign} mine={id === myId} down={id === clash.loser}
      style={id === myId ? look : peers?.find(p => p.id === id)} motion={clash.phase === 'fight' ? m : undefined} />
  const pressure = Math.max(-5, Math.min(5, clash.aHits - clash.bHits)) * (left === clash.a ? 1 : -1)
  return <g transform={`translate(${x} ${y})`} pointerEvents="none" aria-hidden="true" className="weapon-clash">
    {playing && local && m.zoom > 1.01 && <g opacity={(m.zoom-1)*2.3}>
      <defs>
        <radialGradient id={vignette} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="198" gradientTransform="scale(1 .74)">
          <stop offset=".22" stopColor="#100824" stopOpacity="0"/>
          <stop offset="1" stopColor="#100824"/>
        </radialGradient>
      </defs>
      <rect x="-800" y="-500" width="1600" height="1000" fill={`url(#${vignette})`}/>
      {shots.map(i => <path key={i} transform={`rotate(${i*15})`}
        fill={i%3 ? '#fff' : roleLight[role(left)]} opacity=".66"
        d={`M${88+(i%4)*13} 0L333 -5L333 3Z`} />)}
    </g>}
    <g transform={`translate(${duel ? pressure * 2 : 0} 0)`}>
      {clash.phase === 'fight' && <g opacity={m.contact}>
        <Blade role={role(left)} side={-1} pressure={pressure}/>
        <Blade role={role(right)} side={1} pressure={-pressure}/>
      </g>}
      {stance(left, -1)}
      {stance(right, 1)}
      {clash.phase === 'fight' && <>
        <g opacity={m.contact}>
          <circle r="9" fill="#fffad2" className="clash-core"/>
          <path className="clash-star" fill="white" d="M0-36 4-6 34 0 5 4 0 36-5 5-34 0-5-5Z"/>
          <g key={clash.aHits+clash.bHits}>
            <ellipse rx="48" ry="34" stroke="white" strokeWidth="2" fill="none" className="clash-ripple" />
          </g>
        </g>
        {playing && <Impact motion={m} ac={roleLight[role(left)]} bc={roleLight[role(right)]} />}
      </>}
    </g>
  </g>
}
