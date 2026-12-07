import { PITCH_HALF_LENGTH_M, PITCH_HALF_WIDTH_M } from '@aftertouch/engine'
import type { Camera } from '../ports.ts'

/** The game is drawn at 384 × 216 and 5 pixels a metre, so the view is 76.8 × 43.2 m. */
export const VIEW_WIDTH_PX = 384
export const VIEW_HEIGHT_PX = 216
export const PIXELS_PER_METRE = 5
export const VIEW_WIDTH_M = VIEW_WIDTH_PX / PIXELS_PER_METRE
export const VIEW_HEIGHT_M = VIEW_HEIGHT_PX / PIXELS_PER_METRE

/** The share of the gap to its target the camera closes each tick: the lag. */
export const CAMERA_LAG = 0.08
/**
 * How much the camera may show past the goal lines: room for the nets, the top one's 45 px
 * standing up the screen above its line (#109).
 */
const BEYOND_GOAL_LINE_M = 10
/** And past the touchlines. */
const BEYOND_TOUCHLINE_M = 4

const MAX_Y = Math.max(0, PITCH_HALF_LENGTH_M + BEYOND_GOAL_LINE_M - VIEW_HEIGHT_M / 2)
const MAX_X = Math.max(0, PITCH_HALF_WIDTH_M + BEYOND_TOUCHLINE_M - VIEW_WIDTH_M / 2)

export const newCamera = (x = 0, y = 0): Camera => ({ x: clamp(x, MAX_X), y: clamp(y, MAX_Y) })

/**
 * Moves the camera one tick toward a target, with lag, and keeps the view on the pitch. The
 * view is wider than the pitch, so it only ever scrolls along it.
 */
export function followTarget(camera: Camera, targetX: number, targetY: number): void {
  camera.x = clamp(camera.x + (targetX - camera.x) * CAMERA_LAG, MAX_X)
  camera.y = clamp(camera.y + (targetY - camera.y) * CAMERA_LAG, MAX_Y)
}

const clamp = (v: number, limit: number): number => Math.min(limit, Math.max(-limit, v))
