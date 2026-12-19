/** WebSocket base, same rule as useMultiplayer. The REST API lives on the same host over http(s). */
export const WS_BASE: string = import.meta.env.VITE_WS_URL ?? (import.meta.env.DEV ? 'ws://localhost:8000' : '')
export const API_BASE = WS_BASE.replace(/^ws/, 'http')

/** Must match MAX_STUDENTS in backend/app/classroom.py. */
export const SEATS = 6
export const BOARD_LINES = 3
export const BOARD_LINE_MAX = 30

export type Visibility = 'public' | 'private'

export interface RoomInfo {
  code: string
  name: string
  visibility: Visibility
  lecturer: string
  lecturer_online: boolean
  students: number
  capacity: number
}

export interface CreatedRoom {
  code: string
  name: string
  visibility: Visibility
  admin_token: string
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_BASE) throw new Error('Classrooms need the multiplayer server (VITE_WS_URL is not set).')
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, init)
  } catch {
    throw new Error('Cannot reach the server. It may be waking up, try again in a moment.')
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const body = await res.json()
      if (typeof body.detail === 'string') detail = body.detail
    } catch {
      /* keep default */
    }
    throw new Error(detail)
  }
  return res.json()
}

export const listRooms = () => request<RoomInfo[]>('/api/rooms')
export const getRoom = (code: string) => request<RoomInfo>(`/api/rooms/${encodeURIComponent(code.trim().toUpperCase())}`)
export const createRoom = (name: string, adminName: string, visibility: Visibility, skin: number) =>
  request<CreatedRoom>('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, admin_name: adminName, visibility, skin }),
  })

const tokenKey = (code: string) => `guildbound:admin:${code}`
export const saveAdminToken = (code: string, token: string) => {
  try {
    localStorage.setItem(tokenKey(code), token)
  } catch {
    /* private mode */
  }
}
export const loadAdminToken = (code: string): string => {
  try {
    return localStorage.getItem(tokenKey(code)) ?? ''
  } catch {
    return ''
  }
}
export const clearAdminToken = (code: string) => {
  try {
    localStorage.removeItem(tokenKey(code))
  } catch {
    /* ignore */
  }
}
