import { describe, expect, it } from 'vitest'
import {
  LYING_HEIGHT_PX,
  LYING_WIDTH_PX,
  SPRITE_HEIGHT_PX,
  SPRITE_WIDTH_PX,
  STRIDE_CYCLE_M,
  compile,
  looksFor,
  octantOf,
  paint,
  paletteFor,
  poseOf,
  runDistances,
  runFrameOf,
  shade,
  spriteFor,
  type Pose,
} from './sprites.ts'

const RIGHT = 0
const UP = 256
const LEFT = 512
const DOWN = 768

/** Paints into a grid of letters, for asserting on what lands where. */
function render(pose: Pose, facing: number): string[] {
  const { sprite, mirror } = spriteFor(pose, facing)
  const grid = Array.from({ length: sprite.height }, () => Array<string>(sprite.width).fill('.'))
  const target = {
    fillStyle: '' as string | CanvasGradient | CanvasPattern,
    fillRect(x: number, y: number, w: number) {
      for (let i = x; i < x + w; i++) grid[y]![i] = this.fillStyle as string
    },
  }
  paint(target, sprite, ['h', 's', 'k', 'e', 'S', 'T', 'P', 'Q', 'b'], 0, 0, mirror)
  return grid.map((row) => row.join(''))
}

describe('spriteFor: a sprite for every pose and facing', () => {
  const standing: Pose[] = [
    { kind: 'stand' },
    ...[0, 0.4, 0.8, 1.2].map((distanceM): Pose => ({ kind: 'run', distanceM })),
  ]
  it.each([0, 128, 256, 384, 512, 640, 768, 896])('standing and running, facing %i', (f) => {
    for (const pose of standing) {
      const { sprite } = spriteFor(pose, f)
      expect([sprite.width, sprite.height]).toEqual([SPRITE_WIDTH_PX, SPRITE_HEIGHT_PX])
    }
  })

  it.each(['lying', 'sliding', 'diving'] as const)('%s is drawn on the ground', (kind) => {
    const { sprite } = spriteFor({ kind }, RIGHT)
    expect([sprite.width, sprite.height]).toEqual([LYING_WIDTH_PX, LYING_HEIGHT_PX])
  })

  it('facing left is facing right in a mirror', () => {
    const right = render({ kind: 'stand' }, RIGHT)
    const left = render({ kind: 'stand' }, LEFT)
    expect(left).toEqual(right.map((row) => [...row].reverse().join('')))
    expect(left).not.toEqual(right)
  })

  it('facing the camera shows the eyes; facing away shows the back of the head', () => {
    expect(render({ kind: 'stand' }, DOWN).join('')).toContain('e')
    expect(render({ kind: 'stand' }, UP).join('')).not.toContain('e')
  })

  it('a slide goes feet first; a fall lies head first', () => {
    // Facing right: the boots lead a slide, the head leads a fall.
    expect(render({ kind: 'sliding' }, RIGHT)[1]!.endsWith('bb')).toBe(true)
    expect(render({ kind: 'lying' }, RIGHT)[1]!.startsWith('bb')).toBe(true)
  })

  it('the run cycle moves the legs; standing still does not', () => {
    const frames = [0, 0.4, 0.8, 1.2].map((d) => render({ kind: 'run', distanceM: d }, RIGHT))
    expect(new Set(frames.map((f) => f.join('|'))).size).toBeGreaterThan(2)
  })
})

describe('octantOf: binary angles to eight directions', () => {
  it.each([
    [0, 0],
    [63, 0],
    [64, 1],
    [256, 2],
    [512, 4],
    [768, 6],
    [960, 0],
    [1023, 0],
  ])('%i is octant %i', (facing, octant) => {
    expect(octantOf(facing)).toBe(octant)
  })
})

describe('runFrameOf: four frames per run cycle', () => {
  it('steps a frame every quarter cycle and wraps', () => {
    const q = STRIDE_CYCLE_M / 4
    expect([0, q, 2 * q, 3 * q, 4 * q, 5 * q].map((d) => runFrameOf(d + 0.01))).toEqual([
      0, 1, 2, 3, 0, 1,
    ])
  })
})

describe('looksFor: skin and hair from the player id', () => {
  it('is the same for the same id', () => {
    expect(looksFor('home-7')).toEqual(looksFor('home-7'))
  })

  it('varies across a squad', () => {
    const ids = Array.from({ length: 22 }, (_, i) => `${i < 11 ? 'home' : 'away'}-${i}`)
    expect(new Set(ids.map((id) => looksFor(id).skin)).size).toBeGreaterThan(2)
    expect(new Set(ids.map((id) => looksFor(id).hair)).size).toBeGreaterThan(2)
  })
})

describe('palettes', () => {
  it('shade darkens a colour to 70%', () => {
    expect(shade('#ffffff')).toBe('#b3b3b3')
    expect(shade('#c62828')).toBe('#8b1c1c')
  })

  it('a palette takes the shirt and shorts from the kit', () => {
    const palette = paletteFor(
      { shirt: '#c62828', shorts: '#ffffff' },
      { skin: '#e0ac69', skinShade: '#b8834a', hair: '#1c1410' },
    )
    expect(palette).toContain('#c62828')
    expect(palette).toContain('#ffffff')
    expect(palette).toHaveLength(9)
  })
})

describe('compile', () => {
  it('turns rows into runs of one colour', () => {
    expect(compile(['.SS', 'bb.']).runs).toEqual([4, 1, 0, 2, 8, 0, 1, 2])
  })

  it('refuses ragged rows and unknown letters', () => {
    expect(() => compile(['SS', 'S'])).toThrow(/row 1/)
    expect(() => compile(['SX'])).toThrow(/'X'/)
  })
})

describe('poseOf: velocities come in metres per tick', () => {
  const body = { vx: 0, vy: 0, sliding: false, diveTicks: 0, downTicks: 0 }

  it('a player running at a jog (0.05 m/tick, 3 m/s) runs', () => {
    expect(poseOf({ ...body, vx: 0.05 }, 2)).toEqual({ kind: 'run', distanceM: 2 })
  })

  it('a still or barely moving player stands', () => {
    expect(poseOf(body, 2)).toEqual({ kind: 'stand' })
    expect(poseOf({ ...body, vy: 0.005 }, 2)).toEqual({ kind: 'stand' })
  })

  it('diving, sliding and down are on the ground, whatever the speed', () => {
    expect(poseOf({ ...body, vx: 0.2, diveTicks: 3 }, 0).kind).toBe('diving')
    expect(poseOf({ ...body, vx: 0.2, sliding: true }, 0).kind).toBe('sliding')
    expect(poseOf({ ...body, downTicks: 10 }, 0).kind).toBe('lying')
  })
})

describe('runDistances: the run from the speed and the ticks gone by', () => {
  it('counts speed × ticks, however few frames are drawn', () => {
    const runs = runDistances()
    expect(runs.advance(0, 0.1, 10)).toBe(0)
    // One frame a second (60 ticks) still runs the whole distance.
    expect(runs.advance(0, 0.1, 70)).toBeCloseTo(6)
    expect(runs.advance(0, 0.1, 70.5)).toBeCloseTo(6.05)
  })

  it('keeps each player apart, and ignores time going back', () => {
    const runs = runDistances()
    runs.advance(0, 0.1, 0)
    runs.advance(1, 0.2, 0)
    expect(runs.advance(1, 0.2, 10)).toBeCloseTo(2)
    expect(runs.advance(0, 0.1, 10)).toBeCloseTo(1)
    expect(runs.advance(0, 0.1, 2)).toBeCloseTo(1)
  })
})
