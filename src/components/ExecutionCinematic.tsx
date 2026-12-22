import { memo, useEffect, useId, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { KITS, roleLight } from '../game/arena'
import { SkinShape } from './SkinShape'

type Actor = { skin: number; hair?: number; accessory?: number }
type Props = { winner: Actor; loser: Actor; remainingMs: number }
const ramp = (x: number) => Math.min(1, Math.max(0, x))
const ease = (x: number) => 1 - (1 - ramp(x)) ** 3
const rays = Array.from({ length: 28 }, (_, i) => i)
const Cat = memo(function Cat({ skin, hair, accessory, facing }: Actor & { facing: 'side' | 'back' | 'front' }) {
  return <SkinShape skin={skin} hair={hair} accessory={accessory}
    dir={facing === 'side' ? { x: 1, y: -.55 } : { x: 0, y: facing === 'back' ? -1 : 1 }} />
})

// Spell coordinates are relative to the rival's chest. The camera can travel
// through the arena without disconnecting the beam or impact from either cat.
function Spell({ skin, t, dx, dy }: { skin: number; t: number; dx: number; dy: number }) {
  const { color, ultimate } = KITS[skin]
  const travel = ramp((t - .83) / .53)
  const hit = ease((t - 1.36) / .78)
  const x = dx * (1 - travel), y = dy * (1 - travel)
  const glow = skin === 4 ? '#d1edff' : '#fff3ae'
  if (t < .8 || t > 2.23) return null
  switch (ultimate.kind) {
    case 'beam':
      return <g transform={`translate(${dx} ${dy}) rotate(${Math.atan2(-dy, -dx) * 180 / Math.PI})`}>
        <g transform={`scale(${Math.hypot(dx, dy)*travel/100} ${1-hit*.8})`}>
          <path d="M0-12Q32-22 102-7L102 7Q30 24 0 12Z" fill={color}/>
          <path d="M0-9L102-4V4L0 9Z" fill="white"/>
          {[1,2,3,4].map(i => <ellipse key={i} cx={(i * 25 + t * 150) % 100} rx="5" ry={15 + i}
            fill="none" stroke="white" strokeWidth="1.6"/>)}
        </g>
      </g>
    case 'earth':
      return <g>{[0,1,2].map(i => {
        const thrust = ease((t - .83 - i * .195) * 5)
        return <g key={i} transform={`translate(${(2-i)*dx*.37} ${26+(2-i)*14}) scale(${1.3-i*.16} ${thrust}) rotate(${8-i*11})`}>
          <path fill="#2d2042" stroke={color} strokeWidth="2.5" d="M-19 2-13-48 5-81 18-47 21 2Z"/>
          <path fill={color} d="M-13-48 5-81 1-45-9-16-4-47ZM1-45 18-47 21 2 10-30Z"/>
          <path fill={glow} d="M-13-48 5-81 18-47 6-64Z"/>
          <path fill={color} d="M-23-34l-7-15 10 4ZM21-55l8-7-2 13Z"/>
        </g>
      })}</g>
    case 'meteor':
      return <g transform={`translate(${(1-travel)*91} ${(travel-1)*126}) scale(${.5 + travel*.6})`}>
        <path fill={color} d="M-19-16 84-141 57-84 91-109 17 14Z"/>
        <path fill={glow} d="M-14-14 47-77 12-4Z"/>
        <path fill="#321935" stroke={color} strokeWidth="4" d="M-21 0-10-18 5-21 20-9 22 8 8 21-11 17Z"/>
        <path stroke={glow} strokeWidth="2.5" fill="none" d="M-12-17-6-6 5-1 9 19M5-1 11-7 18-9"/>
      </g>
    case 'heaven':
      return <g>{[-2,-1,1,2,0].map((i,j) => <g key={i}
        transform={`translate(${i*22} ${(ramp(travel*1.6-j*.15)-1)*154}) rotate(${i*6}) scale(${i ? .66 : 1.35})`}>
        <path d="M0-120V9" stroke={color} strokeWidth="12" opacity=".34"/>
        <path fill="white" stroke={color} strokeWidth="2" d="M-5-57H5V-3L0 14-5-3Z"/>
        <path fill={color} d="M-2-77H2V-62H16L12-55H-12L-16-62H-2Z"/>
      </g>)}</g>
    case 'bloom':
      return <g transform={`translate(${x} ${y}) rotate(${t*155}) scale(${.25 + travel*.75 + hit*.6})`}>
        {rays.slice(0,12).map(i => <path key={i} transform={`rotate(${i*30})`}
          fill={i%2 ? color : glow} fillOpacity=".72" stroke="white" d="M0 0Q-17-28 0-54Q17-28 0 0Z"/>)}
        <circle r="15" fill="white"/>
      </g>
  }
}

export function ExecutionCinematic({ winner, loser, remainingMs }: Props) {
  const reduced = useReducedMotion()
  const id = useId()
  const [start] = useState(() => performance.now() - Math.max(0, 2800 - remainingMs))
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (reduced) return
    let frame: number
    const tick = (now: number) => {
      setElapsed((now - start) / 1000)
      if (now - start < 2800) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [start, reduced])

  const t = reduced ? 1.36 : elapsed
  const kit = KITS[winner.skin]
  const light = roleLight[kit.role]
  const charge = ease(t / .88), release = ease((t - .83) / .45)
  const hit = ease((t - 1.36) / .87)
  const shake = reduced || t < 1.36 ? 0 : 3 * (1-hit) * Math.sin(113*t)

  // Orbit into an over-the-shoulder view. Project ground, pillars and sprites
  // with one pinhole camera. Depth controls both screen position and scale.
  const angle = .96 - .57 * charge - .12 * hit
  const cos = Math.cos(angle), sin = Math.sin(angle)
  const distance = 3.2 - .85 * charge - .66 * hit
  const horizon = 76 - 6 * hit
  function project(x: number, z: number) {
    const depth = distance + z*cos - x*sin
    const scale = 268 / Math.max(.1, depth)
    return { x: 180 + (x*cos + z*sin - .35*distance)*scale, y: horizon + 1.08*scale, scale, depth }
  }
  const hero = project(0, release*.19)
  const foe = project(.3, 4.4 + hit * 1.8)
  const palm = { x: hero.x + hero.scale*.38, y: hero.y - hero.scale*.61 }
  const impact = { x: foe.x, y: foe.y - foe.scale*.58 }
  const pose = (p: typeof hero) => `translate(${p.x} ${p.y - p.scale*.3}) scale(${p.scale/37})`
  const opacity = reduced ? 1 : ramp(t * 8) * ramp((2.8 - t) * 3.8)
  return <div className="execution-cinematic" style={{ opacity }} role="status" aria-label={kit.ultimate.name + ' execution'}>
    <svg viewBox="0 0 360 202" aria-hidden="true">
      <defs>
        <clipPath id={id+'frame'}><rect y="10" width="360" height="181"/></clipPath>
        <radialGradient id={id}>
          <stop stopColor={light}/><stop offset="1" stopColor={light} stopOpacity="0"/>
        </radialGradient>
        <linearGradient id={id+'floor'} x2="0" y2="1">
          <stop stopColor="#373058"/><stop offset="1" stopColor="#070516"/>
        </linearGradient>
      </defs>
      <g clipPath={`url(#${id}frame)`} transform={`translate(${shake} ${shake*.5})`}>
        <rect x="-5" y="-5" width="370" height="212" fill="#0c0922"/>
        <ellipse cx={foe.x} cy={horizon} rx="238" ry="104" fill={`url(#${id})`} opacity=".62"/>
        <rect x="-5" y={horizon} width="370" height="160" fill={`url(#${id+'floor'})`}/>
        {rays.map(i => {
          const p = project(i-16, 0)
          return <path key={i} stroke={light} opacity=".22" strokeWidth=".55"
            d={`M${180+268*sin/cos} ${horizon}L${180+((p.x-180)/(p.y-horizon))*(212-horizon)} 212`}/>
        })}
        {rays.slice(0,15).reverse().map(i => {
          const p = project(0, i*1.4)
          const slope = 1.08*sin/(distance*cos + i*1.4 - .35*distance*sin)
          return <g key={i}>
            <path d={`M-6 ${p.y-(p.x+6)*slope}L366 ${p.y+(366-p.x)*slope}`} stroke={light} strokeWidth=".55" opacity=".3"/>
            {[-1,1].map(side => {
              const q = project(side*3, i*1.4)
              if (q.depth < .5 || q.x < -70 || q.x > 430) return null
              return <g key={side} transform={`translate(${q.x} ${q.y}) scale(${q.scale/40})`}>
                <path fill="#17102e" stroke="#64517a" d="M-12 0V-8H-8V-67H-11V-72H-6L0-88 6-72H11V-67H8V-8H12V0Z"/>
                <path fill={light} d="M-7-65H-5V-12H-7ZM0-59 4-48 0-38-4-48ZM-11-9H11V-7H-11Z"/>
              </g>
            })}
          </g>
        })}
        {rays.map(i => <rect key={i} width={i%3+1} height={i%3+1} fill={i%2 ? light : '#ffe8af'}
          x={(i*79+charge*23+i*t*1.5)%361} y={195-(i*47+t*(14+i))%185} opacity=".7"/>)}
        <ellipse cx={foe.x} cy={foe.y} rx={foe.scale*.39} ry="5" fill="#080417" opacity=".7"/>
        <g transform={pose(foe)} opacity={1-hit}>
          <g transform={`translate(0 ${-hit*20}) rotate(${hit*58})`}>
            <Cat {...loser} facing="front"/>
          </g>
        </g>
        <g transform={`translate(${impact.x} ${impact.y})`}>
          <g opacity={1-hit*.85}>
            <Spell skin={winner.skin} t={t} dx={palm.x-impact.x} dy={palm.y-impact.y}/>
          </g>
          {t >= 1.36 && <g opacity={1-hit}>
            <circle r={65+hit*95} fill={`url(#${id})`}/>
            <circle r={20+hit*93} fill="none" stroke="white" strokeWidth={4-hit*3}/>
            {rays.map(i => <path key={i} transform={`rotate(${i*360/28}) translate(${hit*85} 0)`}
              d={`M0 0L${25+i%5*14} -3L13 4Z`} fill={i%3 ? light : 'white'}/>)}
          </g>}
        </g>
        <g transform={pose(hero)}>
          <ellipse cy="10" rx="18" ry="5" fill="#0b041e"/>
          <ellipse cy="-10" rx="30" ry="39" fill={`url(#${id})`} opacity={charge}/>
          <g transform={`rotate(${charge * -8 + release*15} 0 11)`}>
            <Cat {...winner} facing={t < .3 ? 'side' : 'back'}/>
          </g>
        </g>
        <g transform={`translate(${palm.x} ${palm.y}) scale(${charge * (1-hit)})`}>
          <circle r="42" fill={`url(#${id})`}/>
          <circle r="12" fill="white"/>
          <circle r="20" fill="none" stroke="white" strokeWidth="2" strokeDasharray="17 14" strokeDashoffset={-t*92}/>
        </g>
      </g>
      <path d="M0 0H360V10H0ZM0 191H360V202H0Z" fill="#040312"/>
      <g transform="translate(18 24)" fontFamily="monospace" fontWeight="900" stroke="#110c22" strokeWidth="2.5" paintOrder="stroke">
        <text fill={light} fontSize="7" letterSpacing="2">{kit.role.toUpperCase()} / EXECUTE</text>
        <text y="17" fontSize="16" fill="white" fontStyle="italic">{kit.ultimate.name.toUpperCase()}</text>
        <path d="M0 21H105L0 23Z" fill={light} stroke="none"/>
      </g>
    </svg>
  </div>
}
