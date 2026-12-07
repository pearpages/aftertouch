import { describe, expect, it } from 'vitest'
import { NO_INPUT, type InputState } from '../ports.ts'
import { toDirection } from './direction.ts'

const held = (keys: Partial<InputState>): InputState => ({ ...NO_INPUT, ...keys })

describe('toDirection: the arrows become a running direction (up the screen is +y, the way home attacks)', () => {
  it.each([
    [{ right: true }, 0],
    [{ up: true, right: true }, 128],
    [{ up: true }, 256],
    [{ up: true, left: true }, 384],
    [{ left: true }, 512],
    [{ down: true, left: true }, 640],
    [{ down: true }, 768],
    [{ down: true, right: true }, 896],
  ])('%o runs at angle %i', (keys, angle) => {
    expect(toDirection(held(keys))).toBe(angle)
  })

  it('stands still with nothing held, or with opposite arrows cancelling out', () => {
    expect(toDirection(NO_INPUT)).toBe(null)
    expect(toDirection(held({ left: true, right: true }))).toBe(null)
    expect(toDirection(held({ up: true, down: true, left: true, right: true }))).toBe(null)
    expect(toDirection(held({ up: true, down: true, right: true }))).toBe(0)
  })
})
