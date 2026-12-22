import { motion, useReducedMotion } from 'framer-motion'
import { KITS } from '../game/arena'
import type { ArenaEffect } from '../game/arena'
import type { Outfit } from '../game/skins'
import { SkinShape } from './SkinShape'
import { UltimateBackdrop } from './UltimateBackdrop'

export function ExecutionCinematic({effect,outfit}:{effect?:ArenaEffect;outfit?:Outfit}) {
  const reduced=useReducedMotion()
  if(!effect||effect.outcome!=='execute'||effect.skin==null)return null
  const kit=KITS[effect.skin]
  const duration=reduced?.15:1.95
  return <motion.div className="execution-cinematic" aria-label={`${kit.ultimate.name} execution`}
    initial={{opacity:0}} animate={{opacity:[0,1,1,0]}} transition={{duration,times:[0,.08,.82,1]}}>
    <svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <UltimateBackdrop skin={effect.skin} aspect={16/9}/>
      <g className="execute-camera">
        <path d="M-40 84L48 37L202 84Z" fill="#17142e" stroke={kit.color} strokeWidth="1"/>
        {[0,1,2,3,4].map(i=><path key={i} d={`M${-15+i*38} 84L73 39`} stroke={kit.color} opacity=".2"/>) }
        <motion.g initial={{x:-25,y:15,scale:1.55}} animate={{x:[-25,-15,1],y:[15,10,5],scale:[1.55,1.7,1.95]}}
          transition={{duration:duration*.62,ease:'easeIn'}}>
          <g transform="translate(36 61)"><SkinShape skin={effect.skin} outfit={outfit} dir={{x:1,y:0}}/></g>
        </motion.g>
        <motion.g initial={{x:0,scale:1}} animate={{x:[0,2,18],scale:[1,1,.55],opacity:[1,1,0]}}
          transition={{duration:duration*.7,delay:duration*.18}}>
          <g transform="translate(112 56)" opacity=".68"><SkinShape skin={0} dir={{x:-1,y:0}}/></g>
        </motion.g>
        <motion.g initial={{scale:.05,opacity:0}} animate={{scale:[.05,.2,2.8],opacity:[0,1,0]}}
          transition={{duration:duration*.45,delay:duration*.42}} transform="translate(111 54)">
          <circle r="16" fill={kit.color}/><path d="M0-22 4-5 24 0 5 5 0 24-5 5-24 0-5-5Z" fill="white"/>
        </motion.g>
      </g>
      <g className="execute-title">
        <text x="80" y="15" textAnchor="middle" fill={kit.color}>EXECUTION</text>
        <text x="80" y="23" textAnchor="middle" fill="white">{kit.ultimate.name.toUpperCase()}</text>
      </g>
      <rect className="execute-letterbox" width="160" height="8"/><rect className="execute-letterbox" y="82" width="160" height="8"/>
    </svg>
  </motion.div>
}
