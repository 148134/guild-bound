import { useId } from 'react'
import { isBoss, KITS, roleLight } from '../game/arena'
import type { ArenaState, ClashState } from '../game/arena'
import type { Vec } from '../game/types'

type Props = { clash: ClashState; a: Vec; b: Vec; fighters: ArenaState['fighters'] }
const sparks = Array.from({ length: 13 }, (_, i) => i)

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

export function WeaponClash({ clash, a, b, fighters }: Props) {
  if (clash.phase !== 'fight') return null
  const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI
  const lead = Math.max(-5, Math.min(5, clash.aHits - clash.bHits))
  const role = (id: string) => isBoss(id) ? 'Guardian' : KITS[fighters[id]?.skin ?? 0].role
  return <g transform={`translate(${(a.x + b.x)/2} ${(a.y + b.y)/2 - 17}) rotate(${angle})`}
    pointerEvents="none" aria-hidden="true" className="weapon-clash">
    <ellipse rx="99" ry="55" fill="#140e32" opacity=".24" />
    <g transform={`translate(${lead * 2} 0)`}>
      <Edge role={role(clash.a)} side={-1} pressure={lead}/>
      <Edge role={role(clash.b)} side={1} pressure={-lead}/>
      <circle r="10" fill="#fffad2" className="clash-core"/>
      <path className="clash-star" fill="white" d="M0-40 4-6 38 0 5 4 0 40-5 5-38 0-5-5Z"/>
      <g key={clash.round + '-' + (clash.aHits + clash.bHits)}>
        <ellipse rx="48" ry="34" stroke="white" strokeWidth="2" fill="none" className="clash-ripple" />
      </g>
    </g>
  </g>
}
