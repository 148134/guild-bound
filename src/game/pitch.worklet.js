// Granular delay-line pitch shifter (runs on the audio thread).
// Two read taps sweep through a short delay buffer, half a window apart and
// cross-faded with Hann windows. Sweeping the delay at (1 - ratio) samples per
// sample makes the read head move at `ratio` x speed = pitch shift.
class PitchShifter extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'ratio', defaultValue: 1, minValue: 0.25, maxValue: 4, automationRate: 'k-rate' }]
  }
  constructor() {
    super()
    this.N = 8192 // ring buffer (power of two)
    this.W = 1600 // window length in samples (~33 ms at 48 kHz)
    this.buf = new Float32Array(this.N)
    this.w = 0
    this.phase = 0
  }
  process(inputs, outputs, params) {
    const input = inputs[0] && inputs[0][0]
    const output = outputs[0][0]
    if (!output) return true
    if (!input) {
      output.fill(0)
      return true
    }
    const { N, W, buf } = this
    const mask = N - 1
    const ratio = params.ratio[0]
    const step = (1 - ratio) / W
    let w = this.w
    let phase = this.phase
    for (let i = 0; i < input.length; i++) {
      buf[w] = input[i]
      let sum = 0
      for (let k = 0; k < 2; k++) {
        let p = phase + k * 0.5
        if (p >= 1) p -= 1
        const pos = w - p * W + N // fractional read position
        const i0 = Math.floor(pos)
        const f = pos - i0
        const s = buf[i0 & mask] * (1 - f) + buf[(i0 + 1) & mask] * f
        sum += s * (0.5 - 0.5 * Math.cos(2 * Math.PI * p))
      }
      output[i] = sum
      phase += step
      if (phase >= 1) phase -= 1
      else if (phase < 0) phase += 1
      w = (w + 1) & mask
    }
    this.w = w
    this.phase = phase
    return true
  }
}
registerProcessor('pitch-shifter', PitchShifter)
