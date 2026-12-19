
const BASE = import.meta.env.BASE_URL

export interface SkinDef {
  label: string
  /** Transparent PNG sprite in public/skins. */
  src: string
  /** Sprite width / height. */
  aspect: number

}

/** Index in this list is the skin id sent to the server (keep in sync with SKIN_COUNT in backend). */
export const SKINS: SkinDef[] = [

  { label: 'Ginger', src: `${BASE}skins/cat0.png`, aspect: 119/224 },
  { label: 'Tuxedo', src: `${BASE}skins/cat1.png`, aspect: 119/224 },
  { label: 'Alien', src: `${BASE}skins/cat2.png`, aspect: 108/224 },
  { label: 'Happy', src: `${BASE}skins/cat3.png`, aspect: 120/224 },
  { label: 'Patch', src: `${BASE}skins/cat4.png`, aspect: 132/224 },
  { label: 'Kitten', src: `${BASE}skins/cat5.png`, aspect: 104/224 },
  { label: 'Teary', src: `${BASE}skins/cat6.png`, aspect: 111/224 },
  { label: 'Tabby', src: `${BASE}skins/cat7.png`, aspect: 110/224 },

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
