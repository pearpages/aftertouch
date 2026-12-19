import { describe, expect, it } from 'vitest'
import { WELCOME_TUNE, hertz, playWelcome, tuneSteps } from './welcome.ts'

/** Just enough of a window with Web Audio to hear what the tune schedules. */
const fakeWindow = (state: 'running' | 'suspended') => {
  const log: string[] = []
  const listeners = new Map<string, () => void>()
  const param = () => ({
    value: 0,
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
  })
  const node = (kind: string) => ({
    connect: (next: unknown) => next,
    start: () => log.push(`${kind}.start`),
    stop: () => {},
    gain: param(),
    frequency: param(),
    type: '',
  })
  class FakeContext {
    state: string = state
    currentTime = 0
    destination = node('destination')
    createGain = () => node('gain')
    createOscillator = () => node('osc')
    resume = () => {
      this.state = 'running'
      return Promise.resolve()
    }
    close = () => {
      this.state = 'closed'
      log.push('close')
      return Promise.resolve()
    }
  }
  const target = {
    AudioContext: FakeContext,
    addEventListener: (type: string, f: () => void) => listeners.set(type, f),
    removeEventListener: (type: string) => listeners.delete(type),
  } as unknown as Window
  return { target, log, listeners }
}

const notes = WELCOME_TUNE.lead.length + WELCOME_TUNE.bass.length

describe('the welcome tune', () => {
  it('has a lead and a bass of the same length, ending together', () => {
    expect(tuneSteps(WELCOME_TUNE.lead)).toBe(tuneSteps(WELCOME_TUNE.bass))
  })

  it('tunes A4 to 440 Hz and middle C to about 262', () => {
    expect(hertz(69)).toBe(440)
    expect(hertz(60)).toBeCloseTo(261.63, 1)
  })

  it('plays every note at once where audio may start', () => {
    const { target, log } = fakeWindow('running')
    playWelcome(target, 0.5)
    expect(log.filter((l) => l === 'osc.start')).toHaveLength(notes)
  })

  it('waits for the first key or click where the browser holds audio back', async () => {
    const { target, log, listeners } = fakeWindow('suspended')
    playWelcome(target, 0.5)
    expect(log).toEqual([])
    listeners.get('keydown')!()
    await Promise.resolve()
    expect(log.filter((l) => l === 'osc.start')).toHaveLength(notes)
    expect(listeners.size).toBe(0)
  })

  it('plays nothing with the sound off, and stops when told', () => {
    const muted = fakeWindow('running')
    playWelcome(muted.target, 0)
    expect(muted.log).toEqual([])
    const { target, log, listeners } = fakeWindow('suspended')
    playWelcome(target, 0.5)()
    expect(log).toEqual(['close'])
    expect(listeners.size).toBe(0)
  })
})
