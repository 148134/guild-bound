import { useEffect, useRef, useState } from 'react'
import { BOARD_LINES, BOARD_LINE_MAX, clearAdminToken } from './config'
import { ClassroomView } from './ClassroomView'
import { useClassroom } from './useClassroom'
import { EmoteMenu } from '../components/EmoteMenu'

const MESSAGES = {
  not_found: 'This classroom does not exist any more.',
  full: 'This classroom is full.',
  closed: 'The lecturer closed this classroom.',
} as const

export function ClassroomPage({
  initialRoom,
  code,
  name,
  skin,
  token,
  onLeave,
}: {
  initialRoom: 'west' | 'east'
  code: string
  name: string
  skin: number
  token: string
  onLeave: () => void
}) {
  const { status, info, board, lecturer, students, setBoardText, closeRoom, emotes, sendEmote } = useClassroom(code, name, skin, token)
  const isAdmin = info?.you.role === 'lecturer'
  const [draft, setDraft] = useState('')
  const [copied, setCopied] = useState(false)
  const draftSynced = useRef(false)
  const lastSent = useRef('')

  // Seed the editor once from the room's current board.
  useEffect(() => {
    if (info && !draftSynced.current) {
      draftSynced.current = true
      lastSent.current = info.board
      setDraft(info.board)
    }
  }, [info])

  // Push edits to everyone, debounced. Compare with what we last sent (not the server's cleaned echo), or it loops.
  useEffect(() => {
    if (!isAdmin || !draftSynced.current || draft === lastSent.current) return
    const t = window.setTimeout(() => {
      lastSent.current = draft
      setBoardText(draft)
    }, 250)
    return () => window.clearTimeout(t)
  }, [draft, isAdmin, setBoardText])

  useEffect(() => {
    if (status === 'closed' || status === 'not_found') clearAdminToken(code)
  }, [status, code])

  if (status === 'closed' || status === 'not_found' || status === 'full') {
    return (
      <div className="app lobby">
        <div className="panel center">
          <h2>{MESSAGES[status]}</h2>
          <button className="btn" onClick={onLeave}>
            Back to classrooms
          </button>
        </div>
      </div>
    )
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard blocked: the code is on screen anyway */
    }
  }

  const leave = () => {
    if (isAdmin && !window.confirm('Leave? The classroom stays open for 15 minutes so you can come back.')) return
    onLeave()
  }

  return (
    <div className="app classroom-page">
      <header className="app-header">
        <h1>{info?.room.name ?? 'Classroom'}</h1>
        <div className="chips">
          {info && <span className="chip">{info.room.visibility === 'private' ? 'Private' : 'Public'}</span>}
          <span className="chip">
            {students.length}/{info?.room.capacity ?? '…'} students
          </span>
          <span className="chip chip-muted">{status === 'online' ? 'Live' : 'Connecting…'}</span>
        </div>
      </header>

      {status === 'online' && <EmoteMenu onEmote={sendEmote} cooling={emotes.cooling} sound={emotes.sound} toggleSound={emotes.toggleSound} />}
      <div className="class-layout">
        <ClassroomView
          initialRoom={initialRoom}
          board={board}
          lecturerName={lecturer.name}
          lecturerOnline={lecturer.online}
          lecturerSkin={lecturer.skin}
          students={students}
          meSeat={info?.you.seat ?? -1}
          myId={info?.you.id}
          activeEmotes={emotes.active}
        />

        <aside className="panel side">
          <div>
            <span className="field-label">Room code</span>
            <div className="row">
              <code className="code">{code}</code>
              <button className="btn btn-small" onClick={copy}>
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            {info?.room.visibility === 'private' && isAdmin && (
              <p className="muted small">Private room: share this code with your students.</p>
            )}
          </div>

          {isAdmin ? (
            <>
              <div>
                <label htmlFor="board" className="field-label">
                  Chalkboard ({BOARD_LINES} lines max)
                </label>
                <textarea
                  id="board"
                  rows={BOARD_LINES}
                  value={draft}
                  onChange={(e) => {
                    const lines = e.target.value.split('\n').slice(0, BOARD_LINES)
                    setDraft(lines.map((l) => l.slice(0, BOARD_LINE_MAX)).join('\n'))
                  }}
                  placeholder="PEMDAS"
                />
              </div>
              <p className="muted small">You are the admin and the lecturer. Students see the board live.</p>
              <button
                className="btn btn-danger"
                onClick={() => window.confirm('Close this classroom for everyone?') && closeRoom()}
              >
                Close classroom
              </button>
            </>
          ) : (
            <p className="muted small">
              You are a student{info ? ` in seat ${info.you.seat + 1}` : ''}. Watch the board; only the lecturer can change it.
            </p>
          )}
          <button className="btn btn-ghost" onClick={leave}>
            Leave
          </button>
        </aside>
      </div>
    </div>
  )
}
