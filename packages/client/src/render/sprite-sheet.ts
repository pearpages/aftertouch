import { BALL_FRAMES, BALL_SIZE_PX, ballFrameOf, paintBallFrames } from './ball.ts'
import {
  ATLAS,
  RUN_FRAMES,
  STRIDE_CYCLE_M,
  looksFor,
  paintAtlas,
  paletteFor,
  spriteFor,
  type Pose,
  type SpriteKit,
} from './sprites.ts'

/*
 * Every player sprite on one sheet, for looking at the art (#95): the demo's dev-only
 * `#/sprites` page draws it, scaled up. Two kits side by side; in each, a column per direction
 * and a row per pose, the run and the celebration animated. Along the bottom, a row per kit: a
 * slide each way, in the columns' order (a fall is the same art turned round), then a dive right
 * and left; beside them the ball's four frames, then the ball rolling.
 */

/** The facings of the sheet's columns: down, down-right, right, up-right, up, then the left. */
export const SHEET_FACINGS = [768, 896, 0, 128, 256, 384, 512, 640] as const

/** What each row shows, top to bottom. */
export const SHEET_ROWS = [
  'stand',
  'run (animated)',
  ...Array.from({ length: RUN_FRAMES }, (_, k) => `run ${k + 1}`),
  'kick',
  'celebrate (animated)',
  'throw-in',
  'thrown',
] as const

const CELL_W = 17
const CELL_H = 26
const MARGIN = 4
const GAP = 8
const SLIDE_CELL_W = 20
const DIVE_CELL_W = 27
const GROUND_ROW_H = 18

/** Shirt numbers for the sheet's players, one and two digits. */
const SHEET_NUMBERS = [1, 4, 7, 9, 10, 11, 14, 23, 5, 8]

/** A pass's pace, for the rolling ball, in metres per tick (6 m/s). */
const BALL_ROLL_M_PER_TICK = 0.1

/** A sprinter's speed, for the animated run, in metres per tick (7.2 m/s). */
const RUN_M_PER_TICK = 0.12

const BLOCK_W = SHEET_FACINGS.length * CELL_W

/** The sheet's size in pixels, before scaling. */
export const SPRITE_SHEET = {
  width: MARGIN * 2 + BLOCK_W * 2 + GAP,
  height: MARGIN * 2 + SHEET_ROWS.length * CELL_H + GAP + GROUND_ROW_H * 2,
}

type Kit = SpriteKit

/**
 * Draws the sheet at 1:1 into `ctx`, `SPRITE_SHEET` in size, as it is at `tick` (60 a
 * second). Returns a function that draws again: the atlases are painted once.
 */
export function spriteSheet(
  ctx: CanvasRenderingContext2D,
  kits: readonly [Kit, Kit],
  createCanvas: () => HTMLCanvasElement,
): (tick: number) => void {
  // One atlas per player look and kit, as in a match: each cell gets its own player id.
  const atlases = new Map<string, HTMLCanvasElement>()
  const atlasFor = (id: string, kit: Kit) => {
    const key = `${id} ${kit.shirt} ${kit.shorts} ${kit.stripes ?? ''}`
    let atlas = atlases.get(key)
    if (atlas === undefined) {
      atlas = createCanvas()
      atlas.width = ATLAS.width
      atlas.height = ATLAS.height
      const actx = atlas.getContext('2d')!
      paintAtlas(
        actx,
        paletteFor(kit, looksFor(id)),
        SHEET_NUMBERS[atlases.size % SHEET_NUMBERS.length],
      )
      atlases.set(key, atlas)
    }
    return atlas
  }
  /** Draws a pose at (x, y), its top left, or with `bottom` its bottom row on y. */
  const draw = (
    pose: Pose,
    facing: number,
    id: string,
    kit: Kit,
    x: number,
    y: number,
    bottom = false,
  ) => {
    const { sprite, mirror } = spriteFor(pose, facing)
    if (bottom) y -= sprite.height - 1
    ctx.drawImage(
      atlasFor(id, kit),
      sprite.atlasX,
      mirror ? ATLAS.mirrorTop : 0,
      sprite.width,
      sprite.height,
      x,
      y,
      sprite.width,
      sprite.height,
    )
  }

  const ballFrames = createCanvas()
  ballFrames.width = BALL_SIZE_PX * BALL_FRAMES.length
  ballFrames.height = BALL_SIZE_PX
  paintBallFrames(ballFrames.getContext('2d')!)

  return (tick) => {
    // The pitch's grass, striped, so the art is seen as it is in a match.
    for (let y = 0, i = 0; y < SPRITE_SHEET.height; y += CELL_H, i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2e7d32' : '#338a37'
      ctx.fillRect(0, y, SPRITE_SHEET.width, CELL_H)
    }
    const stride = STRIDE_CYCLE_M / RUN_FRAMES
    const poses: Pose[] = [
      { kind: 'stand' },
      { kind: 'run', distanceM: tick * RUN_M_PER_TICK },
      ...Array.from({ length: RUN_FRAMES }, (_, k): Pose => ({
        kind: 'run',
        distanceM: (k + 0.5) * stride,
      })),
      { kind: 'kick' },
      { kind: 'celebrate', frame: Math.floor(tick / 12) & 1 },
      { kind: 'throwIn' },
      { kind: 'thrown' },
    ]
    kits.forEach((kit, k) => {
      const left = MARGIN + k * (BLOCK_W + GAP)
      SHEET_FACINGS.forEach((facing, col) => {
        poses.forEach((pose, row) => {
          const id = `sheet-${k}-${col}`
          draw(pose, facing, id, kit, left + col * CELL_W + 1, MARGIN + row * CELL_H + 1)
        })
      })
    })
    const groundTop = MARGIN + SHEET_ROWS.length * CELL_H + GAP
    kits.forEach((kit, k) => {
      const bottom = groundTop + (k + 1) * GROUND_ROW_H - 2
      SHEET_FACINGS.forEach((facing, col) => {
        draw(
          { kind: 'sliding' },
          facing,
          `sheet-slide-${k}`,
          kit,
          MARGIN + col * SLIDE_CELL_W,
          bottom,
          true,
        )
      })
      ;[0, 512].forEach((facing, m) => {
        const x = MARGIN + SHEET_FACINGS.length * SLIDE_CELL_W + m * DIVE_CELL_W
        draw({ kind: 'diving' }, facing, `sheet-dive-${k}`, kit, x, bottom, true)
      })
    })
    // The ball (#97): its four frames, then rolling at a pass's pace.
    const ballLeft = MARGIN + SHEET_FACINGS.length * SLIDE_CELL_W + 2 * DIVE_CELL_W + GAP
    const frameOf = (k: number) =>
      k < BALL_FRAMES.length ? k : ballFrameOf(tick * BALL_ROLL_M_PER_TICK)
    for (let k = 0; k <= BALL_FRAMES.length; k++) {
      ctx.drawImage(
        ballFrames,
        frameOf(k) * BALL_SIZE_PX,
        0,
        BALL_SIZE_PX,
        BALL_SIZE_PX,
        ballLeft + k * (BALL_SIZE_PX + 4) + (k === BALL_FRAMES.length ? 4 : 0),
        groundTop + 4,
        BALL_SIZE_PX,
        BALL_SIZE_PX,
      )
    }
  }
}
