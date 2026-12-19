export type Accessory = 'none' | 'bow' | 'cat' | 'crown' | 'horns' | 'antenna' | 'halo' | 'hat'

export interface SkinDef {
  label: string
  body: string
  stroke: string
  accessory: Accessory
}

/** Index in this list is the skin id sent to the server (keep in sync with SKIN_COUNT in backend). */
export const SKINS: SkinDef[] = [
  { label: 'Sky', body: '#4cc9f0', stroke: '#0b3954', accessory: 'none' },
  { label: 'Rose', body: '#f72585', stroke: '#7a0f3f', accessory: 'bow' },
  { label: 'Mint', body: '#06d6a0', stroke: '#04624a', accessory: 'cat' },
  { label: 'Sunny', body: '#ffd166', stroke: '#8a6a1f', accessory: 'crown' },
  { label: 'Grape', body: '#9b5de5', stroke: '#4b2a80', accessory: 'horns' },
  { label: 'Robo', body: '#adb5bd', stroke: '#495057', accessory: 'antenna' },
  { label: 'Angel', body: '#f8f9fa', stroke: '#868e96', accessory: 'halo' },
  { label: 'Wizard', body: '#3a86ff', stroke: '#14357a', accessory: 'hat' },
]

export const clampSkin = (n: unknown) => (Number.isInteger(n) && (n as number) >= 0 && (n as number) < SKINS.length ? (n as number) : 0)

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
