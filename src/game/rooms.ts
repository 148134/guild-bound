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
    // A wider, upward-biased camera keeps the campus sign and covered walkway in view.
    cameraZoom: 1.35,
    cameraLift: 50,
    bounds: { x: 16, y: 178, w: 768, h: 268 },
    spawn: { x: 400, y: 300 },
    props: [
      // Match the tree trunks and red benches in the background; keep the central path open.
      obstacle('campus-left-tree', 17, 165, 38, 77),
      obstacle('campus-left-bench', 65, 195, 77, 38),
      obstacle('campus-left-inner-tree', 126, 162, 24, 48),
      obstacle('campus-sign', 176, 148, 122, 51),
      obstacle('campus-back-left-tree', 277, 155, 24, 36),
      obstacle('campus-back-right-palm', 538, 151, 24, 41),
      obstacle('campus-right-bench', 665, 196, 84, 40),
      obstacle('campus-right-tree', 737, 160, 26, 53),
      obstacle('campus-edge-right-tree', 777, 169, 23, 82),
    ],
    doors: [
      exit('umtc-to-landmark', 'UMTC Landmark', 354, 127, 92, 48, UMTC_LANDMARK_ROOM_ID, 400, 305),
      exit('umtc-to-canteen', 'Canteen', 20, 278, 100, 40, UMTC_CANTEEN_ROOM_ID, 360, 290),
      exit('umtc-to-court', 'Campus Court', 343, 414, 114, 30, UMTC_COURT_ROOM_ID, 400, 270),
    ],
    npcs: [
      { id: 'umtc-guide', name: 'Campus Guide', pos: { x: 285, y: 245 }, radius: 16, dialogueId: 'umtc-guide', color: '#9b3349', skin: 2 },
      { id: 'umtc-rep', name: 'Class Rep', pos: { x: 555, y: 318 }, radius: 16, dialogueId: 'umtc-rep', color: '#e1b74d', skin: 6 },
    ],
  },
  [UMTC_LANDMARK_ROOM_ID]: {
    id: UMTC_LANDMARK_ROOM_ID,
    name: 'UMTC · Landmark Plaza',
    // Wide 16:9 landmark artwork: show the courtyard at a sensible scale for the cats.
    cameraZoom: 1.12,
    cameraLift: 55,
    bounds: { x: 18, y: 150, w: 764, h: 297 },
    spawn: { x: 400, y: 305 },
    props: [
      // The small UMTC monument is at the back; leave the huge foreground open.
      obstacle('landmark-sign-and-planter', 252, 150, 279, 72),
      obstacle('landmark-left-entrance-bed', 0, 176, 65, 31),
      obstacle('landmark-left-tree', 84, 155, 18, 37),
      obstacle('landmark-left-center-tree', 147, 148, 19, 29),
      obstacle('landmark-back-left-tree', 210, 137, 19, 22),
      obstacle('landmark-center-tree', 284, 139, 19, 24),
      obstacle('landmark-right-palm-bed', 542, 139, 50, 33),
      obstacle('landmark-right-tree', 638, 141, 21, 27),
      obstacle('landmark-right-edge-bed', 737, 166, 63, 45),
    ],
    doors: [
      exit('landmark-to-canteen', 'Canteen', 695, 317, 86, 40, UMTC_CANTEEN_ROOM_ID, 360, 290),
      exit('landmark-to-court', 'Campus Court', 151, 171, 100, 38, UMTC_COURT_ROOM_ID, 400, 270),
      exit('landmark-to-campus', 'UMTC Campus', 78, 397, 108, 31, UMTC_ROOM_ID, 400, 300),
    ],
    npcs: [],
  },
  [UMTC_CANTEEN_ROOM_ID]: {
    id: UMTC_CANTEEN_ROOM_ID,
    name: 'UMTC · Canteen',
    cameraZoom: 1.3, cameraLift: 50,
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
    npcs: [
      { id: 'canteen-ate', name: 'Ate Mimi', pos: { x: 215, y: 266 }, radius: 16, dialogueId: 'canteen-ate', color: '#ff7182', skin: 4 },
    ],
  },
  [UMTC_COURT_ROOM_ID]: {
    id: UMTC_COURT_ROOM_ID,
    name: 'UMTC · Campus Court',
    cameraZoom: 1.22, cameraLift: 36,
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
    npcs: [
      { id: 'court-captain', name: 'Kuya Pogi', pos: { x: 690, y: 240 }, radius: 16, dialogueId: 'court-captain', color: '#47c9b5', skin: 1 },
    ],
  },
}
