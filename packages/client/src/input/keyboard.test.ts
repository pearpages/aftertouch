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
    ['KeyE', 'sprint'],
    ['Space', 'pause'],
  ] as const)('reports %s as %s', (code, action) => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    target.dispatchEvent(key('keydown', code))
    expect(input.read()).toEqual({ ...NO_INPUT, [action]: true })
    target.dispatchEvent(key('keyup', code))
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
    const letter = key('keydown', 'KeyQ')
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
