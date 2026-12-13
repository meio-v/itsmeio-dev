const clamp = value => Math.max(0, Math.min(1, value))
const actions = {
  coin: { peak: .19, navigation: true, layers: [
    [0, 118, 2350, 2.5, .42, 61], [9, 103, 4620, 8, .22, 48],
    [105, 31, 3180, 13, .54], [134, 54, 650, 2, 1], [141, 33, 1750, 1, .48],
  ] },
  cone: { peak: .17, layers: [
    [0, 66, 825, 5, .78], [1, 92, 440, 4, .91], [0, 28, 2240, 1, .33],
    [43, 47, 1170, 3, .53], [78, 52, 539, 4, .45], [93, 21, 1580, 2, .18],
  ] },
  wall: { peak: .2, layers: [
    [0, 84, 159, 1.6, 1], [0, 51, 322, 1.4, .68], [1, 22, 1180, 1, .27],
  ] },
  kiosk: { peak: .134, navigation: true, layers: [
    [0, 19, 2830, 1.6, .85], [3, 33, 1420, 3, .65], [17, 16, 2080, 1, .34],
  ] },
  open: { peak: .183, navigation: true, layers: [
    [0, 39, 960, 2, .44], [25, 22, 2640, 1, .65], [27, 65, 362, 2, 1],
    [31, 38, 730, 1.3, .56], [48, 25, 1280, 1, .23],
  ] },
}

function generateNoise(context) {
  const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
  const data = noise.getChannelData(0)
  let seed = 19373
  for (let index = 0; index < data.length; index++) {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0
    data[index] = seed / 2147483648
  }
  return noise
}

function shapeAction(context, noise, { layers, peak }) {
  const perMs = context.sampleRate / 1000
  const length = Math.max(...layers.map(([delay, duration]) => delay + duration))
  const buffer = context.createBuffer(1, Math.ceil(length * perMs), context.sampleRate)
  const data = buffer.getChannelData(0)
  const input = noise.getChannelData(0)
  for (const [delay, duration, frequency, resonance, weight, attack = .85] of layers) {
    const start = Math.round(delay * perMs)
    const angle = 2 * Math.PI * frequency / context.sampleRate
    const radius = Math.exp(-angle / (2 * resonance))
    const feedback = 2 * radius * Math.cos(angle)
    let previous = 0, older = 0
    for (let index = 0; index < Math.floor(duration * perMs); index++) {
      const time = index / perMs
      const value = input[index + start * 2] + feedback * previous - radius * radius * older
      const band = (value - older) * Math.sqrt(1 - radius)
      const envelope = time < attack ? time / attack : ((duration - time) / (duration - attack)) ** 3
      data[start + index] += weight * band * envelope
      older = previous
      previous = value
    }
  }
  const scale = peak / data.reduce((max, value) => Math.max(max, Math.abs(value)), 0)
  for (let index = 0; index < data.length; index++) data[index] *= scale
  return buffer
}

const accents = {
  coin: { hz: 659.255, delay: .14, length: .112, depth: .88 },
  kiosk: { hz: 493.883, delay: .02, length: .064, depth: .53 },
  open: { hz: 329.628, delay: .035, length: .136, depth: .39, octave: .115 },
}

function withAccent(context, hardware, { hz, length, delay, depth, octave = 0 }, peak) {
  const offset = Math.round(delay * context.sampleRate)
  const data = new Float32Array(Math.ceil(length * context.sampleRate))
  const buffer = context.createBuffer(1, Math.max(hardware.length, offset + data.length), context.sampleRate)
  const mix = buffer.getChannelData(0)
  mix.set(hardware.getChannelData(0))
  let maximum = 0
  for (let index = 0; index < data.length; index++) {
    const time = index / context.sampleRate
    const phase = 2 * Math.PI * hz * time
    const modulation = depth * Math.exp(-time / .023) * Math.sin(2 * phase)
    const envelope = Math.min(1, time / .004) * (1 - time / length) ** 2.4
    data[index] = envelope * (Math.sin(phase + modulation) + octave * Math.sin(2 * phase))
    maximum = Math.max(maximum, Math.abs(data[index]))
  }
  const scale = peak * 10 ** (-15 / 20) / maximum
  for (let index = 0; index < data.length; index++) mix[offset + index] += data[index] * scale
  return buffer
}

export function createRideSynth(context) {
  const master = new GainNode(context)
  master.connect(context.destination)
  const noise = generateNoise(context)
  const buffers = new Map()
  const layered = new Map()
  const effects = new GainNode(context)
  effects.connect(master)
  const duck = new GainNode(context)
  duck.connect(master)
  const cues = new Set()
  let motor
  let duckUntil = 0

  function voice(bus) {
    const output = new GainNode(context)
    output.connect(bus)
    const sources = []
    function layer(source, level, target = output) {
      const gain = new GainNode(context, { gain: level })
      source.connect(gain).connect(target)
      sources.push(source)
      return { source, gain: gain.gain }
    }
    function stop(duration = .02) {
      const now = context.currentTime
      output.gain.setValueAtTime(1, now)
      output.gain.linearRampToValueAtTime(0, now + duration)
      for (const source of sources) source.stop(now + duration)
    }
    return { layer, stop, output }
  }

  function startMotor() {
    const engine = voice(duck)
    const exhaust = new GainNode(context, { gain: .42 })
    exhaust.connect(engine.output)
    function texture(frequency, target, rate) {
      const filter = new BiquadFilterNode(context, { type: 'bandpass', frequency, Q: .82 })
      filter.connect(target)
      const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true, playbackRate: rate })
      const { gain } = engine.layer(source, 0, filter)
      source.start()
      return { gain, frequency: filter.frequency }
    }
    const grain = texture(390, exhaust, .91)
    const air = texture(1260, engine.output, 1.13)
    const pulse = new OscillatorNode(context, { frequency: 13 })
    const harmonics = Float32Array.of(0, 1, .67, .41, .29, .21, .16, .12, .09, .06, .04)
    pulse.setPeriodicWave(context.createPeriodicWave(harmonics, new Float32Array(harmonics.length)))
    engine.layer(pulse, .78, exhaust.gain)
    const pipe = new BiquadFilterNode(context, { type: 'bandpass', frequency: 164, Q: 1.4 })
    const pressure = new GainNode(context, { gain: 0 })
    pulse.connect(pipe).connect(pressure).connect(engine.output)
    const flutter = texture(6, pulse.frequency, .81)
    flutter.gain.value = 135
    pulse.start()
    const body = texture(138, exhaust, 1.21)
    function update(speed, throttle) {
      const pace = clamp(speed / 9)
      const load = clamp(throttle)
      const level = Math.min(1, pace * 3 + load)
      const glide = (param, value) => param.setTargetAtTime(value, context.currentTime, .085)
      glide(exhaust.gain, .42 + .17 * pace)
      glide(pulse.frequency, 13 + 26 * pace + 3 * load)
      glide(body.frequency, 125 + 65 * pace)
      glide(pressure.gain, level * (.011 + .054 * load))
      glide(body.gain, level * (.04 + .078 * load))
      glide(grain.frequency, 314 + 120 * pace + 236 * load)
      glide(grain.gain, level * (.018 + .039 * load))
      glide(air.gain, .012 * pace)
    }
    return { update, stop: engine.stop }
  }

  function setDrive(horizontalSpeedMps, throttle) {
    if (horizontalSpeedMps > 0 || throttle > 0) motor ??= startMotor()
    motor?.update(horizontalSpeedMps, throttle)
  }

  function cue(name, strength = 1) {
    if (context instanceof AudioContext && context.state !== 'running') return
    const now = context.currentTime
    for (const active of cues) if (active.end <= now) cues.delete(active)
    const action = actions[name]
    if (!action || (name === 'wall' && strength <= 0)) return
    if (cues.size === 3) {
      const replace = action.navigation && [...cues].find(active => !active.navigation)
      if (!replace) return
      replace.stop(.005)
      cues.delete(replace)
    }
    if (!buffers.has(name)) buffers.set(name, shapeAction(context, noise, action))
    const hardware = buffers.get(name)
    const accent = accents[name]
    if (accent && !layered.has(name)) layered.set(name, withAccent(context, hardware, accent, action.peak))
    const buffer = accent ? layered.get(name) : hardware
    const sound = voice(effects)
    const source = new AudioBufferSourceNode(context, { buffer })
    sound.layer(source, name === 'wall' ? clamp(strength) : 1)
    sound.navigation = action.navigation
    sound.end = now + buffer.duration
    cues.add(sound)
    source.start(now)
    if (!action.navigation) return
    duckUntil = Math.max(duckUntil, now + hardware.duration)
    duck.gain.cancelAndHoldAtTime(now)
    duck.gain.linearRampToValueAtTime(.631, now + .008)
    duck.gain.setValueAtTime(.631, duckUntil)
    duck.gain.linearRampToValueAtTime(1, duckUntil + .2)
  }

  function reset() {
    motor?.stop()
    motor = undefined
    for (const active of cues) if (active.end > context.currentTime) active.stop()
    cues.clear()
    duckUntil = 0
    duck.gain.cancelScheduledValues(context.currentTime)
    duck.gain.setTargetAtTime(1, context.currentTime, .01)
  }

  return { cue, setDrive, reset }
}
