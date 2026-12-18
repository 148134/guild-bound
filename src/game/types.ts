export interface Vec {
  x: number
  y: number
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface DoorDef {
  id: string
  label: string
  rect: Rect
  to: { roomId: string; spawn: Vec }
}

export interface NpcDef {
  id: string
  name: string
  pos: Vec
  radius: number
  dialogueId: string
  color: string
}

export type PropKind = 'pillar' | 'table' | 'rug' | 'banner' | 'shelf' | 'torch' | 'tree' | 'bush' | 'rock' | 'path' | 'signboard' | 'chest'

export interface PropDef {
  id: string
  kind: PropKind
  rect: Rect
  solid: boolean
  color?: string
  interactionId?: string
}

export interface RoomDef {
  id: string
  name: string
  floorColor: string
  floorLine: string
  wallColor: string
  bounds: Rect
  spawn: Vec
  showSpawnPad?: boolean
  outside?: boolean
  props: PropDef[]
  doors: DoorDef[]
  npcs: NpcDef[]
}

export interface PlayerState {
  x: number
  y: number
  dir: Vec
}

export interface Nearby {
  kind: 'door' | 'npc' | 'prop'
  id: string
  label: string
}

export interface DialogueChoice {
  label: string
  /** Id of the next node, or null to end the conversation. */
  next: string | null
}

export interface DialogueNode {
  speaker: string
  text: string
  choices: DialogueChoice[]
}

export type DialogueTree = Record<string, DialogueNode>

export interface ActiveDialogue {
  dialogueId: string
  nodeId: string
}
