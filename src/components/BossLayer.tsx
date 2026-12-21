import { motion } from 'framer-motion'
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

export function BossLayer({ boss, hitId }: { boss: BossState; hitId?: number }) {
  if (!boss.hp) return null
  const tired = boss.stage === 'exhausted',
    warning = boss.stage === 'warning'
  const size = 72 + (boss.art % 3) * 10
  return (
    <motion.g initial={false} animate={{ x: boss.x, y: boss.y }} transition={travel} pointerEvents="none">
      <ellipse rx={size * 0.39} ry={10} fill="#110825" opacity=".55" />
      <g transform={`scale(${boss.facing ?? 1} 1)`}>
        <g className={tired ? 'guardian tired' : warning ? 'guardian charging' : 'guardian'}>
          <image
            key={hitId}
            className={hitId ? 'guardian-hit' : ''}
            href={import.meta.env.BASE_URL + 'bosses/raid-' + boss.art + '.webp'}
            x={-size / 2}
            y={-size + 4}
            width={size}
            height={size}
            preserveAspectRatio="xMidYMax meet"
          />
        </g>
      </g>
      {(warning || tired) && (
        <text
          y={-size * 0.62}
          textAnchor="middle"
          stroke="#201332"
          strokeWidth={3}
          paintOrder="stroke"
          fontWeight={900}
          fontSize={8}
          fill="#fff3b2"
        >
          {tired ? 'Zzz · BLAST' : warning ? '! ' + boss.attack.toUpperCase() : boss.name}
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
  const progress =
    1 - Math.min(1, boss.warningMs / (tired ? 3000 : (boss.phase === 1 ? 1050 : 780) - 90 * (boss.art % 3)))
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
