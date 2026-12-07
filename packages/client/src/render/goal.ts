import { GOAL_DEPTH_M, GOAL_HALF_WIDTH_M, GOAL_HEIGHT_M } from '@aftertouch/engine'
import { PIXELS_PER_METRE } from '../camera/camera.ts'

/*
 * The goals' pixel art (#109), drawn for Aftertouch (P1). The view is top down with heights
 * drawn straight up the screen, so a goal is a box: the posts and bar on the goal line, the
 * net running back `GOAL_DEPTH_M` behind it at the bar's height. In that view the whole goal
 * is one rectangle: the roof at the top, the back of the net below it, and the posts and bar
 * over both. A goal is painted once, in two layers drawn apart in depth:
 *
 * - the net, the part farther from the camera at the top end, nearer at the bottom end;
 * - the frame, the posts and the bar, on the goal line.
 */

/** Heights are drawn this many pixels a metre up the screen: the ball's too, so it meets the bar. */
export const HEIGHT_PX_PER_METRE = 8

const HALF_WIDTH_PX = Math.round(GOAL_HALF_WIDTH_M * PIXELS_PER_METRE)
const HEIGHT_PX = Math.round(GOAL_HEIGHT_M * HEIGHT_PX_PER_METRE)
const DEPTH_PX = Math.round(GOAL_DEPTH_M * PIXELS_PER_METRE)

/** Both layers' size: the goal's width, post to post, by its height plus the net's depth. */
export const GOAL_SPRITE = {
  width: 2 * HALF_WIDTH_PX + 1,
  height: HEIGHT_PX + DEPTH_PX + 1,
} as const

/** The row of the goal line in the sprite, at the top end (`end` 1) or the bottom end (−1). */
export const goalLineRow = (end: number): number => (end > 0 ? HEIGHT_PX + DEPTH_PX : HEIGHT_PX)

const COLOURS = {
  post: '#f7f9f7',
  postShade: '#aeb8ae',
  cord: '#b4beb4',
  net: 'rgba(232, 240, 232, 0.45)',
  roof: 'rgba(232, 240, 232, 0.7)',
  ground: 'rgba(0, 0, 0, 0.18)',
}

/** The canvas calls painting the goal needs. */
interface PixelTarget {
  fillStyle: string | CanvasGradient | CanvasPattern
  fillRect(x: number, y: number, w: number, h: number): void
}

/**
 * Paints the net of the goal at `end` (1 the top, −1 the bottom): the shade on the grass
 * inside it, the roof (rows 0 to the bar's depth), the back of the net, and the cords along
 * their edges and the sides. A 3-pixel mesh, see-through between the cords.
 */
export function paintGoalNet(ctx: PixelTarget, end: number): void {
  const { width } = GOAL_SPRITE
  const line = goalLineRow(end)
  const backGround = end > 0 ? line - DEPTH_PX : line + DEPTH_PX
  const backTop = backGround - HEIGHT_PX
  // The grass inside the goal, between the goal line and the back of the net.
  ctx.fillStyle = COLOURS.ground
  ctx.fillRect(1, Math.min(line, backGround) + 1, width - 2, DEPTH_PX - 1)
  // The roof: from the bar back to the top of the back net.
  const roofTop = Math.min(backTop, line - HEIGHT_PX)
  const roofBottom = Math.max(backTop, line - HEIGHT_PX)
  mesh(ctx, roofTop, roofBottom, COLOURS.roof)
  // The back of the net, under the roof.
  mesh(ctx, roofBottom + 1, backGround, COLOURS.net)
  // Cords: along the top and the foot of the back, the far edge of the roof, and down the sides.
  ctx.fillStyle = COLOURS.cord
  for (const row of [backTop, backGround, roofTop]) ctx.fillRect(0, row, width, 1)
  ctx.fillRect(0, roofTop, 1, backGround - roofTop + 1)
  ctx.fillRect(width - 1, roofTop, 1, backGround - roofTop + 1)
}

/** A 3-pixel mesh across the goal's width, rows `top` to `bottom`. */
function mesh(ctx: PixelTarget, top: number, bottom: number, colour: string): void {
  ctx.fillStyle = colour
  for (let row = top; row <= bottom; row++) {
    if (row % 3 === 0) {
      ctx.fillRect(1, row, GOAL_SPRITE.width - 2, 1)
      continue
    }
    for (let col = 3; col < GOAL_SPRITE.width - 1; col += 3) ctx.fillRect(col, row, 1, 1)
  }
}

/**
 * Paints the frame of the goal at `end`: two posts 2 pixels wide from the goal line up to the
 * bar, and the bar 2 pixels deep across, lit from the top left, shaded on the right and below.
 */
export function paintGoalFrame(ctx: PixelTarget, end: number): void {
  const { width } = GOAL_SPRITE
  const line = goalLineRow(end)
  const bar = line - HEIGHT_PX
  for (const left of [0, width - 2]) {
    ctx.fillStyle = COLOURS.post
    ctx.fillRect(left, bar, 1, HEIGHT_PX + 1)
    ctx.fillStyle = COLOURS.postShade
    ctx.fillRect(left + 1, bar, 1, HEIGHT_PX + 1)
  }
  ctx.fillStyle = COLOURS.post
  ctx.fillRect(0, bar, width, 1)
  ctx.fillStyle = COLOURS.postShade
  ctx.fillRect(1, bar + 1, width - 2, 1)
}
