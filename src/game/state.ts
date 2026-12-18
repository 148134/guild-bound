import type { ActivityType, GameEvent } from './events'

/** Scoring is a PLACEHOLDER; the GHL developer owns real quota/scoring rules. */
export const ACTIVITY_SCORE: Record<ActivityType, { xp: number; label: string }> = {
  policy_sold: { xp: 100, label: 'Policy Sold' },
  quote_completed: { xp: 20, label: 'Quote Completed' },
  retention_review: { xp: 30, label: 'Retention Review' },
  service_request_closed: { xp: 15, label: 'Service Request Closed' },
  email_sent: { xp: 2, label: 'Email Sent' },
  sms_sent: { xp: 2, label: 'SMS Sent' },
  call_talk_minutes: { xp: 3, label: 'Call Minute' },
  cross_sale: { xp: 80, label: 'Cross Sale' },
  assist: { xp: 40, label: 'Assist' },
}

export const XP_PER_BLOCK = 100
export const XP_PER_CHEST = 250
export const BOSS_MAX_HP = 1000

export interface GameState {
  xp: number
  /** Castle blocks built so far (1 per XP_PER_BLOCK). */
  castleBlocks: number
  chestsReady: number
  chestsOpened: number
  bossHp: number
  badges: string[]
  /** Last event, handy for triggering animations. */
  lastEvent: { seq: number; event: GameEvent } | null
}

export const initialState: GameState = {
  xp: 0,
  castleBlocks: 0,
  chestsReady: 0,
  chestsOpened: 0,
  bossHp: BOSS_MAX_HP,
  badges: [],
  lastEvent: null,
}

export const level = (s: GameState) => Math.floor(s.castleBlocks / 5) + 1

export function reducer(s: GameState, e: GameEvent): GameState {
  if (e.type === 'reset') return initialState
  const seq = (s.lastEvent?.seq ?? 0) + 1
  const base = { ...s, lastEvent: { seq, event: e } }

  switch (e.type) {
    case 'activity': {
      const gained = Math.round(ACTIVITY_SCORE[e.activity].xp * (e.amount ?? 1))
      const xp = s.xp + gained
      return {
        ...base,
        xp,
        castleBlocks: Math.floor(xp / XP_PER_BLOCK),
        chestsReady: s.chestsReady + (Math.floor(xp / XP_PER_CHEST) - Math.floor(s.xp / XP_PER_CHEST)),
        bossHp: Math.max(0, s.bossHp - gained), // activity also damages the shared boss
      }
    }
    case 'chest_unlock':
      return s.chestsReady > 0
        ? { ...base, chestsReady: s.chestsReady - 1, chestsOpened: s.chestsOpened + 1 }
        : s
    case 'boss_hit':
      return { ...base, bossHp: Math.max(0, s.bossHp - e.damage) }
    case 'badge_unlock':
      return s.badges.includes(e.badgeId) ? s : { ...base, badges: [...s.badges, e.badgeId] }
  }
}
