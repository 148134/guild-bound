import { useState } from 'react'
import { ACHIEVEMENTS, QUESTS, ROOM_LABELS } from '../game/neighborhood'
import type { useNeighborhood } from '../game/useNeighborhood'

type BoardProps = {
  game: ReturnType<typeof useNeighborhood>
  hidden: boolean
  onToggleVisibility: () => void
  onShoot: () => void
  onHunt: () => void
  onOpen: () => void
  room: string
}

export function QuestBoard({ game, hidden, onToggleVisibility, onShoot, onHunt, onOpen, room }: BoardProps) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'missions' | 'event' | 'badges'>('missions')
  const { progress, quest, step, event, eventDef, eventComplete, shared, now, shot } = game
  const seconds = Math.max(0, Math.ceil((event.endsAt - now) / 1000))
  const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  const badges = ACHIEVEMENTS.filter(a => progress[a.stat] >= a.target).length

  return (
    <>
      <aside className={`quest-board${hidden ? ' is-hidden' : ''}`} aria-label="Campus objectives">
        {hidden ? (
          <button className="quest-restore" type="button" aria-expanded={false} onClick={onToggleVisibility}>📋 Show objectives</button>
        ) : <>
        <div className="quest-controls">
          <button className="quest-toggle" type="button" aria-expanded={open} onClick={() => { if (!open) onOpen(); setOpen(!open) }}>
            <span>📋 Objectives</span><span>{progress.points} pts · {badges} 🏆 {open ? '▴' : '▾'}</span>
          </button>
          <button className="quest-hide" type="button" aria-label="Hide objectives" onClick={() => { setOpen(false); onToggleVisibility() }}>Hide</button>
        </div>
        <button className="quest-event-preview" type="button" onClick={() => { onOpen(); setTab('event'); setOpen(true) }}>
          {eventDef.icon} {eventDef.title} · {eventComplete ? 'Complete!' : event.collected.length + '/' + eventDef.spots.length + ' · ' + time}
        </button>
        {quest && step && !open && (
          <button className="quest-next" type="button" onClick={() => { onOpen(); setTab('missions'); setOpen(true) }}>
            <strong>{quest.icon} {quest.title} {progress.step + 1}/{quest.steps.length}</strong>
            <small>{step.label} · {step.room === room ? game.markerHint(step) : ROOM_LABELS[step.room]}</small>
          </button>
        )}
        {open && <div className="quest-panel">
          <nav className="quest-tabs" aria-label="Objective categories">
            {(['missions', 'event', 'badges'] as const).map(t => (
              <button key={t} type="button" aria-pressed={t === tab} onClick={() => setTab(t)}>
                {t === 'missions' ? 'Missions' : t === 'event' ? 'Event' : 'Badges'}
              </button>
            ))}
          </nav>
          {tab === 'missions' && <>
            {quest && step && <section className="quest-current">
              <strong>{quest.icon} {quest.title}</strong>
              <progress value={progress.step} max={quest.steps.length} />
              <span>{progress.step}/{quest.steps.length} completed</span>
              <b>{step.label}</b><small>📍 {ROOM_LABELS[step.room]}{step.room === room ? ' · ' + game.markerHint(step) : ''}</small>
              <small>{step.action === 'emote' ? 'Stand by the marker and use any emote.' : 'Walk to the marker and press E or tap the interaction prompt.'}</small>
              <button type="button" className="quest-text-button" onClick={game.abandon}>Abandon mission</button>
            </section>}
            <div className="quest-list">
              {QUESTS.map(q => <button type="button" key={q.id} disabled={quest?.id === q.id} onClick={() => { game.select(q.id); setOpen(false) }}>
                <span className="quest-icon">{q.icon}</span>
                <span><strong>{q.title}</strong><small>{q.detail}</small></span>
                <span className="quest-reward">+{q.reward}</span>
              </button>)}
              <button type="button" onClick={() => { setOpen(false); onHunt() }}>
                <span className="quest-icon">🩴</span><span><strong>Campus Chase</strong><small>Survive Aling Belen for 60 seconds.</small></span><span className="quest-reward">+120</span>
              </button>
            </div>
          </>}
          {tab === 'event' && <section className="quest-current">
            <strong>{eventDef.icon} {eventDef.title}</strong>
            <small>{shared ? 'Shared across all campus locations' : 'Solo event · progress on this device'}</small>
            <p>{eventComplete ? 'Campus is safe! A new event starts in ' + time + '.' : eventDef.detail}</p>
            <progress value={event.collected.length} max={eventDef.spots.length} />
            <span>{event.collected.length}/{eventDef.spots.length} · next event in {time}</span>
            {eventDef.spots.map(s => <div key={s.id} className="quest-event-row">
              <span>{event.collected.includes(s.id) ? '✅' : s.emoji} {ROOM_LABELS[s.room]}</span>
              <small>{event.collected.includes(s.id) ? 'Found' : s.room === room ? game.markerHint(s) : 'Missing'}</small>
            </div>)}
            {!eventComplete && <small>Walk to a purple marker and interact. +30 points per item.</small>}
          </section>}
          {tab === 'badges' && <div className="quest-badges">
            {ACHIEVEMENTS.map(a => {
              const unlocked = progress[a.stat] >= a.target
              return <div key={a.id} className={unlocked ? 'unlocked' : ''}>
                <span>{unlocked ? '🏆' : '🔒'}</span>
                <div><strong>{a.label}</strong><small>{a.hint}</small><progress value={Math.min(progress[a.stat], a.target)} max={a.target} /></div>
                <small>{Math.min(progress[a.stat], a.target)}/{a.target}</small>
              </div>
            })}
          </div>}
        </div>}
        </>}
      </aside>
      {shot && (
        <div className="quest-shot">
          <strong>🏀 Shoot when the line is green!</strong>
          <div className="quest-meter"><span className="quest-zone" /><i key={shot.start} /></div>
          <button type="button" className="btn" onClick={onShoot}>Shoot! (E)</button>
        </div>
      )}
      {game.toast && <div className="quest-toast" role="status">{game.toast}</div>}
    </>
  )
}
