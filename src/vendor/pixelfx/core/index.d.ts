export type Frame = { w: number; h: number; color: Uint32Array; light: Uint32Array }
export type Fx = { update(dt: number): void; draw(frame: Frame): void }
export function createFrame(w: number, h: number): Frame
export function clearFrame(frame: Frame): Frame
export function createFx(mod: unknown, options?: Record<string, unknown>): Fx
export function composite(frame: Frame, out: Uint8ClampedArray, bg?: null): Uint8ClampedArray
export const PAL: Record<'fire' | 'ice' | 'holy' | 'heal' | 'arcane' | 'shadow' | 'gold' | 'blood', string[]>
export function lerpPose<T>(a: T, b: T, u: number): T
export function posed(pose: object): { n: number; xs: Int16Array; ys: Int16Array; color: Uint32Array; x0: number; y0: number; x1: number; y1: number }
export function skeleton(pose: object): { joints: Record<'neck' | 'handN', [number, number, number]> }
