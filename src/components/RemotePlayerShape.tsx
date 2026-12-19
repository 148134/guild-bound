import type { RemotePlayer } from '../game/useMultiplayer'
import type { NameTag } from '../game/skins'
import { NameLabel, SkinShape } from './SkinShape'
import { PLAYER_RADIUS } from '../game/constants'

/** Another player in the room, drawn with their chosen skin. */
export function RemotePlayerShape({ player, tag }: { player: RemotePlayer; tag?: NameTag }) {
  return (
    <g transform={`translate(${player.x} ${player.y})`}>
      <ellipse cy={PLAYER_RADIUS - 2} rx={PLAYER_RADIUS} ry={5} fill="rgba(0,0,0,0.35)" />
      <SkinShape skin={player.skin} dir={player.dir} />
      <NameLabel name={player.name} tag={tag} />
    </g>
  )
}
