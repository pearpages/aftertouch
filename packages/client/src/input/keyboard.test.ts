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
    // Esc is also a menu's back key (#171).
    const menuKeys = code === 'Escape' ? ['back'] : []
    expect(input.read()).toEqual({ ...NO_INPUT, [action]: true, menuKeys })
    target.dispatchEvent(key('keyup', code))
    expect(input.read()).toEqual(NO_INPUT)
  })

  it.each([
    ['-', 'quieter'],
    ['+', 'louder'],
    ['=', 'louder'],
  ] as const)(
    'reads the volume key %s by its character, whatever the layout',
    (character, action) => {
      const target = new EventTarget()
      const input = keyboardInput(target)
      // Slash: where − is on a Spanish or Catalan keyboard.
      target.dispatchEvent(Object.assign(key('keydown', 'Slash'), { key: character }))
      expect(input.read()).toEqual({ ...NO_INPUT, [action]: true })
    },
  )

  it('reads M, − and + as presses: each one once, however short, never as held', () => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    target.dispatchEvent(key('keydown', 'KeyM'))
    target.dispatchEvent(key('keyup', 'KeyM'))
    expect(input.read()).toEqual({ ...NO_INPUT, mute: true })
    expect(input.read()).toEqual(NO_INPUT)
    target.dispatchEvent(key('keydown', 'KeyM'))
    expect(input.read().mute).toBe(true)
    expect(input.read().mute).toBe(false)
  })

  it('reads Tab as a press, for the line-ups: once, however short, and not again while held', () => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    const tab = key('keydown', 'Tab')
    target.dispatchEvent(tab)
    target.dispatchEvent(key('keyup', 'Tab'))
    expect(tab.defaultPrevented).toBe(true)
    expect(input.read()).toEqual({ ...NO_INPUT, lineups: true })
    expect(input.read()).toEqual(NO_INPUT)
    target.dispatchEvent(Object.assign(key('keydown', 'Tab'), { repeat: true }))
    expect(input.read().lineups).toBe(false)
  })

  it('holding + keeps raising the volume; holding M toggles once', () => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    const repeat = (code: string, character: string) =>
      Object.assign(key('keydown', code), { key: character, repeat: true })
    target.dispatchEvent(Object.assign(key('keydown', 'Equal'), { key: '=' }))
    input.read()
    target.dispatchEvent(repeat('Equal', '='))
    expect(input.read().louder).toBe(true)
    target.dispatchEvent(key('keydown', 'KeyM'))
    input.read()
    target.dispatchEvent(repeat('KeyM', 'm'))
    expect(input.read().mute).toBe(false)
  })

  it('leaves Ctrl or Cmd with − and + to the browser, which zooms with them', () => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    const zoom = Object.assign(key('keydown', 'Equal'), { key: '=', metaKey: true })
    target.dispatchEvent(zoom)
    expect(zoom.defaultPrevented).toBe(false)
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

  it('no longer runs on the arrows: they only move on menus (#171)', () => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    target.dispatchEvent(key('keydown', 'ArrowUp'))
    expect(input.read()).toEqual({ ...NO_INPUT, menuKeys: ['up'] })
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

describe('keyboardInput on menus (#171)', () => {
  it('reads B as a press, once', () => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    target.dispatchEvent(key('keydown', 'KeyB'))
    target.dispatchEvent(key('keyup', 'KeyB'))
    expect(input.read().bench).toBe(true)
    expect(input.read().bench).toBe(false)
  })

  it('collects the menu keys pressed since the last read, in order, repeats included', () => {
    const target = new EventTarget()
    const input = keyboardInput(target)
    for (const code of ['ArrowDown', 'KeyK', 'Enter', 'Escape', 'KeyF'])
      target.dispatchEvent(key('keydown', code))
    target.dispatchEvent(Object.assign(key('keydown', 'ArrowUp'), { repeat: true }))
    expect(input.read().menuKeys).toEqual(['down', 'down', 'choose', 'back', 'up'])
    expect(input.read().menuKeys).toEqual([])
  })
})
