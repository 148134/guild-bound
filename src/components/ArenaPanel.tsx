import { ARENA_MOVES, KITS } from '../game/arena'
import type { Skill, ArenaMode, ArenaMove, ArenaState, Fighter } from '../game/arena'
import type { MultiplayerStatus } from '../game/useMultiplayer'

type Props = {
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

export function ArenaPanel({ arena, fighter, myId, status, now, skin, onJoin, onLeave, onMove }: Props) {
  const kit = KITS[fighter?.skin ?? skin]
  const ultimate = kit.ultimate
  const all = Object.values(arena?.fighters ?? {})
  const alive = all.filter((f) => f.mode === 'raid' && !f.raidResult && f.hp > 0).length
  const locked = !!myId && arena?.raidLocked?.includes(myId)
  const boss = arena?.boss
  const clash = myId ? arena?.clashes.find(c=>c.a===myId||c.b===myId) : undefined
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
  const hint = executing
    ? canExecute ? 'EXECUTION READY · Press L' : 'DEFEATED · Await execution'
    : clash
    ? clash.infinite ? 'INFINITE CLASH · Mash U · Round '+clash.round : 'CLASH · Mash U · ' + (clash.remainingMs/1000).toFixed(1) + 's'
    : down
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
      {clash && <div className="clash-hud" role="status" aria-live="polite">
        <strong>{executing ? canExecute ? 'FINISH THEM' : 'EXECUTION' : 'WEAPON CLASH · ROUND '+clash.round}</strong>
        {executing ? <span><i>{canExecute?'PRESS EXECUTE':'YOU ARE DOWN'}</i></span> : <>
          <span><b>{clashMine}</b><i> MASH U · ∞ </i><b>{clashTheirs}</b></span>
          <progress max={12} value={pressure}/>
        </>}
        <small>{executing?'Ultimate cinematic ready':'Gain a 6-hit lead to break through · clash damage is zero'}</small>
      </div>}
      {roaming ? (
        <div className="battle-join">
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
          const clashButton = clashing && !executing && m.id === 'slap'
          const executeButton = !!canExecute && m.id === 'ultimate'
          const disabled = !ready || stunned || (down && !executeButton) || (clashing ? !(clashButton||executeButton) : cd > 0 || (!!fighter?.cast && !dash))
          return (
            <button
              key={m.id}
              type="button"
              title={hint}
              aria-label={title}
              className={[ult?'ultimate-key':'',clashButton?'clash-key':'',executeButton?'execute-key':''].filter(Boolean).join(' ')||undefined}
              style={ult && !disabled ? { borderColor: kit.color, color: kit.color } : undefined}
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
