import { useState } from 'react'
import type { GameEvent } from '../game/events'
import { ACTIVITY_SCORE } from '../game/state'
import type { ActivityType } from '../game/events'

/** Mock-event / simulation panel for playtesting. Same event path as live data. */
export function DevPanel({ dispatch }: { dispatch: (e: GameEvent) => void }) {
  const [open, setOpen] = useState(true)
  return (
    <section className="dev">
      <button type="button" className="dev-toggle" onClick={() => setOpen((o) => !o)}>
        🧪 Mock events {open ? '▾' : '▸'}
      </button>
      {open && (
        <div className="dev-grid">
          {(Object.keys(ACTIVITY_SCORE) as ActivityType[]).map((a) => (
            <button key={a} type="button" onClick={() => dispatch({ type: 'activity', activity: a })}>
              {ACTIVITY_SCORE[a].label} <small>+{ACTIVITY_SCORE[a].xp}</small>
            </button>
          ))}
          <button type="button" onClick={() => dispatch({ type: 'chest_unlock' })}>Open chest</button>
          <button type="button" onClick={() => dispatch({ type: 'boss_hit', damage: 75 })}>Boss hit</button>
          <button type="button" onClick={() => dispatch({ type: 'badge_unlock', badgeId: `badge-${Date.now() % 1000}` })}>
            Badge
          </button>
          <button type="button" className="danger" onClick={() => dispatch({ type: 'reset' })}>Reset</button>
        </div>
      )}
    </section>
  )
}
