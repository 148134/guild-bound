import type { DoorDef, PropDef, RoomDef } from './types'

export const START_ROOM_ID = 'great-hall'

// World coordinates correspond to the full, uncropped 1672 × 941 maps.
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
    name: 'Great Hall',
    bounds: { x: 26, y: 146, w: 748, h: 210 },
    spawn: { x: 400, y: 311 },
    props: [
      obstacle('library', 48, 119, 126, 44),
      obstacle('reception', 340, 127, 120, 41),
      obstacle('meeting', 112, 207, 111, 95),
      obstacle('sofa', 26, 207, 35, 88),
      obstacle('palm', 34, 312, 29, 37),
      obstacle('counter', 548, 195, 133, 70),
      obstacle('waystone', 707, 222, 46, 54),
    ],
    doors: [
      exit('to-west', 'West Chamber', 182, 90, 70, 54, 'west-chamber', 175, 176),
      exit('to-east', 'East Chamber', 555, 90, 122, 54, 'east-chamber', 655, 200),
      exit('to-courtyard', 'Castle Courtyard', 349, 360, 102, 62, 'castle-courtyard', 400, 175),
    ],
    npcs: [
      { id: 'sage-mira', name: 'Sage Mira', pos: { x: 400, y: 192 }, radius: 16, dialogueId: 'sage-mira', color: '#9b5de5' },
    ],
  },
  'west-chamber': {
    id: 'west-chamber',
    name: 'West Chamber',
    bounds: { x: 30, y: 135, w: 740, h: 220 },
    spawn: { x: 175, y: 176 },
    props: [
      obstacle('round-table', 312, 199, 182, 69),
      obstacle('chairs', 337, 181, 131, 119),
    ],
    doors: [exit('to-hall', 'Great Hall', 151, 55, 48, 76, 'great-hall', 244, 191)],
    npcs: [],
  },
  'east-chamber': {
    id: 'east-chamber',
    name: 'East Chamber',
    bounds: { x: 30, y: 153, w: 740, h: 202 },
    spawn: { x: 655, y: 200 },
    props: [
      obstacle('seminar-table', 250, 224, 300, 73),
      obstacle('chairs', 281, 202, 236, 111),
    ],
    doors: [exit('to-hall', 'Great Hall', 630, 69, 50, 75, 'great-hall', 518, 205)],
    npcs: [],
  },
  'castle-courtyard': {
    id: 'castle-courtyard',
    name: 'Castle Courtyard',
    bounds: { x: 49, y: 124, w: 702, h: 322 },
    spawn: { x: 400, y: 175 },
    props: [
      ...[20, 710].map((x): PropDef => ({
        ...obstacle('blossom-' + x, x, 96, 70, 62), kind: 'tree', interactionId: 'courtyard-tree',
      })),
      { ...obstacle('courtyard-sign', 465, 133, 42, 54), kind: 'signboard', interactionId: 'courtyard-sign' },
      { ...obstacle('courtyard-chest', 455, 390, 42, 30), kind: 'chest', interactionId: 'courtyard-chest' },
    ],
    doors: [exit('to-hall', 'Castle Gate', 360, 45, 80, 82, 'great-hall', 400, 311)],
    npcs: [
      { id: 'captain-rowan', name: 'Captain Rowan', pos: { x: 400, y: 255 }, radius: 16, dialogueId: 'captain-rowan', color: '#d97736' },
    ],
  },
}
