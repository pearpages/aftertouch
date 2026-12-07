/*
 * The footballers' pixel art (#95), drawn for Aftertouch in the genre's style: nothing taken
 * or traced from another game (P1). Each sprite is a table of letters, one per pixel, coloured
 * at draw time from the kit and the player's looks:
 *
 *   .  clear         h  hair          s  skin        k  skin, shaded     e  eye
 *   S  shirt (also the socks)         T  shirt, shaded
 *   P  shorts        Q  shorts, shaded                b  boot
 *
 * A standing sprite is 9 × 16 px, its feet on the bottom row; a lying one is 16 × 5 px. Only
 * the right-facing sides are drawn; the left ones are their mirror.
 */

import { TICKS_PER_SECOND } from '@aftertouch/engine'

export const SPRITE_WIDTH_PX = 9
export const SPRITE_HEIGHT_PX = 16
export const LYING_WIDTH_PX = 16
export const LYING_HEIGHT_PX = 5

/** The letters a sprite may hold, in the order a `Palette` lists their colours. */
export const LETTERS = 'hskeSTPQb'

type Rows = readonly string[]

/** Heads, 5 rows. */
const HEAD = {
  front: ['...hhh...', '..hhhhh..', '..hsssh..', '..sesek..', '...ssk...'],
  frontSide: ['...hhh...', '..hhhhh..', '..hhsss..', '..hsese..', '...ssk...'],
  side: ['...hhhh..', '..hhhhhh.', '..hhkses.', '...hssss.', '....sk...'],
  backSide: ['...hhh...', '..hhhhh..', '..hhhhs..', '..khhhs..', '...kkk...'],
  back: ['...hhh...', '..hhhhh..', '..hhhhh..', '..khhhk..', '...kkk...'],
} satisfies Record<string, Rows>

/** Shirt, arms and shorts, 6 rows: arms down, and swung either way. */
const BODY = {
  frontStand: ['.SSSSSSS.', '.SSSSSST.', '.sSSSSTk.', '..TTTTT..', '..PPPPQ..', '..PQ.PQ..'],
  frontSwingA: ['.SSSSSSS.', '.SSSSSSk.', '.sSSSST..', '.kTTTTT..', '..PPPPQ..', '..PQ.PQ..'],
  frontSwingB: ['.SSSSSSS.', '.sSSSSST.', '..SSSSTk.', '..TTTTTk.', '..PPPPQ..', '..PQ.PQ..'],
  sideStand: ['...SSSS..', '...STSS..', '...STSS..', '...TsTT..', '...PPPP..', '...PPPQ..'],
  sideSwing: ['...SSSS..', '..TSSSSS.', '..kSSSTs.', '...TTTT..', '...PPPP..', '..QPPPPQ.'],
} satisfies Record<string, Rows>

/** Legs and boots, 5 rows. A run is four frames: a stride, passing, the other stride, passing. */
const LEGS = {
  frontStand: ['..ss.sk..', '..SS.ST..', '..SS.ST..', '..SS.ST..', '..bb.bb..'],
  frontLiftA: ['..ss.sk..', '..SS.ST..', '..bb.ST..', '.....ST..', '.....bb..'],
  frontLiftB: ['..ss.sk..', '..SS.ST..', '..SS.bb..', '..SS.....', '..bb.....'],
  sideStand: ['....ss...', '....SS...', '....SS...', '....SS...', '....bbb..'],
  sideStrideA: ['..kk.ss..', '..TT.SS..', '.TT...SS.', '.T.....S.', 'bb.....bb'],
  sideStrideB: ['..ss.kk..', '..SS.TT..', '.SS...TT.', '.S.....T.', 'bb.....bb'],
  sidePassing: ['...kss...', '...TSS...', '..bTSS...', '....SS...', '....bbb..'],
} satisfies Record<string, Rows>

/** One direction's frames: standing, then the four of the run. */
interface Direction {
  readonly stand: Rows
  readonly run: readonly [Rows, Rows, Rows, Rows]
}

const front = (head: Rows): Direction => ({
  stand: [...head, ...BODY.frontStand, ...LEGS.frontStand],
  run: [
    [...head, ...BODY.frontSwingA, ...LEGS.frontLiftA],
    [...head, ...BODY.frontStand, ...LEGS.frontStand],
    [...head, ...BODY.frontSwingB, ...LEGS.frontLiftB],
    [...head, ...BODY.frontStand, ...LEGS.frontStand],
  ],
})

const side = (head: Rows): Direction => ({
  stand: [...head, ...BODY.sideStand, ...LEGS.sideStand],
  run: [
    [...head, ...BODY.sideSwing, ...LEGS.sideStrideA],
    [...head, ...BODY.sideStand, ...LEGS.sidePassing],
    [...head, ...BODY.sideSwing, ...LEGS.sideStrideB],
    [...head, ...BODY.sideStand, ...LEGS.sidePassing],
  ],
})

/** The five drawn directions, from facing the camera (down the screen) round to facing away. */
const DIRECTIONS = {
  down: front(HEAD.front),
  downRight: front(HEAD.frontSide),
  right: side(HEAD.side),
  upRight: front(HEAD.backSide),
  up: front(HEAD.back),
} satisfies Record<string, Direction>

/** Lying on the ground, head to the right: down after a slide or a fall. */
const LYING: Rows = [
  '...........s....',
  'bbSSsPPPSSSSShh.',
  'bbSSsPPPSSSSShse',
  '.bTTkQQQTTTTThh.',
  '...........k....',
]

/** A keeper's dive, head and hands to the right. */
const DIVING: Rows = [
  '..........TSSss.',
  'bbSSsPPPSSSShh..',
  'bbSSsPPPSSSShhe.',
  '.bTTkQQQTTTThh..',
  '..........TTTss.',
]

/** A sprite as runs of one colour: [letter index, x, y, length], four numbers each. */
export interface Sprite {
  readonly width: number
  readonly height: number
  readonly runs: readonly number[]
}

/** Turns a table into runs, so a row of one colour is one `fillRect`. */
export function compile(rows: Rows): Sprite {
  const width = rows[0]?.length ?? 0
  const runs: number[] = []
  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`sprite row ${y} is ${row.length} px, not ${width}`)
    let x = 0
    while (x < width) {
      const letter = row[x] as string
      let end = x + 1
      while (end < width && row[end] === letter) end++
      if (letter !== '.') {
        const index = LETTERS.indexOf(letter)
        if (index < 0) throw new Error(`sprite row ${y} holds '${letter}', not a sprite letter`)
        runs.push(index, x, y, end - x)
      }
      x = end
    }
  })
  return { width, height: rows.length, runs }
}

const compileDirection = (d: Direction) => ({
  stand: compile(d.stand),
  run: d.run.map(compile),
})

/** Indexed by octant (0 is facing +x, counter-clockwise), with the mirror for the left side. */
const OCTANTS = (() => {
  const right = compileDirection(DIRECTIONS.right)
  const upRight = compileDirection(DIRECTIONS.upRight)
  const up = compileDirection(DIRECTIONS.up)
  const down = compileDirection(DIRECTIONS.down)
  const downRight = compileDirection(DIRECTIONS.downRight)
  return [
    { frames: right, mirror: false },
    { frames: upRight, mirror: false },
    { frames: up, mirror: false },
    { frames: upRight, mirror: true },
    { frames: right, mirror: true },
    { frames: downRight, mirror: true },
    { frames: down, mirror: false },
    { frames: downRight, mirror: false },
  ]
})()

const LYING_SPRITE = compile(LYING)
const DIVING_SPRITE = compile(DIVING)

/** How far a run cycle (two strides) carries a player, in metres. */
export const STRIDE_CYCLE_M = 1.6

/** Below this speed a player stands, in metres per second. */
export const RUN_SPEED_MPS = 0.5

/** The octant, 0–7, of a binary angle (0–1023, counter-clockwise from +x; up the screen is +y). */
export const octantOf = (facing: number): number => ((facing + 64) >> 7) & 7

/** The run frame, 0–3, after `distanceM` metres run. */
export const runFrameOf = (distanceM: number): number =>
  Math.floor((distanceM / STRIDE_CYCLE_M) * 4) & 3

export type Pose =
  | { readonly kind: 'stand' }
  | { readonly kind: 'run'; readonly distanceM: number }
  | { readonly kind: 'lying' }
  | { readonly kind: 'sliding' }
  | { readonly kind: 'diving' }

/**
 * How far each player has run, for the run cycle: their speed times the ticks gone by since
 * the last frame. Reading the speed, not the position, keeps the cycle going at any frame rate
 * and ignores a restart's jump back to a spot.
 */
export function runDistances() {
  const runM: number[] = []
  const lastTime: number[] = []
  return {
    /**
     * Adds `i`'s run since the last call and returns the total, in metres. `speedMPerTick` is
     * the player's speed; `time` is the tick, fractional between two.
     */
    advance(i: number, speedMPerTick: number, time: number): number {
      // Time going back is a new match or a scenario run again: no run in between.
      const elapsed = Math.max(0, time - (lastTime[i] ?? time))
      lastTime[i] = time
      runM[i] = (runM[i] ?? 0) + speedMPerTick * elapsed
      return runM[i]
    },
  }
}

/** What `poseOf` reads of a player; velocities in metres per tick, as the engine keeps them. */
export interface PoseSource {
  readonly vx: number
  readonly vy: number
  readonly sliding: boolean
  readonly diveTicks: number
  readonly downTicks: number
}

/** A player's pose, after `distanceM` metres run. */
export function poseOf(p: PoseSource, distanceM: number): Pose {
  if (p.diveTicks > 0) return { kind: 'diving' }
  if (p.sliding) return { kind: 'sliding' }
  if (p.downTicks > 0) return { kind: 'lying' }
  const speedMps = Math.hypot(p.vx, p.vy) * TICKS_PER_SECOND
  return speedMps >= RUN_SPEED_MPS ? { kind: 'run', distanceM } : { kind: 'stand' }
}

/** The sprite for a pose and a facing, and whether to draw it mirrored. */
export function spriteFor(pose: Pose, facing: number): { sprite: Sprite; mirror: boolean } {
  const octant = octantOf(facing)
  // Lying sprites face right; the ones facing left of the vertical are mirrored.
  const leftward = octant >= 3 && octant <= 5
  if (pose.kind === 'lying') return { sprite: LYING_SPRITE, mirror: leftward }
  // A slide goes feet first: the head trails.
  if (pose.kind === 'sliding') return { sprite: LYING_SPRITE, mirror: !leftward }
  if (pose.kind === 'diving') return { sprite: DIVING_SPRITE, mirror: leftward }
  const { frames, mirror } = OCTANTS[octant]!
  const sprite = pose.kind === 'run' ? frames.run[runFrameOf(pose.distanceM)]! : frames.stand
  return { sprite, mirror }
}

/** Skin tones, each with its shade. */
const SKINS: readonly (readonly [string, string])[] = [
  ['#f3cfa6', '#d9a77c'],
  ['#e0ac69', '#b8834a'],
  ['#c68642', '#9c6430'],
  ['#8d5524', '#6b3e18'],
  ['#5c3a21', '#432914'],
]

const HAIRS = ['#1c1410', '#3b2412', '#6b3e1e', '#c8a050', '#a0522d', '#2b2b2b']

const EYE = '#1a1010'
const BOOT = '#141414'

/** A player's skin and hair, picked from their id: the same player always looks the same. */
export function looksFor(id: string): { skin: string; skinShade: string; hair: string } {
  // FNV-1a over the id's UTF-16 code units.
  let hash = 0x811c9dc5
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  const [skin, skinShade] = SKINS[hash % SKINS.length]!
  const hair = HAIRS[(hash >>> 8) % HAIRS.length]!
  return { skin, skinShade, hair }
}

/** The colours a sprite's letters stand for, in the order of `LETTERS`. */
export type Palette = readonly string[]

/** A `#rrggbb` colour darkened to 70%. */
export function shade(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16)
  const part = (shift: number) =>
    Math.round(((n >> shift) & 0xff) * 0.7)
      .toString(16)
      .padStart(2, '0')
  return `#${part(16)}${part(8)}${part(0)}`
}

/** The palette for a kit and a player's looks. */
export function paletteFor(
  kit: { readonly shirt: string; readonly shorts: string },
  looks: { readonly skin: string; readonly skinShade: string; readonly hair: string },
): Palette {
  return [
    looks.hair,
    looks.skin,
    looks.skinShade,
    EYE,
    kit.shirt,
    shade(kit.shirt),
    kit.shorts,
    shade(kit.shorts),
    BOOT,
  ]
}

/** The canvas calls a sprite needs: only `fillStyle` and `fillRect`. */
export interface PixelTarget {
  fillStyle: string | CanvasGradient | CanvasPattern
  fillRect(x: number, y: number, w: number, h: number): void
}

/** Paints `sprite` with its top-left corner at (`left`, `top`). */
export function paint(
  ctx: PixelTarget,
  sprite: Sprite,
  palette: Palette,
  left: number,
  top: number,
  mirror: boolean,
): void {
  const { runs, width } = sprite
  for (let i = 0; i < runs.length; i += 4) {
    const x = runs[i + 1]!
    const length = runs[i + 3]!
    ctx.fillStyle = palette[runs[i]!]!
    ctx.fillRect(left + (mirror ? width - x - length : x), top + runs[i + 2]!, length, 1)
  }
}
