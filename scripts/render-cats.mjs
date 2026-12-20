// Offline orthographic sprite baker. Run from repo root with Node and ImageMagick.
// Local axes: X across the shoulders, Y height, Z forward. Z-buffer each
// ellipsoid at native pixel resolution for crisp silhouettes in every pose.
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
mkdirSync('public/rpg', { recursive: true })
const N = 56,
  W = 9 * N,
  H = 5 * N
const colors = [
  ['ff9744', 'b3522d', 'fff0c5', '46947a'],
  ['39374d', '221d34', 'fff9ed', 'ffc351'],
  ['99e95d', '448c53', 'e5ffa5', '5d409f'],
  ['fff0d7', 'df9964', 'fffaf2', '72c5db'],
  ['fff0da', '493846', 'fffaf0', '88ba5a'],
  ['b2b6d7', '65638c', 'fff3f2', '52aeec'],
  ['704940', '422b39', 'f7c384', '75edfa'],
  ['be9271', '694342', 'ffe9cc', '8bbc54'],
]
const ink = '221932',
  gold = 'ffbc48',
  silk = '743cd3',
  steel = '728abb',
  white = 'fff7dc'
function frame(sheet, skin, kit, row, col) {
  const depth = new Float32Array(N * N).fill(-100)
  const pix = new Uint32Array(N * N)
  const turn = [0, 0.62, 1.19, 2.31, Math.PI][row],
    c = Math.cos(turn),
    s = Math.sin(turn)
  const t = 0.3,
    u = Math.sqrt(1 - t * t)
  function ball(x, y, z, w, h, d, color, flat = false) {
    const cx = N / 2 + c * x + s * z,
      cy = 51 - u * y + t * (c * z - s * x)
    const cz = u * (c * z - s * x) + t * y
    const rx = Math.hypot(w * c, d * s),
      ry = Math.hypot(h * u, t * w * s, t * d * c)
    const ax = (-s * u) / w,
      ay = t / h,
      az = (c * u) / d,
      a = ax * ax + ay * ay + az * az
    for (let j = Math.max(0, Math.floor(cy - ry)); j < Math.min(N, cy + ry); j++)
      for (let i = Math.max(0, Math.floor(cx - rx)); i < Math.min(N, cx + rx); i++) {
        const dx = i + 0.5 - cx,
          dy = j + 0.5 - cy
        const bx = (c * dx - s * t * dy) / w,
          by = (-u * dy) / h,
          bz = (s * dx + c * t * dy) / d
        const b = bx * ax + by * ay + bz * az,
          det = b * b - a * (bx * bx + by * by + bz * bz - 1)
        if (det < 0) continue
        const l = (-b + Math.sqrt(det)) / a,
          k = j * N + i
        if (cz + l < depth[k]) continue
        const nx = bx + ax * l,
          ny = by + ay * l,
          nz = bz + az * l
        const shade = -0.48 * (nx * c + nz * s) + 0.78 * ny + 0.28 * (nz * c - nx * s)
        const f = flat
          ? 1
          : shade > 0.86
            ? 1.21
            : shade > 0.45
              ? 1.05
              : shade > 0.04
                ? 0.91
                : shade > -0.43
                  ? 0.72
                  : 0.52
        const hex = typeof color === 'function' ? color(nx, ny, nz) : color
        const rgb = parseInt(hex, 16)
        const channel = (n, v) => Math.min(255, Math.round(((rgb >> n) & 255) * f + v * Math.max(0, 1 - f)))
        pix[k] = (channel(16, 25) << 16) | (channel(8, 14) << 8) | channel(0, 51)
        depth[k] = cz + l
      }
  }
  const [fur, stripe, cream, iris] = colors[skin]
  const step = col ? ((col - 1) * Math.PI) / 4 : 0
  const swing = col ? Math.sin(step) : 0,
    rise = col ? Math.abs(Math.cos(step)) * 1.8 : 0
  const Y = 28 + rise,
    Z = col ? 1.4 : 0.4
  const armor = kit === 1,
    magic = kit === 2,
    collar = armor ? 'c0294c' : magic ? '37205e' : '239981'
  // A curling, ringed tail with a delayed counter-swing.
  for (let i = 0; i <= 13; i++) {
    const v = i / 13
    ball(
      (12 + 3 * swing) * Math.sin(v * 1.95),
      8 + v * v * (6 - swing * 2) + rise,
      -4 - 11 * v,
      2.35,
      2.4,
      2.35,
      i > 10 ? cream : i % 5 < 2 ? stripe : fur,
    )
  }
  for (const side of [-1, 1]) {
    const lift = col ? Math.max(0, Math.cos(step) * side) * 4 : 0
    ball(3.6 * side, 5 + lift, -1 + swing * side * 3, 2.8, 4, 3, armor ? '374163' : fur)
    ball(3.6 * side, 2.6 + lift, 1 + swing * side * 5, 3.1, 2.6, 4, armor ? steel : cream)
    if (armor) ball(3.6 * side, 4.8 + lift, swing * side * 4, 3.1, 1, 3.2, gold)
  }
  ball(0, 12 + rise, 0, 7.3, 9, 6.3, (x, y, z) => (z > 0.34 ? cream : fur))
  if (armor) {
    ball(0, 12 + rise, 0, 8, 8.2, 7, (_, y) => (y < -0.15 ? '394665' : steel))
    ball(0, 11 + rise, 0, 8.2, 1.5, 7.3, gold)
    ball(0, 14 + rise, 6, 4.3, 4, 1.7, 'b5ecfa')
    ball(0, 14 + rise, 7.6, 1.7, 2.3, 1.1, gold)
  }
  if (magic) {
    for (let i = 0; i < 12; i++)
      ball(0, 6 + i + rise, -1 + i / 12, 10.4 - i * 0.36, 1.9, 8 - i * 0.18, (x, y, z) =>
        i === 1 || i === 7 || (Math.abs(x) < 0.09 && z > 0) ? gold : Math.abs(x) < 0.46 ? '482085' : silk,
      )
  }
  if (!magic) {
    for (let i = 0; i < 11; i++)
      ball(-swing * i * 0.25, 18 - i + rise, -5 - i * 0.43, 6 + i * 0.28, 1.5, 1.4, i === 10 ? gold : collar)
  }
  for (const side of [-1, 1]) {
    const z = -side * swing * 5
    ball(side * 7.4, 13 + rise, z / 2, 2.9, 4.6, 3.3, magic ? silk : armor ? '384366' : fur)
    ball(side * 8.2, 10 + rise + Math.abs(z) * 0.4, z + 1, 2.8, 3, 3, armor ? steel : cream)
    if (armor) {
      ball(side * 8, 15 + rise, 0, 4.5, 4.2, 5, (_, y) => (y < -0.35 ? gold : y > 0.42 ? 'cfe8ff' : steel))
      ball(side * 8, 15 + rise, 4.8, 1.3, 1.4, 0.8, gold)
    }
  }
  ball(0, 18 + rise, 0, 8.9, 3, 7.6, collar)
  ball(0, 17 + rise, 7.6, 2.8, 2.9, 1.6, gold)
  ball(0, 17 + rise, 9, 1.4, 1.8, 0.9, magic ? '5ffffd' : 'ffe599', true)
  // Face markings are evaluated in head space, including around the back.
  ball(0, Y, Z, 13.5, 10.7, 10.6, (x, y, z) => {
    if (skin === 4) return x < -0.3 && y > -0.18 ? stripe : x > 0.3 && y > 0.08 ? 'f78d42' : fur
    if (skin === 1) return (z > 0 && y < 0.45 - Math.abs(x) * 1.9) || y < -0.61 ? cream : fur
    if (z > 0.4 && y < -0.15 - Math.abs(x) * 0.55) return cream
    if (y > 0.38 + Math.abs(x) * 0.5 && Math.abs(x) < 0.41 && Math.cos(x * 25) > 0.15) return stripe
    if (Math.abs(x) > 0.78 && y < 0.23 && y > -0.31 && Math.sin(24 * y) > 0) return stripe
    return fur
  })
  for (const side of [-1, 1]) {
    for (let j = 0; j < 9; j++) {
      const x = side * (7.7 + 0.42 * j)
      ball(x, Y + 6 + j, Z - 1, 5.2 - j * 0.46, 1.7, 4.8 - j * 0.39, (x, y, z) =>
        z > 0.65 && j < 6 && j > 0 ? 'ff9e99' : j > 5 ? stripe : fur,
      )
    }
    const x = side * 5.7
    ball(x, Y + 0.45, Z + 9.6, 2.5, 3.35, 1.6, ink, true)
    ball(x, Y - 0.65, Z + 10.46, 1.9, 1.8, 0.8, iris, true)
    ball(x, Y + 0.5, Z + 10.76, 1.22, 2.25, 0.7, ink, true)
    ball(x - 0.62, Y + 1.95, Z + 11.4, 1.05, 1.13, 0.61, 'ffffff', true)
    ball(x * 1.58, Y - 2.45, Z + 7.9, 1.85, 0.85, 0.95, 'fa8984', true)
    ball(side * 1.65, Y - 2.9, Z + 10.05, 2.55, 2.1, 1.6, cream)
    ball(side * 1.1, Y - 3.65, Z + 11.55, 1.04, 0.58, 0.5, ink, true)
  }
  ball(0, Y - 2.1, Z + 11.55, 1.4, 1, 0.9, '753344', true)
  if (armor) {
    ball(0, Y + 8, Z, 12, 2.3, 9.5, (x, y, z) => (Math.abs(y) < 0.34 ? gold : steel))
    ball(0, Y + 8, Z + 9, 3.2, 3.35, 1.7, gold)
    ball(0, Y + 8, Z + 10, 1.9, 2.2, 1.2, 'db2441')
  } else if (magic) {
    ball(0, Y + 8, Z - 1, 17, 1.75, 13.4, (_, y) => (Math.abs(y) < 0.26 ? gold : '392765'))
    for (let i = 0; i < 14; i++)
      ball(
        -i * i * 0.045,
        Y + 9 + i * 0.78,
        Z - 2 - i * 0.25,
        11 - i * 0.69,
        1.8,
        9 - i * 0.55,
        i === 2 || i === 3 ? gold : silk,
      )
    ball(-9, Y + 18, Z - 6, 2.2, 2.2, 2.2, gold)
    ball(0, Y + 10, Z + 6.7, 2.2, 2.4, 1.5, '52ecff')
  }
  for (let k = 0; k < N * N; k++) {
    let v = pix[k]
    if (!v) {
      if (![1, -1, N, -N].some((l) => pix[k + l])) continue
      v = 0x251833
    } else if ([1, -1, N, -N].some((l) => depth[k + l] - depth[k] > 4.8)) {
      v = ((v & 0xfefefe) >> 1) + 0x120c1c
    }
    const index = 4 * ((row * N + Math.floor(k / N)) * W + col * N + (k % N))
    sheet.writeUInt32BE(v * 256 + 255, index)
  }
}
for (let skin = 0; skin < 8; skin++) {
  const sheet = Buffer.alloc(W * H * 4 * 3)
  for (let kit = 0; kit < 3; kit++)
    for (let row = 0; row < 5; row++)
      for (let col = 0; col < 9; col++) frame(sheet.subarray(kit * W * H * 4), skin, kit, row, col)
  execFileSync(
    'convert',
    [
      '-size',
      W + 'x' + 3 * H,
      '-depth',
      '8',
      'rgba:-',
      '-define',
      'webp:lossless=true',
      'public/rpg/cat' + skin + '.webp',
    ],
    { input: sheet },
  )
}
