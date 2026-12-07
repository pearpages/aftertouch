import type { BinaryAngle } from '@aftertouch/engine'
import type { InputState } from '../ports.ts'

/**
 * The running direction the arrows ask for, as a binary angle, or null to stand. Up the
 * screen is +y, the way the home side attacks in the first half. Opposite arrows cancel.
 *
 * @example toDirection({ ...NO_INPUT, up: true, right: true }) // 128
 */
export function toDirection(input: InputState): BinaryAngle | null {
  const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0)
  const dy = (input.up ? 1 : 0) - (input.down ? 1 : 0)
  if (dx === 0 && dy === 0) return null
  return EIGHT_WAY[(dy + 1) * 3 + (dx + 1)] ?? null
}

/** Indexed by (dy + 1) × 3 + (dx + 1). */
const EIGHT_WAY: readonly (BinaryAngle | null)[] = [640, 768, 896, 512, null, 0, 384, 256, 128]
