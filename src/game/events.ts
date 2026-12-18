/**
 * FRONT-END EVENT CONTRACT (for the GHL integration developer)
 *
 * The game only ever reacts to `GameEvent`s. Live data plugs in by either:
 *   1. calling `dispatch(event)` from `useGameState()`, or
 *   2. (iframe) `parent.postMessage({ source: 'ard', event }, '*')` — see useGameState.
 * The mock panel uses the exact same path, so whatever you can click in the
 * panel is what live data can send.
 */
export type ActivityType =
  | 'policy_sold'
  | 'quote_completed'
  | 'retention_review'
  | 'service_request_closed'
  | 'email_sent'
  | 'sms_sent'
  | 'call_talk_minutes'
  | 'cross_sale'
  | 'assist'

export type GameEvent =
  /** A real-world staff activity. `amount` defaults to 1 (minutes for call_talk_minutes). */
  | { type: 'activity'; activity: ActivityType; amount?: number; userId?: string }
  | { type: 'chest_unlock' }
  | { type: 'boss_hit'; damage: number }
  | { type: 'badge_unlock'; badgeId: string }
  | { type: 'reset' }
