import { motion } from 'framer-motion'
import { Guardian } from './Guardian'
import { weaponSide, windupMs } from '../game/guardianMotion'
import { rigs } from '../game/guardianRigs'
import type { BossState, RaidMob } from '../game/arena'
import { Critter } from './Meadow'

const travel = { duration: 0.1, ease: 'linear' } as const
const species = ['Slime', 'Spore', 'Wraith']
export function RaidPack({ mobs }: { mobs: RaidMob[] }) {
  return (
    <g className="raid-pack" pointerEvents="none">
      {mobs.map((m, i) => (
        <g key={m.id}>
          {m.warning && <circle cx={m.x} cy={m.y} r="35" fill="#ff1e4755" stroke="#ffb98e" strokeWidth="1.4" />}
          <g opacity={m.stunned ? 0.48 : 1}>
            <Critter
              mob={{ ...m, i, spec: { name: species[m.kind], hp: m.maxHp, xp: 0, radius: 35 }, warn: 0 }}
              onTap={() => {}}
            />
          </g>
        </g>
      ))}
    </g>
  )
}

type GuardianProps = { boss: BossState; hitId?: number }
export function GuardianFigure({ boss, hitId, facing = boss.facing ?? 1 }: GuardianProps & { facing?: number }) {
  return (
    <g transform={`scale(${facing * weaponSide(rigs[boss.art])} 1)`}>
      <Guardian key={boss.art} boss={boss} size={72 + (boss.art % 3) * 10} hitId={hitId} />
    </g>
  )
}

export function BossLayer({ boss, hitId }: GuardianProps) {
  const tired = boss.stage === 'exhausted',
    warning = boss.stage === 'warning'
  const size = 72 + (boss.art % 3) * 10
  return (
    <motion.g initial={false} animate={{ x: boss.x, y: boss.y }} transition={travel} pointerEvents="none">
      <GuardianFigure boss={boss} hitId={hitId} />
      {boss.stage === 'knocked' && (
        <g transform={`translate(0 ${-size * 0.66})`} className="guardian-down">
          <rect x="-30" y="-10" width="60" height="13" fill="#261634" stroke="#ffcd6f" strokeWidth="1" />
          <text textAnchor="middle" y="-1" fontWeight="900" fontSize="7.2" fill="#ffec9a">
            DOWN · {(boss.warningMs / 1000).toFixed(1)}s
          </text>
          {[-1, 1].map((side) => (
            <path
              key={side}
              transform={`translate(${side * 36} -4)`}
              d="M0 -5L1 -2L5 -1L2 1L3 5L0 3L-3 5L-2 1L-5 -1L-1 -2Z"
              fill="#ffec7d"
              stroke="#653724"
            />
          ))}
        </g>
      )}
      {(warning || tired) && (
        <text
          y={-size - 6}
          textAnchor="middle"
          stroke="#201332"
          strokeWidth={3}
          paintOrder="stroke"
          fontWeight={900}
          fontSize={8}
          fill="#fff3b2"
        >
          {tired ? 'Zzz · BLAST' : '! ' + boss.attack.toUpperCase()}
        </text>
      )}
    </motion.g>
  )
}

// Paint the exact server danger radius on the floor. Projectiles stay above every player.
export function BossWarning({ boss }: { boss: BossState }) {
  const tired = boss.stage === 'exhausted'
  if (!tired && boss.stage !== 'warning') return null
  const center = boss
  const radius = tired || boss.attack !== 'orbs' ? boss.radius : 39
  const progress = 1 - Math.min(1, boss.warningMs / windupMs(boss))
  return (
    <g transform={`translate(${center.x} ${center.y})`} pointerEvents="none">
      <circle r={radius} fill="#ff2958" fillOpacity={0.12 + progress * 0.16} stroke="#ff5673" strokeWidth={3} />
      <circle r={radius} fill="none" stroke="#fff5be" strokeDasharray="8 6" strokeWidth={1.5} />
      <circle r={radius * progress} fill="none" stroke="#ffcc73" strokeWidth={2} />
      {tired && <circle r={radius * (1 - progress)} fill="none" stroke="#ff704a" strokeWidth={4} />}
      {!tired &&
        boss.attack === 'orbs' &&
        Array.from({ length: (boss.phase === 1 ? 12 : 18) + 4 * (boss.art % 3) }, (_, i) => (
          <path
            key={i}
            d="M50 -3L57 0L50 3Z"
            fill="#ffdf8c"
            transform={`rotate(${(i * 360) / ((boss.phase === 1 ? 12 : 18) + 4 * (boss.art % 3))})`}
          />
        ))}
    </g>
  )
}

export function GuardianOrbs({ boss }: { boss: BossState }) {
  const tint = ['#5cffe4', '#ff8935', '#8edfff'][Math.floor(boss.art / 3)]
  return (
    <g pointerEvents="none" aria-hidden="true">
      {boss.orbs.map((o) => (
        <motion.g key={o.id} initial={false} animate={{ x: o.x, y: o.y }} transition={travel}>
          <circle r={13} fill="#ff325e" opacity={0.24} />
          <circle r={9} fill="#ff4774" opacity={0.7} />
          <circle r={6.5} fill={tint} stroke="#fffddd" strokeWidth={1.5} />
          <text textAnchor="middle" y={3.5} fill="#651638" fontSize={10} fontWeight={950}>
            ✦
          </text>
        </motion.g>
      ))}
    </g>
  )
}
