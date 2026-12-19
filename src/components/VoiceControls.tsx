import type { Voice } from '../game/useVoice'

export function VoiceControls({ voice }: { voice: Voice }) {
  const { enabled, muted, error, hearing, join, leave, toggleMute } = voice
  return (
    <div className="voice-bar">
      {!enabled ? (
        <button type="button" className="voice-btn" onClick={join}>
          🎤 Join voice
        </button>
      ) : (
        <>
          <button type="button" className={`voice-btn${muted ? ' is-muted' : ''}`} onClick={toggleMute}>
            {muted ? '🔇 Unmute' : '🎙️ Mute'}
          </button>
          <button type="button" className="voice-btn" onClick={leave}>
            Leave voice
          </button>
          <span className="chip chip-muted">{hearing > 0 ? `🔊 ${hearing} nearby` : 'No one nearby'}</span>
        </>
      )}
      {error && <span className="chip voice-error">{error}</span>}
    </div>
  )
}
