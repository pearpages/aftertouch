import type { BinaryAngle } from '../math/angle.ts'

/**
 * What a human or the AI asks of a player, in one type for both (P3). Commands reach the
 * engine through `step`; recordings of a match are its commands, tick by tick.
 */
export type Command =
  | {
      readonly type: 'move'
      /** The player's slot: 0–10 home, 11–21 away, in the order of the sheet's starters. */
      readonly player: number
      /**
       * Where to run, or null to stop. Kept until the next move command for that player. Held
       * just after the player kicks, it is also the aftertouch (ADR-0012).
       */
      readonly direction: BinaryAngle | null
    }
  | {
      readonly type: 'kick'
      readonly player: number
      /**
       * 0 (a pass along the ground) to 1 (a full, rising shot); values outside are clamped.
       * The ball goes the way the player faces. Wasted if the ball is not at their feet.
       */
      readonly power: number
    }
