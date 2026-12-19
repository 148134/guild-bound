import { AnimatePresence, motion } from 'framer-motion'
import type { Nearby } from '../game/types'
import type { MultiplayerStatus } from '../game/useMultiplayer'

interface HudProps {
  roomName: string
  online?: number | null
  status?: MultiplayerStatus
}

export function Hud({ roomName, online = null, status = 'offline' }: HudProps) {
  return (
    <div className="hud">
      <span className="chip">{roomName}</span>
      {status !== 'offline' && (
        <span className="chip chip-muted">
          {status === 'online' ? `🟢 ${online ?? 1} here` : '🟡 connecting…'}
        </span>
      )}
      <span className="chip chip-muted chip-hint">WASD / Arrows or click to move · E to interact</span>
    </div>
  )
}

export function InteractPrompt({ nearby, onInteract }: { nearby: Nearby | null; onInteract: () => void }) {
  return (
    <div className="prompt-wrap">
      <AnimatePresence mode="wait">
        {nearby && (
          <motion.button
            key={`${nearby.kind}-${nearby.id}`}
            className="prompt"
            type="button"
            onClick={onInteract}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.15 }}
          >
            <kbd>E</kbd> {nearby.label}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}
