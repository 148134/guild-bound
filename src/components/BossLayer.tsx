import { motion } from 'framer-motion'
import type { BossState } from '../game/arena'

/** Shared positions are server-owned; this layer only draws the game hologram and hazards. */
export function BossLayer({ boss, hitId }: { boss: BossState; hitId?: number }) {
  const warning = boss.stage === 'warning'
  const cleared = boss.stage === 'cleared'
  const phaseColor = boss.phase === 2 ? '#ff759b' : '#91dcff'
  const portrait = `${import.meta.env.BASE_URL}bosses/prof-el-jay.webp`
  return <g pointerEvents="none" aria-hidden="true">
    <defs>
      <clipPath id="quiz-portrait"><circle cx={0} cy={-58} r={30} /></clipPath>
      <radialGradient id="quiz-orb">
        <stop offset="0" stopColor="#fffcec" />
        <stop offset=".45" stopColor="#ffd376" />
        <stop offset="1" stopColor="#ff3879" />
      </radialGradient>
      <linearGradient id="quiz-base" x1="0" x2="0" y1="0" y2="1">
        <stop stopColor="#9cddff" stopOpacity=".08" />
        <stop offset="1" stopColor="#6b85ff" stopOpacity=".65" />
      </linearGradient>
    </defs>
    <motion.g initial={false} animate={{x: boss.x, y: boss.y}} transition={{duration: .10, ease: 'linear'}}>
      <ellipse rx={39} ry={13} fill="#1f2546" opacity={.52} />
      {warning && <>
        <circle r={boss.attack === 'sweep' ? boss.radius : 55} fill="#ff457b" fillOpacity={.16} stroke="#ffdf7d" strokeWidth={3} strokeDasharray="9 6" />
        <text y={boss.attack === 'sweep' ? boss.radius+13 : 51} textAnchor="middle" fontSize={12} fontWeight={900} fill="#fff3cc" stroke="#22283d" strokeWidth={3} paintOrder="stroke">{boss.attack === 'sweep' ? 'MOVE OUT!' : 'ORB STORM!'}</text>
      </>}
      <motion.g key={hitId ?? 'idle'} initial={hitId == null ? false : {scale: .88, rotate: -4}} animate={{scale: 1, rotate: 0}} transition={{duration:.2}} className={cleared ? 'boss-hologram cleared' : 'boss-hologram'}>
        <ellipse rx={34} ry={11} fill="url(#quiz-base)" stroke={phaseColor} strokeWidth={2.5} />
        <path d="M -34 0 L -36 -64 L 36 -64 L 34 0 Z" fill="url(#quiz-base)" />
        <circle cy={-58} r={36} fill="#192946" stroke="#151d31" strokeWidth={4} />
        <circle cy={-58} r={34} fill={phaseColor} stroke={warning ? '#ffe4a0' : '#fff8e4'} strokeWidth={3} strokeDasharray={warning ? '6 3' : undefined} />
        <image href={portrait} x={-30} y={-88} width={60} height={60} preserveAspectRatio="xMidYMid slice" clipPath="url(#quiz-portrait)" />
        {hitId != null && <motion.circle cy={-58} r={31} fill="#fff" initial={{opacity:.7}} animate={{opacity:0}} transition={{duration:.22}} />}
        <text y={-102} textAnchor="middle" fill="#fff5d8" stroke="#202943" strokeWidth={3} paintOrder="stroke" fontWeight={900} fontSize={13}>Prof. El Jay</text>
        <text y={-14} textAnchor="middle" fill={cleared ? '#9affb7' : '#fff9dd'} stroke="#202943" strokeWidth={2.8} paintOrder="stroke" fontWeight={900} fontSize={12}>{cleared ? 'PASSED!' : boss.stage === 'recover' ? 'OPEN!' : 'POP QUIZ'}</text>
      </motion.g>
    </motion.g>
    {boss.orbs.map(o => <motion.g key={o.id} initial={false} animate={{x:o.x,y:o.y}} transition={{duration:.10,ease:'linear'}}>
      <circle r={11} fill="#ff466b" opacity={.22} />
      <circle r={6.5} fill="url(#quiz-orb)" stroke="#fff5c9" strokeWidth={1.5} />
      <text textAnchor="middle" y={3} fill="#7d243e" fontSize={8} fontWeight={900}>?</text>
    </motion.g>)}
  </g>
}
