import type { BinaryAngle } from '../../math/angle.ts'
import type { MatchState } from '../../model/state.ts'

/**
 * Where the steering of aftertouch comes from (ADR-0012). For a short window after a kick,
 * the ball reads one direction a tick from the strategy: sideways to the kick curls it,
 * against the kick lifts it, with the kick keeps it low. The physics is the same whatever the
 * source, so trying another control scheme (a separate command, a gamepad stick) is a new
 * strategy and one line in the pipeline.
 *
 * A strategy only reads the state; it never changes it.
 *
 * @example advanceBall(state, heldDirection)
 */
export interface AftertouchStrategy {
  readonly name: string
  /** The direction steering the ball the kicker just kicked, or null to leave it alone. */
  steer(state: Readonly<MatchState>, kicker: number): BinaryAngle | null
}

/** The kicker's held direction: the move command they are still sending. The default. */
export const heldDirection: AftertouchStrategy = {
  name: 'held direction',
  steer: (state, kicker) => state.players[kicker]?.intent ?? null,
}
