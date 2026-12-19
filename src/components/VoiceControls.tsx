import { useState } from 'react'
import type { Voice } from '../game/useVoice'
import { VOICE_EFFECTS } from '../game/voiceFx'

export function VoiceControls({ voice }: { voice: Voice }) {
  const { enabled, muted, error, hearing, effect, monitor, join, leave, toggleMute, setEffect, toggleMonitor } = voice
  const [fxOpen, setFxOpen] = useState(() => !window.matchMedia('(orientation: portrait) and (max-width: 700px) and (pointer: coarse)').matches)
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
          <button type="button" className="voice-btn" onClick={() => setFxOpen((o) => !o)} aria-expanded={fxOpen}>
            🎛 Effects
          </button>
          <span className="chip chip-muted">{hearing > 0 ? `🔊 ${hearing} nearby` : 'No one nearby'}</span>
        </>
      )}
      {enabled && fxOpen && (
        <div className="voice-fx" role="group" aria-label="Voice effect">
          {VOICE_EFFECTS.map((fx) => (
            <button
              key={fx.id}
              type="button"
              className={`voice-btn voice-fx-btn${effect === fx.id ? ' is-active' : ''}`}
              onClick={() => setEffect(fx.id)}
              title={fx.label}
            >
              {fx.emoji} {fx.label}
            </button>
          ))}
          <button
            type="button"
            className={`voice-btn voice-fx-btn${monitor ? ' is-active' : ''}`}
            onClick={toggleMonitor}
            title="Hear your own voice (use headphones to avoid feedback)"
          >
            🎧 Hear myself
          </button>
        </div>
      )}
      {error && <span className="chip voice-error">{error}</span>}
    </div>
  )
}
