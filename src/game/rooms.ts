import type { DoorDef, PropDef, RoomDef } from './types'

// All playable locations are now on the campus.
export const UMTC_ROOM_ID = 'umtc-campus'
export const UMTC_LANDMARK_ROOM_ID = 'umtc-landmark'
export const UMTC_CANTEEN_ROOM_ID = 'umtc-canteen'
export const UMTC_COURT_ROOM_ID = 'umtc-court'
export const START_ROOM_ID = UMTC_ROOM_ID

function obstacle(id: string, x: number, y: number, w: number, h: number): PropDef {
  return { id, kind: 'scenery', rect: { x, y, w, h }, solid: true }
}

function exit(id: string, label: string, x: number, y: number, w: number, h: number,
  roomId: string, spawnX: number, spawnY: number): DoorDef {
  return { id, label, rect: { x, y, w, h }, to: { roomId, spawn: { x: spawnX, y: spawnY } } }
}

export const rooms: Record<string, RoomDef> = {
  [UMTC_ROOM_ID]: {
    id: UMTC_ROOM_ID,
    name: 'UMTC · Campus Commons',
    cameraLift: 24,
    bounds: { x: 16, y: 178, w: 768, h: 268 },
    spawn: { x: 400, y: 300 },
    props: [],
    doors: [
      exit('umtc-to-landmark', 'UMTC Landmark', 354, 127, 92, 48, UMTC_LANDMARK_ROOM_ID, 400, 305),
      exit('umtc-to-canteen', 'Canteen', 20, 278, 100, 40, UMTC_CANTEEN_ROOM_ID, 360, 290),
      exit('umtc-to-court', 'Campus Court', 343, 414, 114, 30, UMTC_COURT_ROOM_ID, 400, 270),
    ],
  },
  [UMTC_LANDMARK_ROOM_ID]: {
    id: UMTC_LANDMARK_ROOM_ID,
    name: 'UMTC · Landmark Plaza',
    cameraLift: 24,
    bounds: { x: 18, y: 150, w: 764, h: 297 },
    spawn: { x: 400, y: 305 },
    props: [
      obstacle('plaza-planter', 303, 118, 194, 35),
    ],
    doors: [
      exit('landmark-to-canteen', 'Canteen', 695, 317, 86, 40, UMTC_CANTEEN_ROOM_ID, 360, 290),
      exit('landmark-to-court', 'Campus Court', 151, 171, 100, 38, UMTC_COURT_ROOM_ID, 400, 270),
      exit('landmark-to-campus', 'UMTC Campus', 78, 397, 108, 31, UMTC_ROOM_ID, 400, 300),
    ],
  },
  [UMTC_CANTEEN_ROOM_ID]: {
    id: UMTC_CANTEEN_ROOM_ID,
    name: 'UMTC · Canteen',
    cameraLift: 24,
    bounds: { x: 18, y: 165, w: 764, h: 282 },
    spawn: { x: 360, y: 290 },
    props: [
      obstacle('canteen-counter', 0, 139, 303, 84),
      obstacle('canteen-left-tables', 0, 203, 123, 178),
      obstacle('canteen-back-left-table', 266, 135, 62, 38),
      obstacle('canteen-back-middle-table', 326, 135, 78, 48),
      obstacle('canteen-back-right-table', 507, 135, 95, 38),
      obstacle('canteen-side-pillar', 618, 141, 30, 56),
      obstacle('canteen-right-table', 635, 168, 94, 61),
      obstacle('canteen-edge-table', 730, 192, 70, 92),
    ],
    doors: [
      exit('canteen-to-commons', 'Campus Commons', 411, 119, 53, 56, UMTC_ROOM_ID, 400, 300),
      exit('canteen-to-landmark', 'Landmark Plaza', 440, 411, 130, 33, UMTC_LANDMARK_ROOM_ID, 400, 305),
    ],
  },
  [UMTC_COURT_ROOM_ID]: {
    id: UMTC_COURT_ROOM_ID,
    name: 'UMTC · Campus Court',
    cameraLift: 12,
    bounds: { x: 18, y: 203, w: 764, h: 244 },
    spawn: { x: 400, y: 270 },
    props: [
      obstacle('court-left-bleachers', 68, 155, 274, 49),
      obstacle('court-right-bleachers', 453, 155, 282, 49),
      obstacle('court-left-column', 0, 151, 27, 56),
      obstacle('court-right-column', 775, 151, 25, 56),
    ],
    doors: [
      exit('court-to-commons', 'Campus Commons', 353, 135, 94, 67, UMTC_ROOM_ID, 400, 300),
      exit('court-to-landmark', 'Landmark Plaza', 71, 410, 116, 33, UMTC_LANDMARK_ROOM_ID, 400, 305),
    ],
  },
}

// The return path is only available in free roam. The chase keeps its campus-only routes.
export const MARKET_ID = 'guild-market'
export const commonsWithMarket: RoomDef = {
  ...rooms[UMTC_ROOM_ID],
  doors: [
    ...rooms[UMTC_ROOM_ID].doors,
    exit('commons-to-market', 'Guild Market', 672, 217, 96, 52, MARKET_ID, 1380, 472),
  ],
}
