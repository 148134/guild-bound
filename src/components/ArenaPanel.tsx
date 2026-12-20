import { useState } from 'react'
import { CatIcon } from './SkinShape'
import type { Outfit } from '../game/skins'
import { SKINS } from '../game/skins'
import { ARENA_MOVES, KITS } from '../game/arena'
import type { Skill, ArenaMode, ArenaEffect, ArenaMove, ArenaState, Fighter } from '../game/arena'
import type { MultiplayerStatus } from '../game/useMultiplayer'

type Props = {
  arena: ArenaState | null
  fighter?: Fighter
  myId: string | null
  status: MultiplayerStatus
  now: number
  effects: ArenaEffect[]
  outfit: Outfit
  skin: number
  onJoin: (mode: ArenaMode, avatar: number) => void
  onChase?: () => void
  onLeave: () => void
  onMove: (move: ArenaMove) => void
}

export function ArenaPanel({ arena, fighter, myId, status, now, effects, skin, outfit, onChase, onJoin, onLeave, onMove }: Props) {
  const [avatar, choose] = useState(skin)
  const kit = KITS[fighter?.skin ?? avatar]
  const ultimate = kit.ultimate
  const all = Object.values(arena?.fighters ?? {})
  const pvpCount = all.filter(f => f.mode === 'pvp').length
  const raidCount = all.filter(f => f.mode === 'raid' && !f.raidResult && f.hp > 0).length
  const locked = !!myId && arena?.raidLocked?.includes(myId)
  const boss = arena?.boss
  const canteen = !!onChase
  const name = canteen ? 'Miming Hitler' : 'Prof. El Jay'
  const portrait = import.meta.env.BASE_URL + (canteen ? 'bosses/miming.webp' : 'bosses/prof-el-jay.webp')
  const warning = canteen ? boss?.attack === 'pounce' ? 'PAW POUNCE' : 'SARDINE STORM'
    : boss?.attack === 'sweep' ? 'RULER SWEEP' : 'QUIZ STORM'
  const ready = !!arena && status === 'online'
  if (!fighter) return (
    <section className="arena-entry" aria-label={canteen ? 'Canteen activities' : 'Campus Court activities'}>
      {arena?.kits && <label className="kit-select" style={{borderColor:kit.color}}>
        <CatIcon skin={avatar} outfit={outfit}/>
        <select aria-label="Combat avatar and class" value={avatar} onChange={e => {
          choose(Number(e.target.value))
          e.currentTarget.blur()
        }}>
          {SKINS.map((cat,i) => <option key={i} value={i}>{cat.label} · {KITS[i].role}</option>)}
        </select>
        <span style={{color:kit.color}}>{ultimate.icon} {ultimate.name} · {ARENA_MOVES.find(m => m.id === 'ultimate')?.key}</span>
      </label>}
      <button type="button" className="btn arena-join boss-join" disabled={!ready || locked} onClick={() => onJoin('raid', avatar)}>
        <img src={portrait} alt="" />
        {locked ? 'Wait for next raid' : name + ' · Boss raid'}
      </button>
      {onChase ? <button type="button" className="btn arena-join" onClick={onChase}>Campus Chase · Play</button>
        : <button type="button" className="btn arena-join" disabled={!ready} onClick={() => onJoin('pvp', avatar)}>
        🥊 {status === 'connecting' ? 'Connecting…' : !arena ? 'Arena offline' : 'Join Bardagulan'}
        </button>}
      {arena && <small>{raidCount} raiding · {canteen ? 'Co-op' : pvpCount + ' PvP'} · 1 life per raid</small>}
    </section>
  )
  const raiding = fighter.mode === 'raid'
  const count = raiding ? raidCount : pvpCount
  const cleared = raiding && boss?.stage === 'cleared'
  const down = fighter.hp <= 0
  if (raiding && (fighter.raidResult || down)) {
    const won = fighter.raidResult === 'won'
    const watching = !fighter.raidResult
    const alive = raidCount === 1 ? '1 teammate alive' : raidCount + ' teammates alive'
    return (
      <section className={watching ? 'raid-spectator' : 'raid-finish'} aria-label="Raid status">
        <div className={won ? 'raid-verdict victory' : 'raid-verdict'}>
          <img src={portrait} alt="" />
          <div role="status">
            <small>{name}{watching && boss ? ' · ' + boss.hp + '/' + boss.maxHp + ' HP' : ''}</small>
            <strong>{won ? 'Victory!' : 'Game Over'}</strong>
            <span>{watching ? alive + ' · Rejoin next raid' : won
              ? 'Your team beat ' + name + '!' : 'No survivors. The raid has ended.'}</span>
          </div>
          <div className="raid-verdict-actions">
            {!watching && <button type="button" className="btn" disabled={!ready || locked}
              onClick={() => onJoin('raid', fighter.skin ?? avatar)}>
              {locked ? 'Wait for next raid' : raidCount ? 'Join new raid' : won ? 'Raid again' : 'Try again'}
            </button>}
            <button type="button" className="btn btn-ghost" onClick={onLeave}>Leave</button>
          </div>
        </div>
      </section>
    )
  }
  const stunned = fighter.stunUntil > now
  const latest = [...effects].reverse().find(e => e.attacker === myId || e.target === myId)
  const message = cleared ? (canteen ? '🐟 Snacks saved! Leave to explore.' : '🎉 Class dismissed! Leave to explore.') : down
    ? 'Knocked out! Respawning…'
    : stunned ? '😹 Stunned!'
    : raiding && boss?.stage === 'exhausted' ? 'Blast incoming! Dash out of the ring.'
    : fighter.cast ? ultimate.name + ' · Dash to cancel'
    : fighter.shieldUntil > now ? '🛡 Protected'
    : raiding && boss?.stage === 'warning' ? warning + (boss.attack === 'orbs' ? ' · Dodge!' : ' · Get out of the ring!')
    : raiding && boss?.stage === 'recover' ? 'Counter window! Unleash your combo.'
    : latest?.ko && latest.attacker === myId ? '🏆 KO! +100 fun points'
    : latest?.attacker === myId && latest.outcome === 'miss' ? raiding ? 'Get closer to ' + name : 'No opponent in range'
    : latest?.attacker === myId && latest.outcome === 'dodged' ? 'Opponent dodged!'
    : latest?.attacker === myId && latest.outcome === 'shield' ? 'Opponent is protected'
    : raiding ? 'Dodge, then counter!' : count < 2 ? 'Waiting for another fighter' : 'Nearest fighter auto-targeted'

  return <>
    {raiding && boss && <section className="boss-hud" aria-label="Boss power">
      <img src={portrait} alt="" />
      <div className="boss-hud-body">
        <div className="boss-hud-title"><strong>{name}</strong><span>{cleared ? 'CLEARED!' : boss.stage === 'exhausted' ? `💥 ${(boss.warningMs/1000).toFixed(1)}s` : `Phase ${boss.phase}/2`}</span></div>
        <div className="boss-health" role="progressbar" aria-label={name + "’s power"} aria-valuenow={boss.hp} aria-valuemin={0} aria-valuemax={boss.maxHp}>
          <span style={{width: 100 * boss.hp / boss.maxHp + '%'}} /><b>{boss.hp}/{boss.maxHp}</b>
        </div>
        <small>{cleared ? (canteen ? 'Snacks saved!' : 'Pop Quiz passed!') : boss.stage === 'exhausted' ? 'EXHAUSTED · GET CLEAR!' : boss.stage === 'warning' ? '⚠ ' + warning : boss.stage === 'recover' ? '⚡ COUNTER NOW' : (canteen ? 'FOOD FIGHT · ' : 'POP QUIZ · ') + raidCount + ' raiding'}</small>
      </div>
    </section>}
    <section className="arena-status" aria-label="Combat health">
      <div className="arena-status-line">
        <strong>{arena?.kits ? kit.role : raiding ? '⚡ Pop Quiz' : '🥊 Bardagulan'}</strong>
        <button type="button" onClick={onLeave} className="arena-leave">Leave</button>
      </div>
      <div className="arena-health" role="progressbar" aria-valuenow={fighter.hp} aria-valuemin={0} aria-valuemax={100} aria-label="Health">
        <span style={{ width: fighter.hp + '%' }} /><b>{fighter.hp}/100 HP</b>
      </div>
      <small>{raiding ? `${count} alive · 1 life` : `${fighter.wins} KO · ${fighter.losses} lost · ${count} fighting`}</small>
      <small className="arena-message" role="status">{message}</small>
    </section>
    <div className="arena-actions" aria-label="Combat controls">
      {ARENA_MOVES.map(m => {
        const cd = Math.max(0, (fighter.cooldowns[m.id] ?? 0) - now)
        if (!arena?.kits && m.id === 'ultimate') return null
        const skill: Skill | undefined = arena?.kits && m.id !== 'block' && m.id !== 'dodge' ? kit[m.id] : undefined
        const dash = arena?.kits && m.id === 'dodge'
        const ult = m.id === 'ultimate'
        const title = dash ? 'Dash ×' + (cd > 0 ? 0 : fighter.dashes || 2) : skill?.name ?? m.title
        const hint = skill ? [skill.name, skill.power && skill.power + ' damage',
          skill.heal && '+' + skill.heal + ' HP', skill.shield && skill.shield + 's shield',
          skill.stun && skill.stun + 's stun', ult && ultimate.wind + 's charge',
          (skill.cd + 's cooldown')].filter(Boolean).join(' · ') : dash ? 'Two dashes · recharge together after 0.5s' : m.description
        const disabled = cleared || down || stunned || cd > 0 || (!!fighter.cast && !dash)
        return <button key={m.id} type="button" title={hint} className={ult ? 'ultimate-key' : undefined}
          style={ult && !disabled ? {borderColor:kit.color, color:kit.color} : undefined} disabled={disabled}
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
          <span>{skill?.icon ?? m.icon}</span><b>{ult && ultimate.name === 'Kamehameha' ? 'Kame' : title}</b><small>{cd > 0 ? (cd / 1000).toFixed(1) + 's' : m.key}</small>
        </button>
      })}
    </div>
  </>
}
