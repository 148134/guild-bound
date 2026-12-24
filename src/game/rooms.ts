import type { DoorDef, RoomDef } from './types'
import { PLAYER_RADIUS } from './constants'
import rules from '../../backend/app/field.json'

export const UMTC_ROOM_ID = 'umtc-campus'
export const START_ROOM_ID = UMTC_ROOM_ID
export const MARKET_ID = 'guild-market'
const commons = rules.commons
const [left, top, right, bottom] = commons.floor
const spawnFor = (id: string) => id === UMTC_ROOM_ID ? commons.spawn : { x: 400, y: 310 }
const realms = [
  ['underground', 'Underground Dungeon'],
  ['volcano', 'Volcano Kingdom'],
  ['ice', 'Ice Palace'],
] as const

function exit(roomId: string, label: string, x: number, y: number, w = 110): DoorDef {
  const spawn = roomId === MARKET_ID ? { x: 1380, y: 472 } : spawnFor(roomId)
  return { id: 'to-' + roomId, label, rect: { x: x - w / 2, y, w, h: 34 }, to: { roomId, spawn } }
}

function location(id: string, name: string, doors: DoorDef[]): RoomDef {
  const campus = id === UMTC_ROOM_ID
  return {
    id,
    name,
    cameraLift: 24,
    cameraBounds: campus ? { x: 0, y: 0, w: commons.width, h: commons.height } : undefined,
    // Server limits are player centers. Physics applies the radius inside this rectangle.
    bounds: campus ? {
      x: left - PLAYER_RADIUS, y: top - PLAYER_RADIUS,
      w: right - left + PLAYER_RADIUS * 2, h: bottom - top + PLAYER_RADIUS * 2,
    } : { x: 16, y: 188, w: 768, h: 258 },
    spawn: spawnFor(id),
    props: [],
    doors,
  }
}

export const rooms: Record<string, RoomDef> = {
  [UMTC_ROOM_ID]: location(UMTC_ROOM_ID, 'Campus Commons', [
    exit(...realms[0], 800, 126, 146),
    exit(...realms[1], 135, 436),
    exit(...realms[2], 795, 817),
  ]),
}
for (const [id, name] of realms) {
  const [west, east] = realms.filter(([other]) => other !== id)
  rooms[id] = location(id, name, [
    exit(UMTC_ROOM_ID, 'Campus Commons', 400, 154),
    exit(west[0], west[1], 94, 309, 142),
    exit(east[0], east[1], 706, 309, 142),
  ])
}

export const commonsWithMarket: RoomDef = {
  ...rooms[UMTC_ROOM_ID],
  doors: [...rooms[UMTC_ROOM_ID].doors, exit(MARKET_ID, 'Guild Market', 1460, 438, 96)],
}
