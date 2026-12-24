// The body a cat grows while it swings: PixelFX's posable skeleton without its head, in armour colours.
import { posed, skeleton } from '../vendor/pixelfx/core/index.js'
import type { Pose } from './combo'

// The skeleton's grey tones, swapped for the cat's armour. Packed as 0xAABBGGRR.
const abgr = (hex: string) => (0xff000000 | parseInt(hex.slice(5, 7) + hex.slice(3, 5) + hex.slice(1, 3), 16)) >>> 0
const ARMOUR = new Map(([
  ['#e4e6ec', '#eef3ff'], ['#b6b9c3', '#a9bde6'], ['#868995', '#6d80b4'], ['#5c5e6a', '#47578a'],
  ['#6e707c', '#565f8c'], ['#4b4d58', '#3a4068'], ['#34353f', '#2a2c4c'], ['#f53cd1', '#ffd45c'],
] as const).map(([from, to]) => [abgr(from), abgr(to)]))

export type Body = { url: string; x: number; y: number; w: number; h: number; hand: [number, number]; neck: [number, number] }
const cache = new Map<string, Omit<Body, 'hand' | 'neck'>>()

/** The body in this pose, in the skeleton's pixels with the feet at 0,0 and facing right. */
export function catBody(pose: Pose): Body {
  const q = { ...pose, weapon: undefined, headless: true }
  const { joints } = skeleton(q)
  const r = posed(q)
  const key = `${r.x0},${r.y0},${r.n},` + Array.from(r.xs.subarray(0, r.n), (x, i) => x * 64 + r.ys[i] + r.color[i]).reduce((a, v) => (a * 31 + v) | 0, 0)
  let drawn = cache.get(key)
  if (!drawn) {
    const w = r.x1 - r.x0 + 1, h = r.y1 - r.y0 + 1
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')!
    const image = ctx.createImageData(w, h), pixels = new Uint32Array(image.data.buffer)
    for (let i = 0; i < r.n; i++) pixels[(r.ys[i] - r.y0) * w + r.xs[i] - r.x0] = ARMOUR.get(r.color[i] >>> 0) ?? r.color[i]
    ctx.putImageData(image, 0, 0)
    if (cache.size > 300) cache.clear()
    cache.set(key, drawn = { url: canvas.toDataURL(), x: r.x0, y: r.y0, w, h })
  }
  const at = (j: [number, number, number]): [number, number] => [j[0], j[1]]
  return { ...drawn, hand: at(joints.handN), neck: at(joints.neck) }
}
