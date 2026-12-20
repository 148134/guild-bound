import { useId, useState } from 'react'
import { EMOTES, emoteAsset } from '../game/emotes'
import type { EmoteId, ActiveEmote } from '../game/emotes'

import type { Soundtrack } from '../game/sound'

function VolumeControls({ audio }: { audio: Soundtrack }) {
  const [levels, setLevels] = useState(audio.volumes)
  return (
    <div className="game-mixer" role="group" aria-label="Game audio">
      {(['music', 'skills'] as const).map((key) => {
        const label = key === 'music' ? 'Music' : 'Skill FX'
        return (
          <label key={key}>
            {label}
            <input
              aria-label={label + ' volume'}
              type="range"
              min="0"
              max="100"
              step="1"
              value={Math.round(levels[key] * 100)}
              onChange={(e) => {
                audio.setLevel(key, e.target.valueAsNumber / 100)
                setLevels(audio.volumes)
              }}
            />
            <span>{levels[key] ? Math.round(levels[key] * 100) + '%' : 'Off'}</span>
          </label>
        )
      })}
    </div>
  )
}

export function EmoteMenu({
  audio,
  onEmote,
  cooling,
  sound,
  toggleSound,
}: {
  audio: Soundtrack
  onEmote: (id: EmoteId) => void
  cooling: boolean
  sound: boolean
  toggleSound: () => void
}) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  return (
    <div
      className="emote-menu"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false)
        // Let the arrow keys adjust the sliders without moving the cat.
        if (e.target instanceof HTMLInputElement && e.key !== 'Tab') e.stopPropagation()
      }}
    >
      <button
        type="button"
        className="btn emote-toggle"
        aria-label="Emotes and audio settings"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span aria-hidden="true">😹</span> Emotes · ♫
      </button>
      {open && (
        <div id={panelId} className="emote-panel" aria-label="Cat emotes">
          <div className="emote-panel-header">
            <strong>Audio</strong>
            <button type="button" className="emote-sound" aria-pressed={sound} onClick={toggleSound}>
              {sound ? '🔊 Emotes on' : '🔇 Emotes off'}
            </button>
          </div>
          <VolumeControls audio={audio} />
          <div className="emote-grid">
            {EMOTES.map((e) => (
              <button
                key={e.id}
                type="button"
                disabled={cooling}
                title={e.label}
                onClick={() => {
                  onEmote(e.id)
                  setOpen(false)
                }}
              >
                <img src={emoteAsset(e.id, 'webp')} alt="" draggable={false} />
                <span>{e.label}</span>
              </button>
            ))}
          </div>
          <small role="status">{cooling ? 'Wait a moment…' : 'Choose a reaction'}</small>
        </div>
      )}
    </div>
  )
}

/** A speech-sticker anchored to a character, with identical rendering in all rooms. */
export function EmoteBubble({
  emote,
  x = 0,
  y = 0,
  scale = 1,
}: {
  emote?: ActiveEmote
  x?: number
  y?: number
  scale?: number
}) {
  if (!emote) return null
  const def = EMOTES.find((e) => e.id === emote.id)
  if (!def) return null
  const width = Math.max(48, def.caption.length * 5.2 + 12)
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} pointerEvents="none">
      <g key={emote.sequence} className="emote-pop">
        <rect
          x={-width / 2}
          y={-38}
          width={width}
          height={46}
          rx={9}
          fill="#fffdf3"
          stroke="#29354d"
          strokeWidth={1.8}
        />
        <path d="M -5 7 L 0 12 L 5 7" fill="#fffdf3" stroke="#29354d" strokeWidth={1.6} strokeLinejoin="round" />
        <image href={emoteAsset(emote.id, 'webp')} x={-18} y={-36} width={36} height={33} />
        <text y={3} textAnchor="middle" fill="#29354d" fontSize={8.8} fontWeight={900}>
          {def.caption}
        </text>
      </g>
    </g>
  )
}
