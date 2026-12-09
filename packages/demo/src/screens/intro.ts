import { LETTER_H, LOGO_LEFT_PX, LOGO_SCALE, LOGO_TEXT, LOGO_TOP_PX, LOGO_W_PX } from './logo.ts'

/**
 * The intro (#128), as a timeline: what is on screen `ms` after it began. In order: the two
 * floodlights come on over the stadium, a ball bounces in across the pitch and comes to
 * rest, the logo's letters drop in one by one and settle, a shine sweeps across them, the
 * subtitle types itself out, and PRESS SPACE blinks. At `INTRO_MS` it hands over to the menu, which starts as the intro
 * ends; any key, click or tap skips there sooner.
 */
export const INTRO_MS = 5600

/** The subtitle, under the logo, on the intro and the menu alike. */
export const SUBTITLE = 'CLOSE CONTROL FOOTBALL'

/** When each floodlight comes on. */
const LIGHT_MS = [250, 500] as const

/** The ball: when it comes in and comes to rest, and where it runs, in fine view pixels. */
const BALL_IN_MS = 700
const BALL_STOP_MS = 2300
const BALL_FROM_X = -16
/** Right of the menu's hint line, where the menu keeps it. */
export const BALL_REST_X = 640
export const BALL_GROUND_Y = 402
/** The ball's first bounce height, how many bounces, and how fast they die away. */
const BOUNCE_PX = 64
const BOUNCES = 4
const BOUNCE_DECAY = 0.55

/** The letters: when the first starts to fall, the gap to the next, the fall and the settle. */
const LETTERS_FROM_MS = 1300
const LETTER_GAP_MS = 110
const FALL_MS = 320
const SETTLE_MS = 140
/** How high a letter starts above its place, and how far it rebounds when it lands. */
const FALL_PX = 140
const REBOUND_PX = 10

/** The shine: when it crosses the logo, and how wide it is. */
const SHINE_FROM_MS = 3150
const SHINE_MS = 900
export const SHINE_HALF_PX = 22

/** The subtitle types one character every so often, from this moment. */
const SUBTITLE_FROM_MS = 3500
const SUBTITLE_CHAR_MS = 35

/** PRESS SPACE: from this moment, on and off. */
const PRESS_FROM_MS = 4300
const PRESS_ON_MS = 420
const PRESS_OFF_MS = 230

/** One moment of the intro. */
export interface IntroFrame {
  /** How many of the two floodlights are on. */
  readonly lights: number
  /** The ball's centre in view pixels, or null before it comes in. */
  readonly ball: { readonly x: number; readonly y: number } | null
  /** Each letter's top, in view pixels, and whether it has settled. */
  readonly letters: readonly { readonly topPx: number; readonly settled: boolean }[]
  /** The middle of the shine across the logo, in view pixels, or null when there is none. */
  readonly shineX: number | null
  /** How many characters of the subtitle show. */
  readonly subtitleChars: number
  /** PRESS SPACE shows. */
  readonly pressOn: boolean
  /** The intro is over: on to the menu. */
  readonly done: boolean
}

/**
 * The intro `ms` after it began.
 *
 * @example introFrame(INTRO_MS).done // true
 */
export function introFrame(ms: number): IntroFrame {
  return {
    lights: LIGHT_MS.filter((at) => ms >= at).length,
    ball: ballAt(ms),
    letters: [...LOGO_TEXT].map((_, i) => letterAt(ms - LETTERS_FROM_MS - i * LETTER_GAP_MS)),
    shineX: shineAt(ms),
    subtitleChars: Math.min(
      SUBTITLE.length,
      Math.max(0, Math.floor((ms - SUBTITLE_FROM_MS) / SUBTITLE_CHAR_MS)),
    ),
    pressOn:
      ms >= PRESS_FROM_MS && (ms - PRESS_FROM_MS) % (PRESS_ON_MS + PRESS_OFF_MS) < PRESS_ON_MS,
    done: ms >= INTRO_MS,
  }
}

/** The ball rolls in and bounces lower each time, then rests at the centre. */
function ballAt(ms: number): { x: number; y: number } | null {
  if (ms < BALL_IN_MS) return null
  const t = Math.min(1, (ms - BALL_IN_MS) / (BALL_STOP_MS - BALL_IN_MS))
  // Eased out: fast in, slowing to a stop.
  const x = BALL_FROM_X + (BALL_REST_X - BALL_FROM_X) * (1 - (1 - t) * (1 - t))
  const bounce = Math.min(BOUNCES - 1, Math.floor(t * BOUNCES))
  const within = t * BOUNCES - bounce
  const height = t >= 1 ? 0 : BOUNCE_PX * BOUNCE_DECAY ** bounce * 4 * within * (1 - within)
  return { x: Math.round(x), y: Math.round(BALL_GROUND_Y - height) }
}

/** A letter `sinceMs` after it starts to fall: falling faster and faster, then a small rebound. */
function letterAt(sinceMs: number): { topPx: number; settled: boolean } {
  if (sinceMs < 0) return { topPx: LOGO_TOP_PX - FALL_PX - LETTER_H * LOGO_SCALE, settled: false }
  if (sinceMs < FALL_MS) {
    const t = sinceMs / FALL_MS
    return { topPx: Math.round(LOGO_TOP_PX - FALL_PX * (1 - t * t)), settled: false }
  }
  const t = (sinceMs - FALL_MS) / SETTLE_MS
  if (t < 1)
    return { topPx: Math.round(LOGO_TOP_PX - REBOUND_PX * 4 * t * (1 - t)), settled: false }
  return { topPx: LOGO_TOP_PX, settled: true }
}

function shineAt(ms: number): number | null {
  const t = (ms - SHINE_FROM_MS) / SHINE_MS
  if (t < 0 || t > 1) return null
  const from = LOGO_LEFT_PX - SHINE_HALF_PX
  return Math.round(from + (LOGO_W_PX + 2 * SHINE_HALF_PX) * t)
}
