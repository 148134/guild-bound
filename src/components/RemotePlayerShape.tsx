import { PLAYER_RADIUS } from '../game/constants'
import type { RemotePlayer } from '../game/useMultiplayer'

/** Stable color per guest id so each visitor looks distinct. */
function colorFor(id: string) {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360
  return `hsl(${h} 70% 62%)`
}

/** A visitor (guest) rendered inside the room SVG. */
export function RemotePlayerShape({ player }: { player: RemotePlayer }) {
  const R = PLAYER_RADIUS
  return (
    <g transform={`translate(${player.x} ${player.y})`}>
      <ellipse cy={R - 2} rx={R} ry={5} fill="rgba(0,0,0,0.35)" />
      <circle r={R} fill={colorFor(player.id)} stroke="#1b1b2f" strokeWidth={2} />
      <circle cx={player.dir.x * 6} cy={player.dir.y * 6 - 1} r={3.5} fill="#fff" />
      <text y={-R - 6} textAnchor="middle" fontSize={10} fill="#e8ebff" opacity={0.85} style={{ pointerEvents: 'none' }}>
        {player.name}
      </text>
    </g>
  )
}
