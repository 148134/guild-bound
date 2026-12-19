import type { DoorDef, PropDef, RoomDef } from './types'

// Retain the existing server room IDs so multiplayer and saved clients stay compatible.
export const START_ROOM_ID = 'great-hall'
export const UMTC_ROOM_ID = 'umtc-campus'
export const UMTC_LANDMARK_ROOM_ID = 'umtc-landmark'

function obstacle(id: string, x: number, y: number, w: number, h: number): PropDef {
  return { id, kind: 'scenery', rect: { x, y, w, h }, solid: true }
}

function exit(id: string, label: string, x: number, y: number, w: number, h: number,
  roomId: string, spawnX: number, spawnY: number): DoorDef {
  return { id, label, rect: { x, y, w, h }, to: { roomId, spawn: { x: spawnX, y: spawnY } } }
}

export const rooms: Record<string, RoomDef> = {
  'great-hall': {
    id: 'great-hall',
    name: 'The Kanto',
    bounds: { x: 12, y: 170, w: 776, h: 221 },
    spawn: { x: 400, y: 300 },
    props: [
      obstacle('tricycle', 20, 305, 135, 86),
    ],
    doors: [
      exit('to-west', 'School', 164, 88, 107, 91, 'west-chamber', 142, 251),
      exit('to-east', 'Barangay Hall', 558, 71, 133, 106, 'east-chamber', 621, 215),
      exit('to-courtyard', 'Basketball Court', 344, 375, 112, 51, 'castle-courtyard', 400, 219),
      exit('to-umtc', 'UMTC Campus', 708, 321, 74, 65, UMTC_ROOM_ID, 400, 220),
    ],
    npcs: [
      { id: 'sage-mira', name: 'Ate Mimi', pos: { x: 456, y: 206 }, radius: 16, dialogueId: 'sage-mira', color: '#ff7182' },
    ],
  },
  'west-chamber': {
    id: 'west-chamber',
    name: 'School Classroom',
    bounds: { x: 42, y: 184, w: 716, h: 253 },
    spawn: { x: 142, y: 222 },
    props: [
      obstacle('school-table', 264, 183, 263, 170),
      obstacle('left-shelf', 52, 134, 55, 67),
      obstacle('right-shelf', 575, 125, 132, 73),
    ],
    doors: [exit('to-hall', 'The Kanto', 102, 54, 79, 130, 'great-hall', 220, 221)],
    npcs: [],
  },
  'east-chamber': {
    id: 'east-chamber',
    name: 'Barangay Hall',
    bounds: { x: 25, y: 160, w: 750, h: 277 },
    spawn: { x: 621, y: 215 },
    props: [
      obstacle('meeting-table', 246, 180, 301, 156),
      obstacle('left-cabinet', 21, 140, 100, 45),
      obstacle('right-cabinet', 711, 129, 65, 56),
      obstacle('left-plants', 20, 320, 69, 117),
      obstacle('right-plants', 740, 320, 36, 117),
    ],
    doors: [exit('to-hall', 'The Kanto', 583, 42, 76, 120, 'great-hall', 625, 221)],
    npcs: [],
  },
  [UMTC_ROOM_ID]: {
    id: UMTC_ROOM_ID,
    name: 'UMTC · Visayan Campus',
    // A wider, upward-biased camera keeps the campus sign and covered walkway in view.
    cameraZoom: 1.45,
    cameraLift: 50,
    bounds: { x: 16, y: 178, w: 768, h: 268 },
    spawn: { x: 400, y: 220 },
    props: [
      // Match the tree trunks and red benches in the background; keep the central path open.
      obstacle('campus-left-tree', 17, 165, 38, 77),
      obstacle('campus-left-bench', 65, 195, 77, 38),
      obstacle('campus-left-inner-tree', 126, 162, 24, 48),
      obstacle('campus-sign', 167, 148, 75, 39),
      obstacle('campus-back-left-tree', 277, 155, 24, 36),
      obstacle('campus-back-right-palm', 538, 151, 24, 41),
      obstacle('campus-right-bench', 665, 196, 84, 40),
      obstacle('campus-right-tree', 737, 160, 26, 53),
      obstacle('campus-edge-right-tree', 777, 169, 23, 82),
    ],
    doors: [
      exit('umtc-to-landmark', 'UMTC Landmark', 354, 127, 92, 48, UMTC_LANDMARK_ROOM_ID, 650, 362),
      exit('umtc-to-kanto', 'The Kanto', 343, 424, 114, 26, 'great-hall', 650, 334),
    ],
    npcs: [
      { id: 'umtc-guide', name: 'Campus Guide', pos: { x: 285, y: 245 }, radius: 16, dialogueId: 'umtc-guide', color: '#9b3349', skin: 2 },
      { id: 'umtc-rep', name: 'Class Rep', pos: { x: 555, y: 318 }, radius: 16, dialogueId: 'umtc-rep', color: '#e1b74d', skin: 6 },
    ],
  },
  [UMTC_LANDMARK_ROOM_ID]: {
    id: UMTC_LANDMARK_ROOM_ID,
    name: 'UMTC · Landmark Plaza',
    // The supplied 2048×1356 photo is letterboxed in the 800×450 world.
    // Keep the camera inside the actual photo so the scene fills the viewport without stretching.
    cameraZoom: 1.2,
    cameraLift: 52,
    cameraBounds: { x: 61, y: 0, w: 678, h: 450 },
    bounds: { x: 72, y: 253, w: 656, h: 196 },
    spawn: { x: 650, y: 362 },
    props: [
      obstacle('landmark-sign-and-planter', 228, 250, 353, 134),
      obstacle('landmark-rounded-front', 254, 384, 305, 24),
      obstacle('landmark-left-group', 72, 248, 130, 23),
    ],
    doors: [
      { id: 'landmark-classrooms', label: 'Classrooms', rect: { x: 623, y: 237, w: 91, h: 41 }, kind: 'classrooms' },
      exit('landmark-to-campus', 'UMTC Campus', 622, 414, 95, 28, UMTC_ROOM_ID, 400, 220),
    ],
    npcs: [],
  },
  'castle-courtyard': {
    id: 'castle-courtyard',
    name: 'Basketball Court',
    bounds: { x: 26, y: 157, w: 748, h: 285 },
    spawn: { x: 400, y: 185 },
    props: [
      obstacle('left-hoop-base', 0, 247, 38, 44),
      obstacle('right-hoop-base', 762, 247, 38, 44),
      { ...obstacle('courtyard-sign', 665, 158, 40, 45), kind: 'signboard', interactionId: 'courtyard-sign' },
      { ...obstacle('courtyard-chest', 713, 388, 40, 30), kind: 'chest', interactionId: 'courtyard-chest' },
    ],
    doors: [exit('to-hall', 'The Kanto', 350, 90, 95, 67, 'great-hall', 400, 318)],
    npcs: [
      { id: 'captain-rowan', name: 'Kuya Pogi', pos: { x: 510, y: 257 }, radius: 16, dialogueId: 'captain-rowan', color: '#47c9b5' },
    ],
  },
}
