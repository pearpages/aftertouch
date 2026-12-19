import { describe, expect, it } from 'vitest'
import { SILENT, type SoundCue } from '../ports.ts'
import { webAudioOut } from './web-audio.ts'

/** An AudioParam that writes down what is scheduled on it. */
const param = (log: string[], name: string) => {
  const record =
    (what: string) =>
    (...args: number[]) =>
      log.push(`${name}.${what}(${args.map((a) => +a.toFixed(3)).join(', ')})`)
  return {
    value: 0,
    setValueAtTime: record('set'),
    linearRampToValueAtTime: record('linear'),
    exponentialRampToValueAtTime: record('exp'),
    setTargetAtTime: record('target'),
  }
}

/** Just enough of an AudioContext for the synths: every node connects, starts and stops. */
const fakeContext = () => {
  const log: string[] = []
  const node = (kind: string) => {
    const n = {
      kind,
      connect: (next: unknown) => next,
      start: () => log.push(`${kind}.start`),
      stop: () => {},
      gain: param(log, `${kind}.gain`),
      frequency: param(log, `${kind}.frequency`),
      Q: param(log, `${kind}.Q`),
      type: '',
      buffer: null as unknown,
      loop: false,
    }
    return n
  }
  class FakeContext {
    state: 'running' | 'suspended' | 'closed' = 'suspended'
    currentTime = 1
    sampleRate = 8000
    destination = node('destination')
    createGain = () => node('gain')
    createOscillator = () => node('osc')
    createBiquadFilter = () => node('filter')
    createBufferSource = () => node('source')
    createBuffer = (_channels: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
    })
    resume = () => {
      this.state = 'running'
      log.push('resume')
      return Promise.resolve()
    }
    suspend = () => {
      this.state = 'suspended'
      log.push('suspend')
      return Promise.resolve()
    }
    close = () => {
      this.state = 'closed'
      log.push('close')
      return Promise.resolve()
    }
  }
  const document = Object.assign(new EventTarget(), { hidden: false })
  const window = Object.assign(new EventTarget(), { AudioContext: FakeContext, document })
  return { window: window as unknown as Window, document, log }
}

const CUES: readonly SoundCue[] = [
  'whistle',
  'longWhistle',
  'finalWhistle',
  'kick',
  'trap',
  'bounce',
  'post',
  'net',
  'slide',
  'poke',
  'clash',
  'roar',
  'gasp',
  'blip',
]

describe('webAudioOut', () => {
  it('is silent where the browser has no Web Audio', () => {
    expect(webAudioOut(new EventTarget() as unknown as Window)).toBe(SILENT)
  })

  it('synthesises every cue, at any loudness, without a recording', () => {
    const fake = fakeContext()
    const audio = webAudioOut(fake.window)
    for (const cue of CUES) {
      expect(() => audio.play(cue, 1)).not.toThrow()
      expect(() => audio.play(cue, 0)).not.toThrow()
    }
    expect(fake.log.filter((line) => line.endsWith('.start')).length).toBeGreaterThan(CUES.length)
  })

  it('glides the volume and the crowd to their new level instead of jumping', () => {
    const fake = fakeContext()
    const audio = webAudioOut(fake.window)
    audio.volume(0.5)
    audio.crowd(1)
    expect(fake.log).toContain('gain.gain.target(0.5, 1, 0.02)')
    expect(fake.log).toContain('gain.gain.target(0.3, 1, 0.35)')
  })

  it('starts on the first key or click, goes quiet in a hidden tab and comes back', () => {
    const fake = fakeContext()
    webAudioOut(fake.window)
    fake.window.dispatchEvent(new Event('keydown'))
    fake.document.hidden = true
    fake.document.dispatchEvent(new Event('visibilitychange'))
    fake.document.hidden = false
    fake.document.dispatchEvent(new Event('visibilitychange'))
    expect(fake.log.filter((l) => l === 'resume' || l === 'suspend')).toEqual([
      'resume',
      'suspend',
      'resume',
    ])
  })

  it('once disposed, closes the device, stops listening and ignores what comes after', () => {
    const fake = fakeContext()
    const audio = webAudioOut(fake.window)
    audio.dispose()
    const after = fake.log.length
    audio.play('whistle', 1)
    audio.crowd(1)
    audio.volume(1)
    fake.window.dispatchEvent(new Event('pointerdown'))
    expect(fake.log.at(after - 1)).toBe('close')
    expect(fake.log).toHaveLength(after)
  })
})
