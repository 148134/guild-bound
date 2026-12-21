import { useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { KITS } from '../game/arena'
import type { ArenaEffect, Cast } from '../game/arena'

type Windup = { cast: Cast; skin: number }
const spokes = Array.from({length:12}, (_, i) => i * 30)
const star = 'M0 -9L2 -2L8 0L2 2L0 9L-2 2L-8 0L-2 -2Z'

// Lock the floor preview to the same segment or disk the server tests at release.
export function AimMark({cast,skin}: Windup) {
  const {color,ultimate:u} = KITS[skin]
  const {origin:a,destination:b} = cast
  const progress = 1 - Math.min(1,cast.remainingMs / (1000*u.wind))
  const angle = Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI
  return <g fill={color} stroke={color} pointerEvents="none" opacity={.66 + .32*progress}>
    {u.kind === 'beam' ? <g transform={`translate(${a.x} ${a.y}) rotate(${angle})`}>
      <rect x={-u.radius} y={-u.radius} width={u.range+2*u.radius} height={2*u.radius}
        rx={u.radius} strokeDasharray="8 4" fillOpacity={.12} />
      <path d={`M0 0H${u.range}`} strokeWidth={2} strokeDasharray="4 6" strokeDashoffset={-40*progress}/>
    </g> : <g transform={`translate(${b.x} ${b.y})`}>
      <circle r={u.radius} fillOpacity={.10} strokeWidth={1.6} />
      <circle r={u.radius-5} fill="none" strokeWidth={3} strokeDasharray="1 5" />
      <circle r={u.radius*(1-progress)} fill="none" stroke="#fff8dc" strokeWidth={1.3}/>
      {spokes.map(angle => <path key={angle} transform={`rotate(${angle}) translate(0 ${u.radius})`}
        d="M-3 0L0 -7L3 0Z" stroke="none" />)}
    </g>}
  </g>
}

// Articulated forelegs in player-local coordinates. Paw tips travel from rest to
// a cupped grip, pull back with the charge, then thrust along the locked aim.
export function ChargePose({cast,skin,cinematic}: Windup & {cinematic?: boolean}) {
  const reduced = useReducedMotion()
  const {color,ultimate:u} = KITS[skin]
  const time = useRef(Math.max(.1,cast.remainingMs/1000)).current
  const dx = cast.destination.x - cast.origin.x, dy = cast.destination.y - cast.origin.y
  const facing = dx < 0 ? -1 : 1
  const beam = u.kind === 'beam', earth = u.kind === 'earth', bloom = u.kind === 'bloom'
  const cx = cinematic ? -14 : beam ? -13*facing : 0
  const cy = beam ? -6 : cinematic ? -5 : earth ? -15 : -28
  const endX = beam ? dx/u.range*18 : 0
  const endY = beam ? dy/u.range*18-9 : earth ? 9 : -35
  const t = reduced ? 1 : Math.max(0,1-cast.remainingMs/(1000*u.wind))
  const tuck = Math.min(1,t*3)
  const launch = cinematic && !beam ? .56 : .8
  const thrust = reduced ? 0 : Math.max(0,(t-launch)/(1-launch))
  const x = cx*tuck + (endX-cx)*thrust, y = -5+(cy+5)*tuck+(endY-cy)*thrust
  // Blend the server's ten position samples per second during the close-up.
  const tween = { duration: cinematic ? .085 : 0, ease: 'linear' } as const
  const title = skin === 0 ? t < .38 ? 'KA… ME…' : t < .82 ? 'HA… ME…' : 'HAAA!' : u.name.toUpperCase()
  return <g pointerEvents="none" strokeLinejoin="round">
    <ellipse cy={12} rx={24} ry={6} fill={color} opacity=".38"/>
    <text className={cinematic ? 'ult-labels' : undefined} y={-58} textAnchor="middle" fontSize={9} fontWeight={1000} fill={color}
      stroke="#17122d" strokeWidth={3} paintOrder="stroke">{title}</text>
    {[-1,1].map(side => {
      const px = x + side*(beam ? 4 : 11), py = y+side*(beam ? 9 : 0)
      const arm = `M${side*8} -12 Q${side*14} 1 ${px} ${py}`
      return <g key={side}>
        <motion.path initial={false} animate={{d:arm}} transition={tween}
          fill="none" stroke="#271c38" strokeWidth={5} strokeLinecap="round"/>
        <motion.path initial={false} animate={{d:arm}} transition={tween}
          fill="none" stroke={cinematic ? '#ffedcf' : color} strokeWidth={3.6} strokeLinecap="round"/>
        <motion.g initial={false} animate={{x:px,y:py}} transition={tween}>
          <g transform={`rotate(${side*25})`}>
          <path d="M-5 -1Q-6 -6 -3 -5Q0 -9 3 -5Q7 -5 5 0Q5 6 0 6Q-5 6 -5 -1Z"
            fill="#fff9e9" stroke="#21182d" strokeWidth={1.4}/>
          <path d="M-3 -4V-2M1 -5V-3M-2 2Q0 -1 2 2" fill="none" stroke="#df9577" strokeWidth={1.2}/>
          </g>
        </motion.g>
      </g>
    })}
    <motion.g initial={false} animate={{x,y}} transition={tween}>
      <motion.g initial={reduced ? false : {scale:.1}} animate={{scale:cinematic ? .75 : 1}} transition={{duration:time*.8}}>
        {u.kind==='earth' ? <g stroke="#301f30" strokeWidth="1.4">
          {[-1,0,1].map(i=><g key={i} transform={`translate(${i*8} ${i===0 ? -5 : 0})`}>
            <path d="M-4 -6L0 -10L4 -7V5L0 8L-4 5Z" fill="#734532"/>
            <path d="M-4 -6L0 -10L4 -7L0 -4Z" fill="#fff1bb"/>
            <path d="M0 -4L4 -7V5L0 8Z" fill={color} stroke="none"/>
          </g>)}
        </g> : u.kind==='heaven' ? <g transform="rotate(18)">
          <circle r="17" fill="#fffbe3" opacity=".24"/>
          <path d="M-3 0V-24L0 -33L3 -24V0Z" fill="white" stroke="#ffcf46" strokeWidth="2"/>
          <path d="M-11 -2H11V2H2V13H-2V2H-11Z" fill="#ffce41" stroke="#fff" strokeWidth="1"/>
        </g> : <>
        <circle r={21} fill={color} opacity=".21"/><circle r={13} fill={color} opacity=".44"/>
        <circle r={8} fill="#fff" stroke={color} strokeWidth={2} />
        </>}
        {cinematic && <g stroke="#fff" strokeWidth=".48" fill="none">
          <ellipse rx={16} ry={9} transform="rotate(-35)"/>
          <ellipse rx={15} ry={10} transform="rotate(45)"/>
        </g>}
        <motion.g animate={{rotate:reduced ? 0 : 260}} transition={{duration:time,ease:'linear'}}>
          {spokes.map((a,i) => <path key={a} transform={`rotate(${a})`} fill={i%2 ? '#fff' : color}
            d={i%2 ? 'M-1 -11L0 -19L1 -11Z' : cinematic ? 'M-1 -14L0 -22L1 -14Z' : 'M-1 -15L0 -32L2 -16Z'} />)}
        </motion.g>
      </motion.g>
    </motion.g>
    {!cinematic && bloom && [-1,1].map(side => <g key={side} transform={`scale(${side} 1)`}>
      <path fill={color} stroke="white" d="M10 0Q18 -23 44 -33L36 -18L42 -19L30 -8L35 -8Q20 4 10 0Z" />
    </g>)}
  </g>
}

export function FallingStar({cast,skin}: Windup) {
  const reduced = useReducedMotion()
  const {color} = KITS[skin]
  const time = useRef(Math.max(.1,cast.remainingMs/1000)).current
  const fall = Math.min(.75,time)
  return <g transform={`translate(${cast.destination.x} ${cast.destination.y})`} pointerEvents="none">
    <motion.g initial={reduced ? {x:0,y:-22} : {x:142,y:-390}}
      animate={{x:0,y:reduced ? -22 : 0}} transition={{duration:fall,delay:time-fall,ease:'easeIn'}}>
      <g transform="rotate(20)">
        <path fill={color} opacity=".46" d="M-28 0L-25 -55L-17 -39L-8 -119L0 -88L10 -166L18 -48L28 -68L29 0Z" />
        <path fill={color} d="M-24 0L-19 -68L-11 -47L0 -109L7 -57L17 -88L23 0Z" />
        <path fill="#ffea8d" d="M-20 0L-11 -59L-5 -37L4 -86L14 -28L18 -41L21 0Z"/>
        <circle r={32} fill={color} opacity=".27"/>
        <circle r={23} fill="#ffea9e" stroke="white" strokeWidth={2}/>
        <motion.g animate={{rotate:reduced ? 0 : -230}} transition={{duration:fall,delay:time-fall}}>
          <path fill="#412443" stroke={color} strokeWidth={3} d="M-19 -6L-12 -17L4 -19L18 -10L18 6L8 18L-6 18L-18 9Z"/>
          <path fill="#895068" d="M-13 -7L-6 -14H4L1 -6L-9 -2ZM2 5L14 -1L10 10L1 14Z"/>
          <path fill="none" stroke="#ffde81" strokeWidth={2} d="M6 -18L1 -5L6 1L-4 7L-5 18M6 1L17 -4" />
        </motion.g>
      </g>
    </motion.g>
  </g>
}

export function Detonation({effect:e}: {effect:ArenaEffect}) {
  const reduced = useReducedMotion()
  const boss = e.move === 'blast'
  const kit = KITS[e.skin ?? 0]
  const kind = boss ? 'blast' : kit.ultimate.kind
  const color = boss ? '#ff633f' : kit.color
  const radius = boss ? e.radius || 128 : kit.ultimate.radius
  const a = e.origin, b = e.destination
  const angle = Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI
  const fade = {opacity:[1,1,0]}
  return <motion.g pointerEvents="none" animate={fade} transition={{duration:reduced ? .32 : .69,times:[0,.58,1]}}>
    {kind === 'beam' ? <g transform={`translate(${a.x} ${a.y-9}) rotate(${angle})`}>
      <motion.g initial={reduced ? false : {scaleY:.15}} animate={{scaleY:reduced ? 1 : [0.15,1,.83,1,.12]}}
        style={{transformOrigin:'0px 0px'}} transition={{duration:.64,times:[0,.13,.31,.7,1]}}>
        {[radius*2.4,radius*1.7,radius*1.15,radius*.61].map((width,i) =>
          <path key={i} d={`M10 0H${kit.ultimate.range}`} stroke={i===3 ? '#fff' : color} strokeLinecap="round"
            strokeWidth={width} opacity={[.22,.5,1,1][i]}/>)}
        <circle cx={13} r={19} fill="white" stroke={color} strokeWidth={3}/>
        {[-1,1].map(side => <g key={side} transform={`scale(1 ${side})`}>
          <motion.path d={`M0 -16H${kit.ultimate.range}`} stroke="#fff" strokeWidth={2.5} strokeDasharray="21 12 42 18"
            animate={{strokeDashoffset:reduced ? 0 : -279}} transition={{duration:.58,ease:'linear'}}/>
          <path fill="#fff" d="M7 -3L32 -34L21 -8L98 -11L38 -4L58 1Z"/>
        </g>)}
      </motion.g>
    </g> : <g transform={`translate(${b.x} ${b.y})`}>
      {kind === 'heaven' && <g>
        {[-56,-28,0,28,56].map((x,i)=><motion.g key={x} initial={{y:reduced?0:-205,x}}
          animate={{y:0}} transition={{duration:.13,delay:Math.abs(i-2)*.046}}>
          <path d="M0 -300V0" stroke="#ffdf66" strokeWidth={x?8:19} opacity=".45"/>
          <path d="M0 -280V0" stroke="white" strokeWidth={x?2:6}/>
          <path d="M-6 -65H6V-12L0 5L-6 -12Z" stroke="#ffaa21" strokeWidth="2" fill="#fffde7"/>
          <path d="M-18 -70H-4V-88H4V-70H18V-62H-18Z" fill="#ffe171" stroke="#fff" strokeWidth="2"/>
        </motion.g>)}
      </g>}
      <motion.g initial={reduced ? false : {scale:.08}} animate={{scale:1}} transition={{duration:.28,ease:'easeOut'}}>
        <circle r={radius} fill={color} fillOpacity=".23" stroke={color} strokeWidth={6} />
        <circle r={radius*.94} fill="none" stroke="#fff5ce" strokeWidth={2}/>
        {spokes.map((a,i) => <g key={a} transform={`rotate(${a})`}>
          {kind === 'bloom' ? <path d={star} transform={`translate(0 ${radius*.72})`} fill="#fff" stroke={color}/> :
            kind === 'earth' ? <path d={`M0 0L-6 ${radius*.3}L6 ${radius*.5}L-4 ${radius*.8}L9 ${radius}L4 ${radius*.75}L13 ${radius*.45}Z`}
              fill="#23182c" stroke={color} strokeWidth={1.8}/> :
            <path d={`M-7 2L0 ${radius*(i%2 ? .77 : 1.08)}L8 0Z`} fill={i%2 ? color : '#fff3ac'} />}
        </g>)}
      </motion.g>
    </g>}
  </motion.g>
}
