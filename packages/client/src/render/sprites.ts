import { TICKS_PER_SECOND } from '@aftertouch/engine'

/*
 * The footballers' pixel art (#95), drawn for Aftertouch in the genre's style: nothing taken
 * or traced from another game (P1). Each sprite is a table of letters, one per pixel, coloured
 * at draw time from the kit and the player's looks, lit from the top left:
 *
 *   .  clear       h  hair         H  hair, lit      s  skin     l  skin, lit
 *   k  skin, shaded                e  eye
 *   S  shirt (also the socks)      U  shirt, lit     T  shirt, shaded
 *   P  shorts (also the collar and cuffs)            Q  shorts, shaded
 *   b  boot
 *   V  stripe                      W  stripe, lit   R  stripe, shaded
 *
 * `outline` adds the outline on the shaded bottom and right edges only, each pixel a dark tone
 * of what it borders: o (hair, boots), X (shirt), Y (shorts), Z (skin). The lit top and left
 * edges have none, so the line stays thin. N is the shirt number, painted on the back by
 * `paintAtlas`. The shirt's stripe columns are lettered V, W and R by `striped`: a plain kit
 * colours them as the shirt, a striped one in its stripe colour. The socks stay plain.
 *
 * A standing sprite is drawn 13 × 22 px, a lying one 22 × 5 across the pitch, 11 × 10 up or
 * down it and 16 × 13 on a diagonal; the outline adds a pixel all round. Only the right-facing sides are drawn; the left ones are their mirror. The renderer
 * paints each sprite once per palette into an atlas (`ATLAS`) and copies from it after that.
 */

/** The letters a sprite may hold, in the order a `Palette` lists their colours. */
export const LETTERS = 'hHslkeSUTPQboXYZNVWR'

type Rows = readonly string[]

/** Heads, 7 rows. */
const HEAD = {
  front: [
    '....hhhhh....',
    '...hHHHhhh...',
    '...hHhhhhh...',
    '...hlllssh...',
    '...lesssek...',
    '...lsskssk...',
    '....lskss....',
  ],
  frontSide: [
    '....hhhhh....',
    '...hHHHhhh...',
    '...hhHhhhh...',
    '...hhlllss...',
    '...hhlesse...',
    '...hksssks...',
    '....sskss....',
  ],
  side: [
    '....hhhhh....',
    '...hHHHHhh...',
    '...hhhhhhhh..',
    '...hhhhllss..',
    '...hhksless..',
    '...hhssssk...',
    '....hsskk....',
  ],
  backSide: [
    '....hhhhh....',
    '...hHHHhhh...',
    '...hHhhhhh...',
    '...hhhhhhs...',
    '...hhhhhhs...',
    '...khhhhsk...',
    '....kkkss....',
  ],
  back: [
    '....hhhhh....',
    '...hHHHhhh...',
    '...hHhhhhh...',
    '...hhhhhhh...',
    '...hhhhhhh...',
    '...khhhhhk...',
    '....kkkkk....',
  ],
} satisfies Record<string, Rows>

const SHORTS = ['...PPPPPPQ...', '...PPPPPPQ...', '...PPQ.PPQ...']
const SIDE_SHORTS = ['....PPPPPP...', '....PPPPPQ...', '....PPPPPQ...']

/** A shirt letter and its stripe letter. */
const STRIPE_OF: Readonly<Record<string, string>> = { S: 'V', U: 'W', T: 'R' }

/**
 * A table with its shirt pixels in the stripe columns relettered as stripes: two columns on,
 * two off, a stripe either side of the middle of the chest. Two pixels wide, so the colours
 * do not blur into one at the game's scale.
 */
export function striped(rows: Rows): Rows {
  return rows.map((row) =>
    [...row].map((c, x) => (((x + 1) & 3) < 2 ? (STRIPE_OF[c] ?? c) : c)).join(''),
  )
}

/** Each table striped, keys kept. */
function stripedEach<T extends Record<string, Rows>>(tables: T): T {
  return Object.fromEntries(Object.entries(tables).map(([key, rows]) => [key, striped(rows)])) as T
}

/** Shirt, arms and shorts, 9 rows. */
const BODY = stripedEach({
  frontStand: [
    '....USPST....',
    '..UUUSSSSTT..',
    '.UUTUSSSSTTT.',
    '.UUTUSSSSTTT.',
    '.PPTUSSSSTPP.',
    '.llTSSSSSTkk.',
    ...SHORTS,
  ],
  frontSwingA: [
    '....USPST....',
    '..UUUSSSSTT..',
    '.UUTUSSSSTTT.',
    '.UUTUSSSSTPP.',
    '.PPTUSSSSTkk.',
    '.llTSSSSST...',
    ...SHORTS,
  ],
  frontSwingB: [
    '....USPST....',
    '..UUUSSSSTT..',
    '.UUTUSSSSTTT.',
    '.PPTUSSSSTTT.',
    '.llTUSSSSTPP.',
    '...TSSSSSTkk.',
    ...SHORTS,
  ],
  /** Both arms raised: the arms over the head are drawn by `ARMS_UP`. */
  frontArmsUp: [
    '..U.USPST.T..',
    '..UUUSSSSTT..',
    '...TUSSSST...',
    '...TUSSSST...',
    '...TUSSSST...',
    '...TSSSSST...',
    ...SHORTS,
  ],
  sideStand: [
    '.....USST....',
    '....UUSSST...',
    '....UTSSST...',
    '....UTSSST...',
    '....UPSSST...',
    '....TlTTTT...',
    ...SIDE_SHORTS,
  ],
  sideSwing: [
    '.....USST....',
    '....UUSSST...',
    '...TUSSSSSU..',
    '..T.USSSST.P.',
    '..k.USSSST.l.',
    '....TTTTTT...',
    ...SIDE_SHORTS,
  ],
  /** Arms out for balance while kicking. */
  sideKick: [
    '.....USST....',
    '....UUSSST...',
    '...TUSSSSSU..',
    '..T.USSSST.U.',
    '.k..USSSST..l',
    '....TTTTTT...',
    ...SIDE_SHORTS,
  ],
  /** Arms up behind the head, for a throw-in: the arm above by `ARM_UP_SIDE`. */
  sideArmsUp: [
    '.....USST....',
    '....UUSSST...',
    '....UTSSST...',
    '....UTSSST...',
    '....USSSST...',
    '....TTTTTT...',
    ...SIDE_SHORTS,
  ],
} satisfies Record<string, Rows>)

/** Legs and boots, 6 rows: thighs, knees, sock tops, socks, boots. */
const LEGS = {
  frontStand: [
    '....ls.lk....',
    '....ls.sk....',
    '....PP.PQ....',
    '....SS.ST....',
    '....SS.ST....',
    '...bbb.bbb...',
  ],
  frontLiftA: [
    '....ls.lk....',
    '....ls.sk....',
    '....PP.PQ....',
    '...bbb.ST....',
    '.......ST....',
    '.......bbb...',
  ],
  frontHighA: [
    '....ls.lk....',
    '....PP.sk....',
    '...bbb.PQ....',
    '.......ST....',
    '.......ST....',
    '.......bbb...',
  ],
  frontLiftB: [
    '....ls.lk....',
    '....ls.sk....',
    '....PP.PQ....',
    '....SS.bbb...',
    '....SS.......',
    '...bbb.......',
  ],
  frontHighB: [
    '....ls.lk....',
    '....ls.PQ....',
    '....PP.bbb...',
    '....SS.......',
    '....SS.......',
    '...bbb.......',
  ],
  sideStand: [
    '.....ls......',
    '.....ls......',
    '.....PP......',
    '.....SS......',
    '.....SS......',
    '.....bbbb....',
  ],
  sideStrideA: [
    '....kk.ls....',
    '...kk...ls...',
    '...QQ....PP..',
    '..TT......SS.',
    '.TT.......SS.',
    'bbb.......bbb',
  ],
  sideMidA: [
    '....kk.ls....',
    '...kk..ls....',
    '..QQ...PP....',
    '.TT....SS....',
    'bb.....SS....',
    '.......bbbb..',
  ],
  sidePassA: [
    '....kkls.....',
    '....kkls.....',
    '...QQ.PP.....',
    '..bT..SS.....',
    '......SS.....',
    '......bbbb...',
  ],
  sideStrideB: [
    '....ls.kk....',
    '...ls...kk...',
    '...PP....QQ..',
    '..SS......TT.',
    '.SS.......TT.',
    'bbb.......bbb',
  ],
  sideMidB: [
    '....ls.kk....',
    '...ls..kk....',
    '..PP...QQ....',
    '.SS....TT....',
    'bb.....TT....',
    '.......bbbb..',
  ],
  sidePassB: [
    '....lskk.....',
    '....lskk.....',
    '...PP.QQ.....',
    '..bS..TT.....',
    '......TT.....',
    '......bbbb...',
  ],
  diagStrideA: [
    '....ls.lk....',
    '...ls...sk...',
    '...PP....PQ..',
    '..SS......ST.',
    '.bbb......ST.',
    '..........bbb',
  ],
  diagMidA: [
    '....ls.lk....',
    '....ls..sk...',
    '...PP...PQ...',
    '..bbb...ST...',
    '........ST...',
    '........bbb..',
  ],
  diagPassA: [
    '....lslk.....',
    '....lssk.....',
    '....PPPQ.....',
    '...bbbST.....',
    '......ST.....',
    '......bbb....',
  ],
  diagStrideB: [
    '....ls.lk....',
    '....ls.sk....',
    '.....PPPQ....',
    '......SSbbb..',
    '.......SS....',
    '.......bbb...',
  ],
  diagMidB: [
    '....ls.lk....',
    '....ls.sk....',
    '....PP.PQ....',
    '.....SSbbb...',
    '.....SS......',
    '.....bbb.....',
  ],
  diagPassB: [
    '....lslk.....',
    '....lssk.....',
    '....PPPQ.....',
    '....STbbb....',
    '....ST.......',
    '....bbb......',
  ],
  /** The kicking leg swung forward, the other planted. */
  /** A steal or a standing tackle (#142): the leading leg stretched low to the boot, the other bent behind. */
  sidePoke: [
    '....kk.lls...',
    '....kk...ls..',
    '....QQ....PP.',
    '....TT.....SS',
    '....TT.....SS',
    '...bbb....bbb',
  ],
  /** A steal or a standing tackle, facing the camera or away: a leg stretched out to the side. */
  frontPoke: [
    '....ls.lk....',
    '....ls..sk...',
    '....PP...PQ..',
    '....SS....ST.',
    '....SS.....ST',
    '...bbb....bbb',
  ],
  sideKick: [
    '....kkllss...',
    '....kk..sPP..',
    '....QQ....bbb',
    '....TT.......',
    '....TT.......',
    '...bbbb......',
  ],
} satisfies Record<string, Rows>

/** Writes `over` onto `rows` wherever it is not clear. */
const overlay = (rows: Rows, over: Rows): Rows =>
  rows.map((row, y) =>
    [...row].map((c, x) => ((over[y]?.[x] ?? '.') === '.' ? c : over[y]![x]!)).join(''),
  )

/** Both arms raised either side of the head, down to the shoulders. */
const ARMS_UP: Rows = striped([
  '.l.........k.',
  '.l.........k.',
  '.l.........k.',
  '.P.........P.',
  '.U.........T.',
  '..U.......T..',
  '..U.......T..',
])

/** An arm raised behind a side-facing head, for a throw-in. */
const ARM_UP_SIDE: Rows = striped([
  '..l..........',
  '..l..........',
  '..P..........',
  '..U..........',
  '..U..........',
  '..U..........',
  '..UU.........',
  '...U.........',
])

/** An arm thrown forward and up from a side-facing shoulder, the ball just let go. */
const ARM_THROWN_SIDE: Rows = striped([
  '.............',
  '.............',
  '.............',
  '.............',
  '.............',
  '.........UPl.',
  '........UU...',
  '.......U.....',
])

/** One direction's frames. */
interface Direction {
  readonly stand: Rows
  /** Six frames: a stride, landing, passing, then the same off the other foot. */
  readonly run: readonly Rows[]
  readonly kick: Rows
  /** A steal or a standing tackle tried (#142). */
  readonly poke: Rows
  /** Two frames, arms up: on both feet, then a knee raised. */
  readonly celebrate: readonly Rows[]
  readonly throwIn: Rows
  /** The throw-in just thrown: the arms come over and forward. */
  readonly thrown: Rows
}

/** Arms up, facing the camera: a celebration turns to the crowd. */
const armsUp = (head: Rows, legs: Rows): Rows =>
  overlay([...head, ...BODY.frontArmsUp, ...legs], ARMS_UP)

/**
 * The body dipped a pixel as the weight lands, for the run's bob: head and body drop, and
 * the legs lose a row of sock (the knees bend). Same size as the table it is given.
 */
export const dip = (rows: Rows): Rows => [
  '.'.repeat(rows[0]?.length ?? 0),
  ...rows.slice(0, rows.length - 3),
  ...rows.slice(rows.length - 2),
]

/** Facing the camera or away: the legs go up and down. */
const front = (head: Rows): Direction => ({
  stand: [...head, ...BODY.frontStand, ...LEGS.frontStand],
  run: [
    [...head, ...BODY.frontSwingA, ...LEGS.frontLiftA],
    [...head, ...BODY.frontSwingA, ...LEGS.frontHighA],
    dip([...head, ...BODY.frontStand, ...LEGS.frontStand]),
    [...head, ...BODY.frontSwingB, ...LEGS.frontLiftB],
    [...head, ...BODY.frontSwingB, ...LEGS.frontHighB],
    dip([...head, ...BODY.frontStand, ...LEGS.frontStand]),
  ],
  kick: [...head, ...BODY.frontSwingA, ...LEGS.frontHighB],
  poke: [...head, ...BODY.frontSwingA, ...LEGS.frontPoke],
  celebrate: [armsUp(head, LEGS.frontStand), armsUp(head, LEGS.frontHighA)],
  throwIn: armsUp(head, LEGS.frontStand),
  thrown: [...head, ...BODY.frontSwingA, ...LEGS.frontStand],
})

/** Half turned: the legs stride across, toward the camera's corner or away from it. */
const diagonal = (head: Rows): Direction => ({
  ...front(head),
  run: [
    [...head, ...BODY.frontSwingA, ...LEGS.diagStrideA],
    dip([...head, ...BODY.frontSwingA, ...LEGS.diagMidA]),
    [...head, ...BODY.frontStand, ...LEGS.diagPassA],
    [...head, ...BODY.frontSwingB, ...LEGS.diagStrideB],
    dip([...head, ...BODY.frontSwingB, ...LEGS.diagMidB]),
    [...head, ...BODY.frontStand, ...LEGS.diagPassB],
  ],
})

/** Side on: the legs stride. */
const side = (head: Rows): Direction => ({
  stand: [...head, ...BODY.sideStand, ...LEGS.sideStand],
  run: [
    [...head, ...BODY.sideSwing, ...LEGS.sideStrideA],
    dip([...head, ...BODY.sideSwing, ...LEGS.sideMidA]),
    [...head, ...BODY.sideStand, ...LEGS.sidePassA],
    [...head, ...BODY.sideSwing, ...LEGS.sideStrideB],
    dip([...head, ...BODY.sideSwing, ...LEGS.sideMidB]),
    [...head, ...BODY.sideStand, ...LEGS.sidePassB],
  ],
  kick: [...head, ...BODY.sideKick, ...LEGS.sideKick],
  poke: [...head, ...BODY.sideKick, ...LEGS.sidePoke],
  celebrate: [armsUp(HEAD.front, LEGS.frontStand), armsUp(HEAD.front, LEGS.frontHighA)],
  throwIn: overlay([...head, ...BODY.sideArmsUp, ...LEGS.sideStand], ARM_UP_SIDE),
  thrown: overlay([...head, ...BODY.sideArmsUp, ...LEGS.sideStand], ARM_THROWN_SIDE),
})

/** The five drawn directions, from facing the camera (down the screen) round to facing away. */
const DIRECTIONS = {
  down: front(HEAD.front),
  downRight: diagonal(HEAD.frontSide),
  right: side(HEAD.side),
  upRight: diagonal(HEAD.backSide),
  up: front(HEAD.back),
} satisfies Record<string, Direction>

/** Lying on the ground, head to the right. */
const LYING: Rows = [
  '..............UUl.....',
  'bbSSSlsPPPUUSSSSShhh..',
  'bbSSSssPPPSSSSSSShlle.',
  'bbTTTkkQQQTTTTTTThhs..',
  '.b...........TTk......',
]

/** A table turned left to right. */
const mirrored = (rows: Rows): Rows => rows.map((row) => [...row].reverse().join(''))

/**
 * A slide, feet first the way it goes, on the right-facing side; the left is the mirror. Seen
 * from the stand, a body lying up or down the pitch is shorter than one lying across it. A
 * fall lies head first, so it is the slide the other way round.
 */
const SLIDES = {
  right: mirrored(LYING),
  /** Boots leading up the pitch, legs apart, arms out, the back of the head nearest. */
  up: [
    '..bb.......',
    '..SS....bb.',
    '..SS....SS.',
    '...ls..sk..',
    '...PPPPPQ..',
    '...USSSST..',
    'lUUUSSSSTTk',
    '...hhhhh...',
    '...hHHhh...',
    '....hhh....',
  ],
  /** Boots leading down the pitch, legs apart, arms out, the face behind them. */
  down: [
    '....hhh....',
    '...hHHhh...',
    '...hlesk...',
    'lUUUSSSSTTk',
    '...USSSST..',
    '...PPPPPQ..',
    '...ls..sk..',
    '..SS....SS.',
    '..SS....bb.',
    '..bb.......',
  ],
  upRight: [
    '............bbb.',
    '...........SSb..',
    '..........SSS...',
    '.........lss....',
    '........PPPQ....',
    '.......PPPQ.....',
    '....lUUSSST.....',
    '.....USSSSTk....',
    '....USSSTT......',
    '...TTTTT........',
    '..hhhhh.........',
    '.hHHhh..........',
    '..hhh...........',
  ],
  downRight: [
    '...hhh..........',
    '..hHHhh.........',
    '..hlesk.........',
    '...UUSST........',
    '..lUUSSSST......',
    '....USSSSTk.....',
    '.....USSSTT.....',
    '.......PPPQ.....',
    '........PPPQ....',
    '.........lss....',
    '..........SSS...',
    '...........SSb..',
    '............bbb.',
  ],
} satisfies Record<string, Rows>

/** A keeper's dive, head and hands to the right. */
const DIVING: Rows = [
  '..............UUUll...',
  'bbSSSlsPPPUUSSSShhh...',
  'bbSSSssPPPSSSSSShlle..',
  'bbTTTkkQQQTTTTTThhs...',
  '..............TTTkk...',
]

/** The outline letter for what a pixel borders. */
const OUTLINE_OF: Readonly<Record<string, string>> = {
  S: 'X',
  U: 'X',
  T: 'X',
  V: 'X',
  W: 'X',
  R: 'X',
  P: 'Y',
  Q: 'Y',
  s: 'Z',
  l: 'Z',
  k: 'Z',
}

/**
 * Adds a one-pixel outline on a table's shaded side: every clear pixel just right of or below a
 * drawn one, in a dark tone of what it borders, so a kit is edged in its own colour rather than
 * in black. The lit side (above and left) gets none, so the line stays thin. The table grows a
 * pixel all round, so every sprite keeps its size and anchor.
 */
export function outline(rows: Rows): Rows {
  const width = (rows[0]?.length ?? 0) + 2
  const padded = ['.'.repeat(width), ...rows.map((r) => `.${r}.`), '.'.repeat(width)]
  const at = (x: number, y: number) => padded[y]?.[x] ?? '.'
  return padded.map((row, y) =>
    [...row]
      .map((c, x) => {
        if (c !== '.') return c
        // A shape to the left or above: this pixel is on its shaded side.
        const shaded = [at(x - 1, y), at(x, y - 1)].find((n) => n !== '.')
        return shaded === undefined ? '.' : (OUTLINE_OF[shaded] ?? 'o')
      })
      .join(''),
  )
}

/** A sprite as runs of one colour, [letter index, x, y, length], and its place in the atlas. */
export interface Sprite {
  readonly width: number
  readonly height: number
  readonly runs: readonly number[]
  /** Its left edge in the atlas; mirrored, it sits `ATLAS.mirrorTop` lower. */
  readonly atlasX: number
  /** The top row of the shirt number on its back, or −1 when the back is not shown. */
  readonly numberTop: number
  /** The row drawn on the player's spot: the feet standing, about the middle lying. */
  readonly spotY: number
}

/** Turns a table into runs, so a row of one colour is one `fillRect`. */
export function compile(rows: Rows, atlasX = 0, numberTop = -1, spotY = rows.length - 1): Sprite {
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
  return { width, height: rows.length, runs, atlasX, numberTop, spotY }
}

/** A row with its stripe letters read as the shirt's. */
const plain = (row: string): string => row.replace(/[VWR]/g, (c) => 'SUT'['VWR'.indexOf(c)]!)

/** Every sprite, outlined and laid side by side in the atlas. */
const ALL: Sprite[] = []
const add = (rows: Rows, back = false, ground = false): Sprite => {
  const last = ALL[ALL.length - 1]
  const outlined = outline(rows)
  // The number sits on the shirt's back, its top on the first full row of torso.
  const numberTop = back ? outlined.findIndex((r) => plain(r.slice(4, 11)) === 'TUSSSST') : -1
  // Lying across the pitch the bottom row is on the spot, as standing; a taller body lying up
  // or down it sits on the spot nearer its middle.
  const bottom = outlined.length - 1
  const spotY = ground ? bottom - Math.floor((outlined.length - LYING.length - 2) / 2) : bottom
  const sprite = compile(
    outlined,
    last === undefined ? 0 : last.atlasX + last.width,
    numberTop,
    spotY,
  )
  ALL.push(sprite)
  return sprite
}

interface CompiledDirection {
  readonly stand: Sprite
  readonly run: readonly Sprite[]
  readonly kick: Sprite
  readonly poke: Sprite
  readonly celebrate: readonly Sprite[]
  readonly throwIn: Sprite
  readonly thrown: Sprite
}

/** `back`: the direction shows the player's back, so the shirt number. */
const compileDirection = (d: Direction, back = false): CompiledDirection => ({
  stand: add(d.stand, back),
  run: d.run.map((rows) => add(rows, back)),
  kick: add(d.kick, back),
  poke: add(d.poke, back),
  celebrate: d.celebrate.map((rows) => add(rows)),
  throwIn: add(d.throwIn),
  thrown: add(d.thrown, back),
})

/** Indexed by octant (0 is facing +x, counter-clockwise), with the mirror for the left side. */
const OCTANTS = (() => {
  const right = compileDirection(DIRECTIONS.right)
  const upRight = compileDirection(DIRECTIONS.upRight, true)
  const up = compileDirection(DIRECTIONS.up, true)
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

/** A slide by octant, feet first that way, with the mirror for the left side. */
const SLIDE_OCTANTS = (() => {
  const right = add(SLIDES.right, false, true)
  const upRight = add(SLIDES.upRight, false, true)
  const up = add(SLIDES.up, false, true)
  const down = add(SLIDES.down, false, true)
  const downRight = add(SLIDES.downRight, false, true)
  return [
    { sprite: right, mirror: false },
    { sprite: upRight, mirror: false },
    { sprite: up, mirror: false },
    { sprite: upRight, mirror: true },
    { sprite: right, mirror: true },
    { sprite: downRight, mirror: true },
    { sprite: down, mirror: false },
    { sprite: downRight, mirror: false },
  ]
})()

const DIVING_SPRITE = add(DIVING, false, true)

/** Standing sprites, outline included. */
export const SPRITE_WIDTH_PX = 15
export const SPRITE_HEIGHT_PX = 24
/** Lying across the pitch, outline included. */
export const LYING_WIDTH_PX = 24
export const LYING_HEIGHT_PX = 7

/** The atlas every palette's sprites are painted into once: unmirrored on top, mirrored below. */
export const ATLAS = (() => {
  const last = ALL[ALL.length - 1]!
  const height = Math.max(...ALL.map((s) => s.height))
  return { width: last.atlasX + last.width, height: 2 * height, mirrorTop: height }
})()

/** Digits 3 × 4 px, for the shirt number. */
const DIGITS: readonly Rows[] = [
  ['xxx', 'x.x', 'x.x', 'xxx'],
  ['.x.', 'xx.', '.x.', 'xxx'],
  ['xx.', '..x', '.x.', 'xxx'],
  ['xxx', '.xx', '..x', 'xxx'],
  ['x.x', 'x.x', 'xxx', '..x'],
  ['xxx', 'xx.', '..x', 'xx.'],
  ['x..', 'xxx', 'x.x', 'xxx'],
  ['xxx', '..x', '.x.', '.x.'],
  ['xxx', 'xxx', 'x.x', 'xxx'],
  ['xxx', 'x.x', 'xxx', '..x'],
]

/** Paints `number` (1–99) centred on a back at (`left`, `top`), in the palette's N colour. */
function paintNumber(ctx: PixelTarget, palette: Palette, n: number, left: number, top: number) {
  const digits = n >= 10 ? [Math.floor(n / 10) % 10, n % 10] : [n]
  // A standing sprite is 15 wide: one digit at columns 6–8, two at 4–6 and 8–10.
  const firstX = digits.length === 1 ? 6 : 4
  ctx.fillStyle = palette[LETTERS.indexOf('N')]!
  digits.forEach((d, i) => {
    DIGITS[d]!.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === 'x') ctx.fillRect(left + firstX + i * 4 + x, top + y, 1, 1)
      }
    })
  })
}

/**
 * Paints every sprite in `palette` into a target the size of `ATLAS`, with `number` on the
 * backs when given. The digits are never mirrored.
 */
export function paintAtlas(ctx: PixelTarget, palette: Palette, number?: number): void {
  for (const sprite of ALL) {
    paint(ctx, sprite, palette, sprite.atlasX, 0, false)
    paint(ctx, sprite, palette, sprite.atlasX, ATLAS.mirrorTop, true)
    if (number === undefined || sprite.numberTop < 0) continue
    paintNumber(ctx, palette, number, sprite.atlasX, sprite.numberTop)
    paintNumber(ctx, palette, number, sprite.atlasX, ATLAS.mirrorTop + sprite.numberTop)
  }
}

/** How far a run cycle (two strides) carries a player, in metres. */
export const STRIDE_CYCLE_M = 1.8

/** The frames in a run cycle. */
export const RUN_FRAMES = 6

/** Below this speed a player stands, in metres per second. */
export const RUN_SPEED_MPS = 0.5

/** How long a kick shows, in ticks. */
export const KICK_TICKS = 10

/** How long a steal or a standing tackle shows its stretched leg, in ticks (0.3 s, #142). */
export const POKE_TICKS = 18

/** How long the scorers celebrate after a goal, in ticks (3 s). */
export const CELEBRATE_TICKS = 180

/** Ticks per frame of a celebration's hop. */
const CELEBRATE_FRAME_TICKS = 12

/** The octant, 0–7, of a binary angle (0–1023, counter-clockwise from +x; up the screen is +y). */
export const octantOf = (facing: number): number => ((facing + 64) >> 7) & 7

/** The run frame, 0–5, after `distanceM` metres run. */
export const runFrameOf = (distanceM: number): number =>
  Math.floor((distanceM / STRIDE_CYCLE_M) * RUN_FRAMES) % RUN_FRAMES

export type Pose =
  | { readonly kind: 'stand' }
  | { readonly kind: 'run'; readonly distanceM: number }
  | { readonly kind: 'kick' }
  | { readonly kind: 'poke' }
  | { readonly kind: 'celebrate'; readonly frame: number }
  | { readonly kind: 'throwIn' }
  | { readonly kind: 'thrown' }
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
      // Time going back is a new match or a drill run again: no run in between.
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

/** What `poseOf` needs from around the player. */
export interface PoseContext {
  /** Metres run so far, for the run cycle. */
  readonly distanceM: number
  /** Ticks since the player last kicked the ball, or Infinity. */
  readonly kickAgoTicks: number
  /** Ticks since their side scored, or Infinity. */
  readonly scoredAgoTicks: number
  /** The player waits to take a throw-in, the ball over their head. */
  readonly throwingIn: boolean
  /** The player's last kick was a throw-in: it shows as the throw, not a kick. */
  readonly threwIn: boolean
  /** A keeper: down after a dive, not a slide. */
  readonly keeper: boolean
  /** Ticks since the player last tried a steal or a tackle, or Infinity (#142). */
  readonly pokeAgoTicks: number
  /** Fouled: on the ground while the ball is dead after the foul (#142). */
  readonly fallen: boolean
}

/** A player's pose. */
export function poseOf(p: PoseSource, at: PoseContext): Pose {
  if (p.diveTicks > 0) return { kind: 'diving' }
  if (p.sliding) return { kind: 'sliding' }
  // Down after a slide, a player lies on as they slid; a keeper down after a dive, head first.
  if (p.downTicks > 0) return at.keeper ? { kind: 'lying' } : { kind: 'sliding' }
  // Fouled: down head first, the way they were pushed.
  if (at.fallen) return { kind: 'lying' }
  if (at.throwingIn) return { kind: 'throwIn' }
  if (at.kickAgoTicks < KICK_TICKS) return at.threwIn ? { kind: 'thrown' } : { kind: 'kick' }
  if (at.pokeAgoTicks < POKE_TICKS) return { kind: 'poke' }
  if (at.scoredAgoTicks < CELEBRATE_TICKS) {
    return { kind: 'celebrate', frame: Math.floor(at.scoredAgoTicks / CELEBRATE_FRAME_TICKS) & 1 }
  }
  const speedMps = Math.hypot(p.vx, p.vy) * TICKS_PER_SECOND
  if (speedMps >= RUN_SPEED_MPS) return { kind: 'run', distanceM: at.distanceM }
  return { kind: 'stand' }
}

/** The sprite for a pose and a facing, and whether to draw it mirrored. */
export function spriteFor(pose: Pose, facing: number): { sprite: Sprite; mirror: boolean } {
  const octant = octantOf(facing)
  // A slide goes feet first, the head trailing; a fall lies head first, the slide turned round.
  if (pose.kind === 'sliding') return SLIDE_OCTANTS[octant]!
  if (pose.kind === 'lying') return SLIDE_OCTANTS[(octant + 4) & 7]!
  // A keeper dives sideways; the ones facing left of the vertical are mirrored.
  if (pose.kind === 'diving') return { sprite: DIVING_SPRITE, mirror: octant >= 3 && octant <= 5 }
  const { frames, mirror } = OCTANTS[octant]!
  switch (pose.kind) {
    case 'run':
      return { sprite: frames.run[runFrameOf(pose.distanceM)]!, mirror }
    case 'kick':
      return { sprite: frames.kick, mirror }
    case 'poke':
      return { sprite: frames.poke, mirror }
    case 'celebrate':
      return { sprite: frames.celebrate[pose.frame]!, mirror }
    case 'throwIn':
      return { sprite: frames.throwIn, mirror }
    case 'thrown':
      return { sprite: frames.thrown, mirror }
    default:
      return { sprite: frames.stand, mirror }
  }
}

/** Skin tones: lit, plain and shaded. */
const SKINS: readonly (readonly [string, string, string])[] = [
  ['#ffe2c2', '#f3cfa6', '#d9a77c'],
  ['#f0c088', '#e0ac69', '#b8834a'],
  ['#d99a58', '#c68642', '#9c6430'],
  ['#a56a35', '#8d5524', '#6b3e18'],
  ['#74492b', '#5c3a21', '#432914'],
]

/** Hair colours: plain and lit. */
const HAIRS: readonly (readonly [string, string])[] = [
  ['#1c1410', '#3a2c24'],
  ['#3b2412', '#5e3b20'],
  ['#6b3e1e', '#8f5a30'],
  ['#c8a050', '#e6c878'],
  ['#a0522d', '#c4703f'],
  ['#2b2b2b', '#4a4a4a'],
]

const EYE = '#1a1010'
const BOOT = '#141414'
const OUTLINE = '#10180f'

export interface Looks {
  readonly skin: readonly [string, string, string]
  readonly hair: readonly [string, string]
}

/** A player's skin and hair, picked from their id: the same player always looks the same. */
export function looksFor(id: string): Looks {
  // FNV-1a over the id's UTF-16 code units.
  let hash = 0x811c9dc5
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return {
    skin: SKINS[hash % SKINS.length]!,
    hair: HAIRS[(hash >>> 8) % HAIRS.length]!,
  }
}

/** The colours a sprite's letters stand for, in the order of `LETTERS`. */
export type Palette = readonly string[]

/** A `#rrggbb` colour mixed toward `toward` (0 or 255) by `amount`. */
function mix(hex: string, toward: number, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16)
  const part = (shift: number) => {
    const c = (n >> shift) & 0xff
    return Math.round(c + (toward - c) * amount)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${part(16)}${part(8)}${part(0)}`
}

/** A `#rrggbb` colour darkened to 70%. */
export const shade = (hex: string): string => mix(hex, 0, 0.3)

/** A `#rrggbb` colour lightened 30% toward white. */
export const light = (hex: string): string => mix(hex, 255, 0.3)

/** A kit as the sprites need it: `stripes` is the stripe colour, absent for a plain shirt. */
export interface SpriteKit {
  readonly shirt: string
  readonly shorts: string
  readonly stripes?: string
}

/** The palette for a kit and a player's looks. */
export function paletteFor(kit: SpriteKit, looks: Looks): Palette {
  const stripe = kit.stripes ?? kit.shirt
  const [skinLit, skin, skinShade] = looks.skin
  const [hair, hairLit] = looks.hair
  return [
    hair,
    hairLit,
    skin,
    skinLit,
    skinShade,
    EYE,
    kit.shirt,
    light(kit.shirt),
    shade(kit.shirt),
    kit.shorts,
    shade(kit.shorts),
    BOOT,
    OUTLINE,
    outlineOf(kit.shirt),
    outlineOf(kit.shorts),
    outlineOf(skin),
    numberColour(kit),
    stripe,
    light(stripe),
    shade(stripe),
  ]
}

/** The shaded side's outline tone of a `#rrggbb` colour: darkened to 50%. */
export const outlineOf = (hex: string): string => mix(hex, 0, 0.5)

/** Relative brightness of a `#rrggbb` colour, 0–1. */
function brightness(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16)
  return (0.299 * ((n >> 16) & 0xff) + 0.587 * ((n >> 8) & 0xff) + 0.114 * (n & 0xff)) / 255
}

/**
 * The shirt number's colour: the shorts' when they stand out on the shirt and its stripes,
 * else white or black, whichever stands out on the two on average.
 */
export function numberColour(kit: SpriteKit): string {
  const shirt = brightness(kit.shirt)
  const stripe = kit.stripes === undefined ? shirt : brightness(kit.stripes)
  const shorts = brightness(kit.shorts)
  if (Math.abs(shorts - shirt) > 0.35 && Math.abs(shorts - stripe) > 0.35) return kit.shorts
  return (shirt + stripe) / 2 > 0.5 ? '#141414' : '#ffffff'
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
