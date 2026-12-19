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

export type DoorDef = {
  id: string
  label: string
  rect: Rect
} & ({ kind?: 'room'; to: { roomId: string; spawn: Vec } } | { kind: 'classrooms' })

export interface NpcDef {
  id: string
  name: string
  pos: Vec
  radius: number
  dialogueId: string
  color: string
  skin?: number
}

export type PropKind = 'scenery' | 'tree' | 'signboard' | 'chest'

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
  cameraZoom?: number
  cameraLift?: number
  /** Optional camera limits for a photo that does not span the entire world. */
  cameraBounds?: Rect
  bounds: Rect
  spawn: Vec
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
  kind: 'door' | 'npc' | 'prop' | 'quest'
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
