import type { Formation, PlayerId, Side } from '@aftertouch/contract'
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
  | {
      /**
       * Sprint or stop sprinting (#56): kept until the next sprint command. While running with
       * energy left the player goes 25% over top speed, spending energy; it refills otherwise.
       */
      readonly type: 'sprint'
      readonly player: number
      readonly on: boolean
    }
  | {
      /**
       * A pass (#54): below `PASS_INTO_SPACE_FROM` (0.5), to the nearest team-mate in front of
       * the player (within 45° of their facing), else in front or level (90°), at their feet,
       * never behind; with nobody there, 10 m into space ahead. Along
       * the ground up to 25 m, lofted further. From 0.5 up it goes into space the way the
       * player faces, 10 m to 55 m (#70, #100). Wasted if the ball is not at their feet.
       */
      readonly type: 'pass'
      readonly player: number
      readonly power: number
    }
  | {
      /**
       * A steal (#57): a player locked on the opposing carrier tries to take the ball, a roll
       * of `tackling` against `dribbling`. Ignored when not locked, and for 0.5 s after a
       * failed one.
       */
      readonly type: 'steal'
      readonly player: number
      /**
       * The force, 0–1 (ADR-0020); values outside are clamped. Harder wins the ball more
       * often; at full force (0.8 up) it may foul.
       */
      readonly power: number
    }
  | {
      /**
       * A tackle: a slide the way the player runs if they are running, a standing tackle if
       * not. It takes the ball, or fouls the player in the way. Ignored with no opponent
       * within 4 m (#57), while the player is already tackling or down after a slide, and
       * while the ball is dead.
       */
      readonly type: 'tackle'
      readonly player: number
      /**
       * The force, 0–1 (ADR-0020); values outside are clamped. Soft (below 0.4) is always
       * standing, reaches less and is cleaner; full (0.8 up) is always a slide, reaches
       * further and fouls more, with heavier cards.
       */
      readonly power: number
    }
  | {
      /**
       * The human asks to control another player: the next one nearest the ball, defending or
       * attacking (#55); ignored while their player has the ball at their feet. The AI never
       * sends it.
       */
      readonly type: 'switch'
    }
  | {
      /**
       * A side's new formation and tactic slider (ADR-0021): the team re-forms at once into
       * the new banks, and the match report gets a `tacticChange`. Ignored when nothing
       * changes. A tactic outside 0–100 or not a whole number is refused. The AI never sends it.
       */
      readonly type: 'tactic'
      readonly side: Side
      readonly formation: Formation
      readonly tactic: number
    }
  | {
      /**
       * A substitution (#168): the bench player `on` takes the place of the player in slot
       * `off`, from their side's bench (`substitute`). Ignored after five, for a player out of
       * play, for one who already came on, and after full time. The AI never sends it (P3).
       */
      readonly type: 'substitute'
      readonly off: number
      readonly on: PlayerId
    }

/**
 * Commands collected during a tick, in a buffer that is reused: `count` says how many of
 * `items` are this tick's. Emptying it sets `count` to 0 and keeps the array, so it allocates
 * nothing once grown (P11); `items.length = 0` would drop the array's storage every tick.
 */
export interface CommandBuffer {
  readonly items: Command[]
  count: number
}

export const commandBuffer = (): CommandBuffer => ({ items: [], count: 0 })

export function pushCommand(buffer: CommandBuffer, command: Command): void {
  buffer.items[buffer.count] = command
  buffer.count += 1
}
