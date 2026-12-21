import { motion, useReducedMotion } from 'framer-motion'
import type { Vec } from '../game/types'

// One server release, three staggered impacts. The shockwave is the damage area.
// Each local viewport clips the moving column at the lip of its own fissure.
const pillars = [
  { x: -0.52, y: 0.16, tilt: -10, size: 0.92 },
  { x: 0.52, y: 0.16, tilt: 10, size: 0.92 },
  { x: 0, y: -0.39, tilt: 0, size: 1.12 },
]
const chips = [-1, 1, -2, 2, -3, 3]
export function EarthStrike({ at, radius, crystal }: { at: Vec; radius: number; crystal: boolean }) {
  const reduced = useReducedMotion()
  const seam = crystal ? '#8af6ff' : '#ffac39'
  const hot = crystal ? '#e4fcff' : '#fff1a8'
  const stone = crystal ? '#524f75' : '#824538'
  const lit = crystal ? '#a6b9de' : '#e49d5b'
  return (
    <motion.g
      className="earth-strike"
      transform={`translate(${at.x} ${at.y})`}
      initial={{ opacity: 1 }}
      animate={{ opacity: [1, 1, 0] }}
      transition={{ duration: reduced ? 0.52 : 1.26, times: [0, 0.76, 1] }}
    >
      <motion.circle
        r={radius}
        stroke={seam}
        strokeWidth={2}
        fill={seam}
        fillOpacity=".1"
        initial={{ opacity: 0.88 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 0.62 }}
      />
      {pillars.map(({ x, y, tilt, size }, i) => {
        const delay = reduced ? 0 : i * 0.1
        return (
          <g key={i} className="earth-pillar" transform={`translate(${x * radius} ${y * radius}) scale(${size})`}>
            <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay, duration: 0.05 }}>
              <path
                d="M-43 6L-26 0L-31 -4L-15 -2L-18 -6L6 -4L15 -7L23 -4L39 -9L25 -2L32 3L13 3L6 8L-8 5L-21 11L-14 4Z"
                fill="#24132c"
                stroke={seam}
                strokeWidth="1.3"
              />
              <ellipse rx="21" ry="5" fill={seam} />
            </motion.g>
            <svg x="-35" y="-82" width="70" height="83" viewBox="-35 -82 70 83" overflow="hidden">
              <motion.g
                initial={{ y: reduced ? 0 : 80 }}
                animate={{ y: reduced ? 0 : [80, -3, 0, 0, 80] }}
                transition={{ delay, duration: 0.94, times: [0, 0.15, 0.22, 0.75, 1], ease: 'easeOut' }}
              >
                <g transform={`rotate(${tilt})`} strokeLinejoin="bevel" shapeRendering="crispEdges">
                  <path
                    d="M-17 12L-18 -28L-15 -31L-15 -52L-9 -55L-9 -60L3 -66L14 -58L14 -44L18 -40L16 -15L19 -11V12Z"
                    fill={stone}
                    stroke="#21132b"
                    strokeWidth="3"
                  />
                  <path d="M-15 -51L-8 -56V-59L3 -65L14 -57L6 -50L-4 -46Z" fill={lit} />
                  <path d="M6 -50L13 -57L13 -43L17 -40L15 -14L18 -10V9H4L-1 -22L6 -34Z" fill="#32223a" />
                  <path
                    d="M-13 -48L-7 -44L-11 -28L-16 -24L-15 3L-6 -6L-4 -21L0 -26L-3 -45Z"
                    fill={lit}
                    opacity=".65"
                  />
                  <path
                    d="M-15 -34L-3 -38L4 -30L14 -34M4 -30L-4 -19L-1 -14L-7 -2M-3 -38L-1 -44"
                    fill="none"
                    stroke={seam}
                    strokeWidth="3.5"
                  />
                  <path
                    d="M-14 -34L-3 -38L4 -30L-4 -19L-1 -14L-7 -2M-14 -52L-6 -56V-59L3 -65L13 -58"
                    fill="none"
                    stroke={hot}
                    strokeWidth="1.4"
                  />
                </g>
              </motion.g>
            </svg>
            <path
              d="M-22 3L-17 -5H-10L-4 0L4 -4H11L14 -8L20 -4L23 3L7 6H-9Z"
              fill={stone}
              stroke="#251831"
              strokeWidth="1.6"
            />
            {!reduced &&
              chips.map((v, j) => (
                <motion.g
                  key={v}
                  initial={{ x: v * 4, y: 0, opacity: 0 }}
                  animate={{ x: v * 15, y: [0, -38 + j * 5, 3], opacity: [1, 1, 0], rotate: v * 114 }}
                  transition={{ delay: delay + 0.08, duration: 0.48 + j * 0.046, ease: 'easeOut' }}
                >
                  <path d="M-3 -2L2 -4L4 1L1 4L-3 2Z" fill={j % 2 ? lit : stone} stroke={hot} strokeWidth=".7" />
                </motion.g>
              ))}
          </g>
        )
      })}
    </motion.g>
  )
}
