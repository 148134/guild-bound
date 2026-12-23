/** Small, allowlisted peer-to-peer reaction messages for both room types. */

export const EMOTE_IDS = new Set(['yapapa', 'huh', 'muhehee', 'scuba', 'laugh'])
// A little shorter than the UI's two-second cooldown to tolerate network jitter.
export const EMOTE_INTERVAL = 1.8

export function validEmote(msg: unknown): string | null {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return null
  const record = msg as Record<string, unknown>
  if (record.type !== 'emote') return null
  return typeof record.emote === 'string' && EMOTE_IDS.has(record.emote) ? record.emote : null
}
