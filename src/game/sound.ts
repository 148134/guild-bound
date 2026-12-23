import { useEffect, useState } from 'react'
import { isBoss, KITS } from './arena'
import type { ArenaEffect } from './arena'

type Track = 'daylight' | 'last-bell'
type Mix = { music: number; skills: number }
type Loop = { name: Track; source: AudioBufferSourceNode; volume: GainNode }
function readLevel(key: keyof Mix, initial: number) {
  try {
    const value = localStorage.getItem('guildbound:volume:' + key)
    if (value !== null && Number.isFinite(Number(value))) return Math.min(1, Math.max(0, Number(value)))
  } catch {
    /* use defaults */
  }
  return initial
}

// One context for the whole app, including the first interaction on the name screen.
// Voice remains on its own WebRTC path and never goes into the game mix.
export class Soundtrack {
  private ctx?: AudioContext
  private music?: GainNode
  private effects?: GainNode
  private noise?: AudioBuffer
  private playing?: Loop
  private track: Track = 'daylight'
  private currentRequest = 0
  private loading?: Track
  private retryAt = 0
  private levels: Mix = { music: readLevel('music', 0.48), skills: readLevel('skills', 0.75) }
  private chatting = false
  private lastNearby = -1
  private lastBoss = -1

  get volumes() {
    return this.levels
  }

  private volume() {
    const c = this.ctx
    if (!c) return
    this.music?.gain.setTargetAtTime(this.levels.music * (this.chatting ? 0.34 : 0.72), c.currentTime, 0.065)
    this.effects?.gain.setTargetAtTime(this.levels.skills, c.currentTime, 0.016)
  }

  setLevel(key: keyof Mix, value: number) {
    this.levels = { ...this.levels, [key]: value }
    try {
      localStorage.setItem('guildbound:volume:' + key, String(value))
    } catch {
      /* session only */
    }
    this.unlock()
    this.volume()
    this.sync()
  }

  setScene(raid: boolean, chatting: boolean) {
    this.track = raid ? 'last-bell' : 'daylight'
    this.chatting = chatting
    this.volume()
    this.sync()
  }

  unlock = () => {
    if (document.hidden || !window.AudioContext) return
    try {
      if (!this.ctx) {
        const c = new AudioContext()
        this.ctx = c
        const limiter = c.createDynamicsCompressor()
        limiter.threshold.value = -8
        limiter.knee.value = 8
        limiter.ratio.value = 6
        limiter.connect(c.destination)
        this.music = c.createGain()
        this.effects = c.createGain()
        this.music.connect(limiter)
        this.effects.connect(limiter)
        this.volume()
        this.noise = c.createBuffer(1, Math.ceil(c.sampleRate * 1.8), c.sampleRate)
        const samples = this.noise.getChannelData(0)
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
      this.sync()
    } catch {
      /* A later gesture may allow playback. */
    }
  }

  visibility = () => {
    if (document.hidden) void this.ctx?.suspend().catch(() => {})
    else if (this.ctx) this.unlock()
  }

  // Keep the current loop until the next one has decoded. An old download
  // cannot restart boss music after leaving a raid, even on a slow phone.
  private sync() {
    const c = this.ctx,
      bus = this.music,
      name = this.track
    if (!c || !bus) return
    if (this.playing?.name === name) {
      if (this.loading) {
        this.currentRequest++
        this.loading = undefined
      }
      return
    }
    if (!this.levels.music) {
      // Don't bring back the previous scene for a moment when unmuting.
      this.playing?.source.stop()
      this.playing = undefined
      return
    }
    if (this.loading === name || performance.now() < this.retryAt) return
    const ticket = ++this.currentRequest
    this.loading = name
    void (async () => {
      try {
        const res = await fetch(import.meta.env.BASE_URL + 'music/' + name + '.mp3')
        if (!res.ok) throw Error('Music unavailable')
        const buffer = await c.decodeAudioData(await res.arrayBuffer())
        if (ticket !== this.currentRequest || name !== this.track || c.state === 'closed') return
        const source = c.createBufferSource(),
          volume = c.createGain(),
          at = c.currentTime
        source.buffer = buffer
        source.loop = true
        source.connect(volume).connect(bus)
        volume.gain.setValueAtTime(0, at)
        volume.gain.linearRampToValueAtTime(name === 'daylight' ? 1 : 0.6, at + 0.68)
        source.start(at)
        if (this.playing) {
          this.playing.volume.gain.setTargetAtTime(0, at, 0.14)
          this.playing.source.stop(at + 0.76)
        }
        this.playing = { name, volume, source }
      } catch {
        if (ticket === this.currentRequest) this.retryAt = performance.now() + 2000
      } finally {
        if (ticket === this.currentRequest) this.loading = undefined
      }
    })()
  }

  close() {
    this.currentRequest++
    this.loading = undefined
    void this.ctx?.close().catch(() => {})
    this.ctx = undefined
    this.playing = undefined
    this.noise = undefined
    this.music = undefined
    this.effects = undefined
  }

  // Short layered envelopes on the audio clock. Noise sweeps supply wind,
  // strikes and low rumble, pitched layers carry each class's motif.
  private kit(volume: number) {
    const c = this.ctx,
      bus = this.effects,
      noise = this.noise
    if (!c || !bus || !noise || !this.levels.skills || document.hidden) return
    const now = c.currentTime + 0.008
    function envelope(node: AudioNode, delay: number, len: number, amp: number, attack: number) {
      const gain = c!.createGain(),
        t = now + delay
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.linearRampToValueAtTime(amp * volume, t + attack)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + len)
      node.connect(gain).connect(bus!)
    }
    function ring(
      a: number,
      b: number,
      len: number,
      amp: number,
      delay = 0,
      type: OscillatorType = 'sine',
      attack = 0.006,
    ) {
      const s = c!.createOscillator(),
        t = now + delay
      s.type = type
      s.frequency.setValueAtTime(a, t)
      s.frequency.exponentialRampToValueAtTime(b, t + len * 0.83)
      envelope(s, delay, len, amp, attack)
      s.start(t)
      s.stop(t + len + 0.01)
    }
    function rush(a: number, b: number, len: number, amp: number, delay = 0, attack = 0.018) {
      const src = c!.createBufferSource(),
        filter = c!.createBiquadFilter(),
        t = now + delay
      src.buffer = noise!
      filter.type = 'bandpass'
      filter.Q.value = 0.84
      filter.frequency.setValueAtTime(a, t)
      filter.frequency.exponentialRampToValueAtTime(b, t + len * 0.85)
      src.connect(filter)
      envelope(filter, delay, len, amp, attack)
      src.start(t)
      src.stop(t + len + 0.01)
    }
    return { ring, rush }
  }

  bell(pitch: number) {
    const sound = this.kit(1)
    for (const ratio of [1, 2.71, 4.13]) sound?.ring(pitch * ratio, pitch * ratio, 1.5, 0.12 / ratio)
  }

  clashCue(phase: 0 | 1 | 2) {
    const sound = this.kit(.8)
    if (!sound) return
    const { ring, rush } = sound
    if (phase === 0) {
      ring(174, 39, .35, .34, 0, 'triangle')
      rush(1900, 130, .29, .6)
    } else if (phase === 1) {
      rush(230, 4900, .17, .54, 0, .1)
    } else {
      ring(214, 38, .43, .4, 0, 'triangle')
      rush(4200, 155, .29, .72)
      for (const pitch of [997, 1495, 2230]) ring(pitch, pitch*.95, .4, .1)
    }
  }

  play(e: ArenaEffect, local: boolean, distance: number) {
    const boss = isBoss(e.attacker)
    if (!local && distance > 245) return
    // The server sends a second event per target for area damage.
    if (e.outcome === 'execute' ? !local : e.target && (e.move === 'ultimate' || e.move === 'blast')) return
    const at = performance.now()
    if (!local && !boss && at - this.lastNearby < 90) return
    if (!local && !boss) this.lastNearby = at
    const sound = this.kit(local ? 1 : Math.max(0.12, 0.65 - distance / 480))
    if (!sound) return
    const { ring, rush } = sound
    const avatar = e.skin ?? 0,
      skills = KITS[avatar],
      role = skills.role
    const root = [294, 147, 330, 523, 196, 392, 440, 494][avatar]
    const impact = (delay = 0, pitch = 150) => {
      ring(pitch, 44, 0.26, 0.39, delay, 'triangle')
      rush(1850, 240, 0.17, 0.45, delay)
    }
    function chimes(delay = 0) {
      for (const [i, k] of [1, 1.25, 1.5, 2].entries()) ring(root * k, root * k, 0.63, 0.14, delay + i * 0.062)
    }
    function explosion(delay = 0) {
      ring(147, 32, 1.08, 0.49, delay, 'triangle')
      rush(900, 85, 1.42, 1.14, delay)
      for (let j = 0; j < 4; j++) rush(2300, 155, 0.38, 0.39, delay + j * 0.089)
    }
    if (e.outcome === 'execute') {
      rush(180, 5600, .72, .76, 0, .46)
      for(let i=0;i<7;i++) ring(root*(.5+i*.22),root*(1.4+i*.12),.74,.11,i*.07,'sawtooth',.18)
      if (role === 'Tank') for (const delay of [.92, 1.13, 1.34]) impact(delay, 92)
      if (role === 'Healer') chimes(.86)
      if (role === 'Mage') rush(5800, 180, .57, .63, .8)
      if (role === 'Fighter') ring(280, 1120, .52, .16, .83, 'triangle')
      explosion(1.36)
    } else if (e.outcome === 'clash' && e.duel) {
      // The flurry that follows the first impact, then the blow that parts them.
      for (let i = 0; i < 15; i++) {
        const delay = .09 + i * .074
        rush(8200, 3000, .05, .55, delay, .002)
        ring(1500 + (i * 577) % 1900, 1400 + (i * 577) % 1900, .16, .1, delay, 'square')
      }
      explosion(.62)
      explosion(1.22)
      if (role === 'Mage' || KITS[e.foeSkin ?? 0].role === 'Mage') {
        // Two spells colliding: rising charge into a deep boom.
        rush(300, 5200, .18, .7, 0, .12)
        ring(120, 30, .8, .55, .1, 'sawtooth')
        ring(660, 82, .5, .25, .1, 'triangle')
      } else {
        // Steel on steel: a hard click and long inharmonic ring.
        rush(7800, 2600, .09, 1, 0, .002)
        for (const [i, f] of [1180, 1873, 2637, 3729, 5270].entries())
          ring(f, f * .992, .75 - i * .09, .2 - i * .025, 0, i < 2 ? 'square' : 'sine')
        rush(5200, 1900, .3, .35, .05)
      }
    } else if (e.duel && role !== 'Mage' && (e.slash || e.outcome === 'windup' || e.outcome === 'miss')) {
      rush(900, 6400, .16, .7, 0, .08)
      ring(2400, 1500, .18, .07, .06)
      if (e.damage) impact(.08, 180)
    } else if (e.outcome === 'clash') {
      // Quiet input feedback leaves space for the scheduled return strike.
      ring(root*3, root*2, .13, .075)
      rush(5100, 560, .13, .23)
    } else if (e.outcome === 'breakthrough') {
      rush(6200, 120, .52, .92)
      impact(.04, 92)
      explosion(.11)
    } else if (e.outcome === 'recoil') {
      impact(0, 220)
      rush(900, 90, .65, .7)
    } else if (e.outcome === 'windup') {
      rush(500, 3200, .2, .34)
    } else if (e.outcome === 'blocked' || e.outcome === 'guard' || e.outcome === 'shield') {
      impact(0, 275)
      for (const f of [740, 1109, 1793]) ring(f, f * 0.98, 0.48, 0.12)
    } else if (e.outcome === 'dash' || e.outcome === 'dodged') {
      rush(320, 5800, 0.22, 0.59, 0, 0.049)
      rush(4200, 430, 0.24, 0.53, 0.061)
      ring(780, 94, 0.21, 0.14, 0, 'triangle')
    } else if (e.outcome === 'heal') {
      chimes()
      rush(520, 2900, 0.55, 0.18, 0, 0.26)
    } else if (boss) {
      if (e.target) {
        if (local && e.damage > 0) impact()
        return
      }
      if (at - this.lastBoss < 110) return
      this.lastBoss = at
      if (e.move === 'blast') explosion()
      else if (e.move === 'meme') {
        for (let i = 0; i < 5; i++) ring(880 + i * 95, 180, 0.27, 0.105, i * 0.078, 'triangle')
        rush(4750, 260, 0.65, 0.5)
      } else {
        rush(170, 2600, 0.4, 0.74, 0, 0.095)
        impact(0.106, 100)
      }
    } else if (e.outcome === 'charge') {
      const length = skills.ultimate.wind
      rush(190, 4800, length, 0.4, 0, length * 0.76)
      for (const k of [1, 1.51, 2.01])
        ring(root * k * 0.35, root * k * 1.6, length, 0.095, 0, 'triangle', length * 0.72)
      for (let i = 0; i < 6; i++) ring(root * 2 ** (i / 5), root * 2 ** (i / 5), 0.23, 0.067, (i * length) / 7)
    } else if (e.outcome === 'release') {
      switch (skills.ultimate.kind) {
        case 'meteor':
          rush(5300, 130, 0.45, 0.67, 0, 0.14)
          ring(1080, 54, 0.39, 0.24, 0, 'triangle')
          explosion(0.23)
          break
        case 'beam':
          for (const k of [1, 1.021, 1.5]) ring(root * k * 2.4, root * k * 0.28, 0.77, 0.19, 0, 'sawtooth', 0.023)
          rush(2250, 720, 0.91, 0.62)
          impact(0.22)
          break
        case 'earth':
          explosion()
          for (let j = 0; j < 3; j++) impact(0.08 + j * 0.10, 148 - j * 25)
          if (avatar === 4) chimes(0.24)
          break
        case 'bloom':
          chimes()
          chimes(0.26)
          ring(root / 2, root / 2, 1.2, 0.2, 0, 'triangle', 0.22)
          rush(350, 2800, 1.35, 0.33, 0, 0.4)
      }
    } else if (e.move === 'meme') {
      rush(3800, 230, 0.48, 0.48)
      for (let j = 0; j < 3; j++) ring(root * (j + 1), root / 2, 0.24, 0.13, 0.075 * j, 'triangle')
    } else {
      const far = e.move === 'slipper'
      const hit = far ? 0.205 : 0.067
      if (role === 'Mage') {
        ring(root * 2.6, root * 0.48, far ? 0.48 : 0.23, 0.19, 0, 'triangle')
        rush(700, 4100, far ? 0.39 : 0.23, 0.41, 0, 0.05)
        if (far) rush(1280, 115, 0.67, 0.64, hit)
      } else if (role === 'Healer') {
        ring(root, root * 1.5, 0.31, 0.17)
        ring(root * 1.5, root * 2, 0.31, 0.12, 0.061)
        if (far) chimes(0.1)
      } else if (role === 'Tank') {
        rush(360, 1730, 0.21, 0.5)
        ring(root * 2, root, 0.35, 0.24, 0.04, 'triangle')
        if (far) ring(root, 44, 0.49, 0.32, 0.1)
      } else {
        rush(3100, 260, 0.22, 0.5)
        if (far) ring(root * 2, root * 0.58, 0.25, 0.16, 0, 'triangle')
      }
      if (e.damage) impact(hit, role === 'Tank' ? 105 : 183)
    }
    if (e.ko) ring(148, 41, 0.62, 0.22, 0.1, 'triangle')
  }
}

export function useSoundtrack() {
  const [sound] = useState(() => new Soundtrack())
  useEffect(() => {
    // Safari may grant audio on touchend only. Pointer capture on the
    // joystick or skill buttons must not prevent the first user gesture.
    const events = ['pointerdown', 'touchend', 'click', 'keydown']
    for (const event of events) window.addEventListener(event, sound.unlock, true)
    document.addEventListener('visibilitychange', sound.visibility)
    return () => {
      for (const event of events) window.removeEventListener(event, sound.unlock, true)
      document.removeEventListener('visibilitychange', sound.visibility)
      sound.close()
    }
  }, [sound])
  return sound
}
