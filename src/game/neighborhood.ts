import type { Vec } from './types'
import rules from '../../backend/app/field.json'

export type Spot = Vec & {
  id: string
  room: string
  emoji: string
  label: string
  action?: 'shoot' | 'emote'
}

const spot = (id: string, room: string, x: number, y: number, emoji: string, label: string, action?: Spot['action']): Spot =>
  ({ id, room, x, y, emoji, label, action })

const U = 'umtc-campus', L = 'volcano', N = 'ice', C = 'underground'
export const ROOM_LABELS: Record<string, string> = { [U]: 'Campus Commons', [L]: 'Volcano Kingdom', [N]: 'Ice Palace', [C]: 'Underground Dungeon' }
export const GRAB_RANGE = 33
export const EVENT_MS = 600_000
const eventIndex = (slot: number) => (Math.imul(slot ^ (slot >>> 16), 0x45d9f3b) >>> 0) % 3

// Existing quest IDs remain stable so saved points and quest progress carry over.
export const QUESTS = [
  { id: "sardines", title: "Lost & Found", icon: "🔑", reward: 80, detail: "Track down misplaced campus essentials and return them to the commons.", steps: [
    spot("fish-1", U, 632, 405, "🔑", "Pick up the keychain"),
    spot("fish-2", L, 187, 335, "🪪", "Find the missing ID"),
    spot("fish-3", N, 546, 330, "🎧", "Recover the earbuds"),
    spot("fish-return", U, 802, 229, "📦", "Return the lost items"),
  ] },
  { id: "homework", title: "Deadline Dash", icon: "📚", reward: 75, detail: "Collect notes from all around campus and submit your group project.", steps: [
    spot("paper-1", U, 322, 493, "📄", "Collect notes"),
    spot("paper-2", L, 590, 265, "📄", "Collect the draft"),
    spot("paper-3", N, 540, 260, "📄", "Collect the last page"),
    spot("paper-end", U, 1222, 683, "📚", "Submit the project"),
  ] },
  { id: "delivery", title: "Ice Palace Rush", icon: "🛍️", reward: 90, detail: "Pick up snacks from the palace and deliver them across campus.", steps: [
    spot("snacks", N, 280, 286, "🛍️", "Pick up snack orders"),
    spot("snacks-hall", L, 605, 325, "🍜", "Deliver to Volcano Kingdom"),
    spot("snacks-court", C, 458, 334, "🥤", "Deliver to the dungeon"),
  ] },
  { id: "hoops", title: "Dungeon Hoops", icon: "🏀", reward: 100, detail: "Make three shots. Release in the green zone!", steps: [
    spot("shot-left", C, 158, 275, "🏀", "Take a shot", "shoot"),
    spot("shot-mid", C, 390, 322, "🏀", "Take a shot", "shoot"),
    spot("shot-right", C, 645, 300, "🏀", "Take a shot", "shoot"),
  ] },
  { id: "chickens", title: "Campus Critter Roundup", icon: "🐔", reward: 85, detail: "Locate three runaway campus chickens and bring them back to safety.", steps: [
    spot("hen-1", U, 1392, 308, "🐔", "Catch the chicken"),
    spot("hen-2", C, 230, 378, "🐔", "Catch the chicken"),
    spot("hen-3", L, 590, 377, "🐔", "Catch the last chicken"),
  ] },
  { id: "campus-rush", title: "Campus Rush", icon: "🎓", reward: 90, detail: "Find your student ID and notebook, then check in at the volcano gate.", steps: [
    spot("campus-id", U, 350, 221, "🪪", "Find your student ID"),
    spot("campus-notebook", U, 1190, 266, "📓", "Pick up your notebook"),
    spot("campus-checkin", L, 400, 244, "🎓", "Check in at the volcano gate"),
  ] },
  { id: "distraction", title: "Meme Squad", icon: "😹", reward: 60, detail: "Stand at the marked spot on Underground Dungeon and perform three cat emotes.", steps: [
    spot("meme-1", C, 650, 279, "😹", "Use an emote here", "emote"),
    spot("meme-2", C, 650, 279, "😹", "Use another emote", "emote"),
    spot("meme-3", C, 650, 279, "😹", "Use one more emote", "emote"),
  ] },
] as const

// The server checks these pickups against the same map coordinates.
const commonsEvent = (id: keyof typeof rules.commons.events, emoji: string, label: string) => {
  const [x, y] = rules.commons.events[id]
  return spot(id, U, x, y, emoji, label)
}
export const WORLD_EVENTS = [
  { id: "brownout", title: "Campus Brownout", icon: "🔦", detail: "Find batteries around campus to restore power together.", spots: [
    commonsEvent("battery-k", "🔋", "Recover battery"),
    spot("battery-s", L, 170, 290, "🔋", "Recover battery"),
    spot("battery-h", N, 640, 353, "🔋", "Recover battery"),
    spot("battery-c", C, 275, 282, "🔋", "Recover battery"),
  ] },
  { id: "roundup", title: "Chickens on Campus", icon: "🐔", detail: "The campus chickens escaped! Round them up together.", spots: [
    commonsEvent("chicken-k", "🐔", "Catch chicken"),
    spot("chicken-s", L, 620, 385, "🐔", "Catch chicken"),
    spot("chicken-h", N, 154, 360, "🐔", "Catch chicken"),
    spot("chicken-c", C, 620, 235, "🐔", "Catch chicken"),
  ] },
  { id: "foodraid", title: "Ice Palace Emergency", icon: "🍜", detail: "Recover the missing winter supplies at each campus location.", spots: [
    commonsEvent("tin-k", "🍱", "Recover supplies"),
    spot("tin-s", L, 195, 398, "🍱", "Recover supplies"),
    spot("tin-h", N, 300, 245, "🍱", "Recover supplies"),
    spot("tin-c", C, 315, 370, "🍱", "Recover supplies"),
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
  { id: 'student', label: 'Academic Weapon', hint: 'Complete Deadline Dash 10 times', target: 10, stat: 'homework' },
  { id: 'survivor', label: 'Tsinelas Survivor', hint: 'Survive 10 campus chases', target: 10, stat: 'huntWins' },
  { id: 'yapper', label: 'Professional Yapster', hint: 'Perform 100 emotes', target: 100, stat: 'emotes' },
  { id: 'caught', label: 'Nine Lives Gone', hint: 'Get caught 9 times', target: 9, stat: 'caught' },
  { id: 'helper', label: 'Campus Hero', hint: 'Complete 10 campus missions', target: 10, stat: 'completed' },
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
