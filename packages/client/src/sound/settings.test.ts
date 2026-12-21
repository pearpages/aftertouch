import { describe, expect, it } from 'vitest'
import {
  adjustSound,
  DEFAULT_SOUND,
  gainOf,
  readSound,
  SOUND_STORAGE_KEY,
  writeSound,
  type SettingsStorage,
} from './settings.ts'

const memory = (
  initial: Record<string, string> = {},
): SettingsStorage & { data: typeof initial } => {
  const data = { ...initial }
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value
    },
  }
}

describe('adjustSound', () => {
  it('M mutes and unmutes, keeping the volume', () => {
    const muted = adjustSound({ volume: 4, muted: false }, 'mute')
    expect(muted).toEqual({ volume: 4, muted: true })
    expect(adjustSound(muted, 'mute')).toEqual({ volume: 4, muted: false })
  })

  it('− and + move one step, within 0 and 10', () => {
    expect(adjustSound({ volume: 4, muted: false }, 'louder').volume).toBe(5)
    expect(adjustSound({ volume: 10, muted: false }, 'louder').volume).toBe(10)
    expect(adjustSound({ volume: 0, muted: false }, 'quieter').volume).toBe(0)
  })

  it('changing the volume while muted brings the sound back', () => {
    expect(adjustSound({ volume: 4, muted: true }, 'quieter')).toEqual({ volume: 3, muted: false })
  })
})

describe('gainOf', () => {
  it('is silent when muted or at 0, full at 10, on a curve between', () => {
    expect(gainOf({ volume: 10, muted: true })).toBe(0)
    expect(gainOf({ volume: 0, muted: false })).toBe(0)
    expect(gainOf({ volume: 10, muted: false })).toBe(1)
    expect(gainOf({ volume: 5, muted: false })).toBe(0.25)
  })
})

describe('readSound and writeSound', () => {
  it('a match remembers the last settings', () => {
    const storage = memory()
    writeSound(storage, { volume: 3, muted: true })
    expect(readSound(storage)).toEqual({ volume: 3, muted: true })
  })

  it('a first match, or no storage at all, starts on the defaults', () => {
    expect(readSound(memory())).toEqual(DEFAULT_SOUND)
    expect(readSound(null)).toEqual(DEFAULT_SOUND)
  })

  it.each([
    ['not JSON', '{oops'],
    ['not an object', '7'],
    ['a volume out of range', '{"volume":42,"muted":false}'],
    ['a volume that is not a whole step', '{"volume":2.5,"muted":false}'],
    ['no muted flag', '{"volume":3}'],
  ])('ignores stored settings that are %s', (_, raw) => {
    expect(readSound(memory({ [SOUND_STORAGE_KEY]: raw }))).toEqual(DEFAULT_SOUND)
  })

  it('a storage that throws changes nothing and breaks nothing', () => {
    const broken: SettingsStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('quota')
      },
    }
    expect(readSound(broken)).toEqual(DEFAULT_SOUND)
    expect(() => writeSound(broken, DEFAULT_SOUND)).not.toThrow()
  })
})
