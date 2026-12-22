import { motion, useReducedMotion } from 'framer-motion'
import type { ClashState } from '../game/arena'
import type { Vec } from '../game/types'

type Props = { clash:ClashState; a:Vec; b:Vec; aColor:string; bColor:string }

/** The server owns the clash. This layer only makes its zero-damage exchange gloriously loud. */
export function WeaponClash({clash,a,b,aColor,bColor}:Props) {
  const reduced = useReducedMotion()
  const x=(a.x+b.x)/2, y=(a.y+b.y)/2-17
  const angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI
  const pulse=clash.aHits+clash.bHits
  return <g transform={`translate(${x} ${y})`} pointerEvents="none" aria-hidden="true" className="weapon-clash">
    <motion.g key={pulse} initial={{scale:.72,opacity:.35}} animate={{scale:1,opacity:1}}
      transition={{duration:reduced?.01:.12,type:'spring',stiffness:470,damping:18}}>
      <circle r="22" fill="#fff7c7" opacity=".84" className="clash-core"/>
      <path d="M0-46 8-11 48-2 10 7 2 48-8 11-48 2-10-8Z" fill="#fff" className="clash-star"/>
      <path d="M-78-33C-34-20 16 4 84 42C33 21-28 10-91 8Z" fill={aColor} className="clash-blade clash-blade-a"/>
      <path d="M-81 43C-21 4 34-11 88-38C30-18-27-16-96 12Z" fill={bColor} className="clash-blade clash-blade-b"/>
      <path d="M-93-26C-32-6 24 20 93 50" fill="none" stroke="#ff6a20" strokeWidth="7" strokeLinecap="round" opacity=".86"/>
      <path d="M-90 48C-25 11 27-8 94-46" fill="none" stroke="#dff8ff" strokeWidth="5" strokeLinecap="round" opacity=".9"/>
      {[0,1,2].map(i=><ellipse key={i} rx={49+i*17} ry={20+i*8} fill="none" stroke={i%2?'#fff0a8':'#ff6d2f'}
        strokeWidth={5-i} opacity={.58-i*.12} transform={`rotate(${angle+i*37})`} className={`clash-ring ring-${i}`}/>) }
      {[0,1,2,3,4,5,6,7].map(i=>{
        const r=52+(i%3)*12, t=(i*47+pulse*19)*Math.PI/180
        const sx=Math.cos(t)*r, sy=Math.sin(t)*r*.62
        return <path key={i} d={`M${sx} ${sy}l${Math.cos(t)*14} ${Math.sin(t)*10}l-5 4Z`}
          fill={i%2?'#ffe169':'#ff4b24'} className="clash-shard"/>
      })}
    </motion.g>
  </g>
}
