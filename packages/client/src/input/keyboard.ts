import { NO_INPUT, type InputSource, type InputState, type MenuKey } from '../ports.ts'
import { menuKeyOf } from './menu-keys.ts'

type Key = Exclude<keyof InputState, 'digit' | 'shift' | 'menuKeys'>

/**
 * The two-hand layout (#53): I J K L to run, F to shoot, D to pass, S to switch player, W to
 * sprint, Space to pause, Esc or Q to quit (#126: the first press pauses), Tab for the line-ups, B for the subs screen (#171); the number keys and Shift pick tactics in drills (ADR-0021);
 * M mutes, − and + set the volume (#27). Keys
 * are physical (`code`), so the layout holds on any keyboard; only − and + go by character.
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
  Tab: 'lineups',
  Escape: 'quit',
  KeyM: 'mute',
  KeyB: 'bench',
}

/**
 * The volume keys go by the character typed, not the physical key: − and + sit in different
 * places on each layout (on Spanish and Catalan keyboards, where US has / and ]).
 */
const BY_CHARACTER: Readonly<Record<string, Key>> = {
  '-': 'quieter',
  _: 'quieter',
  '+': 'louder',
  '=': 'louder',
}

/** The volume keys share the browser's zoom shortcuts: with Ctrl or Cmd they stay the browser's. */
const VOLUME: ReadonlySet<Key> = new Set(['quieter', 'louder'])
/**
 * Keys read as pressed since the last read, not as held: each press, however short, and each
 * repeat of a held − or +, is read once. M and Tab ignore repeats, so holding one toggles once.
 */
const PRESSED: ReadonlySet<Key> = new Set(['mute', 'quieter', 'louder', 'lineups', 'bench'])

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
  /** Menu keys pressed since the last read (#171), repeats included. */
  let menuKeys: MenuKey[] = []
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
    const menuKey = menuKeyOf(code)
    if (down && menuKey !== null) {
      menuKeys.push(menuKey)
      event.preventDefault()
    }
    const key = KEYS[code] ?? BY_CHARACTER[(event as KeyboardEvent).key ?? '']
    if (key === undefined) return
    const browserShortcut = (event as KeyboardEvent).ctrlKey || (event as KeyboardEvent).metaKey
    if (down && browserShortcut && VOLUME.has(key)) return
    event.preventDefault()
    if (PRESSED.has(key)) {
      const toggles = key === 'mute' || key === 'lineups' || key === 'bench'
      if (down && !(toggles && (event as KeyboardEvent).repeat)) held = { ...held, [key]: true }
      return
    }
    held = { ...held, [key]: down }
  }
  const onDown = listener(true)
  const onUp = listener(false)
  // Releasing everything when the window loses focus avoids a player running on forever.
  const onBlur = () => {
    held = NO_INPUT
    shiftDown = false
    menuKeys = []
  }
  target.addEventListener('keydown', onDown)
  target.addEventListener('keyup', onUp)
  target.addEventListener('blur', onBlur)
  return {
    read: () => {
      const now = menuKeys.length === 0 ? held : { ...held, menuKeys }
      if (menuKeys.length > 0) menuKeys = []
      digitSeen = true
      if (held.mute || held.quieter || held.louder || held.lineups || held.bench) {
        held = { ...held, mute: false, quieter: false, louder: false, lineups: false, bench: false }
      }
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
