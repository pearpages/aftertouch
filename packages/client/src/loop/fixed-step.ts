/** One engine tick of wall time: the engine steps at 60 Hz whatever the screen does. */
export const STEP_MS = 1000 / 60
/** After a long pause (a background tab), catch up at most this much, then carry on. */
export const MAX_STEPS_PER_FRAME = 5
/** Float slack so 60 frames of 1/60 s make exactly 60 steps. */
const SLACK_MS = 1e-6

export interface StepsDue {
  /** Engine steps to run this frame. */
  readonly steps: number
  /** Wall time left over, carried to the next frame. */
  readonly carryMs: number
  /** How far between two ticks the screen is, 0–1, for interpolation. */
  readonly alpha: number
}

/**
 * How many engine steps a frame owes, given the time carried from the last frame and the
 * time since. Pure.
 *
 * @example stepsDue(0, 1000 / 30) // { steps: 2, carryMs: ~0, alpha: ~0 }
 */
export function stepsDue(carryMs: number, elapsedMs: number): StepsDue {
  const total = carryMs + Math.max(0, elapsedMs)
  const owed = Math.floor((total + SLACK_MS) / STEP_MS)
  if (owed > MAX_STEPS_PER_FRAME) return { steps: MAX_STEPS_PER_FRAME, carryMs: 0, alpha: 0 }
  const carry = Math.max(0, total - owed * STEP_MS)
  return { steps: owed, carryMs: carry, alpha: Math.min(1, carry / STEP_MS) }
}
