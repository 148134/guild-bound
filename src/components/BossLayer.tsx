import { useLayoutEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import type { BossState } from '../game/arena'

export const JAY_FRAMES = `${import.meta.env.BASE_URL}bosses/el-jay-frames.webp`
const travel = { duration: .10, ease: 'linear' } as const

// The atlas has a common foot pivot at (80,119) in every 160×128 cell.
export function BossLayer({ boss, hitId }: { boss: BossState; hitId?: number }) {
  const reduced = useReducedMotion()
  const frame = useRef<SVGSVGElement>(null)
  const facing = useRef<SVGGElement>(null)
  const last = useRef({ x: boss.x, y: boss.y, distance: 0, dir: -1, walkingUntil: 0 })
  const cleared = boss.stage === 'cleared'
  const tired = boss.stage === 'exhausted'
  const warning = boss.stage === 'warning'
  const swing = boss.stage === 'recover' && boss.warningMs > (boss.phase === 1 ? 1260 : 780)
  const color = cleared ? '#8efdd6' : boss.phase === 2 ? '#ff839d' : '#ffdc8c'
  useLayoutEffect(() => {
    const prev = last.current
    const dx = boss.x - prev.x, dy = boss.y - prev.y
    const gap = Math.hypot(dx, dy)
    const now = performance.now()
    if (gap > .05) {
      prev.distance += gap
      prev.walkingUntil = now + 145
      if (Math.abs(dx) > .1) prev.dir = Math.sign(dx)
    }
    prev.x = boss.x
    prev.y = boss.y
    facing.current?.setAttribute('transform', 'scale(' + (boss.facing ?? prev.dir) + ' 1)')
    const walking = !reduced && boss.stage === 'idle' && now < prev.walkingUntil
    const cell = cleared || tired ? 7 : warning ? 5 : swing ? 6 : walking ? Math.floor(prev.distance / 7) % 4 : 4
    frame.current?.setAttribute('viewBox', `${cell%4*160} ${Math.floor(cell/4)*128} 160 128`)
  }, [boss, cleared, tired, warning, swing, reduced])
  const label = cleared ? 'PASSED!' : tired ? '💤 BOOM IN ' + (boss.warningMs/1000).toFixed(1) : warning ? boss.attack === 'sweep' ? 'RULER SWEEP!' : 'QUIZ STORM!' :
    boss.stage === 'recover' && !swing ? 'COUNTER!' : 'Prof. El Jay'
  return <motion.g initial={false} animate={{x:boss.x,y:boss.y}} transition={travel} pointerEvents="none" aria-hidden="true">
    <ellipse cy={10} rx={39} ry={9} fill="#07031e" opacity=".72" />
    <ellipse cy={10} rx={30} ry={5} fill={color} opacity=".16" />
    <g ref={facing}>
      <g key={hitId ?? 'idle'} className={hitId && !cleared ? 'jay-recoil' : undefined}>
        <svg ref={frame} x={-72} y={-97} width={144} height={115.2} overflow="hidden" viewBox="0 128 160 128">
          <image href={JAY_FRAMES} width={640} height={256} className="jay-sheet" />
        </svg>
      </g>
    </g>
    <text y={cleared || tired ? -77 : -101} textAnchor="middle" fontWeight={950} fontSize={12} fill={warning ? '#fff3ac' : color}
      stroke="#110e24" strokeWidth={4} paintOrder="stroke">{label}</text>
  </motion.g>
}

// Paint the exact server danger radius on the floor. Projectiles stay above every player.
export function BossWarning({ boss }: { boss: BossState }) {
  const tired = boss.stage === 'exhausted'
  if (!tired && boss.stage !== 'warning') return null
  const radius = tired || boss.attack === 'sweep' ? boss.radius : 39
  const progress = 1 - Math.min(1, boss.warningMs / (tired ? 3000 : boss.phase === 1 ? 1050 : 780))
  return <g transform={`translate(${boss.x} ${boss.y})`} pointerEvents="none">
    <circle r={radius} fill="#ff2958" fillOpacity={.12 + progress*.16} stroke="#ff5673" strokeWidth={3} />
    <circle r={radius} fill="none" stroke="#fff5be" strokeDasharray="8 6" strokeWidth={1.5} />
    <circle r={radius * progress} fill="none" stroke="#ffcc73" strokeWidth={2} />
    {tired && <circle r={radius * (1-progress)} fill="none" stroke="#ff704a" strokeWidth={4} />}
    {!tired && boss.attack === 'orbs' && Array.from({length:boss.phase === 1 ? 12 : 18}, (_, i) =>
      <path key={i} d="M50 -3L57 0L50 3Z" fill="#ffdf8c" transform={`rotate(${i * (boss.phase === 1 ? 30 : 20)})`} />)}
  </g>
}

export function QuizOrbs({ boss }: { boss: BossState }) {
  return <g pointerEvents="none" aria-hidden="true">
    {boss.orbs.map(o => <motion.g key={o.id} initial={false} animate={{x:o.x,y:o.y}} transition={travel}>
      <circle r={13} fill="#ff325e" opacity={.24} />
      <circle r={9} fill="#ff4774" opacity={.7} />
      <circle r={6.5} fill="#ffce76" stroke="#fffddd" strokeWidth={1.5} />
      <text textAnchor="middle" y={3.5} fill="#651638" fontSize={10} fontWeight={950}>?</text>
    </motion.g>)}
  </g>
}
