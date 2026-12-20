// Original looping scores. Run from the repository root with Node + FFmpeg.
// Notes ring across the loop point. Keep the game light by rendering offline.
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
mkdirSync('public/music', { recursive: true })
const hz = 32000,
  tau = Math.PI * 2
const { sin, exp, min, max, tanh } = Math
let seed = 217
const noise = () => (seed = (seed * 16807) % 2147483647) / 1073741824 - 1
const midi = (n) => 440 * 2 ** ((n - 69) / 12)

function score(bpm, bars) {
  const beat = 60 / bpm,
    N = Math.round(hz * bars * 4 * beat)
  const left = new Float32Array(N),
    right = new Float32Array(N)
  // Attack and release in seconds. Gate time in beats.
  function play(at, note, len, amp, pan, attack, release, wave) {
    const start = Math.round(at * beat * hz),
      hold = len * beat,
      k = midi(note) * tau
    const l = Math.sqrt(1 - pan) * amp,
      r = Math.sqrt(1 + pan) * amp
    for (let i = 0; i < (hold + release) * hz; i++) {
      const t = i / hz
      const env = min(1, t / attack) * max(0, 1 - max(0, t - hold) / release) ** 2
      const v = wave(t, k * t) * env,
        j = (start + i + N) % N
      left[j] += l * v
      right[j] += r * v
    }
  }
  function chime(at, n, len, v, pan = 0) {
    play(
      at,
      n,
      len,
      v,
      pan,
      0.005,
      1.1,
      (t, x) =>
        exp(-2 * t) *
        (sin(x + 0.34 * exp(-8 * t) * sin(x * 2)) +
          0.46 * sin(x * 2.003) * exp(-3 * t) +
          0.17 * sin(x * 4.01) * exp(-7 * t) +
          0.09 * sin(x * 6.88) * exp(-11 * t)),
    )
  }
  function harp(at, n, v, pan) {
    play(
      at,
      n,
      0.82,
      v,
      pan,
      0.008,
      0.75,
      (t, x) =>
        exp(-2.75 * t) *
        (sin(x) +
          0.41 * sin(2.002 * x) +
          0.22 * sin(3 * x) +
          0.15 * sin(4.01 * x) * exp(-11 * t) +
          noise() * 0.06 * exp(-40 * t)),
    )
  }
  function flute(at, n, len, v, pan) {
    let air = 0
    play(at, n, len, v, pan, 0.076, 0.22, (t, x) => {
      air = 0.84 * air + 0.16 * noise()
      const p = x + 0.16 * sin(t * 32) * min(1, t * 3) + 0.42 * exp(-25 * t)
      return (sin(p) + 0.19 * sin(2 * p) + 0.13 * sin(3 * p) + air * 0.22) * (0.82 + 0.1 * sin(29 * t))
    })
  }
  function strings(at, n, len, v, pan, short = false) {
    play(at, n, len, v, pan, short ? 0.016 : 0.33, short ? 0.11 : 1, (t, x) => {
      const p = x + 0.12 * sin(31 * t)
      return (
        ((sin(p) +
          sin(x * 1.004 + 1) +
          sin(x * 0.994) +
          0.47 * sin(2 * p) +
          0.34 * sin(3 * x * 1.002) +
          0.26 * sin(4 * p) +
          0.17 * sin(6 * x * 0.996)) *
          (short ? exp(-t * 6) : 0.8)) /
        2
      )
    })
  }
  function bass(at, n, len, v, grit = 0) {
    play(
      at,
      n,
      len,
      v,
      0,
      0.009,
      0.14,
      (t, x) => tanh((sin(x) + 0.44 * sin(x * 2) + grit * 0.52 * sin(x * 3.002)) * (1 + grit)) * exp(-0.44 * t),
    )
  }
  function horn(at, n, len, v, pan) {
    play(at, n, len, v, pan, 0.045, 0.11, (t, x) => {
      const p = x + 0.12 * sin(30 * t) + 0.8 * exp(-t * 25)
      return (
        0.55 *
        (tanh(2.2 * sin(p) + 0.95 * sin(p * 2)) +
          0.38 * sin(2 * p) +
          0.33 * sin(3 * p) +
          0.22 * sin(4 * p) +
          0.14 * sin(6 * p) +
          0.42 * sin(1.005 * x))
      )
    })
  }
  function drum(at, v, kind, pan = 0) {
    let low = 0,
      last = 0
    const cym = kind === 'hat' || kind === 'crash'
    play(at, 36, 0.02, v, pan, 0.0015, kind === 'crash' ? 1.9 : kind === 'hat' ? 0.11 : 0.55, (t, x) => {
      const w = noise(),
        hi = w - last
      last = w
      low += 0.4 * (w - low)
      if (cym) return hi * 0.42 * exp(-t * (kind === 'hat' ? 35 : 2.1))
      if (kind === 'snare')
        return (0.55 * w + 0.4 * low) * exp(-13 * t) + 0.6 * sin(2.89 * x + 2 * sin(35 * t)) * exp(-22 * t)
      const p = x * (kind === 'tom' ? 1.43 : 0.83) + 16 * (1 - exp(-t * 45))
      return (0.91 * sin(p) + 0.28 * sin(2.01 * p) + low * 0.23) * exp(-7 * t) + w * 0.38 * exp(-90 * t)
    })
  }
  function exportTrack(name) {
    const mix = new Float32Array(2 * N)
    for (let j = 0; j < N; j++) {
      for (const side of [0, 1]) {
        const dry = side ? left : right,
          other = side ? right : left
        let v = dry[j]
        for (const [i, lag] of [39, 53, 82, 121, 169, 240, 335, 481, 652, 845, 1096].entries()) {
          const p = (j + N - Math.round(((lag + side * (i % 2 ? 12 : -7)) * hz) / 1000)) % N
          v += (i % 2 ? dry : other)[p] * (0.155 * Math.exp(-lag / 415))
        }
        mix[j * 2 + side] = 0.93 * tanh(v * 1.8)
      }
    }
    execFileSync(
      'ffmpeg',
      [
        '-loglevel',
        'error',
        '-y',
        '-f',
        'f32le',
        '-ar',
        String(hz),
        '-ac',
        '2',
        '-i',
        'pipe:0',
        '-af',
        'highpass=f=34,lowpass=f=12500',
        '-c:a',
        'libmp3lame',
        '-b:a',
        '80k',
        'public/music/' + name + '.mp3',
      ],
      { input: Buffer.from(mix.buffer) },
    )
  }
  return { bass, chime, flute, harp, horn, strings, drum, exportTrack }
}

// Daylight. D major, 24 bars. A plucked ostinato under three variations
// of a pentatonic melody, with a flute answer in the middle eight.
function daylight() {
  const { bass, chime, flute, harp, strings, drum, exportTrack } = score(80, 24)
  const changes = [
    [38, 57, 62, 66, 69, 76],
    [33, 57, 61, 64, 71, 76],
    [35, 54, 59, 62, 69, 74],
    [30, 54, 57, 61, 66, 69],
    [31, 55, 59, 62, 66, 69],
    [38, 57, 62, 66, 69, 73],
    [40, 55, 59, 64, 67, 71],
    [33, 57, 62, 64, 69, 71],
    [35, 54, 59, 62, 66, 73],
    [42, 57, 61, 66, 69, 73],
    [31, 55, 59, 62, 66, 71],
    [38, 57, 62, 66, 69, 74],
    [40, 55, 59, 62, 64, 71],
    [35, 54, 59, 62, 66, 69],
    [31, 55, 59, 62, 66, 71],
    [33, 57, 61, 64, 69, 76],
  ]
  const tune = [
    [
      [0, 78, 1],
      [1, 76, 0.5],
      [1.5, 74, 1.35],
      [3, 69, 0.5],
      [3.5, 71, 0.5],
    ],
    [
      [0, 73, 1.5],
      [2, 76, 1.2],
    ],
    [
      [0.5, 71, 0.5],
      [1, 74, 0.8],
      [2, 78, 1],
      [3, 81, 0.85],
    ],
    [
      [0, 78, 2],
      [3, 76, 0.5],
    ],
    [
      [0, 74, 0.85],
      [1, 71, 0.5],
      [1.5, 69, 1],
      [3, 66, 0.8],
    ],
    [
      [0, 69, 2],
      [2.5, 74, 0.75],
      [3.5, 76, 0.5],
    ],
    [
      [0, 79, 1.5],
      [1.5, 78, 0.5],
      [2, 76, 1],
      [3, 71, 0.55],
    ],
    [
      [0, 69, 1.6],
      [2.75, 73, 0.45],
      [3.5, 76, 0.4],
    ],
    [
      [0, 78, 1],
      [1.5, 81, 0.5],
      [2, 83, 1.5],
    ],
    [
      [0, 81, 1.5],
      [2, 78, 0.55],
      [3, 76, 0.65],
    ],
    [
      [0, 74, 1.6],
      [2, 71, 1],
      [3, 69, 0.55],
    ],
    [
      [0, 66, 1.3],
      [2, 69, 0.6],
      [2.75, 74, 1],
    ],
    [
      [0, 76, 0.8],
      [1, 79, 1.4],
      [2.5, 78, 0.5],
      [3, 76, 0.6],
    ],
    [
      [0, 74, 1],
      [1, 73, 0.4],
      [1.5, 71, 1.3],
    ],
    [
      [0.5, 69, 0.45],
      [1, 71, 1.2],
      [2.5, 74, 0.55],
      [3, 78, 0.55],
    ],
    [
      [0, 76, 2],
      [2.75, 73, 0.5],
      [3.5, 69, 0.4],
    ],
  ]
  for (let bar = 0; bar < 24; bar++) {
    const i = bar % 16,
      t = 4 * bar,
      chord = changes[i]
    bass(t, chord[0], 2.4, 0.102)
    bass(t + 2.55, chord[0] + 12, 1.05, 0.045)
    for (let j = 1; j <= 4; j++) strings(t - 0.12, chord[j], 3.64, 0.027, j % 2 ? 0.55 : -0.55)
    const arp = bar % 2 ? [1, 3, 4, 2, 3, 5, 4, 2] : [1, 2, 3, 4, 5, 3, 2, 4]
    arp.forEach((k, j) =>
      harp(t + 0.5 * j + (j % 2) * 0.046, chord[k], j % 4 === 0 ? 0.083 : 0.052, 0.42 * Math.cos(j * 2)),
    )
    for (const [offset, n, len] of tune[i]) {
      if (bar >= 8 && bar < 16) flute(t + offset, n, len * 0.92, 0.094, -0.25)
      else chime(t + offset, n, len, 0.113, -0.13)
      if (bar > 15 && len >= 1) flute(t + offset + 0.062, n - 12, len * 0.91, 0.063, 0.3)
    }
    if (bar > 3 && bar < 22) {
      drum(t, 0.055, 'kick')
      drum(t + 2.5, 0.04, 'kick')
      drum(t + 1.52, 0.026, 'hat', -0.25)
      drum(t + 3.55, 0.031, 'hat', 0.24)
    }
    if (i % 4 === 3) chime(t + 2, chord[4] + 12, 1, 0.041, 0.6)
  }
  exportTrack('daylight')
}

// Last bell. F-sharp minor, 32 bars. An escalating 3+3+2 rhythm, then
// a half-time break and a final horn/strings exchange.
function lastBell() {
  const { bass, chime, horn, strings, drum, exportTrack } = score(150, 32)
  const chords = [
    [30, 54, 57, 61],
    [26, 50, 54, 57],
    [33, 52, 57, 61],
    [28, 52, 56, 59],
    [30, 54, 57, 61],
    [26, 50, 54, 57],
    [35, 54, 59, 62],
    [25, 53, 56, 61],
    [26, 50, 54, 57],
    [28, 52, 56, 59],
    [30, 54, 57, 61],
    [33, 52, 57, 61],
    [26, 50, 54, 57],
    [35, 54, 59, 62],
    [25, 53, 56, 61],
    [25, 53, 56, 61],
  ]
  const line = [
    [
      [0, 66, 1.35],
      [1.5, 69, 0.42],
      [2, 73, 1.3],
      [3.5, 71, 0.45],
    ],
    [
      [0, 69, 1.35],
      [1.5, 66, 0.46],
      [2, 62, 0.85],
      [3, 64, 0.86],
    ],
    [
      [0, 69, 1.4],
      [1.5, 73, 0.43],
      [2, 76, 1.9],
    ],
    [
      [0, 71, 1.5],
      [1.5, 68, 0.4],
      [2, 64, 0.9],
      [3, 68, 0.87],
    ],
    [
      [0, 66, 0.9],
      [1, 73, 0.44],
      [1.5, 78, 1.15],
      [3, 76, 0.8],
    ],
    [
      [0, 74, 1.3],
      [1.5, 73, 0.47],
      [2, 69, 1.8],
    ],
    [
      [0, 71, 0.85],
      [1, 74, 0.9],
      [2, 78, 1.3],
      [3.5, 74, 0.44],
    ],
    [
      [0, 73, 1.8],
      [2, 68, 0.8],
      [3, 65, 0.85],
    ],
    [
      [0, 74, 1.3],
      [1.5, 73, 0.44],
      [2, 69, 0.7],
      [3, 66, 0.89],
    ],
    [
      [0, 71, 0.85],
      [1, 76, 0.9],
      [2, 80, 1.5],
    ],
    [
      [0, 81, 1.8],
      [2, 78, 0.95],
      [3, 73, 0.9],
    ],
    [
      [0, 76, 1.32],
      [1.5, 73, 0.4],
      [2, 69, 1.8],
    ],
    [
      [0, 74, 1.3],
      [1.5, 73, 0.48],
      [2, 69, 0.8],
      [3, 74, 0.8],
    ],
    [
      [0, 71, 1],
      [1, 74, 0.8],
      [2, 78, 1.42],
      [3.5, 74, 0.4],
    ],
    [
      [0, 73, 1.3],
      [1.5, 68, 0.43],
      [2, 65, 0.86],
      [3, 68, 0.85],
    ],
    [
      [0, 73, 2.75],
      [3.5, 65, 0.43],
    ],
  ]
  for (let bar = 0; bar < 32; bar++) {
    const t = bar * 4,
      i = bar % 16,
      c = chords[i],
      half = bar >= 16 && bar < 20
    for (const j of [1, 2, 3]) strings(t - 0.11, c[j], 3.66, half ? 0.043 : 0.056, (j - 2) * 0.7)
    for (const step of half ? [0, 2, 3] : [0, 0.75, 1.5, 2.5, 3, 3.5]) {
      bass(t + step, c[0], half ? 1.3 : 0.44, 0.145, 1.4)
      if (step === 0 || step === 1.5 || step === 3) horn(t + step, c[0] + 12, 0.47, 0.074, -0.25)
    }
    for (let j = 0; j < 8; j++) {
      const note = c[[1, 2, 3, 1, 3, 2, 1, 2][j]]
      strings(t + j / 2, note + 12, 0.39, 0.121, j % 2 ? -0.5 : 0.48, true)
      if (bar >= 8 && !half) strings(t + j / 2 + 0.25, note, 0.2, 0.09, 0.23, true)
      if (!half) drum(t + j / 2, j % 2 ? 0.056 : 0.029, 'hat', 0.46)
    }
    for (const [offset, n, len] of line[i]) {
      if (bar < 16 || bar >= 20) horn(t + offset, n - 12, len, 0.136, -0.1)
      strings(t + offset, n, len, 0.12, 0.22)
      if (half || bar > 22) chime(t + offset, n, len, 0.088, 0.38)
    }
    for (const step of half ? [0, 3] : [0, 1.5, 2.5, 3]) drum(t + step, 0.33, 'kick')
    for (const step of half ? [2] : [1, 3]) drum(t + step, 0.24, 'snare')
    if (bar % 4 === 0) drum(t, 0.15, 'crash', -0.55)
    if (bar % 4 === 3)
      for (let j = 0; j < 4; j++) drum(t + 3 + j / 4, 0.17 + j * 0.035, j === 2 ? 'snare' : 'tom', j * 0.35 - 0.6)
  }
  exportTrack('last-bell')
}
daylight()
lastBell()
