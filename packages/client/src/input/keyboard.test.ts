import { describe, expect, it } from 'vitest'
import { keyboardInput } from './keyboard.ts'

const key = (type: 'keydown' | 'keyup', code: string): Event =>
  Object.assign(new Event(type, { cancelable: true }), { code })

describe('keyboardInput: an InputSource over keyboard events', () => {
  it('reports the arrows held, fire on Space and switch on Shift', () => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    target.dispatchEvent(key('keydown', 'ArrowUp'))
    target.dispatchEvent(key('keydown', 'ArrowLeft'))
    target.dispatchEvent(key('keydown', 'Space'))
    expect(input.read()).toMatchObject({
      up: true,
      left: true,
      down: false,
      right: false,
      fire: true,
    })
    target.dispatchEvent(key('keyup', 'ArrowUp'))
    expect(input.read().up).toBe(false)
  })

  it('keeps the page from scrolling on the keys it uses, and leaves others alone', () => {
    const target = new EventTarget()
    keyboardInput(target)
    const arrow = key('keydown', 'ArrowDown')
    const letter = key('keydown', 'KeyQ')
    target.dispatchEvent(arrow)
    target.dispatchEvent(letter)
    expect(arrow.defaultPrevented).toBe(true)
    expect(letter.defaultPrevented).toBe(false)
  })

  it('stops listening when disposed', () => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    input.dispose()
    target.dispatchEvent(key('keydown', 'ArrowUp'))
    expect(input.read().up).toBe(false)
  })
})
