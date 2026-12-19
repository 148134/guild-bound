import { ACHIEVEMENTS } from '../game/neighborhood'
import type { Progress } from '../game/neighborhood'

export function GameStats({ progress }: { progress: Progress }) {
  const badges = ACHIEVEMENTS.filter(a => progress[a.stat] >= a.target).length
  return (
    <div className="stats" aria-label="Campus progress">
      <span className="chip">⭐ {progress.points} pts</span>
      <span className="chip">🎓 {progress.completed} missions</span>
      <span className="chip">🏆 {badges}</span>
      <span className="chip">🥊 {progress.brawlWins} KO</span>
    </div>
  )
}
