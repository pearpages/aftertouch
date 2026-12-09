import { NO_INPUT, type InputSource, type InputState } from '../ports.ts'

type Key = Exclude<keyof InputState, 'digit' | 'shift'>

/**
 * The two-hand layout (#53): I J K L to run, F to shoot, D to pass, S to switch player, W to
 * sprint, Space to pause, Esc or Q to quit (#126: the first press pauses); the number keys and Shift pick tactics in drills (ADR-0021). Keys
 * are physical (`code`), so the layout holds on any keyboard.
 */
const KEYS: Readonly<Record<string, Key>> = {
  KeyI: 'up',
  KeyK: 'down',
  KeyJ: 'left',
  KeyL: 'right',
  KeyF: 'shoot',
  KeyD: 'pass',
  KeyS: 'switch',
  KeyW: 'sprint',
  Space: 'pause',
  KeyQ: 'quit',
  Escape: 'quit',
}

/**
 * An InputSource over keyboard events on `target` (the window, in the browser). It keeps the
 * page from scrolling on the keys it uses and leaves every other key alone.
 *
 * @example const input = keyboardInput(window); input.read().up
 */
export function keyboardInput(target: EventTarget): InputSource {
  let held: InputState = NO_INPUT
  let digitSeen = true
  let shiftDown = false
  let digitReleased = false
  const listener = (down: boolean) => (event: Event) => {
    const code = (event as KeyboardEvent).code
    if (code === 'ShiftLeft' || code === 'ShiftRight') {
      shiftDown = down
      return
    }
    const digit = /^Digit([0-9])$/.exec(code)
    if (digit !== null) {
      const n = Number(digit[1])
      if (down) {
        // Shift counts as it was when the number went down: a quick Shift+0 lets go of Shift first.
        held = { ...held, digit: n, shift: shiftDown || (event as KeyboardEvent).shiftKey === true }
        digitSeen = false
      } else if (held.digit === n) {
        // A tap shorter than a frame still counts: it is let go once it has been read.
        if (digitSeen) held = { ...held, digit: -1, shift: false }
        else digitReleased = true
      }
      return
    }
    const key = KEYS[code]
    if (key === undefined) return
    event.preventDefault()
    held = { ...held, [key]: down }
  }
  const onDown = listener(true)
  const onUp = listener(false)
  // Releasing everything when the window loses focus avoids a player running on forever.
  const onBlur = () => {
    held = NO_INPUT
    shiftDown = false
  }
  target.addEventListener('keydown', onDown)
  target.addEventListener('keyup', onUp)
  target.addEventListener('blur', onBlur)
  return {
    read: () => {
      const now = held
      digitSeen = true
      if (digitReleased) {
        digitReleased = false
        held = { ...held, digit: -1, shift: false }
      }
      return now
    },
    dispose: () => {
      target.removeEventListener('keydown', onDown)
      target.removeEventListener('keyup', onUp)
      target.removeEventListener('blur', onBlur)
      held = NO_INPUT
    },
  }
}
