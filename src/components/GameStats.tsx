import { XP_PER_BLOCK, BOSS_MAX_HP, level } from '../game/state'
import type { GameState } from '../game/state'

export function GameStats({ state }: { state: GameState }) {
  const blockPct = ((state.xp % XP_PER_BLOCK) / XP_PER_BLOCK) * 100
  return (
    <div className="stats">
      <span className="chip">Lv {level(state)}</span>
      <span className="chip">🏰 {state.castleBlocks} blocks</span>
      <span className="chip">🎁 {state.chestsReady}</span>
      <span className="chip">🏅 {state.badges.length}</span>
      <div className="bar" title={`Next block: ${Math.round(blockPct)}%`}>
        <div className="bar-fill bar-xp" style={{ width: `${blockPct}%` }} />
      </div>
      <div className="bar bar-boss" title="Weekly Boss HP">
        <div className="bar-fill" style={{ width: `${(state.bossHp / BOSS_MAX_HP) * 100}%` }} />
      </div>
    </div>
  )
}
