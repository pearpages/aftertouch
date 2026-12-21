import { SILENT, type AudioOut, type SoundCue } from '../ports.ts'

/**
 * The match's sound through Web Audio (#27): every sound synthesised on the spot, retro, from
 * square and triangle waves and coarse noise, with no recording from any game (P1). Nothing
 * here decides what to play; the sound director does.
 *
 * Browsers start audio only after the player has clicked or pressed a key; the menu has
 * always had one by the time a match starts, and in case it hasn't, the first key resumes it.
 * A hidden tab goes silent, since its frames stop and the crowd would murmur on alone.
 * Where Web Audio is missing, the match is silent.
 *
 * @example const audio = webAudioOut(); audio.volume(0.5); audio.play('whistle', 1)
 */
export function webAudioOut(target: Window = window): AudioOut {
  const Context = (target as Window & { AudioContext?: typeof AudioContext }).AudioContext
  if (Context === undefined) return SILENT
  const ctx = new Context()
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  const noise = retroNoise(ctx)
  const crowd = crowdBed(ctx, noise, master)

  const resume = () => {
    if (ctx.state === 'suspended' && !target.document.hidden) void ctx.resume()
  }
  const onVisibility = () => {
    if (target.document.hidden) void ctx.suspend()
    else resume()
  }
  target.addEventListener('keydown', resume)
  target.addEventListener('pointerdown', resume)
  target.document.addEventListener('visibilitychange', onVisibility)

  return {
    play(cue, loudness) {
      if (ctx.state === 'closed') return
      CUES[cue](ctx, master, noise, ctx.currentTime, loudness)
    },
    crowd(level) {
      if (ctx.state !== 'closed') crowd.to(level, ctx.currentTime)
    },
    volume(gain) {
      if (ctx.state !== 'closed') master.gain.setTargetAtTime(gain, ctx.currentTime, 0.02)
    },
    dispose() {
      target.removeEventListener('keydown', resume)
      target.removeEventListener('pointerdown', resume)
      target.document.removeEventListener('visibilitychange', onVisibility)
      if (ctx.state !== 'closed') void ctx.close()
    },
  }
}

type Synth = (
  ctx: AudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  at: number,
  loudness: number,
) => void

/** One synth per cue: short, so the match never waits on a sound. */
const CUES: Readonly<Record<SoundCue, Synth>> = {
  whistle: (ctx, out, _, at) => whistle(ctx, out, at, 0.28),
  longWhistle: (ctx, out, _, at) => {
    whistle(ctx, out, at, 0.35)
    whistle(ctx, out, at + 0.5, 0.9)
  },
  finalWhistle: (ctx, out, _, at) => {
    whistle(ctx, out, at, 0.3)
    whistle(ctx, out, at + 0.45, 0.3)
    whistle(ctx, out, at + 0.9, 1.1)
  },
  // A thump that drops in pitch, and a scuff of noise for the boot.
  kick: (ctx, out, noise, at, loudness) => {
    tone(ctx, out, { at, wave: 'square', from: 200, to: 50, seconds: 0.09, peak: 0.35 * loudness })
    burst(ctx, out, noise, { at, filter: 'lowpass', hz: 1800, seconds: 0.04, peak: 0.3 * loudness })
  },
  trap: (ctx, out, _, at, loudness) =>
    tone(ctx, out, {
      at,
      wave: 'triangle',
      from: 150,
      to: 70,
      seconds: 0.06,
      peak: 0.5 * loudness,
    }),
  bounce: (ctx, out, _, at, loudness) =>
    tone(ctx, out, {
      at,
      wave: 'triangle',
      from: 110,
      to: 55,
      seconds: 0.07,
      peak: 0.4 * loudness,
    }),
  // Two detuned squares, a fifth apart, ringing down: the post.
  post: (ctx, out, _, at) => {
    tone(ctx, out, { at, wave: 'square', from: 880, to: 860, seconds: 0.4, peak: 0.12 })
    tone(ctx, out, { at, wave: 'square', from: 1322, to: 1300, seconds: 0.3, peak: 0.08 })
  },
  net: (ctx, out, noise, at, loudness) =>
    burst(ctx, out, noise, {
      at,
      filter: 'bandpass',
      hz: 2500,
      seconds: 0.3,
      peak: 0.15 + 0.2 * loudness,
    }),
  // Studs on grass: noise sweeping down from bright to dull as the slide slows.
  slide: (ctx, out, noise, at, loudness) => {
    const source = ctx.createBufferSource()
    source.buffer = noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(3200, at)
    filter.frequency.exponentialRampToValueAtTime(500, at + 0.35)
    const gain = ctx.createGain()
    envelope(gain.gain, at, 0.02, 0.1, 0.25, 0.3 * loudness)
    source.connect(filter).connect(gain).connect(out)
    source.start(at, Math.random())
    source.stop(at + 0.4)
  },
  // A boot jabbed at the ball: a short tick and a click of noise.
  poke: (ctx, out, noise, at, loudness) => {
    tone(ctx, out, { at, wave: 'square', from: 320, to: 130, seconds: 0.04, peak: 0.2 * loudness })
    burst(ctx, out, noise, {
      at,
      filter: 'highpass',
      hz: 2500,
      seconds: 0.02,
      peak: 0.2 * loudness,
    })
  },
  // Two players colliding: a low, dull thud.
  clash: (ctx, out, noise, at, loudness) => {
    tone(ctx, out, { at, wave: 'triangle', from: 95, to: 40, seconds: 0.14, peak: 0.6 * loudness })
    burst(ctx, out, noise, { at, filter: 'lowpass', hz: 450, seconds: 0.08, peak: 0.4 * loudness })
  },
  roar: (ctx, out, noise, at) =>
    swell(ctx, out, noise, {
      at,
      fromHz: 700,
      toHz: 1400,
      rise: 0.25,
      hold: 2.5,
      fall: 1.5,
      peak: 0.55,
    }),
  gasp: (ctx, out, noise, at, loudness) =>
    swell(ctx, out, noise, {
      at,
      fromHz: 450,
      toHz: 900,
      rise: 0.2,
      hold: 0.2,
      fall: 0.8,
      peak: 0.3 * loudness,
    }),
  blip: (ctx, out, _, at, loudness) => {
    tone(ctx, out, { at, wave: 'square', from: 660, to: 660, seconds: 0.05, peak: 0.1 * loudness })
    tone(ctx, out, {
      at: at + 0.06,
      wave: 'square',
      from: 990,
      to: 990,
      seconds: 0.06,
      peak: 0.1 * loudness,
    })
  },
}

/** The referee's pea whistle: a high tone trilled by a fast square wobble. */
function whistle(ctx: AudioContext, out: AudioNode, at: number, seconds: number): void {
  const osc = ctx.createOscillator()
  osc.type = 'triangle'
  osc.frequency.value = 2700
  const trill = ctx.createOscillator()
  trill.type = 'square'
  trill.frequency.value = 26
  const depth = ctx.createGain()
  depth.gain.value = 140
  trill.connect(depth).connect(osc.frequency)
  const gain = ctx.createGain()
  envelope(gain.gain, at, 0.01, seconds, 0.05, 0.22)
  osc.connect(gain).connect(out)
  for (const node of [osc, trill]) {
    node.start(at)
    node.stop(at + seconds + 0.1)
  }
}

/** A tone gliding `from` → `to` Hz over `seconds`, falling away. */
function tone(
  ctx: AudioContext,
  out: AudioNode,
  t: { at: number; wave: OscillatorType; from: number; to: number; seconds: number; peak: number },
): void {
  const osc = ctx.createOscillator()
  osc.type = t.wave
  osc.frequency.setValueAtTime(t.from, t.at)
  osc.frequency.exponentialRampToValueAtTime(t.to, t.at + t.seconds)
  const gain = ctx.createGain()
  envelope(gain.gain, t.at, 0.005, 0, t.seconds, t.peak)
  osc.connect(gain).connect(out)
  osc.start(t.at)
  osc.stop(t.at + t.seconds + 0.02)
}

/** A short burst of filtered noise. */
function burst(
  ctx: AudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  b: { at: number; filter: BiquadFilterType; hz: number; seconds: number; peak: number },
): void {
  const source = ctx.createBufferSource()
  source.buffer = noise
  const filter = ctx.createBiquadFilter()
  filter.type = b.filter
  filter.frequency.value = b.hz
  const gain = ctx.createGain()
  envelope(gain.gain, b.at, 0.003, 0, b.seconds, b.peak)
  source.connect(filter).connect(gain).connect(out)
  source.start(b.at, Math.random())
  source.stop(b.at + b.seconds + 0.02)
}

/** The crowd rising over its murmur: noise brightening as it swells, then settling. */
function swell(
  ctx: AudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  s: {
    at: number
    fromHz: number
    toHz: number
    rise: number
    hold: number
    fall: number
    peak: number
  },
): void {
  const source = ctx.createBufferSource()
  source.buffer = noise
  source.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = 0.8
  filter.frequency.setValueAtTime(s.fromHz, s.at)
  filter.frequency.linearRampToValueAtTime(s.toHz, s.at + s.rise)
  filter.frequency.linearRampToValueAtTime(s.fromHz, s.at + s.rise + s.hold + s.fall)
  const gain = ctx.createGain()
  envelope(gain.gain, s.at, s.rise, s.hold, s.fall, s.peak)
  source.connect(filter).connect(gain).connect(out)
  source.start(s.at, Math.random())
  source.stop(s.at + s.rise + s.hold + s.fall + 0.05)
}

/**
 * The crowd's bed: looped noise through a band that opens as the level rises, so an excited
 * crowd is louder and brighter. It starts silent and runs for the whole match.
 */
function crowdBed(ctx: AudioContext, noise: AudioBuffer, out: AudioNode) {
  const source = ctx.createBufferSource()
  source.buffer = noise
  source.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = 0.6
  filter.frequency.value = 500
  const gain = ctx.createGain()
  gain.gain.value = 0
  source.connect(filter).connect(gain).connect(out)
  source.start()
  return {
    to(level: number, now: number) {
      gain.gain.setTargetAtTime(level * 0.3, now, 0.35)
      filter.frequency.setTargetAtTime(450 + level * 900, now, 0.35)
    },
  }
}

/** Up in `attack`, held at `peak` for `hold`, down to silence over `release`, from `at`. */
function envelope(
  param: AudioParam,
  at: number,
  attack: number,
  hold: number,
  release: number,
  peak: number,
): void {
  param.setValueAtTime(0, at)
  param.linearRampToValueAtTime(peak, at + attack)
  param.setValueAtTime(peak, at + attack + hold)
  param.exponentialRampToValueAtTime(0.0001, at + attack + hold + release)
}

/**
 * Two seconds of coarse white noise: each value held for 4 samples, the grain of an old
 * console's noise channel.
 */
function retroNoise(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  let value = 0
  for (let i = 0; i < data.length; i++) {
    if (i % 4 === 0) value = Math.random() * 2 - 1
    data[i] = value
  }
  return buffer
}
