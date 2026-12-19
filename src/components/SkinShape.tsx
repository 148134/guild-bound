<<<<<<< HEAD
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
=======
import { SKINS } from '../game/skins'
import type { Accessory } from '../game/skins'
import type { NameTag } from '../game/skins'
import { DEFAULT_TAG } from '../game/skins'
import { PLAYER_RADIUS } from '../game/constants'
import type { Vec } from '../game/types'

function accessory(kind: Accessory, R: number, stroke: string) {
  const top = -R
  switch (kind) {
    case 'bow':
      return (
        <g transform={`translate(${R * 0.55} ${top + 3})`} fill="#ff9ecb" stroke={stroke} strokeWidth={1.5}>
          <path d="M0 0 L-7 -5 L-7 5 Z" />
          <path d="M0 0 L7 -5 L7 5 Z" />
          <circle r={2.2} />
        </g>
      )
    case 'cat':
      return (
        <g fill="inherit" stroke={stroke} strokeWidth={2}>
          <path d={`M${-R * 0.85} ${top + 5} L${-R * 0.7} ${top - 9} L${-R * 0.15} ${top + 1} Z`} />
          <path d={`M${R * 0.85} ${top + 5} L${R * 0.7} ${top - 9} L${R * 0.15} ${top + 1} Z`} />
        </g>
      )
    case 'crown':
      return (
        <path
          d={`M${-8} ${top + 2} L${-9} ${top - 9} L${-4} ${top - 4} L0 ${top - 11} L4 ${top - 4} L9 ${top - 9} L8 ${top + 2} Z`}
          fill="#ffe066"
          stroke="#8a6a1f"
          strokeWidth={1.5}
        />
      )
    case 'horns':
      return (
        <g fill="#ff6b6b" stroke="#7a1f1f" strokeWidth={1.5}>
          <path d={`M${-R * 0.7} ${top + 3} Q${-R * 0.95} ${top - 8} ${-R * 0.35} ${top - 9} Q${-R * 0.5} ${top - 3} ${-R * 0.2} ${top} Z`} />
          <path d={`M${R * 0.7} ${top + 3} Q${R * 0.95} ${top - 8} ${R * 0.35} ${top - 9} Q${R * 0.5} ${top - 3} ${R * 0.2} ${top} Z`} />
        </g>
      )
    case 'antenna':
      return (
        <g stroke={stroke} strokeWidth={2}>
          <line x1={0} y1={top} x2={0} y2={top - 10} />
          <circle cx={0} cy={top - 12} r={3} fill="#ff5d5d" />
        </g>
      )
    case 'halo':
      return <ellipse cx={0} cy={top - 6} rx={9} ry={3} fill="none" stroke="#ffd166" strokeWidth={2.5} />
    case 'hat':
      return (
        <g fill="#5a2d9c" stroke="#2a1252" strokeWidth={1.5}>
          <path d={`M${-R * 0.95} ${top + 4} L0 ${top - 17} L${R * 0.95} ${top + 4} Z`} />
          <ellipse cx={0} cy={top + 4} rx={R * 1.1} ry={3} />
        </g>
      )
    default:
      return null
  }
}

/** Draws a player's body for a skin at the current origin. Also used for the picker previews. */
export function SkinShape({ skin, dir = { x: 0, y: 1 }, R = PLAYER_RADIUS }: { skin: number; dir?: Vec; R?: number }) {
  const s = SKINS[skin] ?? SKINS[0]
  return (
    <g>
      <g fill={s.body}>{accessory(s.accessory, R, s.stroke)}</g>
      <circle r={R} fill={s.body} stroke={s.stroke} strokeWidth={2} />
      <circle cx={dir.x * 6} cy={dir.y * 6 - 1} r={3.5} fill="#fff" />
    </g>
>>>>>>> e61eaad2b39c9b48accf1ef739e3e6010ba9993a
  )
}

/** Name above a character. Shared-skin players get a colored underlined name. */
export function NameLabel({ name, tag = DEFAULT_TAG, bold = false }: { name: string; tag?: NameTag; bold?: boolean }) {
  return (
    <text
<<<<<<< HEAD
      y={PLAYER_RADIUS - SPRITE_H - 5}
=======
      y={-PLAYER_RADIUS - 14}
>>>>>>> e61eaad2b39c9b48accf1ef739e3e6010ba9993a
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
