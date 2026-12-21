import type { MatchState } from '@aftertouch/engine'

/** The bodies a frame draws: the 22 players, then the ball. */
export const BODIES = 23

/** Each body's position one tick earlier, for the renderer to interpolate (`Frame.previous`). */
export interface Bodies {
  readonly x: Float64Array
  readonly y: Float64Array
}

export const newBodies = (): Bodies => ({
  x: new Float64Array(BODIES),
  y: new Float64Array(BODIES),
})

/** Copies where every body is now into `out`, before a tick moves them. */
export function rememberBodies(state: Readonly<MatchState>, out: Bodies): void {
  for (let slot = 0; slot < state.players.length; slot++) {
    out.x[slot] = state.players[slot]!.x
    out.y[slot] = state.players[slot]!.y
  }
  out.x[BODIES - 1] = state.ball.x
  out.y[BODIES - 1] = state.ball.y
}
