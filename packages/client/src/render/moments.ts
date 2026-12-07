import type { Side } from '@aftertouch/contract'
import type { EngineEvent } from '@aftertouch/engine'

/*
 * The moments a player's sprite shows besides running (#95), read from the state the renderer
 * is given: a kick, and their side's goal. The engine logs no event for every kick, so a kick
 * is read off the ball: it suddenly goes faster, last touched by the kicker.
 */

/** A jump in the ball's speed this big between two frames is a kick, in metres per tick. */
export const KICK_SPEED_JUMP_M_PER_TICK = 0.08

/** Remembers when each player last kicked the ball. */
export function kickWatch() {
  const kickedAt: number[] = []
  let lastSpeed = 0
  let lastTick = -1
  return {
    /** Looks at the ball as it is at `tick`. */
    observe(
      ball: { readonly vx: number; readonly vy: number; readonly lastTouch: number },
      tick: number,
    ): void {
      // Time going back is a new match or a scenario run again: forget the old kicks.
      if (tick < lastTick) kickedAt.length = 0
      if (tick === lastTick) return
      const speed = Math.hypot(ball.vx, ball.vy)
      if (speed - lastSpeed > KICK_SPEED_JUMP_M_PER_TICK && ball.lastTouch >= 0) {
        kickedAt[ball.lastTouch] = tick
      }
      lastSpeed = speed
      lastTick = tick
    },
    /** Ticks since player `i` last kicked, or Infinity. */
    agoTicks(i: number, tick: number): number {
      const at = kickedAt[i]
      return at === undefined ? Infinity : tick - at
    },
  }
}

/** Ticks since `side` last scored, or Infinity if not within `withinTicks`. */
export function scoredAgoTicks(
  events: readonly EngineEvent[],
  side: Side,
  tick: number,
  withinTicks: number,
): number {
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i]!
    if (tick - event.tick > withinTicks) return Infinity
    if (event.type === 'goal' && event.side === side) return tick - event.tick
  }
  return Infinity
}
