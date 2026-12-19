import workletSource from './pitch.worklet.js?raw'

export type VoiceEffectId = 'normal' | 'cute' | 'chipmunk' | 'deep' | 'robot'

export const VOICE_EFFECTS: { id: VoiceEffectId; label: string; emoji: string }[] = [
  { id: 'normal', label: 'Normal', emoji: '🙂' },
  { id: 'cute', label: 'Cute', emoji: '🐰' },
  { id: 'chipmunk', label: 'Chipmunk', emoji: '🐿️' },
  { id: 'deep', label: 'Giant', emoji: '🐻' },
  { id: 'robot', label: 'Robot', emoji: '🤖' },
]

const semis = (n: number) => Math.pow(2, n / 12)

export interface VoiceFx {
  /** Processed audio: this is what gets sent to other players. */
  stream: MediaStream
  setEffect: (id: VoiceEffectId) => void
  /** Play your own processed voice through your speakers/headphones. */
  setMonitor: (on: boolean) => void
  close: () => void
}

/** Routes the raw mic through a swappable effect chain; effects change live with no renegotiation. */
export async function createVoiceFx(raw: MediaStream): Promise<VoiceFx> {
  const ctx = new AudioContext({ latencyHint: 'interactive' })
  const url = URL.createObjectURL(new Blob([workletSource], { type: 'text/javascript' }))
  try {
    await ctx.audioWorklet.addModule(url)
  } catch (e) {
    await ctx.close()
    throw e
  } finally {
    URL.revokeObjectURL(url)
  }
  if (ctx.state === 'suspended') await ctx.resume()

  const src = ctx.createMediaStreamSource(raw)
  const dest = ctx.createMediaStreamDestination()
  const out = ctx.createGain() // everything ends here, then splits to `dest` (+ optional monitor)
  out.connect(dest)

  const shifter = new AudioWorkletNode(ctx, 'pitch-shifter', { outputChannelCount: [1] })
  const ratio = shifter.parameters.get('ratio')!

  const sparkle = ctx.createBiquadFilter() // a little extra brightness makes "cute" read as cute
  sparkle.type = 'highshelf'
  sparkle.frequency.value = 3000
  sparkle.gain.value = 5

  const ring = ctx.createGain() // robot = ring modulation: voice x 55 Hz oscillator
  ring.gain.value = 0
  const osc = ctx.createOscillator()
  osc.frequency.value = 55
  osc.connect(ring.gain)
  osc.start()

  const monitor = ctx.createGain()
  monitor.gain.value = 0.8

  let monitoring = false
  const nodes: AudioNode[] = [src, shifter, sparkle, ring]
  const reset = () => nodes.forEach((n) => n.disconnect())

  const setEffect = (id: VoiceEffectId) => {
    reset()
    switch (id) {
      case 'cute':
        ratio.value = semis(5)
        src.connect(shifter).connect(sparkle).connect(out)
        break
      case 'chipmunk':
        ratio.value = semis(9)
        src.connect(shifter).connect(out)
        break
      case 'deep':
        ratio.value = semis(-6)
        src.connect(shifter).connect(out)
        break
      case 'robot':
        src.connect(ring).connect(out)
        break
      default:
        src.connect(out)
    }
  }
  setEffect('normal')

  return {
    stream: dest.stream,
    setEffect,
    setMonitor: (on) => {
      if (on === monitoring) return
      monitoring = on
      if (on) {
        out.connect(monitor)
        monitor.connect(ctx.destination)
      } else {
        out.disconnect(monitor)
        monitor.disconnect()
      }
    },
    close: () => {
      raw.getTracks().forEach((t) => t.stop())
      osc.stop()
      void ctx.close()
    },
  }
}
