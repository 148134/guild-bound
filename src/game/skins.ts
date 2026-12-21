import kits from '../../backend/app/kits.json'
export const SKINS = ['Ginger', 'Tuxedo', 'Alien', 'Happy', 'Patch', 'Kitten', 'Teary', 'Tabby'].map((label) => ({
  label,
}))
export const OUTFITS = ['Trail scarf', 'Knight armor', 'Magic gown'] as const
export type Outfit = 0 | 1 | 2
export function roleOutfit(skin: number): Outfit {
  const role = kits[clampSkin(skin)].role
  return role === 'Healer' ? 0 : role === 'Mage' ? 2 : 1
}
export function loadout(skin: number) {
  const kit = kits[clampSkin(skin)]
  const item = { Fighter: 'Sword', Tank: 'Tower shield', Mage: 'Crystal staff', Healer: 'Dawn wand' }[kit.role]
  return OUTFITS[roleOutfit(skin)] + ' · ' + item + ' · ' + kit.ultimate.name
}
export const outfitId = (id: unknown): Outfit => (id === 1 || id === 2 ? id : 0)

export const clampSkin = (n: unknown) =>
  Number.isInteger(n) && (n as number) >= 0 && (n as number) < SKINS.length ? (n as number) : 0

/** Name colors handed out to players who share a skin, so they can still be told apart. */
const TAG_COLORS = ['#ffd166', '#06d6a0', '#ff6b9d', '#4cc9f0', '#ff9f1c', '#c77dff', '#b5e48c', '#ff5d5d']

export interface NameTag {
  color: string
  underline: boolean
}

export const DEFAULT_TAG: NameTag = { color: '#e8ebff', underline: false }

/**
 * Players in the same room who picked the same skin each get a distinct colored, underlined name.
 * Ordering by id is the same on every client, so everyone sees the same colors.
 */
export function nameTags(players: { id: string; skin: number }[]): Map<string, NameTag> {
  const bySkin = new Map<number, string[]>()
  for (const p of players) bySkin.set(p.skin, [...(bySkin.get(p.skin) ?? []), p.id])
  const tags = new Map<string, NameTag>()
  for (const ids of bySkin.values()) {
    if (ids.length < 2) continue
    ids.sort().forEach((id, i) => tags.set(id, { color: TAG_COLORS[i % TAG_COLORS.length], underline: true }))
  }
  return tags
}
