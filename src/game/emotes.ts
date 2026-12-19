/** The same five IDs are accepted by the multiplayer and classroom servers. */
export const EMOTES = [
  { id: 'yapapa', label: 'Yapapa Hmm', caption: 'Yapapa… hmm!' },
  { id: 'huh', label: 'Huh?', caption: 'HUH?!' },
  { id: 'muhehee', label: 'Muheheeh', caption: 'Muheheeh!' },
  { id: 'scuba', label: 'Scubaaaa', caption: 'SCUBAAAA!' },
  { id: 'laugh', label: 'Cat Laughing', caption: 'HAHAHAHA!' },
] as const

export type EmoteId = typeof EMOTES[number]['id']
export const EMOTE_MS = 3000
export const EMOTE_COOLDOWN_MS = 2000
export type ActiveEmote = { id: EmoteId; sequence: number }
export type EmoteMap = Record<string, ActiveEmote | undefined>
export const SELF_EMOTE = 'me'

export const isEmote = (id: unknown): id is EmoteId => EMOTES.some(e => e.id === id)
export const emoteAsset = (id: EmoteId, format: 'webp' | 'mp3') =>
  `${import.meta.env.BASE_URL}emotes/${id}.${format}`
