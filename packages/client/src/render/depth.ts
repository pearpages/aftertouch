import { NO_PLAYER } from '@aftertouch/engine'

/*
 * The draw order of the bodies on the pitch (#97): the farthest up the screen first, so the
 * nearer stand in front. The ball takes its place among the players by where it is on the
 * grass, so it hides behind a player's legs when it is beyond them.
 */

/** Stands for the ball in a draw order. */
export const BALL = -1

/**
 * Player slots and `BALL`, in the order to draw them. `ys` are the players' pitch y (up the
 * screen is +y); `ballY` is the ball's. A ball level with a player is drawn in front of them,
 * and a ball in a keeper's hands (`heldBy`, or `NO_PLAYER`) is drawn just in front of that keeper.
 */
export function drawOrder(ys: readonly number[], ballY: number, heldBy: number): number[] {
  const order = ys.map((_, i) => i)
  order.sort((a, b) => ys[b]! - ys[a]!)
  const depth = heldBy !== NO_PLAYER ? ys[heldBy]! : ballY
  // The ball goes after every player at or beyond its depth.
  let at = 0
  while (at < order.length && ys[order[at]!]! >= depth) at++
  order.splice(at, 0, BALL)
  return order
}
