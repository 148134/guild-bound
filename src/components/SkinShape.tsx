import { SKINS, DEFAULT_TAG } from '../game/skins'
import type { NameTag } from '../game/skins'
import { PLAYER_RADIUS } from '../game/constants'
import type { Vec } from '../game/types'

/** On-screen height of a cat sprite in world px (the collision circle stays PLAYER_RADIUS). */
export const SPRITE_H = 46

/** Draws a player's cat at the current origin: feet rest on the bottom of the collision circle. */
export function SkinShape({ skin, dir = { x: 0, y: 1 } }: { skin: number; dir?: Vec; R?: number }) {
  const s = SKINS[skin] ?? SKINS[0]
  const h = SPRITE_H
  const w = h * s.aspect
  const flip = dir.x < -0.3 // cats face front; mirror them when walking left
  return (
    <image
      href={s.src}
      x={-w / 2}
      y={PLAYER_RADIUS - h}
      width={w}
      height={h}
      preserveAspectRatio="xMidYMax meet"
      transform={flip ? 'scale(-1 1)' : undefined}
      style={{ pointerEvents: 'none' }}
    />
  )
}

/** Name above a character. Shared-skin players get a colored underlined name. */
export function NameLabel({ name, tag = DEFAULT_TAG, bold = false }: { name: string; tag?: NameTag; bold?: boolean }) {
  return (
    <text
      y={PLAYER_RADIUS - SPRITE_H - 5}
      textAnchor="middle"
      fontSize={10}
      fontWeight={bold || tag.underline ? 700 : 400}
      fill={tag.color}
      textDecoration={tag.underline ? 'underline' : undefined}
      stroke="rgba(8,10,24,0.75)"
      strokeWidth={2.5}
      paintOrder="stroke"
      style={{ pointerEvents: 'none' }}
    >
      {name}
    </text>
  )
}
