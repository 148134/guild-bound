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
  onRaid: () => void
  onLeave: () => void
  onMove: (move: ArenaMove) => void
}

export function ArenaPanel({ arena, fighter, myId, status, now, effects, onJoin, onRaid, onLeave, onMove }: Props) {
  const all = Object.values(arena?.fighters ?? {})
  const pvpCount = all.filter(f => f.mode === 'pvp').length
  const raidCount = all.filter(f => f.mode === 'raid').length
  const boss = arena?.boss
  const ready = !!arena && status === 'online'
  if (!fighter) return (
    <section className="arena-entry" aria-label="Campus Court activities">
      <button type="button" className="btn arena-join boss-join" disabled={!ready || boss?.stage === 'cleared'} onClick={onRaid}>
        <img src={`${import.meta.env.BASE_URL}bosses/prof-el-jay.webp`} alt="" />
        {boss?.stage === 'cleared' ? 'Raid cleared' : 'Prof. El Jay · Boss raid'}
      </button>
      <button type="button" className="btn arena-join" disabled={!ready} onClick={onJoin}>
        🥊 {status === 'connecting' ? 'Connecting…' : !arena ? 'Arena offline' : 'Join Bardagulan'}
      </button>
      {arena && <small>{raidCount} raiding · {pvpCount} PvP · opt-in</small>}
    </section>
  )
  const raiding = fighter.mode === 'raid'
  const count = raiding ? raidCount : pvpCount
  const cleared = raiding && boss?.stage === 'cleared'
  const down = fighter.hp <= 0
  const stunned = fighter.stunUntil > now
  const latest = [...effects].reverse().find(e => e.attacker === myId || e.target === myId)
  const message = cleared ? '🎉 Class dismissed! Leave to explore.' : down
    ? 'Knocked out! Respawning…'
    : stunned ? '😹 Stunned!'
    : fighter.shieldUntil > now ? '🛡 Spawn protection'
    : raiding && boss?.stage === 'warning' ? boss.attack === 'sweep' ? 'Ruler sweep! Get out of the ring.' : 'Quiz storm! Dodge the orbs.'
    : raiding && boss?.stage === 'recover' ? 'Counter window! Unleash your combo.'
    : latest?.ko && latest.attacker === myId ? '🏆 KO! +100 fun points'
    : latest?.attacker === myId && latest.outcome === 'miss' ? raiding ? 'Get closer to Prof. El Jay' : 'No opponent in range'
    : latest?.attacker === myId && latest.outcome === 'dodged' ? 'Opponent dodged!'
    : latest?.attacker === myId && latest.outcome === 'shield' ? 'Opponent is protected'
    : raiding ? 'Dodge, then counter the prof!' : count < 2 ? 'Waiting for another fighter' : 'Nearest fighter auto-targeted'

  return <>
    {raiding && boss && <section className="boss-hud" aria-label="Boss power">
      <img src={`${import.meta.env.BASE_URL}bosses/prof-el-jay.webp`} alt="" />
      <div className="boss-hud-body">
        <div className="boss-hud-title"><strong>Prof. El Jay</strong><span>{cleared ? 'CLEARED!' : `Phase ${boss.phase}/2`}</span></div>
        <div className="boss-health" role="progressbar" aria-label="Prof. El Jay’s power" aria-valuenow={boss.hp} aria-valuemin={0} aria-valuemax={boss.maxHp}>
          <span style={{width: 100 * boss.hp / boss.maxHp + '%'}} /><b>{boss.hp}/{boss.maxHp}</b>
        </div>
        <small>{cleared ? 'Pop Quiz passed!' : boss.stage === 'warning' ? boss.attack === 'sweep' ? '⚠ SWEEP' : '⚠ ORB STORM' : boss.stage === 'recover' ? '⚡ COUNTER NOW' : 'POP QUIZ · ' + raidCount + ' raiding'}</small>
      </div>
    </section>}
    <section className="arena-status" aria-label="Combat health">
      <div className="arena-status-line">
        <strong>{raiding ? '⚡ Pop Quiz' : '🥊 Bardagulan'}</strong>
        <button type="button" onClick={onLeave} className="arena-leave">Leave</button>
      </div>
      <div className="arena-health" role="progressbar" aria-valuenow={fighter.hp} aria-valuemin={0} aria-valuemax={100} aria-label="Health">
        <span style={{ width: fighter.hp + '%' }} /><b>{fighter.hp}/100 HP</b>
      </div>
      <small>{raiding ? `${count} raiding · ${fighter.losses} respawns` : `${fighter.wins} KO · ${fighter.losses} lost · ${count} fighting`}</small>
      <small className="arena-message" role="status">{message}</small>
    </section>
    <div className="arena-actions" aria-label="Combat controls">
      {ARENA_MOVES.map(m => {
        const cd = Math.max(0, (fighter.cooldowns[m.id] ?? 0) - now)
        const disabled = cleared || down || stunned || cd > 0
        return <button key={m.id} type="button" title={m.description} disabled={disabled}
          onPointerDown={e => {
            // A second finger often produces no click while the stick is captured.
            // Accept non-primary pointers and dispatch exactly once, on contact.
            if (disabled || e.button !== 0) return
            e.preventDefault()
            e.stopPropagation()
            onMove(m.id)
          }}
          onClick={e => {
            // Keyboard and assistive activation have no preceding pointer press.
            if (!disabled && e.detail === 0) onMove(m.id)
          }}
          onContextMenu={e => e.preventDefault()}
        >
          <span>{m.icon}</span><b>{m.title}</b><small>{cd > 0 ? (cd / 1000).toFixed(1) + 's' : m.key}</small>
        </button>
      })}
    </div>
  </>
}
