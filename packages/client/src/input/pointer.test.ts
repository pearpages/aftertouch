import { describe, expect, it } from 'vitest'
import { pointerInput } from './pointer.ts'

const at = (type: string, clientX: number, clientY: number): Event =>
  Object.assign(new Event(type), { clientX, clientY })

describe('pointerInput (#171)', () => {
  const toView = (x: number, y: number) => (x < 0 ? null : { x: x / 2, y: y / 2 })

  it('reads where the pointer moved or pressed, in view pixels, once', () => {
    const target = new EventTarget()
    const pointer = pointerInput(target, toView)
    expect(pointer.read()).toBeNull()
    target.dispatchEvent(at('pointermove', 40, 20))
    expect(pointer.read()).toEqual({ x: 20, y: 10, pressed: false })
    expect(pointer.read()).toBeNull()
    target.dispatchEvent(at('pointerdown', 40, 20))
    target.dispatchEvent(at('pointermove', 60, 20))
    expect(pointer.read()).toEqual({ x: 30, y: 10, pressed: true })
  })

  it('ignores the pointer off the screen, and everything once disposed', () => {
    const target = new EventTarget()
    const pointer = pointerInput(target, toView)
    target.dispatchEvent(at('pointerdown', -5, 20))
    expect(pointer.read()).toBeNull()
    pointer.dispose()
    target.dispatchEvent(at('pointerdown', 40, 20))
    expect(pointer.read()).toBeNull()
  })
})
