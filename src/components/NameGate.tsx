import { useState } from 'react'
import type { FormEvent } from 'react'

const KEY = 'guildbound:name'
const MAX = 16

const clean = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, MAX)

export function loadName(): string {
  try {
    return clean(localStorage.getItem(KEY) ?? '')
  } catch {
    return ''
  }
}

export function NameGate({ onSubmit }: { onSubmit: (name: string) => void }) {
  const [value, setValue] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const name = clean(value)
    if (!name) return
    try {
      localStorage.setItem(KEY, name)
    } catch {
      /* private mode: just don't remember it */
    }
    onSubmit(name)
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
        <button type="submit" disabled={!clean(value)}>
          Enter
        </button>
      </form>
    </div>
  )
}
