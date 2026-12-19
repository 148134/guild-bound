import { ARENA_MOVES } from '../game/arena'
import type { ArenaEffect, ArenaMove, ArenaState, Fighter } from '../game/arena'
import type { MultiplayerStatus } from '../game/useMultiplayer'

type Props = {
  arena: ArenaState | null
  fighter?: Fighter
  myId: string | null
  status: MultiplayerStatus
  now: number
  effects: ArenaEffect[]
  onJoin: () => void
  onLeave: () => void
  onMove: (move: ArenaMove) => void
}

export function ArenaPanel({ arena, fighter, myId, status, now, effects, onJoin, onLeave, onMove }: Props) {
  const count = Object.keys(arena?.fighters ?? {}).length
  if (!fighter) return (
    <section className="arena-entry" aria-label="Bardagulan Arena">
      <button type="button" className="btn arena-join" disabled={!arena || status !== 'online'} onClick={onJoin}>
        🥊 {status === 'connecting' ? 'Connecting…' : !arena ? 'Arena offline' : 'Join Bardagulan'}
      </button>
      {arena && <small>{count} fighting · opt-in PvP</small>}
    </section>
  )
  const down = fighter.hp <= 0
  const stunned = fighter.stunUntil > now
  const latest = [...effects].reverse().find(e => e.attacker === myId || e.target === myId)
  const message = down
    ? 'Knocked out! Respawning…'
    : stunned ? '😹 Stunned!'
    : fighter.shieldUntil > now ? '🛡 Spawn protection'
    : latest?.ko && latest.attacker === myId ? '🏆 KO! +100 fun points'
    : latest?.attacker === myId && latest.outcome === 'miss' ? 'No opponent in range'
    : latest?.attacker === myId && latest.outcome === 'dodged' ? 'Opponent dodged!'
    : latest?.attacker === myId && latest.outcome === 'shield' ? 'Opponent is protected'
    : count < 2 ? 'Waiting for another fighter' : 'Nearest fighter auto-targeted'

  return <>
    <section className="arena-status" aria-label="Combat health">
      <div className="arena-status-line">
        <strong>🥊 Bardagulan</strong>
        <button type="button" onClick={onLeave} className="arena-leave">Leave</button>
      </div>
      <div className="arena-health" role="progressbar" aria-valuenow={fighter.hp} aria-valuemin={0} aria-valuemax={100} aria-label="Health">
        <span style={{ width: fighter.hp + '%' }} /><b>{fighter.hp}/100 HP</b>
      </div>
      <small>{fighter.wins} KO · {fighter.losses} lost · {count} fighting</small>
      <small className="arena-message" role="status">{message}</small>
    </section>
    <div className="arena-actions" aria-label="Combat controls">
      {ARENA_MOVES.map(m => {
        const cd = Math.max(0, (fighter.cooldowns[m.id] ?? 0) - now)
        return <button key={m.id} type="button" title={m.description} disabled={down || stunned || cd > 0} onClick={() => onMove(m.id)}>
          <span>{m.icon}</span><b>{m.title}</b><small>{cd > 0 ? (cd / 1000).toFixed(1) + 's' : m.key}</small>
        </button>
      })}
    </div>
  </>
}
