import { NO_INPUT, type InputSource, type InputState } from '../ports.ts'

type Key = keyof InputState

/**
 * The two-hand layout (#53): I J K L to run, F to shoot, D to pass, S to switch player, E to
 * sprint, Space to pause. Keys are physical (`code`), so the layout holds on any keyboard.
 */
const KEYS: Readonly<Record<string, Key>> = {
  KeyI: 'up',
  KeyK: 'down',
  KeyJ: 'left',
  KeyL: 'right',
  KeyF: 'shoot',
  KeyD: 'pass',
  KeyS: 'switch',
  KeyE: 'sprint',
  Space: 'pause',
}

/**
 * An InputSource over keyboard events on `target` (the window, in the browser). It keeps the
 * page from scrolling on the keys it uses and leaves every other key alone.
 *
 * @example const input = keyboardInput(window); input.read().up
 */
export function keyboardInput(target: EventTarget): InputSource {
  let held: InputState = NO_INPUT
  const listener = (down: boolean) => (event: Event) => {
    const key = KEYS[(event as KeyboardEvent).code]
    if (key === undefined) return
    event.preventDefault()
    held = { ...held, [key]: down }
  }
  const onDown = listener(true)
  const onUp = listener(false)
  // Releasing everything when the window loses focus avoids a player running on forever.
  const onBlur = () => (held = NO_INPUT)
  target.addEventListener('keydown', onDown)
  target.addEventListener('keyup', onUp)
  target.addEventListener('blur', onBlur)
  return {
    read: () => held,
    dispose: () => {
      target.removeEventListener('keydown', onDown)
      target.removeEventListener('keyup', onUp)
      target.removeEventListener('blur', onBlur)
      held = NO_INPUT
    },
  }
}
