import { useState } from 'react'
import type { FormEvent } from 'react'
import { SKINS, clampSkin } from '../game/skins'
import { SkinShape } from './SkinShape'

const NAME_KEY = 'guildbound:name'
const SKIN_KEY = 'guildbound:skin'
const MAX = 16

export interface Profile {
  name: string
  skin: number
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, MAX)

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** A saved name AND skin skips the screen; players from before skins existed get the picker once. */
export function loadProfile(): Profile | null {
  const name = clean(read(NAME_KEY) ?? '')
  const rawSkin = read(SKIN_KEY)
  if (!name || rawSkin === null) return null
  return { name, skin: clampSkin(Number(rawSkin)) }
}

export function NameGate({ onSubmit }: { onSubmit: (p: Profile) => void }) {
  const [value, setValue] = useState(() => clean(read(NAME_KEY) ?? ''))
  const [skin, setSkin] = useState(() => clampSkin(Number(read(SKIN_KEY) ?? 0)))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const name = clean(value)
    if (!name) return
    try {
      localStorage.setItem(NAME_KEY, name)
      localStorage.setItem(SKIN_KEY, String(skin))
    } catch {
      /* private mode: just don't remember it */
    }
    onSubmit({ name, skin })
  }

  return (
    <div className="app name-gate">
      <form className="name-card" onSubmit={submit}>
        <h1>Agency Risk Defenders</h1>
        <label htmlFor="player-name">Enter your name</label>
        <input
          id="player-name"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={MAX}
          placeholder="Your character's name"
          autoFocus
          autoComplete="off"
        />
        <span className="skin-label">Pick your skin</span>
        <div className="skin-grid" role="radiogroup" aria-label="Skin">
          {SKINS.map((s, i) => (
            <button
              key={s.label}
              type="button"
              role="radio"
              aria-checked={skin === i}
              aria-label={s.label}
              title={s.label}
              className={`skin-slot${skin === i ? ' is-selected' : ''}`}
              onClick={() => setSkin(i)}
            >
              <svg viewBox="-24 -46 48 64" aria-hidden="true">
                <g transform="scale(1.35)">
                  <SkinShape skin={i} />
                </g>
              </svg>
            </button>
          ))}
        </div>
        <button type="submit" disabled={!clean(value)}>
          Enter
        </button>
      </form>
    </div>
  )
}
