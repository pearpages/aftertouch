import type { Side } from '@aftertouch/contract'
import { angleOf, type EngineEvent } from '@aftertouch/engine'

/*
 * The moments a player's sprite shows besides running (#95), read from the state the renderer
 * is given: a kick, their side's goal, a steal or tackle tried, and a fall when fouled (#142). The engine logs no event for every kick, so a kick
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
      // Time going back is a new match or a drill run again: forget the old kicks.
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

/** What `tackleWatch` reads of the state. */
export interface TackleScene {
  readonly tick: number
  readonly events: readonly EngineEvent[]
  readonly players: readonly {
    readonly x: number
    readonly y: number
    readonly stealCooldownTicks: number
  }[]
  readonly restart: { readonly inTicks: number; readonly kind: string }
}

/** A fouled player on the ground: their slot, and the way their head lies (a binary angle). */
export interface Fall {
  readonly on: number
  readonly facing: number
}

/**
 * Remembers when each player last tried a steal or a tackle (#142), and who the latest foul
 * put down. A tackle or a steal that wins the ball or fouls logs a `tackle` event; a missed
 * steal logs none, so it is read off its cooldown starting. A fall lies the way the fouler
 * pushed: from them to the fouled player, as they stood at the foul.
 */
export function tackleWatch() {
  const triedAt: number[] = []
  const cooldowns: number[] = []
  let seen = 0
  let lastTick = -1
  let fall: Fall | null = null
  return {
    /** Looks at the state as it is now. */
    observe(scene: TackleScene): void {
      const { tick, events, players } = scene
      // Time going back is a new match or a drill run again: forget the old tries.
      if (tick < lastTick || events.length < seen) {
        triedAt.length = 0
        cooldowns.length = 0
        seen = 0
        fall = null
      }
      lastTick = tick
      for (; seen < events.length; seen++) {
        const event = events[seen]!
        if (event.type === 'tackle') triedAt[event.player] = event.tick
        else if (event.type === 'foul') {
          const by = players[event.by]!
          const on = players[event.on]!
          fall = { on: event.on, facing: angleOf(on.x - by.x, on.y - by.y) }
        }
      }
      for (let i = 0; i < players.length; i++) {
        const cooldown = players[i]!.stealCooldownTicks
        if (cooldown > (cooldowns[i] ?? 0)) triedAt[i] = tick
        cooldowns[i] = cooldown
      }
    },
    /** Ticks since player `i` last tried a steal or a tackle, or Infinity. */
    pokeAgoTicks(i: number, tick: number): number {
      const at = triedAt[i]
      return at === undefined ? Infinity : tick - at
    },
    /** The fouled player while the ball is dead after their foul (a free kick or a penalty), or null. */
    fallen(restart: TackleScene['restart']): Fall | null {
      const afterFoul = restart.kind === 'freeKick' || restart.kind === 'penalty'
      return restart.inTicks > 0 && afterFoul ? fall : null
    },
  }
}
