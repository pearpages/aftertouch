import { NO_PLAYER } from '@aftertouch/engine'

/*
 * The possession caption, bottom left, as on a TV broadcast: the shirt number and name of the
 * player on the ball. It slides in when a new player takes the ball, stays a moment after the
 * ball leaves them (a pass, a shot) and then fades, so a loose ball clears the screen.
 */

/** Ticks the caption slides in over when a new player takes the ball. */
export const SLIDE_TICKS = 8
/** Ticks the caption stays, whole, after the ball leaves its player. */
export const LINGER_TICKS = 60
/** Ticks it then takes to fade out. */
export const FADE_TICKS = 20
/** The longest name shown; a longer one is cut and ends in a dot. */
export const MAX_NAME_CHARS = 16

/** What the caption shows at a tick: whose it is, how opaque (0–1) and how far in (0–1). */
export interface CaptionLook {
  readonly slot: number
  readonly opacity: number
  readonly slideIn: number
}

/** What `captionWatch` reads of the ball: who has it at their feet, and who in their hands. */
export interface BallHolder {
  readonly carrier: number
  readonly hands: number
}

/** Follows who has the ball, tick by tick, to say what the caption shows. */
export function captionWatch() {
  let slot = NO_PLAYER
  let since = 0
  let lastHeld = 0
  let lastTick = -1
  return {
    /** Looks at the ball as it is at `tick`. */
    observe(ball: BallHolder, tick: number): void {
      // Time going back is a new match or a drill run again: start with no caption.
      if (tick < lastTick) slot = NO_PLAYER
      lastTick = tick
      const holder = ball.hands !== NO_PLAYER ? ball.hands : ball.carrier
      if (holder === NO_PLAYER) return
      if (holder !== slot || tick - lastHeld > LINGER_TICKS + FADE_TICKS) since = tick
      slot = holder
      lastHeld = tick
    },
    /** What the caption shows at `tick`, or null when nothing. */
    look(tick: number): CaptionLook | null {
      if (slot === NO_PLAYER) return null
      const away = tick - lastHeld - LINGER_TICKS
      if (away >= FADE_TICKS) return null
      return {
        slot,
        opacity: away <= 0 ? 1 : 1 - away / FADE_TICKS,
        slideIn: Math.min(1, (tick - since) / SLIDE_TICKS),
      }
    },
  }
}

/**
 * A player's name as the caption shows it: cut to `MAX_NAME_CHARS`, ending in a dot when cut.
 *
 * @example captionName('Bartholomew Featherstone') // 'BARTHOLOMEW FEA.'
 */
export function captionName(name: string): string {
  const trimmed = name.trim().toUpperCase()
  if (trimmed.length <= MAX_NAME_CHARS) return trimmed
  return `${trimmed.slice(0, MAX_NAME_CHARS - 1).trimEnd()}.`
}

/** Dark or light ink, whichever reads better on the `#rrggbb` colour `background`. */
export function inkOn(background: string): string {
  const n = Number.parseInt(background.slice(1), 16)
  const r = (n >> 16) & 0xff
  const g = (n >> 8) & 0xff
  const b = n & 0xff
  // Perceived brightness, 0–255 (ITU-R BT.601 weights).
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#101010' : '#ffffff'
}
