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
  to: { roomId: string; spawn: Vec }
}

export type PropKind = 'scenery' | 'tree' | 'signboard' | 'chest'

export interface PropDef {
  id: string
  kind: PropKind
  rect: Rect
  solid: boolean
  color?: string
}

export interface RoomDef {
  id: string
  name: string
  cameraLift?: number
  /** Terrain and camera extents for maps larger than the standard scene. */
  cameraBounds?: Rect
  bounds: Rect
  spawn: Vec
  props: PropDef[]
  doors: DoorDef[]
}

export interface PlayerState {
  x: number
  y: number
  dir: Vec
}

export interface Nearby {
  kind: 'door' | 'quest'
  id: string
  label: string
}

