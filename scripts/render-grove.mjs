// Deterministic native-pixel trees and meadow clumps. Run with Node and ImageMagick.
import { execFileSync } from 'node:child_process'
let seed = 482
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const N = 112
let buf
function p(x, y, c) {
  x = Math.round(x)
  y = Math.round(y)
  if (x >= 0 && x < N && y >= 0 && y < N) buf.writeUInt32BE(parseInt(c + 'ff', 16), (y * N + x) * 4)
}
function dab(x, y, r, h, c) {
  for (let j = -h; j <= h; j++)
    for (let i = -r; i <= r; i++) if ((i * i) / r / r + (j * j) / h / h <= 1) p(x + i, y + j, c)
}
function save(name) {
  execFileSync(
    'convert',
    ['-size', '112x112', '-depth', '8', 'rgba:-', '-define', 'webp:lossless=true', 'public/rpg/' + name + '.webp'],
    { input: buf },
  )
}
const leaves = ['212d40', '19403f', '265644', '45763d', '729837', 'a1bb3e', 'cbda4a', 'f7ed70', 'fff5ac']
for (let n = 0; n < 2; n++) {
  buf = Buffer.alloc(N * N * 4)
  for (let i = -2; i <= 2; i++)
    for (let j = 0; j < 44; j++) {
      const x = 56 + i * (j < 19 ? 10 - j * 0.42 : j > 31 ? (j - 27) * 0.82 : 2)
      const y = 103 - j + Math.abs(i) * 2
      dab(x, y, 5, 1, '302338')
      dab(x - 1, y, 4, 1, j % 15 > 9 ? '533443' : '62403c')
      dab(x - 4, y, 1, 1, j % 12 > 8 ? '956148' : 'cf8251')
    }
  for (let i = 0; i < 86; i++) {
    const a = i * 2.4,
      rad = Math.sqrt(1 - i / 86)
    const x = 56 + rad * 37 * Math.cos(a),
      y = 46 + rad * 26 * Math.sin(a) - i * 0.28
    const r = 8 + Math.floor(rand() * 8)
    const light = (53 - y) * 0.06 + (58 - x) * 0.035 + rand() * 1.8
    for (let k = 0; k < 210; k++) {
      const a = rand() * 6.28,
        d = Math.sqrt(rand())
      const dx = d * Math.cos(a),
        dy = d * Math.sin(a)
      const px = x + r * dx,
        py = y + r * dy * 0.82
      const f = Math.round(2.7 + light - dx * 1.65 - dy * 2.6 + rand() * 1.5 - d * d * 1.5)
      const color = (v) => leaves[Math.max(0, Math.min(8, f + v))]
      dab(px, py, 2, 2, color(-1))
      dab(px - 1, py - 1, 1, 1, color(0))
      if (rand() > 0.65) p(px - 1, py - 2, color(1))
    }
  }
  save('canopy' + n)
}
buf = Buffer.alloc(N * N * 4)
for (let i = 0; i < 440; i++) {
  const x = rand() * 110,
    y = 72 + i / 12,
    h = (10 + rand() * 18) * Math.min(1, x / 16, (110 - x) / 18)
  const dx = rand() * 7 - 4,
    f = Math.floor(rand() * 3)
  for (let j = 0; j < h; j++) {
    p(x + (dx * j) / h, y - j, leaves[f + 1 + Math.floor((j / h) * 4)])
    p(x - 1 + (dx * j) / h, y - j, leaves[f + Math.floor((j / h) * 4)])
  }
  if (rand() > 0.54) {
    for (let j = 0; j < 6; j++)
      dab(x + dx + j * 0.45, y - h - j, 1, 1, j < 2 ? 'd39941' : j < 4 ? 'ffda62' : 'fff4ad')
  }
}
save('field')
