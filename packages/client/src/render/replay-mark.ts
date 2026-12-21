import { VIEW_HEIGHT_PX, VIEW_WIDTH_PX } from '../camera/camera.ts'
import type { ReplayMark } from '../ports.ts'
import { textWidthPx } from './pixel-font.ts'
import { PALETTE, type Paint } from './pixel-screen.ts'
import { RED_CARD } from './red-cards.ts'

/** The replay viewer's keys, along the bottom of the screen (#30). */
export const VIEWER_KEYS = 'SPACE PAUSE  < > GOALS  UP/DOWN SPEED  ESC BACK'

/**
 * A replay is on screen (#30): REPLAY top right, under the sound meter, with a red light that
 * blinks while it plays. The viewer adds its keys along the bottom.
 */
export function drawReplayMark(paint: Paint, tick: number, mark: ReplayMark): void {
  const text = replayMarkText(tick, mark)
  const pad = 3
  const light = 5
  const width = light + pad + textWidthPx(text) + pad * 2
  const left = VIEW_WIDTH_PX - width - 4
  const top = 18
  paint.rect(left, top, width, 11, SHADE)
  const blinkOn = mark.speed === 0 || Math.floor(tick / BLINK_TICKS) % 2 === 0
  if (blinkOn) paint.rect(left + pad, top + 3, light, light, RED_CARD)
  paint.text(text, left + pad + light + pad, top + 2, { colour: PALETTE.ink })
  if (!mark.viewer) return
  const keysWidth = textWidthPx(VIEWER_KEYS) + pad * 2
  const keysLeft = Math.round((VIEW_WIDTH_PX - keysWidth) / 2)
  const keysTop = VIEW_HEIGHT_PX - 30
  paint.rect(keysLeft, keysTop, keysWidth, 11, SHADE)
  paint.text(VIEWER_KEYS, keysLeft + pad, keysTop + 2, { colour: PALETTE.ink })
}

/**
 * What the mark says: REPLAY, with the speed when it is not 1 (PAUSED when it stands
 * still), and in the viewer the tick, so a bug report can say exactly when.
 *
 * @example replayMarkText(1234, { speed: 2, viewer: true }) // 'REPLAY  X2  TICK 1234'
 */
export function replayMarkText(tick: number, mark: ReplayMark): string {
  const label =
    mark.speed === 0 ? 'REPLAY  PAUSED' : mark.speed === 1 ? 'REPLAY' : `REPLAY  X${mark.speed}`
  return mark.viewer ? `${label}  TICK ${tick}` : label
}

/** The light blinks every half second of the replay. */
const BLINK_TICKS = 30
const SHADE = 'rgba(0, 0, 0, 0.6)'
