// Skill art drawn by the PixelFX modules in ../vendor/pixelfx, baked to a sprite strip on first use.
import { clearFrame, composite, createFrame, createFx, PAL } from '../vendor/pixelfx/core/index.js'

const mods = import.meta.glob<{ meta: { size: [number, number]; origin: [number, number]; duration: number; loop?: boolean } }>(
  '../vendor/pixelfx/fx/*/[!_]*.js', { eager: true })

// name: [effect, palette]
const ART = {
  'blade-void': ['melee/scythe-reap', PAL.arcane],
  'blade-sun': ['holy/sunburst', PAL.holy],
  'blade-ember': ['fire/flame-pillar', PAL.fire],
  'staff-void': ['arcane/star-fall', PAL.arcane],
  'staff-sun': ['arcane/arcane-orb', PAL.gold],
  'staff-frost': ['ice/blizzard-vortex', PAL.ice],
  'shield-void': ['shadow/void-orb', PAL.arcane],
  'shield-wing': ['holy/feather-burst', PAL.gold],
  'shield-ember': ['fire/fire-ring', PAL.fire],
  'book-0-cast': ['holy/divine-shield', PAL.ice],
  'book-0-heal': ['holy/heal-aoe', PAL.ice],
  'book-1-cast': ['holy/smite', PAL.holy],
  'book-1-heal': ['holy/heal-aoe', PAL.holy],
  'book-2-cast': ['holy/holy-pillar', PAL.holy],
  'book-2-heal': ['nature/healing-bloom', undefined],
  'book-3-cast': ['arcane/time-stop', PAL.gold],
  'book-3-heal': ['arcane/magic-circle-cast', PAL.arcane],
  slash: ['melee/sword-slash', PAL.arcane],
  // The Fighter's three-hit combo.
  'combo-1': ['melee/sword-slash', PAL.blood],
  'combo-2': ['melee/double-slash', PAL.blood],
  'combo-3': ['melee/spin-slash', PAL.blood],
} as const
export type ArtName = keyof typeof ART
export const isArt = (name: string): name is ArtName => name in ART

export type Strip = { url: string; frames: number; w: number; h: number; px: number; py: number }
const FRAMES = 20
const cache = new Map<ArtName, Strip>()

export function strip(name: ArtName): Strip {
  const hit = cache.get(name)
  if (hit) return hit
  const [id, palette] = ART[name]
  const mod = mods[`../vendor/pixelfx/fx/${id}.js`]
  const { size: [W, H], origin: [x, y], duration, loop } = mod.meta
  const fx = createFx(mod, { x, y, ...(palette && { palette }) })
  const frame = createFrame(W, H)
  // A loop is already going when it appears; a one-shot starts from nothing.
  if (loop) fx.update(duration * .5)
  const shots: ImageData[] = []
  let left = W, top = H, right = 0, bottom = 0
  for (let n = 0; n < FRAMES; n++) {
    fx.update(duration / (FRAMES + 1))
    clearFrame(frame)
    fx.draw(frame)
    const shot = new ImageData(W, H)
    composite(frame, shot.data, null)
    shots.push(shot)
    // Trim to what is visible, ignoring the faintest glow.
    for (let i = 3; i < shot.data.length; i += 4) if (shot.data[i] > 24) {
      const px = (i >> 2) % W, py = Math.floor((i >> 2) / W)
      left = Math.min(left, px); right = Math.max(right, px + 1)
      top = Math.min(top, py); bottom = Math.max(bottom, py + 1)
    }
  }
  const w = Math.max(1, right - left), h = Math.max(1, bottom - top)
  const canvas = document.createElement('canvas')
  canvas.width = w * FRAMES
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  shots.forEach((shot, n) => ctx.putImageData(shot, n * w - left, -top, left, top, w, h))
  const made = { url: canvas.toDataURL(), frames: FRAMES, w, h, px: x - left, py: y - top }
  cache.set(name, made)
  return made
}

/** Bake everything ahead of the first fight, one per idle slot. */
export function preloadArt() {
  const queue = Object.keys(ART) as ArtName[]
  const next = () => { const name = queue.pop(); if (name) { strip(name); setTimeout(next, 60) } }
  setTimeout(next, 800)
}
