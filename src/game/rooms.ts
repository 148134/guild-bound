import type { DoorDef, RoomDef } from './types'

export const UMTC_ROOM_ID = 'umtc-campus'
export const START_ROOM_ID = UMTC_ROOM_ID
export const MARKET_ID = 'guild-market'
const realms = [
  ['underground', 'Underground Dungeon'],
  ['volcano', 'Volcano Kingdom'],
  ['ice', 'Ice Palace'],
] as const

function exit(roomId: string, label: string, x: number, y: number, w = 110): DoorDef {
  const spawn = roomId === MARKET_ID ? { x: 1380, y: 472 } : { x: 400, y: 310 }
  return { id: 'to-' + roomId, label, rect: { x: x - w / 2, y, w, h: 34 }, to: { roomId, spawn } }
}

function location(id: string, name: string, doors: DoorDef[]): RoomDef {
  const y = id === UMTC_ROOM_ID ? 178 : 188
  return {
    id,
    name,
    cameraLift: 24,
    bounds: { x: 16, y, w: 768, h: 446 - y },
    spawn: { x: 400, y: 310 },
    props: [],
    doors,
  }
}

export const rooms: Record<string, RoomDef> = {
  [UMTC_ROOM_ID]: location(UMTC_ROOM_ID, 'Campus Commons', [
    exit(...realms[0], 400, 146, 146),
    exit(...realms[1], 89, 266),
    exit(...realms[2], 400, 410),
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
  doors: [...rooms[UMTC_ROOM_ID].doors, exit(MARKET_ID, 'Guild Market', 720, 225, 96)],
}
