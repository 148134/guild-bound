import type { DoorDef, PropDef, RoomDef } from './types'

// Retain the existing server room IDs so multiplayer and saved clients stay compatible.
export const START_ROOM_ID = 'great-hall'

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
