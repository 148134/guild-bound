import { useCallback, useEffect, useRef, useState } from 'react'
import { WS_BASE } from './config'
import type { Visibility } from './config'
import type { EmoteId } from '../game/emotes'
import { useEmotes } from '../game/useEmotes'

export interface Seated {
  id: string
  name: string
  seat: number
  skin: number
}

export type ClassStatus = 'connecting' | 'online' | 'closed' | 'not_found' | 'full'

interface Welcome {
  you: { id: string; role: 'lecturer' | 'student'; seat: number; name: string }
  room: { code: string; name: string; visibility: Visibility; capacity: number }
  board: string
  lecturer: { name: string; online: boolean; skin: number }
  students: Seated[]
}

const PING_MS = 10_000
const MAX_BACKOFF_MS = 8_000

/** Closing codes from backend/app/classroom.py */
const FATAL: Record<number, ClassStatus> = { 4001: 'not_found', 4002: 'full', 4003: 'closed', 4004: 'closed' }

export function useClassroom(code: string, name: string, skin: number, token: string) {
  const wsRef = useRef<WebSocket | null>(null)
  const emotes = useEmotes(code)
  const { receive, trigger } = emotes
  const [status, setStatus] = useState<ClassStatus>('connecting')
  const [info, setInfo] = useState<Welcome | null>(null)
  const [board, setBoard] = useState('')
  const [lecturer, setLecturer] = useState({ name: '', online: false, skin: 0 })
  const [students, setStudents] = useState<Seated[]>([])

  useEffect(() => {
    if (!WS_BASE) return
    let cancelled = false
    let ws: WebSocket | null = null
    let retry = 0
    let connectTimer = 0
    let pingTimer = 0

    setStatus('connecting')

    const connect = () => {
      if (cancelled) return
      const url = `${WS_BASE}/ws/class/${encodeURIComponent(code)}?name=${encodeURIComponent(name)}&token=${encodeURIComponent(token)}&skin=${skin}`
      const socket = new WebSocket(url)
      ws = socket
      wsRef.current = socket

      socket.onopen = () => {
        retry = 0
        pingTimer = window.setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) socket.send('{"type":"ping"}')
        }, PING_MS)
      }

      socket.onmessage = (ev) => {
        let msg: any
        try {
          msg = JSON.parse(ev.data)
        } catch {
          return
        }
        switch (msg.type) {
          case 'welcome':
            setInfo(msg)
            setBoard(msg.board ?? '')
            setLecturer(msg.lecturer)
            setStudents(msg.students ?? [])
            setStatus('online')
            break
          case 'emote':
            receive(msg.id, msg.emote)
            break
          case 'board':
            setBoard(msg.text ?? '')
            break
          case 'lecturer_status':
            setLecturer({ name: msg.name, online: !!msg.online, skin: msg.skin ?? 0 })
            break
          case 'student_joined':
            setStudents((prev) => (prev.some((s) => s.id === msg.student.id) ? prev : [...prev, msg.student]))
            break
          case 'student_left':
            setStudents((prev) => prev.filter((s) => s.id !== msg.id))
            break
          case 'room_closed':
            setStatus('closed')
            break
        }
      }

      socket.onclose = (ev) => {
        window.clearInterval(pingTimer)
        if (cancelled) return
        wsRef.current = null
        const fatal = FATAL[ev.code]
        if (fatal) {
          setStatus((s) => (s === 'closed' ? s : fatal))
          return
        }
        setStatus((s) => (s === 'closed' ? s : 'connecting'))
        connectTimer = window.setTimeout(connect, Math.min(500 * 2 ** retry++, MAX_BACKOFF_MS))
      }
      socket.onerror = () => socket.close()
    }

    connectTimer = window.setTimeout(connect, 0) // deferred for StrictMode

    return () => {
      cancelled = true
      wsRef.current = null
      window.clearTimeout(connectTimer)
      window.clearInterval(pingTimer)
      if (ws) {
        ws.onclose = null
        ws.onerror = null
        ws.onmessage = null
        ws.close()
      }
    }
  }, [code, name, skin, token, receive])

  const send = useCallback((msg: object) => {
    const w = wsRef.current
    if (w && w.readyState === WebSocket.OPEN) w.send(JSON.stringify(msg))
  }, [])

  const setBoardText = useCallback(
    (text: string) => {
      setBoard(text)
      send({ type: 'board', text })
    },
    [send],
  )
  const closeRoom = useCallback(() => send({ type: 'close' }), [send])

  const sendEmote = useCallback((id: EmoteId) => {
    if (status !== 'online') return
    trigger(id, key => send({ type: 'emote', emote: key }))
  }, [status, trigger, send])

  return { status, info, board, lecturer, students, setBoardText, closeRoom, emotes, sendEmote }
}
