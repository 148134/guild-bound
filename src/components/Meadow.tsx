import { memo } from 'react'
import type { Monster, Field } from '../game/field'
import { KITS } from '../game/arena'
import { CatIcon } from './SkinShape'
import type { Profile } from './NameGate'

const root = import.meta.env.BASE_URL + 'rpg/'
const grove: Record<string, number[][]> = {
  'umtc-campus': [
    [88, 250, 108],
    [240, 252, 117],
    [583, 298, 115],
    [724, 248, 98],
    [218, 432, 118],
    [628, 440, 125],
  ],
  'umtc-landmark': [
    [110, 349, 117],
    [272, 424, 94],
    [578, 377, 97],
    [690, 268, 107],
  ],
}
const grain: Record<string, number[][]> = {
  'umtc-campus': [
    [98, 263, 123],
    [139, 275, 117],
    [195, 287, 103],
    [111, 323, 94],
    [169, 352, 96],
    [84, 352, 115],
    [272, 424, 116],
    [149, 422, 129],
    [74, 435, 116],
    [596, 354, 82],
    [681, 306, 120],
    [738, 329, 127],
    [646, 335, 86],
    [724, 405, 97],
    [573, 390, 78],
    [718, 425, 114],
  ],
  'umtc-landmark': [
    [43, 261, 121],
    [87, 300, 133],
    [744, 239, 108],
    [748, 265, 125],
    [296, 450, 149],
    [564, 428, 163],
    [640, 451, 149],
  ],
}
export function plants(room: string) {
  return [
    ...(grove[room] ?? []).map(([x, y, w], i) => ({ x, y, w, key: 'tree' + i, src: 'canopy' + (i % 2) })),
    ...(grain[room] ?? []).map(([x, y, w], i) => ({ x, y, w, key: 'grain' + i, src: 'field' })),
  ]
}
export const Plant = memo(function Plant({ x, y, w, src }: Omit<ReturnType<typeof plants>[number], 'key'>) {
  const tree = src !== 'field'
  return (
    <g transform={`translate(${x} ${y})`} pointerEvents="none">
      <g className={tree ? 'tree-layer' : 'grain-layer'} data-x={x} data-y={y} data-w={w}>
        <image
          className={tree ? 'tree-art' : 'grain-art'}
          width={w}
          height={tree ? w : w * 0.56}
          x={-w / 2}
          y={-w * (tree ? 0.96 : 0.54)}
          preserveAspectRatio="none"
          href={root + src + '.webp'}
          style={{ imageRendering: 'pixelated', animationDelay: -x / 55 + 's' }}
        />
      </g>
    </g>
  )
})
export const Shadows = memo(function Shadows({ room }: { room: string }) {
  return (
    <g pointerEvents="none">
      {grove[room]?.map(([x, y, w]) => (
        <g key={x} className="tree-shadow" data-y={y}>
          <ellipse cx={x + w * 0.19} cy={y - 2} rx={w * 0.46} ry={w * 0.14} fill="#22163f" opacity=".36" />
          <ellipse cx={x} cy={y - 2} rx={w * 0.2} ry={w * 0.06} fill="#261732" opacity=".5" />
        </g>
      ))}
    </g>
  )
})

// Native pixel masks, including highlights, shadows and little blush marks.
const pictures = [
  [
    '        gg gg   ',
    '       glgllg   ',
    '        gggg    ',
    '    kkkkkgg     ',
    '   kwwbbbbkk    ',
    '  kwbbaaaaaak   ',
    ' kbbbaaaaaaaak  ',
    ' kwbaaaaaaaaak  ',
    ' kbaakaaaakaak  ',
    'kbaaakaaaakaaak ',
    'kaappakkkaappak ',
    'kaaaaaaaaaaaadk ',
    ' kaddddddddddk  ',
    '  kkkkkkkkkkk   ',
  ],
  [
    '     kkkkkk     ',
    '   kkwwbbbbkk   ',
    '  kbbbwbaawwak  ',
    ' kbwwbaaaaaaak  ',
    ' kbwwbaaaaawwak ',
    'kbaaaaaaaawwaak ',
    'kaaaadddddddddk ',
    ' kkkkkkkkkkkkk  ',
    '   kwwwwwwwk    ',
    '   kwkwwwkwk    ',
    '  kppwwwwwppk   ',
    '  kwwwwkwwwwk   ',
    '   kdddkdddk    ',
    '   kkkkkkkkk    ',
  ],
  [
    '  k         k   ',
    '  kk       kk   ',
    '  kbkkkkkkkbk   ',
    '  kabbbaaabak   ',
    '  kbbbbbaaaak   ',
    ' kbaawaaawaadk  ',
    ' kbaaikaikiadk  ',
    ' kaappaaappadk  ',
    '  kadwwwwwddk   ',
    '   kddwwwddk    ',
    '    kkkkkkk     ',
  ],
]
const inks = [
  ['#19baae', '#78f7d0', '#147584'],
  ['#ea474e', '#ff9570', '#922f54'],
  ['#8452be', '#c69ef8', '#462872'],
]
function mask(rows: string[], kind: number) {
  const [a, b, d] = inks[kind]
  const colors: Record<string, string> = {
    a,
    b,
    d,
    k: '#261b37',
    i: '#ffbf48',
    w: '#fffbda',
    p: '#ff9998',
    g: '#397338',
    l: '#c1fa56',
  }
  return Object.entries(colors).map(([char, fill]) => {
    let path = ''
    rows.forEach((row, y) =>
      [...row].forEach((v, x) => {
        if (v === char) path += 'M' + x + ' ' + y + 'h1v1h-1Z'
      }),
    )
    return path ? <path key={char} d={path} fill={fill} /> : null
  })
}
const sprites = pictures.map(mask)
export function Critter({ mob, onTap }: { mob: Monster; onTap: (i: number) => void }) {
  const { x, y, kind, i, hp, spec } = mob
  const hurt = hp < spec.hp
  const lift = kind === 2 ? 12 : 0
  return (
    <g
      transform={`translate(${x} ${y})`}
      className="critter"
      onPointerDown={(event) => {
        event.stopPropagation()
        onTap(i)
      }}
    >
      <title>
        {spec.name} · {hp} HP · {spec.xp} XP
      </title>
      <ellipse cy="9" rx="13" ry="4" fill="#291636" opacity=".43" />
      <g transform={`translate(-14 ${-15 - lift}) scale(1.8)`} shapeRendering="crispEdges">
        <g className={'mob-bob kind' + kind} style={{ animationDelay: -i * 0.46 + 's' }}>
          {kind === 2 &&
            [-1, 1].map((side) => (
              <g key={side} transform={`translate(7 7) scale(${side} 1)`}>
                <path className="flap" fill="#9056ae" stroke="#261b37" d="M5 0V-3H8V-5H13V-1H11V2H8V4H5Z" />
              </g>
            ))}
          {sprites[kind]}
        </g>
      </g>
      <rect x={-17} y={-26 - lift} width={34} height={39 + lift} fill="transparent" />
      <g transform={`translate(-13 ${-23 - lift})`}>
        <rect width={26} height={4} fill="#261933" rx={1} />
        <rect x={1} y={1} width={(24 * hp) / spec.hp} height={2} fill={hurt ? '#ff737e' : '#ffcf70'} />
        {hurt && (
          <text
            y={-3}
            x={13}
            fill="#fffad7"
            stroke="#291738"
            strokeWidth={2}
            paintOrder="stroke"
            textAnchor="middle"
            fontSize={7}
            fontWeight={800}
          >
            {spec.name}
          </text>
        )}
      </g>
    </g>
  )
}

export function FieldBar({ profile, field, open }: { profile: Profile; field: Field; open: () => void }) {
  return (
    <button
      className="profile-key"
      onClick={open}
      aria-label={'Cat wardrobe · Level ' + field.level + ' · ' + field.progress + ' of ' + field.goal + ' XP'}
    >
      <CatIcon skin={profile.skin} outfit={profile.outfit} />
      <span>
        <strong>Lv {field.level} · Wardrobe</strong>
        <span className="track">
          <i style={{ width: (field.hp / field.maxHp) * 100 + '%' }} />
        </span>
        <span className="track xp">
          <i style={{ width: (field.progress / field.goal) * 100 + '%' }} />
        </span>
        <small>
          {field.hp} HP &nbsp; {field.progress}/{field.goal} XP
        </small>
      </span>
    </button>
  )
}

export function FieldMoves({
  field,
  skin,
  onMove,
}: {
  field: Field
  skin: number
  onMove: (m: 'slap' | 'slipper' | 'dodge') => void
}) {
  const kit = KITS[skin]
  return (
    <div className="field-moves">
      {(['dodge', 'slipper', 'slap'] as const).map((m, i) => {
        const cd = field.ready[m] - field.now
        const label = m === 'dodge' ? 'Dash' : kit[m].name
        return (
          <button
            key={m}
            type="button"
            aria-label={label}
            aria-disabled={cd > 0}
            onPointerDown={(e) => {
              e.preventDefault()
              if (cd <= 0) onMove(m)
            }}
            onClick={(e) => {
              if (!e.detail && cd <= 0) onMove(m)
            }}
          >
            <svg viewBox="0 0 24 24" width="23" height="23" fill="currentColor" aria-hidden="true">
              <path
                d={
                  [
                    'M1 4H8L14 12L8 20H1L7 12ZM11 4H17L23 12L17 20H11L17 12Z',
                    'M14 1L16 8L23 10L16 13L14 20L11 13L4 10L11 8ZM5 14L6 17L10 19L6 20L5 24L4 20L0 19L4 17Z',
                    'M20 1L23 1L23 5L10 17L7 14ZM3 12L12 21L10 23L7 20L3 24L0 21L4 17L1 14Z',
                  ][i]
                }
              />
            </svg>
            <b>{label}</b>
            <small>{cd > 0 ? (cd / 1000).toFixed(1) + 's' : ['Space', 'I', 'U'][i]}</small>
          </button>
        )
      })}
    </div>
  )
}
