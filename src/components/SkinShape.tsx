import { DEFAULT_TAG } from '../game/skins'
import type { NameTag, Outfit } from '../game/skins'
import { PLAYER_RADIUS } from '../game/constants'
import type { Vec } from '../game/types'

export const SPRITE_H = 46
export const facingRow = (dir: Vec) => Math.round((Math.atan2(Math.abs(dir.x), dir.y) * 4) / Math.PI)
export const frameBox = (row: number, col: number) => `${56 * col} ${56 * row} 56 56`

/** Each outfit has five camera angles. Left views mirror the corresponding right angles. */
export function SkinShape({
  skin,
  outfit = 0,
  dir = { x: 0, y: 1 },
  frame = 0,
}: {
  skin: number
  outfit?: Outfit
  dir?: Vec
  frame?: number
}) {
  return (
    <svg
      className="cat-cell"
      data-base={outfit * 5}
      x={-24}
      y={PLAYER_RADIUS - 46}
      width={48}
      height={48}
      viewBox={frameBox(outfit * 5 + facingRow(dir), frame)}
      overflow="hidden"
      pointerEvents="none"
      transform={dir.x < 0 ? 'scale(-1 1)' : undefined}
    >
      <image
        href={`${import.meta.env.BASE_URL}rpg/cat${skin}.webp`}
        width={504}
        height={840}
        style={{ imageRendering: 'pixelated' }}
      />
    </svg>
  )
}

export function CatIcon({
  skin,
  outfit,
  dir,
  frame,
}: {
  skin: number
  outfit?: Outfit
  dir?: Vec
  frame?: number
}) {
  return (
    <svg className="cat-icon" viewBox="-24 -32 48 48" aria-hidden="true">
      <SkinShape skin={skin} outfit={outfit} dir={dir} frame={frame} />
    </svg>
  )
}

/** Name above a character. Shared-skin players get a colored underlined name. */
export function NameLabel({
  name,
  tag = DEFAULT_TAG,
  bold = false,
}: {
  name: string
  tag?: NameTag
  bold?: boolean
}) {
  return (
    <text
      y={PLAYER_RADIUS - SPRITE_H - 5}
      textAnchor="middle"
      fontSize={8}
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
