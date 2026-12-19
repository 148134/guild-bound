import { level } from '../game/state'
import type { GameState } from '../game/state'

export function GameStats({ state }: { state: GameState }) {
  return (
    <div className="stats">
      <span className="chip">Lv {level(state)}</span>
      <span className="chip">🏰 {state.castleBlocks} blocks</span>
      <span className="chip">🎁 {state.chestsReady}</span>
      <span className="chip">🏅 {state.badges.length}</span>
    </div>
  )
}
