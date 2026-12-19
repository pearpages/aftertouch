import type { PointerSource, PointerState } from '../ports.ts'

/**
 * A PointerSource over pointer events on `target` (the screen's canvas, #171): where the
 * mouse or a finger moved or pressed since the last read, in view pixels by `toView`; null
 * off the screen or when nothing happened.
 *
 * @example const pointer = pointerInput(screen.element, screen.toView); pointer.read()
 */
export function pointerInput(
  target: EventTarget,
  toView: (clientX: number, clientY: number) => { readonly x: number; readonly y: number } | null,
): PointerSource {
  let last: PointerState | null = null
  const listener = (pressed: boolean) => (event: Event) => {
    const { clientX, clientY } = event as PointerEvent
    const at = toView(clientX, clientY)
    if (at === null) return
    // A press stays a press until read, even if the pointer moves after it.
    last = { x: at.x, y: at.y, pressed: pressed || (last?.pressed ?? false) }
  }
  const onMove = listener(false)
  const onDown = listener(true)
  target.addEventListener('pointermove', onMove)
  target.addEventListener('pointerdown', onDown)
  return {
    read: () => {
      const now = last
      last = null
      return now
    },
    dispose: () => {
      target.removeEventListener('pointermove', onMove)
      target.removeEventListener('pointerdown', onDown)
      last = null
    },
  }
}
