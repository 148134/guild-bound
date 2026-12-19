import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { API_BASE, createRoom, getRoom, listRooms, loadAdminToken, saveAdminToken } from './config'
import type { RoomInfo, Visibility } from './config'

export interface Entry {
  code: string
  token: string // non-empty = you are the admin (lecturer)
}

export function Lobby({ name, skin, onEnter, onBack }: { name: string; skin: number; onEnter: (e: Entry) => void; onBack: () => void }) {
  const [rooms, setRooms] = useState<RoomInfo[] | null>(null)
  const [roomName, setRoomName] = useState(`${name}'s class`)
  const [visibility, setVisibility] = useState<Visibility>('public')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    try {
      setRooms(await listRooms())
    } catch (e) {
      setRooms([])
      setError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    if (!API_BASE) {
      setError('Classrooms need the multiplayer server (VITE_WS_URL is not set).')
      return
    }
    refresh()
    const t = window.setInterval(refresh, 5000)
    return () => window.clearInterval(t)
  }, [refresh])

  const create = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || !roomName.trim()) return
    setBusy(true)
    setError('')
    try {
      const r = await createRoom(roomName.trim(), name, visibility, skin)
      saveAdminToken(r.code, r.admin_token)
      onEnter({ code: r.code, token: r.admin_token })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  const join = async (target: string) => {
    const c = target.trim().toUpperCase()
    if (busy || !c) return
    setBusy(true)
    setError('')
    try {
      const info = await getRoom(c)
      if (!loadAdminToken(info.code) && info.students >= info.capacity) throw new Error('This classroom is full.')
      onEnter({ code: info.code, token: loadAdminToken(info.code) }) // a saved admin token lets the lecturer back in
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="app lobby">
      <header className="app-header">
        <h1>Classrooms</h1>
        <button className="btn btn-ghost" onClick={onBack}>
          ← Back to the neighborhood
        </button>
      </header>

      {error && <div className="notice">{error}</div>}

      <div className="lobby-grid">
        <form className="panel" onSubmit={create}>
          <h2>Create a classroom</h2>
          <p className="muted">You become the admin and the lecturer. Everyone else joins as a student.</p>
          <label htmlFor="room-name">Room name</label>
          <input id="room-name" value={roomName} maxLength={40} onChange={(e) => setRoomName(e.target.value)} />
          <span className="field-label">Who can join?</span>
          <div className="seg" role="radiogroup" aria-label="Visibility">
            {(['public', 'private'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={visibility === v}
                className={visibility === v ? 'is-on' : ''}
                onClick={() => setVisibility(v)}
              >
                {v === 'public' ? 'Public' : 'Private'}
              </button>
            ))}
          </div>
          <p className="muted small">
            {visibility === 'public'
              ? 'Listed in the lobby. Anyone can walk in.'
              : 'Hidden. Students need the 6-character code you share.'}
          </p>
          <button className="btn" type="submit" disabled={busy || !roomName.trim()}>
            Create and teach
          </button>
        </form>

        <div className="panel">
          <h2>Join with a code</h2>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault()
              join(code)
            }}
          >
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={6}
              placeholder="ABC123"
              aria-label="Room code"
              autoComplete="off"
              className="code-input"
            />
            <button className="btn" type="submit" disabled={busy || code.trim().length < 6}>
              Join
            </button>
          </form>

          <h2 className="spaced">Public classrooms</h2>
          {rooms === null ? (
            <p className="muted">Loading…</p>
          ) : rooms.length === 0 ? (
            <p className="muted">No public classrooms right now. Create one!</p>
          ) : (
            <ul className="room-list">
              {rooms.map((r) => {
                const full = r.students >= r.capacity
                return (
                  <li key={r.code}>
                    <div>
                      <strong>{r.name}</strong>
                      <span className="muted small">
                        {' '}
                        · {r.lecturer}
                        {!r.lecturer_online && ' (away)'} · {r.students}/{r.capacity} seats
                      </span>
                    </div>
                    <button className="btn btn-small" disabled={busy || full} onClick={() => join(r.code)}>
                      {full ? 'Full' : 'Join'}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
