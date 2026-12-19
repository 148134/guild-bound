import type { Vec } from './types'

export type Spot = Vec & {
  id: string
  room: string
  emoji: string
  label: string
  action?: 'shoot' | 'emote'
}

const spot = (id: string, room: string, x: number, y: number, emoji: string, label: string, action?: Spot['action']): Spot =>
  ({ id, room, x, y, emoji, label, action })

const K = 'great-hall', S = 'west-chamber', H = 'east-chamber', C = 'castle-courtyard', U = 'umtc-campus'
export const ROOM_LABELS: Record<string, string> = { [K]: 'The Kanto', [S]: 'School', [H]: 'Barangay Hall', [C]: 'Basketball Court', [U]: 'UMTC Visayan Campus', 'umtc-landmark': 'UMTC Landmark Plaza' }
export const GRAB_RANGE = 33
export const EVENT_MS = 600_000
// A reproducible pseudo-random pick, mirrored by the server, changes every ten minutes.
const eventIndex = (slot: number) => (Math.imul(slot ^ (slot >>> 16), 0x45d9f3b) >>> 0) % 3

export const QUESTS = [
  { id: 'sardines', title: 'Missing Sardinas', icon: '🐟', reward: 80, detail: 'Follow the fish trail and return the cans to Ate Mimi.', steps: [
    spot('fish-1', K, 315, 244, '🐟', 'Pick up sardines'),
    spot('fish-2', H, 165, 278, '🐟', 'Find the missing can'),
    spot('fish-3', C, 595, 355, '🐟', 'Grab the last sardines'),
    spot('fish-return', K, 458, 250, '📦', 'Return the sardines'),
  ] },
  { id: 'homework', title: 'Assignment Panic', icon: '📚', reward: 75, detail: 'Recover the homework before your next class.', steps: [
    spot('paper-1', S, 160, 290, '📄', 'Collect homework'),
    spot('paper-2', S, 630, 265, '📄', 'Collect homework'),
    spot('paper-3', S, 550, 395, '📄', 'Collect homework'),
    spot('paper-end', S, 180, 387, '📚', 'Hand in homework'),
  ] },
  { id: 'delivery', title: 'Sari-Sari Rush', icon: '🛍️', reward: 90, detail: 'Pick up a bag of snacks and deliver two orders.', steps: [
    spot('snacks', K, 112, 238, '🛍️', 'Pick up snack orders'),
    spot('snacks-hall', H, 640, 278, '🍜', 'Deliver to the barangay'),
    spot('snacks-court', C, 458, 334, '🥤', 'Deliver to the court'),
  ] },
  { id: 'hoops', title: 'Basketball Budol', icon: '🏀', reward: 100, detail: 'Make three shots. Release in the green zone!', steps: [
    spot('shot-left', C, 158, 275, '🏀', 'Take a shot', 'shoot'),
    spot('shot-mid', C, 390, 322, '🏀', 'Take a shot', 'shoot'),
    spot('shot-right', C, 645, 300, '🏀', 'Take a shot', 'shoot'),
  ] },
  { id: 'chickens', title: 'Chicken Escape', icon: '🐔', reward: 85, detail: 'Round up the runaway chickens hiding around town.', steps: [
    spot('hen-1', K, 720, 284, '🐔', 'Catch the chicken'),
    spot('hen-2', C, 230, 378, '🐔', 'Catch the chicken'),
    spot('hen-3', H, 590, 377, '🐔', 'Catch the last chicken'),
  ] },
  { id: 'campus-rush', title: 'Campus Rush', icon: '🎓', reward: 90, detail: 'Race to UMTC, recover your ID and notebook, then check in for class.', steps: [
    spot('campus-id', U, 180, 252, '🪪', 'Find your student ID'),
    spot('campus-notebook', U, 622, 251, '📓', 'Pick up your notebook'),
    spot('campus-checkin', U, 400, 206, '🎓', 'Check in for class'),
  ] },
  { id: 'distraction', title: 'Distraction Squad', icon: '😹', reward: 60, detail: 'Stand by Kuya Pogi and perform three cat emotes.', steps: [
    spot('meme-1', C, 485, 300, '😹', 'Use an emote here', 'emote'),
    spot('meme-2', C, 485, 300, '😹', 'Use another emote', 'emote'),
    spot('meme-3', C, 485, 300, '😹', 'Use one more emote', 'emote'),
  ] },
] as const

// Keep these coordinates in sync with backend/app/neighborhood.py.
export const WORLD_EVENTS = [
  { id: 'brownout', title: 'Brownout!', icon: '🔦', detail: 'Find the batteries to restore power together.', spots: [
    spot('battery-k', K, 565, 317, '🔋', 'Recover battery'),
    spot('battery-s', S, 170, 249, '🔋', 'Recover battery'),
    spot('battery-h', H, 640, 353, '🔋', 'Recover battery'),
    spot('battery-c', C, 275, 282, '🔋', 'Recover battery'),
  ] },
  { id: 'roundup', title: 'Chicken Uprising', icon: '🐔', detail: 'The chickens escaped! Round them up together.', spots: [
    spot('chicken-k', K, 281, 320, '🐔', 'Catch chicken'),
    spot('chicken-s', S, 620, 385, '🐔', 'Catch chicken'),
    spot('chicken-h', H, 154, 360, '🐔', 'Catch chicken'),
    spot('chicken-c', C, 620, 223, '🐔', 'Catch chicken'),
  ] },
  { id: 'foodraid', title: 'Sardinas Emergency', icon: '🐟', detail: 'Recover the missing neighborhood food supplies.', spots: [
    spot('tin-k', K, 610, 312, '🐟', 'Recover supplies'),
    spot('tin-s', S, 195, 398, '🐟', 'Recover supplies'),
    spot('tin-h', H, 150, 245, '🐟', 'Recover supplies'),
    spot('tin-c', C, 315, 370, '🐟', 'Recover supplies'),
  ] },
] as const

export type EventState = { slot: number; event: string; endsAt: number; collected: string[] }
export type EventClaim = { slot: number; id: string }
export function localEvent(now: number): EventState {
  const slot = Math.floor(now / EVENT_MS)
  return { slot, event: WORLD_EVENTS[eventIndex(slot)].id, endsAt: (slot + 1) * EVENT_MS, collected: [] }
}

export function decodeEvent(value: unknown): EventState | null {
  if (!value || typeof value !== 'object') return null
  const e = value as Partial<EventState>
  const event = WORLD_EVENTS.find(v => v.id === e.event)
  if (!event || !Number.isSafeInteger(e.slot) || typeof e.endsAt !== 'number' || !Number.isFinite(e.endsAt) || !Array.isArray(e.collected)) return null
  return { slot: e.slot!, event: event.id, endsAt: e.endsAt, collected: [...new Set(e.collected.filter(id => event.spots.some(s => s.id === id)))] }
}

export type Progress = { questId: string; step: number; points: number; completed: number; homework: number; huntWins: number; caught: number; emotes: number; idle: number; contributions: number; brawlWins: number; brawlLosses: number }
export const emptyProgress: Progress = { questId: '', step: 0, points: 0, completed: 0, homework: 0, huntWins: 0, caught: 0, emotes: 0, idle: 0, contributions: 0, brawlWins: 0, brawlLosses: 0 }
export const ACHIEVEMENTS = [
  { id: 'first', label: 'Certified Tambay', hint: 'Stand still for 5 minutes', target: 1, stat: 'idle' },
  { id: 'student', label: 'Academic Weapon', hint: 'Complete Assignment Panic 10 times', target: 10, stat: 'homework' },
  { id: 'survivor', label: 'Tsinelas Survivor', hint: 'Survive 10 curfew chases', target: 10, stat: 'huntWins' },
  { id: 'yapper', label: 'Professional Yapster', hint: 'Perform 100 emotes', target: 100, stat: 'emotes' },
  { id: 'caught', label: 'Nine Lives Gone', hint: 'Get caught 9 times', target: 9, stat: 'caught' },
  { id: 'helper', label: 'Barangay Hero', hint: 'Complete 10 neighborhood missions', target: 10, stat: 'completed' },
  { id: 'team', label: 'Bayanihan', hint: 'Collect 10 shared or solo event items', target: 10, stat: 'contributions' },
  { id: 'brawl1', label: 'Bardagulan Rookie', hint: 'Knock out 1 opponent', target: 1, stat: 'brawlWins' },
  { id: 'brawl10', label: 'Tsinelas Champion', hint: 'Knock out 10 opponents', target: 10, stat: 'brawlWins' },
  { id: 'brawl-loss', label: 'Bounce Back', hint: 'Recover from 5 arena knockouts', target: 5, stat: 'brawlLosses' },
] as const

export function loadProgress(key: string): Progress {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!saved || typeof saved !== 'object') return { ...emptyProgress }
    const out = { ...emptyProgress }
    for (const k of ['step', 'points', 'completed', 'homework', 'huntWins', 'caught', 'emotes', 'idle', 'contributions', 'brawlWins', 'brawlLosses'] as const) {
      if (Number.isSafeInteger(saved[k]) && saved[k] >= 0) out[k] = saved[k]
    }
    const q = QUESTS.find(q => q.id === saved.questId)
    if (q && out.step < q.steps.length) out.questId = q.id
    else out.step = 0
    return out
  } catch { return { ...emptyProgress } }
}
