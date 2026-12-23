// Original pixel weapons, drawn upright with the grip at 0,0. About one cat tall.
export const WEAPONS = [
  'Iron blade', 'Gold saber', 'Frost edge', 'Crimson fang', 'Katana', 'Great slab',
  'Ember staff', 'Moon staff', 'Frost staff', 'Leaf staff', 'Sun staff', 'Void staff',
] as const

const OUT = '#1b1230'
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
/** Until a player picks, mages hold a staff and everyone else a blade. */
export function weaponFor(choice: number | undefined, role: string) {
  if (choice !== undefined && choice >= 0 && choice < WEAPONS.length) return choice
  return role === 'Mage' ? SWORDS.length : role === 'Tank' ? 5 : role === 'Healer' ? 9 : 0
}
