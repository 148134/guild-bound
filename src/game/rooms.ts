import type { PropDef, Rect, RoomDef } from './types'

export const START_ROOM_ID = 'great-hall'

/** Walkable area for the player's center-of-mass (walls take up the rest). */
const BOUNDS: Rect = { x: 30, y: 90, w: 740, h: 380 }

const pillar = (id: string, cx: number, cy: number): PropDef => ({
  id,
  kind: 'pillar',
  rect: { x: cx - 16, y: cy - 16, w: 32, h: 32 },
  solid: false,
})

const torch = (id: string, cx: number): PropDef => ({
  id,
  kind: 'torch',
  rect: { x: cx - 5, y: 40, w: 10, h: 18 },
  solid: false,
})

const tree = (id: string, cx: number, cy: number): PropDef => ({
  id,
  kind: 'tree',
  rect: { x: cx - 24, y: cy - 34, w: 48, h: 68 },
  solid: false,
  interactionId: 'courtyard-tree',
})

const bush = (id: string, cx: number, cy: number): PropDef => ({
  id,
  kind: 'bush',
  rect: { x: cx - 22, y: cy - 16, w: 44, h: 32 },
  solid: false,
})

const rock = (id: string, cx: number, cy: number): PropDef => ({
  id,
  kind: 'rock',
  rect: { x: cx - 15, y: cy - 11, w: 30, h: 22 },
  solid: false,
})

export const rooms: Record<string, RoomDef> = {
  'great-hall': {
    id: 'great-hall',
    name: 'Great Hall',
    floorColor: '#3b3f5c',
    floorLine: '#4a4f73',
    wallColor: '#23264a',
    bounds: BOUNDS,
    spawn: { x: 400, y: 430 },
    showSpawnPad: true,
    props: [
      { id: 'rug', kind: 'rug', rect: { x: 340, y: 90, w: 120, h: 380 }, solid: false, color: '#8e2a3f' },
      { id: 'banner', kind: 'banner', rect: { x: 370, y: 8, w: 60, h: 74 }, solid: false, color: '#c0392b' },
      torch('torch-w1', 95),
      torch('torch-w2', 205),
      torch('torch-e1', 595),
      torch('torch-e2', 705),
      pillar('pillar-1', 190, 250),
      pillar('pillar-2', 610, 250),
      pillar('pillar-3', 190, 390),
      pillar('pillar-4', 610, 390),
    ],
    doors: [
      {
        id: 'to-west',
        label: 'West Chamber',
        rect: { x: 110, y: 15, w: 80, h: 75 },
        to: { roomId: 'west-chamber', spawn: { x: 150, y: 130 } },
      },
      {
        id: 'to-east',
        label: 'East Chamber',
        rect: { x: 610, y: 15, w: 80, h: 75 },
        to: { roomId: 'east-chamber', spawn: { x: 650, y: 130 } },
      },
      {
        id: 'to-courtyard',
        label: 'Castle Courtyard',
        rect: { x: 360, y: 420, w: 80, h: 50 },
        to: { roomId: 'castle-courtyard', spawn: { x: 400, y: 125 } },
      },
    ],
    npcs: [
      {
        id: 'sage-mira',
        name: 'Sage Mira',
        pos: { x: 400, y: 210 },
        radius: 16,
        dialogueId: 'sage-mira',
        color: '#9b5de5',
      },
    ],
  },

  'west-chamber': {
    id: 'west-chamber',
    name: 'West Chamber',
    floorColor: '#2f4a4a',
    floorLine: '#3b5d5d',
    wallColor: '#1c3333',
    bounds: BOUNDS,
    spawn: { x: 150, y: 130 },
    props: [
      { id: 'rug', kind: 'rug', rect: { x: 270, y: 190, w: 260, h: 170 }, solid: false, color: '#2e6f6f' },
      { id: 'shelf', kind: 'shelf', rect: { x: 300, y: 12, w: 200, h: 68 }, solid: false },
      torch('torch-1', 250),
      torch('torch-2', 550),
      { id: 'table', kind: 'table', rect: { x: 330, y: 240, w: 140, h: 70 }, solid: true },
      pillar('pillar-1', 120, 380),
      pillar('pillar-2', 680, 380),
    ],
    doors: [
      {
        id: 'to-hall',
        label: 'Great Hall',
        rect: { x: 110, y: 15, w: 80, h: 75 },
        to: { roomId: 'great-hall', spawn: { x: 150, y: 130 } },
      },
    ],
    npcs: [],
  },

  'east-chamber': {
    id: 'east-chamber',
    name: 'East Chamber',
    floorColor: '#4f3b3b',
    floorLine: '#634a4a',
    wallColor: '#331f1f',
    bounds: BOUNDS,
    spawn: { x: 650, y: 130 },
    props: [
      { id: 'rug', kind: 'rug', rect: { x: 250, y: 250, w: 300, h: 160 }, solid: false, color: '#7a5a1f' },
      { id: 'shelf', kind: 'shelf', rect: { x: 300, y: 12, w: 200, h: 68 }, solid: false },
      torch('torch-1', 250),
      torch('torch-2', 550),
      { id: 'table-1', kind: 'table', rect: { x: 290, y: 290, w: 100, h: 60 }, solid: true },
      { id: 'table-2', kind: 'table', rect: { x: 410, y: 290, w: 100, h: 60 }, solid: true },
      pillar('pillar-1', 120, 250),
      pillar('pillar-2', 680, 400),
    ],
    doors: [
      {
        id: 'to-hall',
        label: 'Great Hall',
        rect: { x: 610, y: 15, w: 80, h: 75 },
        to: { roomId: 'great-hall', spawn: { x: 650, y: 130 } },
      },
    ],
    npcs: [],
  },

  'castle-courtyard': {
    id: 'castle-courtyard',
    name: 'Castle Courtyard',
    floorColor: '#56864a',
    floorLine: '#659653',
    wallColor: '#315b35',
    outside: true,
    bounds: BOUNDS,
    spawn: { x: 400, y: 125 },
    props: [
      { id: 'main-path', kind: 'path', rect: { x: 350, y: 12, w: 100, h: 458 }, solid: false, color: '#b9a27a' },
      { id: 'cross-path', kind: 'path', rect: { x: 30, y: 300, w: 740, h: 65 }, solid: false, color: '#b9a27a' },
      tree('tree-nw', 105, 155),
      tree('tree-ne', 695, 155),
      tree('tree-sw', 105, 405),
      tree('tree-se', 695, 405),
      tree('tree-mid-left', 245, 205),
      tree('tree-mid-right', 555, 205),
      { id: 'courtyard-sign', kind: 'signboard', rect: { x: 465, y: 125, w: 42, h: 54 }, solid: true, interactionId: 'courtyard-sign' },
      { id: 'courtyard-chest', kind: 'chest', rect: { x: 455, y: 390, w: 42, h: 30 }, solid: true, interactionId: 'courtyard-chest' },
      bush('bush-west-1', 205, 325),
      bush('bush-west-2', 275, 385),
      bush('bush-east-1', 595, 325),
      bush('bush-east-2', 525, 385),
      rock('rock-1', 170, 245),
      rock('rock-2', 635, 245),
      rock('rock-3', 310, 115),
      rock('rock-4', 490, 115),
    ],
    doors: [
      {
        id: 'to-hall',
        label: 'Castle Gate',
        rect: { x: 360, y: 15, w: 80, h: 75 },
        to: { roomId: 'great-hall', spawn: { x: 400, y: 400 } },
      },
    ],
    npcs: [
      {
        id: 'captain-rowan',
        name: 'Captain Rowan',
        pos: { x: 400, y: 255 },
        radius: 16,
        dialogueId: 'captain-rowan',
        color: '#d97736',
      },
    ],
  },
}
