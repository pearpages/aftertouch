import { describe, expect, it } from 'vitest'
import { NO_INPUT } from '../ports.ts'
import { keyboardInput } from './keyboard.ts'

const key = (type: 'keydown' | 'keyup', code: string): Event =>
  Object.assign(new Event(type, { cancelable: true }), { code })

describe('keyboardInput: an InputSource over keyboard events', () => {
  it('runs on I J K L', () => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    target.dispatchEvent(key('keydown', 'KeyI'))
    target.dispatchEvent(key('keydown', 'KeyJ'))
    expect(input.read()).toMatchObject({ up: true, left: true, down: false, right: false })
    target.dispatchEvent(key('keyup', 'KeyI'))
    target.dispatchEvent(key('keyup', 'KeyJ'))
    target.dispatchEvent(key('keydown', 'KeyK'))
    target.dispatchEvent(key('keydown', 'KeyL'))
    expect(input.read()).toMatchObject({ up: false, left: false, down: true, right: true })
  })

  it.each([
    ['KeyF', 'shoot'],
    ['KeyD', 'pass'],
    ['KeyS', 'switch'],
    ['KeyW', 'sprint'],
    ['Space', 'pause'],
    ['KeyQ', 'quit'],
    ['Escape', 'quit'],
  ] as const)('reports %s as %s', (code, action) => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    target.dispatchEvent(key('keydown', code))
    expect(input.read()).toEqual({ ...NO_INPUT, [action]: true })
    target.dispatchEvent(key('keyup', code))
    expect(input.read()).toEqual(NO_INPUT)
  })

  it('reports the number key held and Shift, for tactics (ADR-0021)', () => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    target.dispatchEvent(key('keydown', 'ShiftLeft'))
    target.dispatchEvent(key('keydown', 'Digit3'))
    expect(input.read()).toEqual({ ...NO_INPUT, digit: 3, shift: true })
    target.dispatchEvent(key('keydown', 'Digit0'))
    target.dispatchEvent(key('keyup', 'Digit3'))
    expect(input.read().digit).toBe(0)
    target.dispatchEvent(key('keyup', 'Digit0'))
    target.dispatchEvent(key('keyup', 'ShiftLeft'))
    expect(input.read()).toEqual(NO_INPUT)
  })

  it('keeps a number key tapped between two reads until it has been read once', () => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    target.dispatchEvent(key('keydown', 'Digit1'))
    target.dispatchEvent(key('keyup', 'Digit1'))
    expect(input.read().digit).toBe(1)
    expect(input.read().digit).toBe(-1)
  })

  it('keeps Shift with a number key tapped with it, even when Shift is let go first', () => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    target.dispatchEvent(key('keydown', 'ShiftLeft'))
    target.dispatchEvent(key('keydown', 'Digit0'))
    target.dispatchEvent(key('keyup', 'ShiftLeft'))
    target.dispatchEvent(key('keyup', 'Digit0'))
    expect(input.read()).toMatchObject({ digit: 0, shift: true })
    expect(input.read()).toEqual(NO_INPUT)
  })

  it('no longer runs on the arrows', () => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    target.dispatchEvent(key('keydown', 'ArrowUp'))
    expect(input.read()).toEqual(NO_INPUT)
  })

  it('keeps the page from scrolling on the keys it uses, and leaves others alone', () => {
    const target = new EventTarget()
    keyboardInput(target)
    const space = key('keydown', 'Space')
    const letter = key('keydown', 'KeyZ')
    target.dispatchEvent(space)
    target.dispatchEvent(letter)
    expect(space.defaultPrevented).toBe(true)
    expect(letter.defaultPrevented).toBe(false)
  })

  it('stops listening when disposed', () => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    input.dispose()
    target.dispatchEvent(key('keydown', 'KeyI'))
    expect(input.read().up).toBe(false)
  })
})
