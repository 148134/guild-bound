import { memo } from 'react'
import { KITS } from '../game/arena'

// Decorative art in the caster's coordinate system. The camera exposes exactly
// one local backdrop, even during simultaneous casts in a crowded raid.
const rays = Array.from({ length: 36 }, (_, i) => i * 10)
const motifs: Record<string, string> = {
  heaven: 'M-1 -9H1V-5H6V-3H2V6L0 10L-2 6V-3H-6V-5H-1Z',
  beam: 'M0 -8L-5 1H-1L-2 8L5 -2H1L3 -8Z',
  meteor: 'M-6 4L-6 0L-1 -6L-2 -2L6 -8L3 0L7 -1L1 6H-3Z',
  bloom: 'M0 6Q-9 3 -6 -5Q0 -3 0 3Q0 -3 6 -5Q9 3 0 6M0 -1Q-4 -5 0 -8Q4 -5 0 -1',
  earth: 'M-8 5V-2L-6 -4L-4 -2V5ZM-3 5V-6L0 -8L3 -6V5ZM4 5V-2L6 -4L8 -2V5ZM-9 6H9V8H-9Z',
}

export const UltimateBackdrop = memo(function UltimateBackdrop({ skin, aspect }: {skin: number; aspect: number}) {
  const { role, color, ultimate } = KITS[skin]
  const width = Math.min(53, aspect * 21)
  const left = aspect * 12
  return <g className="ult-art" pointerEvents="none" aria-hidden="true">
    <defs>
      <radialGradient id="ult-halo">
        <stop stopColor="#fff"/>
        <stop offset=".24" stopColor={color}/>
        <stop offset=".6" stopColor={color} stopOpacity=".25"/>
        <stop offset="1" stopColor={color} stopOpacity="0"/>
      </radialGradient>
      <linearGradient id="ult-streak">
        <stop stopColor={color} stopOpacity="0"/>
        <stop offset=".46" stopColor={color}/>
        <stop offset="1" stopColor={color} stopOpacity="0"/>
      </linearGradient>
    </defs>
    <rect x={-810} y={-510} width={1620} height={1020} fill="#090822"/>
    <g transform="translate(0 -9)">
      <ellipse rx={100} ry={48} fill="url(#ult-halo)" opacity=".55"/>
      <g transform="skewY(-9)" fill="url(#ult-streak)">
        <path d="M-142 4L140 -11L140 1L-142 11Z" opacity=".45"/>
        <path d="M-140 16L95 1L78 4Z M-134 -4L129 -14L68 -9Z" />
      </g>
      <g fill={color}>
        {rays.map((angle,i) => <path key={angle} transform={`rotate(${angle})`}
          d={`M${19 + i*17%31} 0L145 -${1 + i%5}V1Z`} opacity={.08 + .05 * (i%4)}/>)}
      </g>
      <circle r={29} fill="url(#ult-halo)"/>
      <g stroke={color} fill="none" className="ult-seal">
        <circle r={24} strokeWidth=".4"/>
        <circle r={25.5} strokeWidth=".8" strokeDasharray="12 3 1 4"/>
        <circle r={29} strokeWidth="1.2" strokeDasharray=".24 2.29"/>
        {rays.filter(a => a%60 === 0).map(a => <g key={a} transform={`rotate(${a}) translate(0 -25)`}>
          <path d="M0 -5L2 0L0 5L-2 0Z" fill="#121028" strokeWidth=".45"/>
          <path d="M0 -2L1 0L0 2L-1 0Z" fill="#fff" stroke="none"/>
        </g>)}
      </g>
      {rays.filter(a => a%20 === 0).map((a,i) => <g key={a} transform={`rotate(${a+7})`}>
        <path className="ult-spark" fill={i%2 ? color : 'white'} style={{animationDelay:-i*.073+'s'}}
          d="M-1 0L0 -2L1 0L0 5Z"/>
      </g>)}
    </g>
    {(ultimate.kind === 'bloom'||ultimate.kind==='heaven') && [-1,1].map(side =>
      <g key={side} transform={`translate(0 -1) scale(${side*.83} .83)`}>
        <path fill={color} stroke="white" d="M6 2Q18 -23 44 -33L36 -18L42 -19L30 -8L35 -8Q20 4 6 2Z" />
        <path fill="#fff" opacity=".75" d="M11 -2L38 -27L25 -11L34 -14L20 -5Z" />
      </g>)}
    <g transform={`translate(${left} -13)`}>
      <g className="ult-caption">
        <path d={`M-4 -10H${width+8}L${width+2} 7H-10Z`} fill="#090822" opacity=".88"/>
        <g transform="translate(2 -6) scale(.32)" fill={color} fillRule="evenodd">
          <path d={motifs[ultimate.kind]}/>
        </g>
        <text x={6} y={-5} fontWeight="850" fontSize={2.8} letterSpacing=".9" fill={color}>{role.toUpperCase()}</text>
        <text y={3} fontSize={7} textLength={width} lengthAdjust="spacingAndGlyphs"
          fontWeight="1000" fontStyle="italic" fill="white">{ultimate.name.toUpperCase()}</text>
        <path d={`M0 5H${width}L0 5.7Z`} fill={color}/>
      </g>
    </g>
  </g>
})
