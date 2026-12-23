// Original pixel weapons, drawn upright with the grip at 0,0. About one cat tall.
export const WEAPONS = [
  'Iron blade', 'Gold saber', 'Frost edge', 'Crimson fang', 'Katana', 'Great slab',
  'Ember staff', 'Moon staff', 'Frost staff', 'Leaf staff', 'Sun staff', 'Void staff',
  'Voidfang', 'Sunsteel', 'Cinderblade', 'Abyss scepter', 'Solar scepter', 'Glacier scepter',
  'Seraph codex', 'Dawn scripture', 'Grace tome', 'Void grimoire',
] as const

const OUT = '#1b1230'
// The player's own animated art: three idle poses side by side per strip.
// [file, pose width, height, where the plain item starts and ends (fractions of height)]
type Art = readonly [string, number, number, number, number]
const WEAPON_ART: Art[] = [
  ['blade-void', 94, 144, 0, 1], ['blade-sun', 88, 144, .069, .993], ['blade-ember', 85, 144, .057, .986],
  ['staff-void', 84, 144, .069, .993], ['staff-sun', 85, 144, .063, .99], ['staff-frost', 84, 144, .056, .986],
]
const BOOK_ART: Art[] = [['book-0', 87, 96, 0, 1], ['book-1', 88, 96, 0, 1], ['book-2', 84, 96, 0, 1], ['book-3', 85, 96, 0, 1]]
const SHIELD_ANIMATED: Art[] = [['shield-void', 66, 96, .108, .995], ['shield-wing', 78, 96, .087, .966], ['shield-ember', 69, 96, .115, .938]]

/** One animated item, its plain shape spanning from `from` down to `to`. */
function Idle({ art: [file, w, h, top, bottom], from, to }: { art: Art; from: number; to: number }) {
  const scale = (to - from) / ((bottom - top) * h)
  return <svg x={-w * scale / 2} y={from - top * h * scale} width={w * scale} height={h * scale} viewBox={`0 0 ${w} ${h}`} overflow="hidden">
    <image href={`${import.meta.env.BASE_URL}fx/gear/${file}.png`} width={w * 3} height={h}>
      <animate attributeName="x" values={`0;${-w};${-2 * w};${-w}`} dur="1.4s" calcMode="discrete" repeatCount="indefinite"/>
    </image>
  </svg>
}
// [blade, shine, hilt]
const SWORDS = [
  ['#c9d3e3', '#fff', '#8a5a34'], ['#ffd45c', '#fff3bd', '#a8452f'], ['#63e6ff', '#e6fdff', '#2c6f9e'],
  ['#e8434f', '#ffb3a8', '#5b2435'], ['#dfe6ee', '#fff', '#3b2b52'], ['#59607a', '#aab2cc', '#7a5233'],
]
const BLADES = [
  'M-3-5V-27L0-32 3-27V-5Z', 'M-3-5C-3-18 0-28 7-33 6-22 4-14 3-5Z', 'M-2-5-5-12-2-15-4-24 0-34 4-24 2-15 5-12 2-5Z',
  'M-3-5V-30L4-26 1-22 5-17 2-13 3-5Z', 'M-2-5C-2-17-1-27 4-35 4-24 3-15 2-5Z', 'M-6-5V-28L-1-33H6V-5Z',
]
const ORBS = ['#ff7a3d', '#c99bff', '#6fe4ff', '#79df62', '#ffd94d', '#8b45d9']
const HEADS = [
  'M-7-29-8-37-3-33 0-40 3-33 8-37 7-29 0-24Z', 'M2-40C-10-40-11-25 2-24-4-28-4-36 2-40Z',
  'M0-41 4-35 9-33 4-29 0-24-4-29-9-33-4-35Z', 'M0-25C-12-27-11-37-9-39-5-33-2-33 0-30 2-36 6-40 10-39 11-30 6-26 0-25Z',
  'M0-42 3-36 10-39 7-32 11-28 4-28 0-23-4-28-11-28-7-32-10-39-3-36Z', 'M-6-25-9-33-4-40-5-32 0-28 5-32 4-40 9-33 6-25 0-22Z',
]

export function Weapon({ id }: { id: number }) {
  if (id >= 18) return <g transform="rotate(-28 0 -10)"><Idle art={BOOK_ART[id - 18]} from={-24} to={2}/></g>
  if (id >= 12) return <Idle art={WEAPON_ART[id - 12]} from={-38} to={8}/>
  if (id < SWORDS.length) {
    const [blade, shine, hilt] = SWORDS[id]
    return <g stroke={OUT} strokeWidth="1.2" shapeRendering="crispEdges">
      <path d={BLADES[id]} fill={blade}/>
      <path d="M0-8V-24" stroke={shine}/>
      <path d="M-7-6H7V-3H-7Z" fill={hilt}/>
      <path d="M-2-3H2V5H-2Z" fill={hilt}/>
    </g>
  }
  const n = id - SWORDS.length
  return <g stroke={OUT} strokeWidth="1.2" shapeRendering="crispEdges">
    <path d="M-1.5-28H1.5V9H-1.5Z" fill="#8a5a34"/>
    <path d={HEADS[n]} fill={ORBS[n]}/>
    <circle cy="-32" r="3" fill="#fff" stroke={ORBS[n]}/>
  </g>
}

/** The glow each weapon throws in a clash, in WEAPONS order. */
export const WEAPON_COLOR = [
  '#c9d3e3', '#ffd45c', '#63e6ff', '#ff4d5e', '#f4f7ff', '#8b93c8', ...ORBS,
  '#b45cff', '#ffcf33', '#ff6a2a', '#8a4dff', '#ffe14d', '#4fd2ff',
  '#5b8cff', '#ffd45c', '#fff0b8', '#a94dff',
]

const KEY = 'guild-weapon'
export function savedWeapon() {
  try {
    const v = localStorage.getItem(KEY)
    return v === null ? -1 : Number(v)
  } catch { return -1 }
}
export function saveWeapon(id: number) {
  try { localStorage.setItem(KEY, String(id)) } catch { /* private window */ }
}
// What each class may hold. Tanks carry only a shield.
const CLASS_WEAPONS: Record<string, number[]> = {
  Fighter: [0, 1, 2, 3, 4, 5, 12, 13, 14], Mage: [6, 7, 8, 9, 10, 11, 15, 16, 17], Healer: [18, 19, 20, 21], Tank: [],
}
export const weaponsFor = (role: string) => CLASS_WEAPONS[role] ?? []
/** The player's pick if their class may hold it, else the class default; -1 for none. */
export function weaponFor(choice: number | undefined, role: string) {
  const allowed = weaponsFor(role)
  return choice !== undefined && allowed.includes(choice) ? choice : allowed[0] ?? -1
}

export const SHIELDS = ['Oak buckler', 'Steel kite', 'Tide guard', 'Thorn ward', 'Sunburst', 'Night tower', 'Void aegis', 'Seraph guard', 'Ember bulwark'] as const
// [outline shape, face, trim, emblem, emblem color]
const SHIELD_ART = [
  ['M0-11A11 11 0 1 1 0 11A11 11 0 1 1 0-11Z', '#9a6433', '#d9a86a', 'M0-4A4 4 0 1 1 0 4A4 4 0 1 1 0-4Z', '#c9d3e3'],
  ['M-9-11H9V0L0 13-9 0Z', '#8d9ab5', '#e6ecf7', 'M-2-8H2V-3H6V1H2V7H-2V1H-6V-3H-2Z', '#e8434f'],
  ['M-10-8 0-12 10-8 8 5 0 12-8 5Z', '#2c6f9e', '#8ef0ff', 'M-6 1Q-3-5 0 1T6 1V4Q3-2 0 4T-6 4Z', '#e6fdff'],
  ['M-7-12-4-8 0-12 4-8 7-12 10-5 8 6 0 12-8 6-10-5Z', '#3f6b3a', '#a6d65c', 'M0-6 5 0 0 7-5 0Z', '#ff8fb1'],
  ['M-10-10H10L8 4 0 12-8 4Z', '#c9771f', '#ffe27a', 'M0-7 2-2 7 0 2 2 0 7-2 2-7 0-2-2Z', '#fff7c9'],
  ['M-8-13H8L10-9V9L6 13H-6L-10 9V-9Z', '#342a55', '#9b7ee0', 'M4-7A7 7 0 1 0 4 7 9 9 0 0 1 4-7Z', '#cdb8ff'],
] as const

export function Shield({ id }: { id: number }) {
  if (id >= 6) return <Idle art={SHIELD_ANIMATED[id - 6]} from={-13} to={13}/>
  const [shape, face, trim, emblem, mark] = SHIELD_ART[id]
  return <g shapeRendering="crispEdges">
    <path d={shape} fill={face} stroke={OUT} strokeWidth="3.2" strokeLinejoin="round"/>
    <path d={shape} fill="none" stroke={trim} strokeWidth="1.4"/>
    <path d={emblem} fill={mark}/>
  </g>
}

const SHIELD_KEY = 'guild-shield'
/** -1 means no shield. */
export function savedShield() {
  try {
    const v = Number(localStorage.getItem(SHIELD_KEY) ?? -1)
    return Number.isInteger(v) && v >= 0 && v < SHIELDS.length ? v : -1
  } catch { return -1 }
}
export function saveShield(id: number) {
  try { localStorage.setItem(SHIELD_KEY, String(id)) } catch { /* private window */ }
}

export const SHIELD_COLOR = ['#d9a86a', '#c9d3e3', '#8ef0ff', '#a6d65c', '#ffe27a', '#9b7ee0', '#b45cff', '#ffd45c', '#ff6a2a']
/** Only tanks carry shields; -1 for everyone else. */
export function shieldFor(choice: number | undefined, role: string) {
  if (role !== 'Tank') return -1
  return choice !== undefined && choice >= 0 && choice < SHIELDS.length ? choice : 1
}
