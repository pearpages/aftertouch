import { describe, expect, it } from 'vitest'
import {
  ATLAS,
  CELEBRATE_TICKS,
  KICK_TICKS,
  LETTERS,
  LYING_HEIGHT_PX,
  LYING_WIDTH_PX,
  RUN_FRAMES,
  SPRITE_HEIGHT_PX,
  SPRITE_WIDTH_PX,
  STRIDE_CYCLE_M,
  compile,
  dip,
  numberColour,
  light,
  looksFor,
  octantOf,
  outline,
  paint,
  paintAtlas,
  paletteFor,
  poseOf,
  POKE_TICKS,
  runDistances,
  runFrameOf,
  shade,
  spriteFor,
  type PoseContext,
  type Pose,
} from './sprites.ts'

const RIGHT = 0
const UP = 256
const LEFT = 512
const DOWN = 768

/** A grid target: each pixel holds the palette entry painted on it. */
function grid(width: number, height: number) {
  const cells = Array.from({ length: height }, () => Array<string>(width).fill('.'))
  return {
    cells,
    fillStyle: '' as string | CanvasGradient | CanvasPattern,
    fillRect(x: number, y: number, w: number, h: number) {
      for (let j = y; j < y + h; j++)
        for (let i = x; i < x + w; i++) cells[j]![i] = this.fillStyle as string
    },
  }
}

/** Paints a pose in its own letters, for asserting on what lands where. */
function render(pose: Pose, facing: number): string[] {
  const { sprite, mirror } = spriteFor(pose, facing)
  const target = grid(sprite.width, sprite.height)
  paint(target, sprite, [...LETTERS], 0, 0, mirror)
  return target.cells.map((row) => row.join(''))
}

const BODY = { vx: 0, vy: 0, sliding: false, diveTicks: 0, downTicks: 0 }
const AT: PoseContext = {
  distanceM: 0,
  kickAgoTicks: Infinity,
  scoredAgoTicks: Infinity,
  throwingIn: false,
  threwIn: false,
  keeper: false,
  pokeAgoTicks: Infinity,
  fallen: false,
}

describe('spriteFor: a sprite for every pose and facing', () => {
  const standing: Pose[] = [
    { kind: 'stand' },
    ...[0, 0.3, 0.6, 0.9, 1.2, 1.5].map((distanceM): Pose => ({ kind: 'run', distanceM })),
    { kind: 'kick' },
    { kind: 'celebrate', frame: 0 },
    { kind: 'celebrate', frame: 1 },
    { kind: 'throwIn' },
    { kind: 'thrown' },
    { kind: 'poke' },
  ]
  it.each([0, 128, 256, 384, 512, 640, 768, 896])('standing poses, facing %i', (f) => {
    for (const pose of standing) {
      const { sprite } = spriteFor(pose, f)
      expect([sprite.width, sprite.height]).toEqual([SPRITE_WIDTH_PX, SPRITE_HEIGHT_PX])
    }
  })

  it.each(['lying', 'sliding', 'diving'] as const)('%s is drawn on the ground', (kind) => {
    const { sprite } = spriteFor({ kind }, RIGHT)
    expect([sprite.width, sprite.height]).toEqual([LYING_WIDTH_PX, LYING_HEIGHT_PX])
  })

  it('a slide lies the way it goes: across the pitch longer, up or down it taller', () => {
    const size = (f: number) => {
      const { sprite } = spriteFor({ kind: 'sliding' }, f)
      return [sprite.width, sprite.height]
    }
    expect(size(UP)).toEqual([13, 12])
    expect(size(DOWN)).toEqual([13, 12])
    expect(size(128)).toEqual([18, 15])
    expect(size(896)).toEqual([18, 15])
    expect(size(RIGHT)).toEqual([LYING_WIDTH_PX, LYING_HEIGHT_PX])
  })

  it('a slide leads with the boots, its way; a fall with the head', () => {
    // Boots, inside the outline: on the top row going up, the bottom one going down.
    const slideUp = render({ kind: 'sliding' }, UP)
    const slideDown = render({ kind: 'sliding' }, DOWN)
    expect(slideUp[1]).toContain('b')
    expect(slideDown.at(-2)).toContain('b')
    expect(slideDown[1]).toContain('h')
    // Up and to the right: the boots at the top right; up and to the left, the mirror.
    expect(render({ kind: 'sliding' }, 128)[1]!.slice(-5)).toContain('b')
    expect(render({ kind: 'sliding' }, 384)[1]!.slice(0, 5)).toContain('b')
    // Down and to the right: the boots at the bottom right.
    expect(render({ kind: 'sliding' }, 896).at(-2)!.slice(-5)).toContain('b')
    // A fall going up lies as a slide going down: head first.
    expect(render({ kind: 'lying' }, UP)).toEqual(slideDown)
  })

  it('every slide sits about its middle on the spot; standing, the feet', () => {
    expect(spriteFor({ kind: 'stand' }, RIGHT).sprite.spotY).toBe(SPRITE_HEIGHT_PX - 1)
    expect(spriteFor({ kind: 'sliding' }, RIGHT).sprite.spotY).toBe(LYING_HEIGHT_PX - 1)
    expect(spriteFor({ kind: 'sliding' }, UP).sprite.spotY).toBe(9)
  })

  it('a poke stretches the leading leg: the boot at the far edge, the way they face', () => {
    // Side on, facing right: a boot on the bottom row, at the right edge inside the outline.
    expect(render({ kind: 'poke' }, RIGHT).at(-2)!.slice(-3)).toContain('b')
    expect(render({ kind: 'poke' }, RIGHT)).not.toEqual(render({ kind: 'stand' }, RIGHT))
    expect(render({ kind: 'poke' }, DOWN)).not.toEqual(render({ kind: 'stand' }, DOWN))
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
    // Facing right: the boots lead a slide, the head leads a fall (inside the outline).
    expect(render({ kind: 'sliding' }, RIGHT)[2]!.slice(-3, -1)).toBe('bb')
    expect(render({ kind: 'lying' }, RIGHT)[2]!.slice(1, 3)).toBe('bb')
  })

  it('every run frame differs from the next, and celebrating raises the hands', () => {
    const frames = [0, 1, 2, 3, 4, 5].map((k) =>
      render({ kind: 'run', distanceM: (k + 0.5) * (STRIDE_CYCLE_M / RUN_FRAMES) }, RIGHT),
    )
    for (let k = 0; k < RUN_FRAMES; k++) {
      expect(frames[k]).not.toEqual(frames[(k + 1) % RUN_FRAMES])
    }
    // Hands up beside the hair: skin on the top row, inside the outline.
    expect(render({ kind: 'celebrate', frame: 0 }, DOWN)[1]).toMatch(/^\..l.*kZ\.$/)
  })

  it('every sprite is outlined', () => {
    for (const pose of [{ kind: 'stand' }, { kind: 'lying' }] as Pose[]) {
      const rows = render(pose, RIGHT)
      // Nothing but outline or clear on the border, the outline on the bottom and right.
      const border = [rows[0]!, rows[rows.length - 1]!, ...rows.map((r) => r[0]! + r.at(-1)!)]
      expect(border.join('')).toMatch(/^[.oXYZ]+$/)
      expect(border.join('')).toMatch(/[oXYZ]/)
    }
  })
})

describe('outline', () => {
  it('edges the drawn pixels on their shaded side, and grows the table a pixel all round', () => {
    expect(outline(['.b.', '...'])).toEqual(['.....', '..bo.', '..o..', '.....'])
  })

  it('edges each part in a dark tone of its own colour, below and right only', () => {
    expect(outline(['S', 'P'])).toEqual(['...', '.SX', '.PY', '.Y.'])
    expect(outline(['s'])).toEqual(['...', '.sZ', '.Z.'])
  })
})

describe('the atlas', () => {
  it('holds every sprite, mirrored below, painted once per palette', () => {
    const target = grid(ATLAS.width, ATLAS.height)
    paintAtlas(target, [...LETTERS])
    const { sprite, mirror } = spriteFor({ kind: 'stand' }, LEFT)
    expect(mirror).toBe(true)
    const top = ATLAS.mirrorTop
    const fromAtlas = target.cells
      .slice(top, top + sprite.height)
      .map((row) => row.slice(sprite.atlasX, sprite.atlasX + sprite.width).join(''))
    expect(fromAtlas).toEqual(render({ kind: 'stand' }, LEFT))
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

describe('runFrameOf: six frames per run cycle', () => {
  it('steps a frame every sixth of a cycle and wraps', () => {
    const step = STRIDE_CYCLE_M / RUN_FRAMES
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((k) => runFrameOf(k * step + 0.01))).toEqual([
      0, 1, 2, 3, 4, 5, 0, 1,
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
  it('shade darkens a colour to 70%; light mixes it 30% toward white', () => {
    expect(shade('#ffffff')).toBe('#b3b3b3')
    expect(shade('#c62828')).toBe('#8b1c1c')
    expect(light('#000000')).toBe('#4d4d4d')
  })

  it('a palette has a colour per letter, the kit among them', () => {
    const palette = paletteFor({ shirt: '#c62828', shorts: '#ffffff' }, looksFor('home-1'))
    expect(palette).toHaveLength(LETTERS.length)
    expect(palette[LETTERS.indexOf('S')]).toBe('#c62828')
    expect(palette[LETTERS.indexOf('P')]).toBe('#ffffff')
  })

  it('a plain kit colours the stripe letters as the shirt', () => {
    const palette = paletteFor({ shirt: '#c62828', shorts: '#ffffff' }, looksFor('home-1'))
    for (const [stripe, shirt] of [
      ['V', 'S'],
      ['W', 'U'],
      ['R', 'T'],
    ] as const) {
      expect(palette[LETTERS.indexOf(stripe)]).toBe(palette[LETTERS.indexOf(shirt)])
    }
  })

  it('a striped kit colours them in the stripe colour, lit and shaded', () => {
    const kit = { shirt: '#9b1c3c', shorts: '#1d3f8f', stripes: '#1d3f8f' }
    const palette = paletteFor(kit, looksFor('home-1'))
    expect(palette[LETTERS.indexOf('S')]).toBe('#9b1c3c')
    expect(palette[LETTERS.indexOf('V')]).toBe('#1d3f8f')
    expect(palette[LETTERS.indexOf('W')]).toBe(light('#1d3f8f'))
    expect(palette[LETTERS.indexOf('R')]).toBe(shade('#1d3f8f'))
  })
})

describe('striped shirts', () => {
  it('stripe the chest in columns two wide, and leave the socks plain', () => {
    for (const facing of [DOWN, UP, RIGHT, LEFT]) {
      const rows = render({ kind: 'stand' }, facing)
      const chest = rows.slice(9, 13).join('')
      expect(chest).toMatch(/[VWR]/)
      expect(chest).toMatch(/[SUT]/)
      // Below the shorts: the legs and socks.
      expect(rows.slice(17).join('')).not.toMatch(/[VWR]/)
    }
  })

  it('stripe a run, a kick and the raised arms of a celebration too', () => {
    for (const pose of [
      { kind: 'run', distanceM: 0.6 },
      { kind: 'kick' },
      { kind: 'celebrate', frame: 0 },
    ] as Pose[]) {
      expect(render(pose, DOWN).join('')).toMatch(/[VWR]/)
    }
  })
})

describe('compile', () => {
  it('turns rows into runs of one colour', () => {
    const S = LETTERS.indexOf('S')
    const b = LETTERS.indexOf('b')
    expect(compile(['.SS', 'bb.']).runs).toEqual([S, 1, 0, 2, b, 0, 1, 2])
  })

  it('refuses ragged rows and unknown letters', () => {
    expect(() => compile(['SS', 'S'])).toThrow(/row 1/)
    expect(() => compile(['Sq'])).toThrow(/'q'/)
  })
})

describe('poseOf: velocities come in metres per tick', () => {
  it('a player running at a jog (0.05 m/tick, 3 m/s) runs', () => {
    expect(poseOf({ ...BODY, vx: 0.05 }, { ...AT, distanceM: 2 })).toEqual({
      kind: 'run',
      distanceM: 2,
    })
  })

  it('a still or barely moving player stands', () => {
    expect(poseOf(BODY, AT)).toEqual({ kind: 'stand' })
    expect(poseOf({ ...BODY, vy: 0.005 }, AT)).toEqual({ kind: 'stand' })
  })

  it('diving, sliding and down are on the ground, whatever else', () => {
    const busy = { ...AT, kickAgoTicks: 0, scoredAgoTicks: 0, throwingIn: true }
    expect(poseOf({ ...BODY, vx: 0.2, diveTicks: 3 }, busy).kind).toBe('diving')
    expect(poseOf({ ...BODY, vx: 0.2, sliding: true }, busy).kind).toBe('sliding')
    expect(poseOf({ ...BODY, downTicks: 10 }, { ...busy, keeper: true }).kind).toBe('lying')
  })

  it('a player down after a slide lies on as they slid; a keeper down after a dive, head first', () => {
    expect(poseOf({ ...BODY, downTicks: 10 }, AT).kind).toBe('sliding')
    expect(poseOf({ ...BODY, downTicks: 10 }, { ...AT, keeper: true }).kind).toBe('lying')
  })

  it('a steal or a standing tackle stretches a leg for a few ticks, even running', () => {
    expect(poseOf({ ...BODY, vx: 0.1 }, { ...AT, pokeAgoTicks: 0 }).kind).toBe('poke')
    expect(poseOf({ ...BODY, vx: 0.1 }, { ...AT, pokeAgoTicks: POKE_TICKS }).kind).toBe('run')
    // A slide is drawn as a slide, though it is a tackle too.
    expect(poseOf({ ...BODY, sliding: true }, { ...AT, pokeAgoTicks: 0 }).kind).toBe('sliding')
  })

  it('a fouled player lies on the ground, head first, whatever else', () => {
    const busy = { ...AT, kickAgoTicks: 0, pokeAgoTicks: 0, fallen: true }
    expect(poseOf({ ...BODY, vx: 0.1 }, busy).kind).toBe('lying')
  })

  it('a kick shows for a few ticks, even running', () => {
    expect(poseOf({ ...BODY, vx: 0.1 }, { ...AT, kickAgoTicks: 0 }).kind).toBe('kick')
    expect(poseOf({ ...BODY, vx: 0.1 }, { ...AT, kickAgoTicks: KICK_TICKS }).kind).toBe('run')
  })

  it('after a goal the side celebrates, hopping, then plays on', () => {
    expect(poseOf(BODY, { ...AT, scoredAgoTicks: 0 })).toEqual({ kind: 'celebrate', frame: 0 })
    expect(poseOf(BODY, { ...AT, scoredAgoTicks: 12 })).toEqual({ kind: 'celebrate', frame: 1 })
    expect(poseOf(BODY, { ...AT, scoredAgoTicks: CELEBRATE_TICKS }).kind).toBe('stand')
  })

  it('a throw-in taker holds the ball up, then shows the throw for a few ticks, not a kick', () => {
    expect(poseOf(BODY, { ...AT, throwingIn: true }).kind).toBe('throwIn')
    const threw = { ...AT, threwIn: true }
    expect(poseOf(BODY, { ...threw, kickAgoTicks: 0 }).kind).toBe('thrown')
    expect(poseOf(BODY, { ...threw, kickAgoTicks: KICK_TICKS }).kind).toBe('stand')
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

describe('the run bobs', () => {
  it('dip drops the head and body a pixel and keeps the feet on the ground', () => {
    const rows = ['h', 'S', 'P', 's', 'S', 'S', 'b']
    expect(dip(rows)).toEqual(['.', 'h', 'S', 'P', 's', 'S', 'b'])
  })

  it('a landing frame sits a pixel lower than the stride before it', () => {
    const firstDrawn = (rows: string[]) => rows.findIndex((r) => /[^.]/.test(r))
    const stride = render({ kind: 'run', distanceM: 0.01 }, RIGHT)
    const landing = render({ kind: 'run', distanceM: STRIDE_CYCLE_M / RUN_FRAMES + 0.01 }, RIGHT)
    expect(firstDrawn(landing)).toBe(firstDrawn(stride) + 1)
  })
})

describe('the shirt number', () => {
  const backOf = (facing: number, number: number | undefined) => {
    const target = grid(ATLAS.width, ATLAS.height)
    paintAtlas(target, [...LETTERS], number)
    const { sprite, mirror } = spriteFor({ kind: 'stand' }, facing)
    const top = mirror ? ATLAS.mirrorTop : 0
    return target.cells
      .slice(top, top + sprite.height)
      .map((row) => row.slice(sprite.atlasX, sprite.atlasX + sprite.width).join(''))
  }

  it('is painted on the back, never mirrored', () => {
    const up = backOf(UP, 10)
    expect(up.join('')).toContain('N')
    // Facing up-left is mirrored, yet the digits read the same as facing up-right.
    const numberRows = (rows: string[]) => rows.map((r) => r.replace(/[^N]/g, '.'))
    expect(numberRows(backOf(384, 7))).toEqual(numberRows(backOf(128, 7)))
  })

  it('is not on the front, nor without a number', () => {
    expect(backOf(DOWN, 10).join('')).not.toContain('N')
    expect(backOf(UP, undefined).join('')).not.toContain('N')
  })

  it('takes the shorts colour when it stands out on the shirt, else white or black', () => {
    expect(numberColour({ shirt: '#c62828', shorts: '#ffffff' })).toBe('#ffffff')
    expect(numberColour({ shirt: '#1565c0', shorts: '#0d1b2a' })).toBe('#ffffff')
    expect(numberColour({ shirt: '#ffeb3b', shorts: '#fff59d' })).toBe('#141414')
  })

  it('on stripes, takes the shorts only when they stand out on both colours', () => {
    // Blue shorts on garnet and blue stripes: white stands out on both.
    expect(numberColour({ shirt: '#9b1c3c', shorts: '#1d3f8f', stripes: '#1d3f8f' })).toBe(
      '#ffffff',
    )
    expect(numberColour({ shirt: '#9b1c3c', shorts: '#ffffff', stripes: '#1d3f8f' })).toBe(
      '#ffffff',
    )
    expect(numberColour({ shirt: '#f4f4f4', shorts: '#14213d', stripes: '#e0e0e0' })).toBe(
      '#14213d',
    )
  })
})
