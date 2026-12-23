import { Shield, SHIELDS, Weapon, weaponFor } from '../game/weapons'
import { useId } from 'react'
import { KITS } from '../game/arena'
import { DEFAULT_TAG, roleOutfit } from '../game/skins'
import type { NameTag, Outfit } from '../game/skins'
import { PLAYER_RADIUS } from '../game/constants'
import type { Vec } from '../game/types'

export const SPRITE_H = 46
export const facingRow = (dir: Vec) => Math.round((Math.atan2(Math.abs(dir.x), dir.y) * 4) / Math.PI)
export const frameBox = (row: number, col: number) => `${56 * col} ${56 * row} 56 56`
const root = import.meta.env.BASE_URL + 'rpg/'

// Source width, left cheek, top, width and chin height in the original cutouts.
const faces = [
  [119, 14, 0, 98, 99],
  [119, 12, 0, 99, 94],
  [108, 5, 0, 101, 105],
  [120, 4, 0, 112, 91],
  [132, 17, 0, 98, 93],
  [104, 2, 0, 100, 94],
  [111, 3, 0, 103, 97],
  [110, 11, 0, 97, 94],
]
const rearHeights = [80, 81, 85, 77, 79, 80, 84, 80]

// The collar moves up on each footfall. Use the same phase in preview, world and afterimages.
export function neck(row: number, frame: number) {
  const step = ((frame - 1) * Math.PI) / 4
  const lift = frame ? Math.abs(Math.cos(step)) * 1.8 : 0
  const lean = frame ? Math.sin(step) * 2.5 : 0
  return `translate(${[0, 1.8, 2.5, 1.6, 0][row]} ${-2.6 - lift * 1.14}) rotate(${lean} 28 32)`
}

export function SkinShape({
  skin,
  hair = 0,
  accessory = 0,
  outfit = 0,
  dir = { x: 0, y: 1 },
  frame = 0,
}: {
  skin: number
  hair?: number
  accessory?: number
  outfit?: Outfit
  dir?: Vec
  frame?: number
}) {
  outfit = roleOutfit(skin)
  const row = facingRow(dir)
  const clip = useId()
  const [w, left, top, width, height] = faces[skin]
  const back = rearHeights[skin]
  return (
    <svg
      x={-24}
      y={PLAYER_RADIUS - 49}
      width={48}
      height={51}
      viewBox="0 -7 56 63"
      overflow="hidden"
      pointerEvents="none"
      transform={dir.x < 0 ? 'scale(-1 1)' : undefined}
    >
      <svg
        transform="translate(0 -7.8) scale(1 1.15)"
        className="cat-cell"
        data-base={outfit * 5}
        width={56}
        height={56}
        overflow="hidden"
        viewBox={frameBox(outfit * 5 + row, frame)}
      >
        <image
          href={root + 'cat' + skin + '.webp'}
          width={504}
          height={840}
          style={{ imageRendering: 'pixelated' }}
        />
      </svg>
      <Gear skin={skin} />
      <defs>
        <clipPath id={clip}>
          <path d="M12 4H44V16C44 31 35 34.5 28 34.5S12 31 12 16Z" />
        </clipPath>
      </defs>
      <g className="cat-head" data-facing={row} transform={neck(row, frame)}>
        <g clipPath={`url(#${clip})`} className="cat-fur">
          <svg
            className="face-front"
            x={14}
            y={6}
            width={28}
            height={29}
            preserveAspectRatio="none"
            overflow="hidden"
            viewBox={`${left} ${top} ${width} ${height}`}
          >
            <image href={root + 'faces/front' + skin + '.png'} width={w} height={224} />
          </svg>
          <svg
            className="face-back"
            x={14}
            y={7}
            width={28}
            height={28}
            preserveAspectRatio="none"
            overflow="hidden"
            viewBox={`31 0 92 ${back}`}
          >
            <image href={root + 'faces/back' + skin + '.png'} width={154} height={224} />
          </svg>
          <svg
            className="face-side"
            x={13}
            y={5}
            width={31}
            height={30}
            preserveAspectRatio="none"
            overflow="hidden"
            viewBox={`${(skin % 4) * 200} ${Math.floor(skin / 4) * 200} 200 200`}
          >
            <image href={root + 'faces/profile.webp'} width={800} height={400} />
          </svg>
        </g>
        {hair > 0 && (
          <g stroke="#351d36" strokeWidth=".8" fill={['', '#b64c24', '#34304f', '#ac83de'][hair]}>
            <path
              d={
                [
                  '',
                  'M17 18v-5h4v-3h9V8h5v3h4v3h-5v3h-5v-3h-5v2h-4v2Z',
                  'M14 18v-5h3V9h5V7h6v2h3V7h5v3h4v3h2v5h-4v-3h-5v2h-4v-3h-3v2h-6v-2h-2v4Z',
                  'M13 24V13h3V9h6V7h13v3h5v3h2v12h-3v-5h-2v-5h-6v-2h-3v3h-8v4h-3v4Z',
                ][hair]
              }
            />
            <path d="M20 12h4v-1h4 M32 11h3" stroke="#fff8ce" strokeOpacity=".65" fill="none" />
          </g>
        )}
        {outfit === 2 && (
          <svg
            className="mage-hat"
            y={skin === 3 ? -7 : -4}
            width={56}
            height={46}
            preserveAspectRatio="none"
            overflow="hidden"
            viewBox={frameBox(row, 0)}
          >
            <image href={root + 'hat.webp'} width={56} height={280} style={{ imageRendering: 'pixelated' }} />
          </svg>
        )}
        {accessory === 1 && (
          <g className="cat-specs" stroke="#35132b" strokeWidth="1.3" fill="#a6ecff30">
            <circle cx="22" cy="21" r="4.7" />
            <circle cx="34" cy="21" r="4.7" />
            <path d="M27 20h2 M14 20h3 M39 20h3" />
            <path d="M19 20l2-2 M31 20l2-2" stroke="#fff" />
          </g>
        )}
        {accessory === 2 && (
          <g stroke="#701c45" strokeWidth=".9" fill="#ff688b" transform="translate(12 10)">
            <path d="M0 0h3l3 2 4-2h2v8H9L6 6 3 8H0Z" />
            <path d="M4 2h4v4H4Z" fill="#ffddb4" />
          </g>
        )}
        {accessory === 3 && (
          <path fill="#ffdb48" stroke="#86411e" strokeWidth=".9" d="M18 7l2 5 5 1-4 3 1 5-4-3-5 3 1-5-4-3 6-1Z" />
        )}
      </g>
    </svg>
  )
}

export function HeldWeapon({ choice, skin }: { choice: number | undefined; skin: number }) {
  return <g transform="translate(11 0) rotate(28)"><Weapon id={weaponFor(choice, KITS[skin].role)}/></g>
}

export function HeldShield({ choice }: { choice: number | undefined }) {
  if (choice === undefined || choice < 0 || choice >= SHIELDS.length) return null
  return <g transform="translate(-11 2) scale(.85)"><Shield id={choice}/></g>
}

export function CatIcon({
  skin,
  hair,
  accessory,
  outfit,
  dir,
  frame,
  weapon,
  shield,
}: {
  skin: number
  hair?: number
  accessory?: number
  outfit?: Outfit
  dir?: Vec
  frame?: number
  weapon?: number
  shield?: number
}) {
  return (
    <svg className="cat-icon" overflow="visible" viewBox="-24 -37 48 53" aria-hidden="true">
      <SkinShape skin={skin} outfit={outfit} dir={dir} frame={frame} hair={hair} accessory={accessory} />
      {weapon !== undefined && <g transform={`scale(${dir && dir.x < -.3 ? -1 : 1} 1)`}><HeldWeapon choice={weapon} skin={skin}/></g>}
      {shield !== undefined && <g transform={`scale(${dir && dir.x < -.3 ? -1 : 1} 1)`}><HeldShield choice={shield}/></g>}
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

// All equipment uses the same 56-pixel pivot as the directional body cells.
function Gear({ skin }: { skin: number }) {
  const { role, color } = KITS[skin]
  return (
    <g className="held-item" shapeRendering="crispEdges" stroke="#231c38" strokeWidth="1.6" strokeLinejoin="miter">
      {role === 'Fighter' ? (
        <g transform="rotate(23 43 37)">
          <path fill="#ebfcff" d="M40 35V18L43 12L46 18V35Z" />
          <path d="M43 18V34" stroke={color} strokeWidth="2" />
          <path fill="#ffc95b" d="M36 32H50V36H45V44H41V36H36Z" />
          <rect x="41" y="33" width="4" height="4" fill={color} />
        </g>
      ) : role === 'Tank' ? (
        <g>
          <path fill="#ecc567" d="M32 30L42 27L52 30V41L42 49L32 41Z" />
          <path fill="#404779" d="M35 32L42 30L49 32V40L42 45L35 40Z" />
          <path fill={color} d="M42 31L47 37L42 43L37 37Z" />
        </g>
      ) : (
        <g transform="rotate(9 44 38)">
          <rect x="43" y="22" width="4" height={role === 'Mage' ? 29 : 20} fill="#e39957" />
          <path fill="#ffdb7a" d="M38 17H41V22H49V17H52V25H48V28H42V25H38Z" />
          <path
            fill={color}
            d={role === 'Mage' ? 'M45 7L51 14L48 22H42L39 14Z' : 'M43 11H47V15H51V19H47V23H43V19H39V15H43Z'}
          />
          <path d="M44 14V17" stroke="#fff" />
        </g>
      )}
    </g>
  )
}
