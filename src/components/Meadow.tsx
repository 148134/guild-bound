import { memo } from 'react'
import type { Monster, Field } from '../game/field'
import { CatIcon } from './SkinShape'
import type { Profile } from './NameGate'

const root = import.meta.env.BASE_URL + 'rpg/'
const grove: Record<string, number[][]> = {
  'umtc-campus': [
    [119, 246, 112], [400, 274, 123], [624, 240, 106], [985, 255, 121],
    [1224, 256, 100], [1490, 250, 112], [538, 394, 101], [1045, 409, 111],
    [280, 591, 112], [596, 545, 106], [1002, 570, 117], [1390, 559, 99],
    [110, 825, 124], [392, 830, 108], [630, 729, 101], [915, 860, 127],
    [1180, 745, 117], [1520, 840, 130],
  ],
}
const grain: Record<string, number[][]> = {
  'umtc-campus': [
    [65, 239, 116], [144, 217, 103], [215, 241, 107], [75, 295, 101],
    [146, 307, 97], [332, 307, 98], [458, 283, 101], [513, 287, 82],
    [65, 362, 116], [151, 370, 104], [239, 385, 108], [455, 381, 96],
    [395, 376, 89], [540, 399, 95], [605, 253, 87], [580, 537, 85],
    [108, 586, 86], [305, 638, 91], [384, 705, 89], [404, 827, 101],
    [980, 269, 88], [1064, 415, 94], [1430, 564, 83], [1138, 749, 87],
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
        <g key={x} className="tree-shadow" data-x={x} data-y={y} data-w={w}>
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
          {field.hp}/{field.maxHp} HP &nbsp; {field.progress}/{field.goal} XP
        </small>
      </span>
    </button>
  )
}
