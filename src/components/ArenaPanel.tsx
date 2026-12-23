import { useState } from 'react'
import { saveWeapon, savedWeapon, Weapon, weaponFor, WEAPONS } from '../game/weapons'
import { ExecutionCinematic } from './ExecutionCinematic'
import { activeClash, ARENA_MOVES, clashAction, KITS, roleLight } from '../game/arena'
import type { Skill, ArenaMode, ArenaMove, ArenaState, Fighter } from '../game/arena'
import type { MultiplayerStatus } from '../game/useMultiplayer'

type Look = { hair?: number; accessory?: number }
type Props = {
  look?: Look
  peers?: (Look & { id: string })[]
  arena: ArenaState | null
  fighter?: Fighter
  myId: string | null
  status: MultiplayerStatus
  now: number
  skin: number
  onJoin: (mode: ArenaMode, avatar: number) => void
  onLeave: () => void
  onMove: (move: ArenaMove) => void
}

export function ArenaPanel({ arena, fighter, myId, status, now, skin, onJoin, onLeave, onMove, look, peers }: Props) {
  const kit = KITS[fighter?.skin ?? skin]
  const [choosing, setChoosing] = useState(false)
  const [choice, setChoice] = useState(savedWeapon)
  const weapon = weaponFor(choice, kit.role)
  const ultimate = kit.ultimate
  const all = Object.values(arena?.fighters ?? {})
  const alive = all.filter((f) => f.mode === 'raid' && !f.raidResult && f.hp > 0).length
  const locked = !!myId && arena?.raidLocked?.includes(myId)
  const boss = arena?.boss
  const clash = activeClash(arena, myId)
  const action = clash && clashAction(clash, myId)
  const other = clash && (clash.a === myId ? clash.b : clash.a)
  const rival = other && arena?.fighters[other]
  const rivalRole = rival ? KITS[rival.skin ?? 0].role : 'Guardian'
  const color = roleLight[kit.role]
  const rivalColor = roleLight[rivalRole]
  if (clash?.phase === 'finishing' && clash.winner && clash.loser && arena) {
    const actor = (id: string) => {
      const style = id === myId ? look : peers?.find(p => p.id === id)
      return { skin: arena.fighters[id]?.skin ?? 0, hair: style?.hair, accessory: style?.accessory }
    }
    return <ExecutionCinematic key={clash.id} winner={actor(clash.winner)} loser={actor(clash.loser)}
      remainingMs={clash.remainingMs} />
  }
  const clashMine = clash ? (clash.a===myId?clash.aHits:clash.bHits) : 0
  const clashTheirs = clash ? (clash.a===myId?clash.bHits:clash.aHits) : 0
  const executing = clash?.phase === 'execute'
  const canExecute = executing && clash?.winner === myId
  const pressure = Math.max(0,Math.min(12,6+clashMine-clashTheirs))
  const ready = !!arena && status === 'online'
  const raiding = fighter?.mode === 'raid'
  const roaming = !fighter || fighter.mode === 'roam'
  const down = !fighter || fighter.hp <= 0
  const stunned = (fighter?.stunUntil ?? 0) > now
  const wave = arena?.wave || 0
  if (raiding && (fighter.raidResult || down))
    return (
      <section className={fighter.raidResult ? 'raid-finish' : 'raid-spectator'} aria-label="Raid status">
        <div className={fighter.raidResult === 'won' ? 'raid-verdict victory' : 'raid-verdict'}>
          <div role="status">
            <strong>{fighter.raidResult === 'won' ? 'Victory · 15 waves cleared!' : 'Game Over'}</strong>
            <span>
              {!fighter.raidResult
                ? alive + ' alive · Rejoin next raid'
                : fighter.raidResult === 'lost'
                  ? 'No survivors'
                  : 'All guardians defeated'}
            </span>
          </div>
          {fighter.raidResult && (
            <button type="button" className="btn" disabled={!ready || locked} onClick={() => onJoin('raid', skin)}>
              Play again
            </button>
          )}
          <button type="button" className="btn" onClick={onLeave}>
            Leave
          </button>
        </div>
      </section>
    )
  const hint = down
    ? 'Respawning…'
    : stunned
      ? 'Stunned'
      : fighter?.cast
        ? ultimate.name
        : !raiding
          ? fighter?.rival
            ? '1v1 · ' + fighter.wins + ' KOs'
            : 'Waiting for rival'
          : arena?.nextMs
            ? 'Next wave · ' + (arena.nextMs / 1000).toFixed(1) + 's'
            : boss?.stage === 'knocked'
              ? 'Boss down · ' + (boss.warningMs / 1000).toFixed(1) + 's'
              : boss?.stage === 'exhausted'
                ? 'Blast · ' + (boss.warningMs / 1000).toFixed(1) + 's'
                : boss?.stage === 'warning'
                  ? boss.attack === 'orbs'
                    ? 'Dodge orbs!'
                    : 'Leave the ring!'
                  : (arena?.mobs.length ?? 0) + ' mobs · ' + alive + ' alive'
  return (
    <>
      {clash ? (
        <div className="battle-head">
          <div className="clash-hud" style={{ borderColor: color }}>
            {executing ? (
              <div role="status">
                <strong>{canExecute ? 'FINISH THEM' : 'DEFEATED'}</strong>
                <small>{canExecute ? 'Tap Execute or press U' : 'Awaiting finisher'} · {Math.ceil(clash.remainingMs/1000)}s</small>
              </div>
            ) : (
              <>
                <div className="clash-score">
                  <b style={{ color }}>YOU · {fighter?.hp}</b>
                  <strong>CLASH {clash.infinite ? '×' + clash.round : (clash.remainingMs/1000).toFixed(1) + 's'}</strong>
                  <b style={{ color: rivalColor }}>{rival ? rival.hp + ' · FOE' : boss?.hp + ' · BOSS'}</b>
                </div>
                <div className="clash-track" style={{ background: rivalColor }}>
                  <div style={{ width: (pressure / 12 * 100) + '%', background: color }} />
                </div>
                <small>{clashMine} ◆ Mash U · {clash.infinite ? 'Lead by 6' : 'Beat the boss'} ◆ {clashTheirs}</small>
              </>
            )}
          </div>
          <button type="button" onClick={onLeave}>Leave</button>
        </div>
      ) : roaming ? (
        <div className="battle-join">
          {choosing && <div className="weapon-picker" role="group" aria-label="Choose your duel weapon">
            {WEAPONS.map((name, i) => <button key={name} type="button" title={name} aria-label={name} aria-pressed={i === weapon}
              onClick={() => { saveWeapon(i); setChoice(i); setChoosing(false) }}>
              <svg viewBox="-20 -44 40 56" width="30" height="42"><g transform="rotate(25 0 -14)"><Weapon id={i}/></g></svg>
            </button>)}
          </div>}
          <button type="button" title="Weapon" aria-label={'Weapon: ' + WEAPONS[weapon]} aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
            <svg viewBox="-20 -44 40 56" width="14" height="18"><g transform="rotate(25 0 -14)"><Weapon id={weapon}/></g></svg>
          </button>
          <button
            type="button"
            title="15 waves · Guardians at 5, 10 and 15 · One life"
            disabled={!ready || locked}
            onClick={() => onJoin('raid', skin)}
          >
            {locked ? 'Raid locked' : wave ? 'Join wave ' + wave : 'Boss raid'}
          </button>
          <button type="button" disabled={!ready} onClick={() => onJoin('pvp', skin)}>
            Duel{all.some((f) => f.mode === 'pvp' && !f.rival) ? ' · 1' : ''}
          </button>
        </div>
      ) : (
        <div className="battle-head">
          <div>
            <b>{raiding ? 'Wave ' + wave + '/15' : 'Duel'}</b>{' '}
            <span>
              {fighter.hp}/{fighter.maxHp} HP
            </span>
            <small>{hint}</small>
          </div>
          {raiding && boss && boss.hp > 0 && (
            <div className="guardian-health">
              <b>{boss.name}</b> {boss.hp}/{boss.maxHp}
              <progress max={boss.maxHp} value={boss.hp} aria-label={boss.name} />
            </div>
          )}
          <button type="button" onClick={onLeave}>
            Leave
          </button>
        </div>
      )}
      <div className="arena-actions" aria-label="Combat controls">
        {ARENA_MOVES.map((m) => {
          const cd = Math.max(0, (fighter?.cooldowns[m.id] ?? 0) - now)
          const skill: Skill | undefined = m.id !== 'block' && m.id !== 'dodge' ? kit[m.id] : undefined
          const dash = m.id === 'dodge'
          const ult = m.id === 'ultimate'
          const title = dash ? 'Dash ×' + (cd > 0 ? 0 : fighter?.dashes || 2) : (skill?.name ?? m.title)
          const hint = skill
            ? [
                skill.name,
                skill.power && skill.power + ' damage',
                skill.heal && '+' + skill.heal + ' HP',
                skill.shield && skill.shield + 's shield',
                skill.stun && skill.stun + 's stun',
                skill.bossStun && '3 stones · ' + skill.bossStun + 's boss knockdown',
                ult && ultimate.wind + 's charge',
                skill.cd + 's cooldown',
              ]
                .filter(Boolean)
                .join(' · ')
            : dash
              ? 'Two dashes · recharge together after 0.5s'
              : m.description
          const clashing = !!clash
          const clashButton = action === 'slap' && m.id === 'slap'
          const executeButton = !!canExecute && m.id === 'ultimate'
          const disabled = !ready || stunned || (down && !executeButton) || (clashing ? !(clashButton||executeButton) : cd > 0 || (!!fighter?.cast && !dash))
          return (
            <button
              key={m.id}
              type="button"
              title={executeButton ? 'Execute · ' + ultimate.name + ' (L)' : clashButton ? 'Clash · Mash U' : hint}
              aria-label={executeButton ? 'Execute' : clashButton ? 'Clash' : title}
              className={[ult?'ultimate-key':'',clashButton?'clash-key':'',executeButton?'execute-key':''].filter(Boolean).join(' ')||undefined}
              style={clashButton || executeButton ? { borderColor: color, boxShadow: '0 0 0 2px #141023, 0 0 20px ' + color } : ult && !disabled ? { borderColor: kit.color, color: kit.color } : undefined}
              disabled={disabled}
              onPointerDown={(e) => {
                // A second finger often produces no click while the stick is captured.
                // Accept non-primary pointers and dispatch exactly once, on contact.
                if (disabled || e.button !== 0) return
                e.preventDefault()
                e.stopPropagation()
                onMove(m.id)
              }}
              onClick={(e) => {
                // Keyboard and assistive activation have no preceding pointer press.
                if (!disabled && e.detail === 0) onMove(m.id)
              }}
              onContextMenu={(e) => e.preventDefault()}
            >
              <span>{skill?.icon ?? m.icon}</span>
              <b className={ult && ultimate.kind === 'earth' ? 'earth-label' : undefined}>
                {executeButton ? 'EXECUTE' : clashButton ? 'CLASH!' : ult && ultimate.kind !== 'earth' ? (ultimate.name === 'Kamehameha' ? 'Kame' : ultimate.name.split(' ')[0]) : title}
              </b>
              <small>{executeButton ? 'L' : clashButton ? 'U · ∞' : cd > 0 ? (cd / 1000).toFixed(1) + 's' : m.key}</small>
            </button>
          )
        })}
      </div>
    </>
  )
}
