import {
  buildReport,
  matchMinute,
  GOAL_AREA_HALF_WIDTH_M,
  GOAL_DEPTH_M,
  PENALTY_AREA_HALF_WIDTH_M,
  PITCH_HALF_LENGTH_M,
  PITCH_HALF_WIDTH_M,
  FORCE_FIRM_FROM,
  FORCE_FULL_FROM,
  PASS_INTO_SPACE_FROM,
  forceBand,
  NO_PLAYER,
} from '@aftertouch/engine'
import { PIXELS_PER_METRE, VIEW_HEIGHT_PX, VIEW_WIDTH_PX } from '../camera/camera.ts'
import type { Camera, Charge, Frame, Renderer, ReplayMark, SoundSettings } from '../ports.ts'
import { pixelScreen, type Paint, type PixelScreen } from './pixel-screen.ts'
import { tossCoin, tossWinner } from './toss.ts'
import { pauseScreen } from './pause-screen.ts'
import { drawLineups } from './lineup-view.ts'
import { drawSubs } from './subs-view.ts'
import { MAX_VOLUME } from '../sound/settings.ts'
import { BALL_FRAMES, BALL_SIZE_PX, ballFrameOf, ballShadowOf, paintBallFrames } from './ball.ts'
import { BALL, drawOrder } from './depth.ts'
import {
  GOAL_SPRITE,
  HEIGHT_PX_PER_METRE,
  goalLineRow,
  paintGoalFrame,
  paintGoalNet,
} from './goal.ts'
import { FLAG_SPRITE, paintCornerFlag } from './flag.ts'
import { REFEREE_KIT, keeperKits } from './kits.ts'
import {
  BAR_STEP,
  CARD_EDGE,
  CARD_YELLOW,
  CONTROLLED_ARROW,
  FIRST_BAR_ABOVE_HEAD,
  FORCE_BANDS,
  GRASS,
  MARKER,
  PASS_POWER,
  RIVAL_MARKER,
  SHOT_POWER,
  arrowRows,
  cardRect,
  type Rect,
} from './markers.ts'
import { RED_CARD, RED_CARD_EDGE, flashesWhite, redCardStack, stackWidth } from './red-cards.ts'
import { refereeTracker, type RefereeBody } from './referee.ts'
import { ringAt } from './lock-ring.ts'
import { kickWatch, scoredAgoTicks, tackleWatch } from './moments.ts'
import { refereeCall } from './calls.ts'
import { captionName, captionWatch, inkOn, type CaptionLook } from './caption.ts'
import { textWidthPx } from './pixel-font.ts'
import {
  ATLAS,
  CELEBRATE_TICKS,
  SPRITE_HEIGHT_PX,
  SPRITE_WIDTH_PX,
  looksFor,
  paintAtlas,
  paletteFor,
  poseOf,
  runDistances,
  spriteFor,
  type SpriteKit,
} from './sprites.ts'

/*
 * The players, the ball, the goals and the corner flags are pixel art (#95, #97, #109); the pitch and HUD are
 * still placeholder shapes (#31). Everything is drawn on the 384 × 216 view of a
 * `pixelScreen` (#125), which scales it up in whole pixels.
 */

const LINE = '#e8f5e9'
const STRIPE_M = 5.25

/** Pitch markings, in metres (Laws of the Game). */
const PENALTY_AREA = { halfWidth: PENALTY_AREA_HALF_WIDTH_M, depth: 16.5 }
const GOAL_AREA = { halfWidth: GOAL_AREA_HALF_WIDTH_M, depth: 5.5 }
const CENTRE_CIRCLE_R = 9.15
const PENALTY_SPOT = 11
const CORNER_ARC_R = 1

const MINIMAP_PX_PER_M = 0.5

/**
 * A Renderer that draws into a canvas it adds to `host`, rescaling with the window.
 * Returns it with `dispose`, which removes the canvas and stops listening, and with its
 * `element` and `toView`, for a pointer over it (#171).
 */
export function canvasRenderer(host: HTMLElement): Renderer & {
  dispose(): void
  readonly element: HTMLCanvasElement
  toView: PixelScreen['toView']
} {
  const screen = pixelScreen(host)
  const players = playerArt()
  const ballSprite = ballArt()
  const goals = goalArt()
  const flag = flagArt()
  const referee = refereeTracker()
  const caption = captionWatch()
  let frame: Frame | null = null

  const paintFrame = (paint: Paint) => {
    const { ctx } = paint
    const f = frame!
    drawPitch(ctx, f.camera)
    // During the toss, only the empty pitch under the coin: the line-ups would give it away.
    if (f.toss !== null) {
      drawToss(ctx, f, f.toss)
      return
    }
    const { ball, tick } = f.state
    const ref = referee.update(ball.x, ball.y, tick + f.alpha)
    drawBodies(ctx, f, players, ballSprite, goals, flag, ref)
    drawMinimap(ctx, f)
    caption.observe(ball, tick)
    drawCaption(paint, f, caption.look(tick + f.alpha))
    drawScore(ctx, f)
    if (f.lineups) drawLineups(paint, f.sheet, f.state, 'TAB, SPACE OR ESC TO PLAY ON')
    else if (f.subs !== null) drawSubs(paint, f.sheet, f.subs)
    else if (f.paused) drawPauseScreen(ctx, f)
    if (f.replay !== null) drawReplayMark(paint, f.state.tick, f.replay)
    if (f.sound !== null) drawSoundMeter(ctx, f.sound)
  }

  return {
    draw(next) {
      frame = next
      screen.draw(paintFrame)
    },
    dispose: screen.dispose,
    element: screen.element,
    toView: screen.toView,
  }
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('canvasRenderer: this browser gives no 2D canvas context')
  ctx.imageSmoothingEnabled = false
  return ctx
}

/** Pitch metres to view pixels. Up the screen is +y. */
const toScreen = (camera: Camera, x: number, y: number): [number, number] => [
  Math.round((x - camera.x) * PIXELS_PER_METRE + VIEW_WIDTH_PX / 2),
  Math.round(VIEW_HEIGHT_PX / 2 - (y - camera.y) * PIXELS_PER_METRE),
]

function drawPitch(ctx: CanvasRenderingContext2D, camera: Camera): void {
  ctx.fillStyle = GRASS[0] as string
  ctx.fillRect(0, 0, VIEW_WIDTH_PX, VIEW_HEIGHT_PX)
  const L = PITCH_HALF_LENGTH_M
  const W = PITCH_HALF_WIDTH_M
  for (let y = -L - 2 * STRIPE_M, i = 0; y < L + 2 * STRIPE_M; y += STRIPE_M, i++) {
    if (i % 2 === 0) continue
    const [, top] = toScreen(camera, 0, y + STRIPE_M)
    const [, bottom] = toScreen(camera, 0, y)
    ctx.fillStyle = GRASS[1] as string
    ctx.fillRect(0, top, VIEW_WIDTH_PX, bottom - top)
  }

  ctx.strokeStyle = LINE
  ctx.lineWidth = 1
  const rect = (x0: number, y0: number, x1: number, y1: number) => {
    const [ax, ay] = toScreen(camera, x0, y1)
    const [bx, by] = toScreen(camera, x1, y0)
    ctx.strokeRect(ax + 0.5, ay + 0.5, bx - ax, by - ay)
  }
  rect(-W, -L, W, L)
  const [hx0, hy] = toScreen(camera, -W, 0)
  const [hx1] = toScreen(camera, W, 0)
  ctx.beginPath()
  ctx.moveTo(hx0, hy + 0.5)
  ctx.lineTo(hx1, hy + 0.5)
  ctx.stroke()
  const [cx, cy] = toScreen(camera, 0, 0)
  ctx.beginPath()
  ctx.arc(cx + 0.5, cy + 0.5, CENTRE_CIRCLE_R * PIXELS_PER_METRE, 0, 2 * Math.PI)
  ctx.stroke()

  for (const end of [-1, 1]) {
    const line = end * L
    const inward = -end
    rect(
      -PENALTY_AREA.halfWidth,
      Math.min(line, line + inward * PENALTY_AREA.depth),
      PENALTY_AREA.halfWidth,
      Math.max(line, line + inward * PENALTY_AREA.depth),
    )
    rect(
      -GOAL_AREA.halfWidth,
      Math.min(line, line + inward * GOAL_AREA.depth),
      GOAL_AREA.halfWidth,
      Math.max(line, line + inward * GOAL_AREA.depth),
    )
    const [sx, sy] = toScreen(camera, 0, line + inward * PENALTY_SPOT)
    ctx.fillStyle = LINE
    ctx.fillRect(sx, sy, 1, 1)
    // Screen y runs down, so the pitch lies down the screen from the top end (end 1).
    const intoPitch = end > 0 ? Math.PI / 2 : -Math.PI / 2
    // The penalty arc: the part of the circle round the spot outside the area.
    const outside = Math.acos((PENALTY_AREA.depth - PENALTY_SPOT) / CENTRE_CIRCLE_R)
    ctx.beginPath()
    ctx.arc(
      sx + 0.5,
      sy + 0.5,
      CENTRE_CIRCLE_R * PIXELS_PER_METRE,
      intoPitch - outside,
      intoPitch + outside,
    )
    ctx.stroke()
    // The corner arcs: a quarter circle into the pitch at each corner.
    for (const side of [-1, 1]) {
      const [kx, ky] = toScreen(camera, side * W, line)
      const middle = Math.atan2(end, -side)
      ctx.beginPath()
      ctx.arc(
        kx + 0.5,
        ky + 0.5,
        CORNER_ARC_R * PIXELS_PER_METRE,
        middle - Math.PI / 4,
        middle + Math.PI / 4,
      )
      ctx.stroke()
    }
  }
}

/** A drill's set-aside players (#85): out of play, in grey. */
const ASIDE_KIT = { shirt: '#8a8f8a', shorts: '#6b706b' }

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

/**
 * What the renderer keeps between frames: how far each player has run, when each last kicked,
 * and an atlas of every sprite per kit and player, painted once and copied from after that.
 */
function playerArt() {
  const strides = runDistances()
  const kicks = kickWatch()
  const tackles = tackleWatch()
  const atlases = new Map<string, HTMLCanvasElement>()
  return {
    run: strides.advance,
    kicks,
    tackles,
    atlas(id: string, kit: SpriteKit, number?: number): HTMLCanvasElement {
      const key = `${id} ${kit.shirt} ${kit.shorts} ${kit.stripes ?? ''}`
      let atlas = atlases.get(key)
      if (atlas === undefined) {
        atlas = document.createElement('canvas')
        atlas.width = ATLAS.width
        atlas.height = ATLAS.height
        paintAtlas(context(atlas), paletteFor(kit, looksFor(id)), number)
        atlases.set(key, atlas)
      }
      return atlas
    },
  }
}

/** Each player's shirt number by id, read once per sheet. */
const numbersBySheet = new WeakMap<Frame['sheet'], Map<string, number>>()
function shirtNumbers(sheet: Frame['sheet']): Map<string, number> {
  let numbers = numbersBySheet.get(sheet)
  if (numbers === undefined) {
    numbers = new Map()
    for (const team of [sheet.home, sheet.away]) {
      for (const player of [...team.starters, ...team.bench]) {
        numbers.set(player.id, player.shirtNumber)
      }
    }
    numbersBySheet.set(sheet, numbers)
  }
  return numbers
}

/** Each player's name by id, read once per sheet. */
const namesBySheet = new WeakMap<Frame['sheet'], Map<string, string>>()
function playerNames(sheet: Frame['sheet']): Map<string, string> {
  let names = namesBySheet.get(sheet)
  if (names === undefined) {
    names = new Map()
    for (const team of [sheet.home, sheet.away]) {
      for (const player of [...team.starters, ...team.bench]) names.set(player.id, player.name)
    }
    namesBySheet.set(sheet, names)
  }
  return names
}

/**
 * The possession caption, bottom left (the minimap is bottom right): the shirt number on a
 * chip in the team's shirt colour, then the name on the HUD's dark strip. It slides in from the
 * left edge and fades as `captionWatch` says.
 */
function drawCaption(paint: Paint, frame: Frame, look: CaptionLook | null): void {
  if (look === null) return
  const { ctx } = paint
  const p = frame.state.players[look.slot]
  if (p === undefined) return
  const team = p.side === 'home' ? frame.sheet.home : frame.sheet.away
  const number = String(shirtNumbers(frame.sheet).get(p.id) ?? '')
  const name = captionName(playerNames(frame.sheet).get(p.id) ?? '')
  const pad = 3
  const chipW = textWidthPx(number) + pad * 2
  const nameW = textWidthPx(name) + pad * 2
  const h = 11
  const top = VIEW_HEIGHT_PX - h - 4
  const width = chipW + nameW
  const left = Math.round(4 - (1 - look.slideIn) * (width + 4))
  ctx.save()
  ctx.globalAlpha = look.opacity
  ctx.fillStyle = team.kit.shirt
  ctx.fillRect(left, top, chipW, h)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)'
  ctx.fillRect(left + chipW, top, nameW, h)
  paint.text(number, left + pad, top + 2, { colour: inkOn(team.kit.shirt) })
  paint.text(name, left + chipW + pad, top + 2, { colour: LINE })
  ctx.restore()
}

/** Each side's keeper kit, picked once per sheet. */
const keepersBySheet = new WeakMap<Frame['sheet'], ReturnType<typeof keeperKits>>()
function keeperKitsOf(sheet: Frame['sheet']): ReturnType<typeof keeperKits> {
  let kits = keepersBySheet.get(sheet)
  if (kits === undefined) {
    kits = keeperKits(sheet.home.kit, sheet.away.kit)
    keepersBySheet.set(sheet, kits)
  }
  return kits
}

const SHADOW = 'rgba(0, 0, 0, 0.25)'

/** A soft oval shadow at a standing player's feet, cast a pixel to the bottom right (the light is top left). */
function drawShadow(ctx: CanvasRenderingContext2D, sx: number, sy: number) {
  ctx.fillStyle = SHADOW
  const half = 7
  ctx.fillRect(sx - half + 3, sy - 1, half * 2 - 3, 1)
  ctx.fillRect(sx - half + 1, sy, half * 2 + 1, 1)
  ctx.fillRect(sx - half + 3, sy + 1, half * 2 - 3, 1)
}

/**
 * The shadow under a player on the ground: an oval filling the sprite drawn at (`left`, `top`),
 * `width` × `height`, a pixel to the bottom right, so it lies along the body whichever way it lies.
 */
function drawGroundShadow(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
) {
  ctx.fillStyle = SHADOW
  const rx = (width - 2) / 2
  const ry = Math.max(1, (height - 4) / 2)
  const cx = left + width / 2
  const cy = top + height / 2 + 1
  for (let dy = -Math.floor(ry); dy <= Math.floor(ry); dy++) {
    const half = Math.round(rx * Math.sqrt(1 - (dy / (ry + 0.5)) ** 2))
    ctx.fillRect(Math.round(cx - half) + 1, Math.round(cy) + dy, half * 2, 1)
  }
}

/** Each goal's net and frame (#109), painted once into a canvas of their own. */
function goalArt() {
  const layer = (paint: (ctx: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement('canvas')
    canvas.width = GOAL_SPRITE.width
    canvas.height = GOAL_SPRITE.height
    paint(context(canvas))
    return canvas
  }
  const of = (end: number) => ({
    net: layer((ctx) => paintGoalNet(ctx, end)),
    frame: layer((ctx) => paintGoalFrame(ctx, end)),
  })
  return { top: of(1), bottom: of(-1) }
}

/** A corner flag, painted once into a canvas of its own. */
function flagArt(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = FLAG_SPRITE.width
  canvas.height = FLAG_SPRITE.height
  paintCornerFlag(context(canvas))
  return canvas
}

/**
 * Something standing on the pitch to draw at its depth among the bodies: a goal's net or
 * frame, or a corner flag. `depth` is the pitch y it sorts by; its pixel (`footX`, `footY`)
 * goes on the pitch spot (x, y); `mirror` flips it left to right about that pixel.
 */
interface PitchPart {
  readonly depth: number
  readonly x: number
  readonly y: number
  readonly art: HTMLCanvasElement
  readonly footX: number
  readonly footY: number
  readonly mirror: boolean
}

/**
 * The goals' parts and the corner flags by depth, farthest up the screen first. At the top end
 * the net is beyond the frame; at the bottom end it is nearer the camera, so it is drawn over
 * whatever is in the goal, and the frame behind it. Each flag blows out of the pitch.
 */
function pitchParts(goals: ReturnType<typeof goalArt>, flag: HTMLCanvasElement): PitchPart[] {
  const L = PITCH_HALF_LENGTH_M
  const W = PITCH_HALF_WIDTH_M
  const goal = (depth: number, end: number, art: HTMLCanvasElement): PitchPart => ({
    depth,
    x: 0,
    y: end * L,
    art,
    footX: Math.floor(GOAL_SPRITE.width / 2),
    footY: goalLineRow(end),
    mirror: false,
  })
  const flags = (end: number): PitchPart[] =>
    [-1, 1].map((side) => ({
      depth: end * L,
      x: side * W,
      y: end * L,
      art: flag,
      footX: FLAG_SPRITE.footX,
      footY: FLAG_SPRITE.footY,
      mirror: side < 0,
    }))
  return [
    goal(L + GOAL_DEPTH_M, 1, goals.top.net),
    ...flags(1),
    goal(L, 1, goals.top.frame),
    goal(-L, -1, goals.bottom.frame),
    ...flags(-1),
    goal(-L - GOAL_DEPTH_M, -1, goals.bottom.net),
  ]
}

function drawPitchPart(ctx: CanvasRenderingContext2D, camera: Camera, part: PitchPart): void {
  const [sx, sy] = toScreen(camera, part.x, part.y)
  if (!part.mirror) {
    ctx.drawImage(part.art, sx - part.footX, sy - part.footY)
    return
  }
  // Column `footX` lands on pixel sx, the rest to its left.
  ctx.save()
  ctx.translate(sx + 1, 0)
  ctx.scale(-1, 1)
  ctx.drawImage(part.art, -part.footX, sy - part.footY)
  ctx.restore()
}

/** The players, the referee, the ball, the goals and the corner flags, each in its place in depth. */
function drawBodies(
  ctx: CanvasRenderingContext2D,
  frame: Frame,
  art: ReturnType<typeof playerArt>,
  ballSprite: ReturnType<typeof ballArt>,
  goals: ReturnType<typeof goalArt>,
  flag: HTMLCanvasElement,
  referee: RefereeBody,
): void {
  const { state, previous, alpha, camera, sheet } = frame
  const { restart } = state
  // The carrier the human's player is locked on (#57), marked at their feet.
  const locked = state.players[frame.controlled]?.lockedOn ?? NO_PLAYER
  // The rival with the ball at their feet or in their hands, marked over their head.
  const humanSide = state.control.side
  const held = state.ball.carrier !== NO_PLAYER ? state.ball.carrier : state.ball.hands
  const rivalWithBall =
    humanSide !== 'none' && held !== NO_PLAYER && state.players[held]!.side !== humanSide
      ? held
      : NO_PLAYER
  art.kicks.observe(state.ball, state.tick)
  art.tackles.observe(state)
  // Fouled (#142): on the ground while the ball is dead after the foul.
  const fall = art.tackles.fallen(restart)
  const scored = {
    home: scoredAgoTicks(state.events, 'home', state.tick, CELEBRATE_TICKS),
    away: scoredAgoTicks(state.events, 'away', state.tick, CELEBRATE_TICKS),
  }
  // Nearest the bottom of the screen drawn last, so they stand in front; the ball among them.
  // The referee sorts as one more body, after the players' slots.
  const REFEREE = state.players.length
  const order = drawOrder(
    [...state.players.map((p) => p.y), referee.y],
    state.ball.y,
    state.ball.hands,
  )
  // A goal's part or a flag goes before every body nearer the bottom of the screen (#109).
  const parts = pitchParts(goals, flag)
  let part = 0
  const ballDepth = state.ball.hands >= 0 ? state.players[state.ball.hands]!.y : state.ball.y
  for (const i of order) {
    const depth = i === BALL ? ballDepth : i === REFEREE ? referee.y : state.players[i]!.y
    while (part < parts.length && parts[part]!.depth >= depth)
      drawPitchPart(ctx, camera, parts[part++]!)
    if (i === BALL) {
      drawBall(ctx, frame, ballSprite)
      continue
    }
    if (i === REFEREE) {
      drawReferee(ctx, frame, art, referee, i)
      continue
    }
    const p = state.players[i]!
    // Sent off: walking off, then gone from the pitch. Set aside by a drill (#85): greyed beside it.
    if (p.outOfPlay && !p.setAside && !p.walkingOff) continue
    const kit = p.setAside
      ? ASIDE_KIT
      : p.position === 'GK'
        ? keeperKitsOf(sheet)[p.side]
        : (p.side === 'home' ? sheet.home : sheet.away).kit
    const x = lerp(previous.x[i] ?? p.x, p.x, alpha)
    const y = lerp(previous.y[i] ?? p.y, p.y, alpha)
    const [sx, sy] = toScreen(camera, x, y)
    const pose = poseOf(p, {
      distanceM: art.run(i, Math.hypot(p.vx, p.vy), state.tick + alpha),
      kickAgoTicks: art.kicks.agoTicks(i, state.tick),
      scoredAgoTicks: p.setAside ? Infinity : scored[p.side],
      throwingIn: restart.kind === 'throwIn' && restart.waiting && restart.taker === i,
      threwIn: restart.kind === 'throwIn' && !restart.waiting && restart.taker === i,
      keeper: p.position === 'GK',
      pokeAgoTicks: art.tackles.pokeAgoTicks(i, state.tick),
      fallen: fall !== null && fall.on === i,
    })
    const { sprite, mirror } = spriteFor(
      pose,
      fall !== null && fall.on === i ? fall.facing : p.facing,
    )
    // Centred over the player's spot, the feet (or the body, lying) on it.
    const left = sx - Math.floor(sprite.width / 2)
    const top = sy - sprite.spotY
    const ground = pose.kind === 'sliding' || pose.kind === 'lying' || pose.kind === 'diving'
    if (ground) drawGroundShadow(ctx, left, top, sprite.width, sprite.height)
    else drawShadow(ctx, sx, sy)
    if (i === locked) drawLockRing(ctx, sx, sy, state.tick, false)
    ctx.drawImage(
      art.atlas(p.id, kit, shirtNumbers(sheet).get(p.id)),
      sprite.atlasX,
      mirror ? ATLAS.mirrorTop : 0,
      sprite.width,
      sprite.height,
      left,
      top,
      sprite.width,
      sprite.height,
    )
    if (i === locked) drawLockRing(ctx, sx, sy, state.tick, true)
    const head = sy - SPRITE_HEIGHT_PX + 1
    // Booked (#120): the card stays over the player to the final whistle. Sent off: a red one
    // over them while they walk off.
    if (p.walkingOff) drawCard(ctx, sx, head, RED_CARD, RED_CARD_EDGE)
    else if (p.yellowCards > 0 && !p.setAside) drawCard(ctx, sx, head, CARD_YELLOW, CARD_EDGE)
    if (i === rivalWithBall) drawArrow(ctx, sx, head, RIVAL_MARKER)
    if (i === frame.controlled) {
      drawArrow(ctx, sx, head, CONTROLLED_ARROW)
      const barLeft = sx - Math.floor(SPRITE_WIDTH_PX / 2)
      let barTop = head - FIRST_BAR_ABOVE_HEAD
      if (p.energy < 1) {
        // The sprint energy left (#56), shown only once some is spent.
        drawBar(ctx, barLeft, barTop, p.energy, MARKER)
        barTop -= BAR_STEP
      }
      if (frame.charge !== null) drawCharge(ctx, barLeft, barTop, frame.charge)
    }
  }
  while (part < parts.length) drawPitchPart(ctx, camera, parts[part++]!)
}

/** The dummy referee, in black, standing or jogging after the play. */
function drawReferee(
  ctx: CanvasRenderingContext2D,
  frame: Frame,
  art: ReturnType<typeof playerArt>,
  referee: RefereeBody,
  slot: number,
): void {
  const time = frame.state.tick + frame.alpha
  const pose = poseOf(
    { ...referee, sliding: false, diveTicks: 0, downTicks: 0 },
    {
      distanceM: art.run(slot, Math.hypot(referee.vx, referee.vy), time),
      kickAgoTicks: Infinity,
      scoredAgoTicks: Infinity,
      throwingIn: false,
      threwIn: false,
      keeper: false,
      pokeAgoTicks: Infinity,
      fallen: false,
    },
  )
  const { sprite, mirror } = spriteFor(pose, referee.facing)
  const [sx, sy] = toScreen(frame.camera, referee.x, referee.y)
  drawShadow(ctx, sx, sy)
  ctx.drawImage(
    art.atlas('referee', REFEREE_KIT),
    sprite.atlasX,
    mirror ? ATLAS.mirrorTop : 0,
    sprite.width,
    sprite.height,
    sx - Math.floor(sprite.width / 2),
    sy - sprite.height + 1,
    sprite.width,
    sprite.height,
  )
}

/** Dark under the ring's pixels, so it shows on light and dark grass alike. */
const RING_EDGE = 'rgba(0, 0, 0, 0.55)'

/**
 * The lock-on ring round the feet of the rival at (`sx`, `sy`): the far half (`near` false)
 * before the rival is drawn, the near half after, each pixel yellow over a dark one below it.
 */
function drawLockRing(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  tick: number,
  near: boolean,
): void {
  const ring = ringAt(tick)
  ctx.fillStyle = RING_EDGE
  for (const px of ring) if (px.near === near) ctx.fillRect(sx + px.dx, sy + px.dy + 1, 1, 1)
  ctx.fillStyle = MARKER
  for (const px of ring) if (px.near === near) ctx.fillRect(sx + px.dx, sy + px.dy, 1, 1)
}

const fill = (ctx: CanvasRenderingContext2D, r: Rect) => ctx.fillRect(r.x, r.y, r.w, r.h)

/** A 5-pixel arrow pointing down at the head of the player standing at `sx`, in `colour`. */
function drawArrow(ctx: CanvasRenderingContext2D, sx: number, head: number, colour: string) {
  ctx.fillStyle = colour
  for (const row of arrowRows(sx, head)) fill(ctx, row)
}

/** A team's red cards in the score bar, stacked, their left edge at `left`; white as they flash. */
function drawRedCards(ctx: CanvasRenderingContext2D, count: number, left: number, white: boolean) {
  for (const card of redCardStack(count, left, 5)) {
    ctx.fillStyle = white ? LINE : RED_CARD
    fill(ctx, card.face)
    ctx.fillStyle = RED_CARD_EDGE
    fill(ctx, card.edge)
  }
}

/** A card over a player's head, yellow when booked, red when sent off, edged on its shaded side. */
function drawCard(
  ctx: CanvasRenderingContext2D,
  sx: number,
  head: number,
  colour: string,
  edgeColour: string,
) {
  const { face, edge } = cardRect(sx, head)
  ctx.fillStyle = edgeColour
  for (const part of edge) fill(ctx, part)
  ctx.fillStyle = colour
  fill(ctx, face)
}

/** A bar the width of a sprite, 2 px tall, filled `full` (0–1) of the way in `colour`. */
function drawBar(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  full: number,
  colour: string,
) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)'
  ctx.fillRect(left, top, SPRITE_WIDTH_PX, 2)
  ctx.fillStyle = colour
  ctx.fillRect(left, top, Math.round(SPRITE_WIDTH_PX * full), 2)
}

/**
 * The power of a shot or pass being held (#98): it fills as the key is held. A pass has a
 * white notch where it stops going to a team-mate and goes into space (#70). A tackle's or
 * steal's force (ADR-0020) fills green, then amber, then red, with a notch where each band
 * starts.
 */
function drawCharge(ctx: CanvasRenderingContext2D, left: number, top: number, charge: Charge) {
  const notch = (at: number) => ctx.fillRect(left + Math.round(SPRITE_WIDTH_PX * at), top - 1, 1, 4)
  if (charge.kind === 'tackle' || charge.kind === 'steal') {
    const colour = FORCE_BANDS[forceBand(charge.power)]!
    drawBar(ctx, left, top, Math.max(charge.power, 1 / SPRITE_WIDTH_PX), colour)
    ctx.fillStyle = '#ffffff'
    notch(FORCE_FIRM_FROM)
    notch(FORCE_FULL_FROM)
    return
  }
  drawBar(ctx, left, top, charge.power, charge.kind === 'shoot' ? SHOT_POWER : PASS_POWER)
  if (charge.kind === 'pass') {
    ctx.fillStyle = '#ffffff'
    notch(PASS_INTO_SPACE_FROM)
  }
}

/**
 * The ball's art, painted once (#97), and how far it has rolled, for the turn of its panels.
 */
function ballArt() {
  const frames = document.createElement('canvas')
  frames.width = BALL_SIZE_PX * BALL_FRAMES.length
  frames.height = BALL_SIZE_PX
  paintBallFrames(context(frames))
  const rolled = runDistances()
  return { frames, rolled }
}

function drawBall(ctx: CanvasRenderingContext2D, frame: Frame, art: ReturnType<typeof ballArt>) {
  const { ball } = frame.state
  const last = frame.previous.x.length - 1
  const x = lerp(frame.previous.x[last] ?? ball.x, ball.x, frame.alpha)
  const y = lerp(frame.previous.y[last] ?? ball.y, ball.y, frame.alpha)
  const [sx, sy] = toScreen(frame.camera, x, y)
  // Heights are drawn on the goal's scale, so a ball at the bar's height meets the bar.
  const lift = Math.round(ball.z * HEIGHT_PX_PER_METRE)
  // The shadow stays on the grass, a pixel to the bottom right, smaller the higher the ball.
  const [shadowW, shadowH] = ballShadowOf(ball.z)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)'
  ctx.fillRect(sx - Math.floor(shadowW / 2) + 1, sy, shadowW, shadowH)
  // Turning only while it rolls on the grass; in the air or in hands it holds its frame.
  const rolling = ball.z < 0.05 && ball.hands === NO_PLAYER
  const distanceM = art.rolled.advance(
    0,
    rolling ? Math.hypot(ball.vx, ball.vy) : 0,
    frame.state.tick + frame.alpha,
  )
  const half = Math.floor(BALL_SIZE_PX / 2)
  ctx.drawImage(
    art.frames,
    ballFrameOf(distanceM) * BALL_SIZE_PX,
    0,
    BALL_SIZE_PX,
    BALL_SIZE_PX,
    sx - half,
    sy - BALL_SIZE_PX + 1 - lift,
    BALL_SIZE_PX,
    BALL_SIZE_PX,
  )
}

function drawMinimap(ctx: CanvasRenderingContext2D, frame: Frame): void {
  const w = Math.round(PITCH_HALF_WIDTH_M * 2 * MINIMAP_PX_PER_M)
  const h = Math.round(PITCH_HALF_LENGTH_M * 2 * MINIMAP_PX_PER_M)
  const left = VIEW_WIDTH_PX - w - 4
  const top = VIEW_HEIGHT_PX - h - 4
  const at = (x: number, y: number): [number, number] => [
    Math.round(left + w / 2 + x * MINIMAP_PX_PER_M),
    Math.round(top + h / 2 - y * MINIMAP_PX_PER_M),
  ]
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
  ctx.fillRect(left, top, w, h)
  ctx.strokeStyle = 'rgba(232, 245, 233, 0.6)'
  ctx.strokeRect(left + 0.5, top + 0.5, w - 1, h - 1)
  for (const p of frame.state.players) {
    if (p.outOfPlay) continue
    const [x, y] = at(p.x, p.y)
    ctx.fillStyle = (p.side === 'home' ? frame.sheet.home : frame.sheet.away).kit.shirt
    ctx.fillRect(x, y, 1, 1)
  }
  const [bx, by] = at(frame.state.ball.x, frame.state.ball.y)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(bx, by, 1, 1)
}

/**
 * The score and the red cards, counted from the event log, and the match minute (HT and FT at
 * the breaks). Each side's red cards sit beside its name, stacked (#121):
 * `▮▮ Barcelona 3 - 0 Madrid ▮▮▮  75'`.
 */
function drawScore(ctx: CanvasRenderingContext2D, frame: Frame): void {
  const { state, sheet } = frame
  let home = 0
  let away = 0
  let homeReds = 0
  let awayReds = 0
  // The newest red card's tick per side, so a new one flashes.
  let homeRedAt = -Infinity
  let awayRedAt = -Infinity
  for (const event of state.events) {
    if (event.type === 'goal') {
      if (event.side === 'home') home += 1
      else away += 1
    } else if (event.type === 'redCard') {
      if (event.side === 'home') {
        homeReds += 1
        homeRedAt = event.tick
      } else {
        awayReds += 1
        awayRedAt = event.tick
      }
    }
  }
  const score = `${sheet.home.name} ${home} - ${away} ${sheet.away.name}`
  // A drill's clock is stopped (#84): no minute to show.
  const clock = state.clock.stopped ? '' : `  ${clockText(frame)}`
  ctx.font = '8px monospace'
  ctx.textBaseline = 'top'
  const gap = 3
  const homeCardsW = homeReds > 0 ? stackWidth(homeReds) + gap : 0
  const awayCardsW = awayReds > 0 ? gap + stackWidth(awayReds) : 0
  const scoreW = ctx.measureText(score).width
  const width = homeCardsW + scoreW + awayCardsW + ctx.measureText(clock).width
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
  ctx.fillRect(4, 4, width + 6, 11)
  let x = 7
  drawRedCards(ctx, homeReds, x, flashesWhite(state.tick - homeRedAt))
  x += homeCardsW
  ctx.fillStyle = LINE
  ctx.fillText(score, x, 6)
  x += scoreW
  drawRedCards(ctx, awayReds, x + gap, flashesWhite(state.tick - awayRedAt))
  x += awayCardsW
  ctx.fillStyle = LINE
  ctx.fillText(clock, x, 6)
  if (frame.paused || frame.lineups) return
  if (state.clock.phase !== 'play')
    banner(ctx, state.clock.phase === 'halfTime' ? 'HALF TIME' : 'FULL TIME')
  else {
    const call = refereeCall(state.events, state.tick, whoFouled(frame))
    if (call !== null) banner(ctx, call)
  }
}

/**
 * The coin toss before kickoff, `progress` 0–1 through it: the coin, home's shirt on one face
 * and away's on the other, rises spinning and lands on the team that attacks up the screen in
 * the first half; then the screen says so.
 */
function drawToss(ctx: CanvasRenderingContext2D, frame: Frame, progress: number): void {
  const { sheet, state } = frame
  const upTeam = tossWinner(state.homeEnd)
  const coin = tossCoin(progress, upTeam)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)'
  ctx.fillRect(0, 0, VIEW_WIDTH_PX, VIEW_HEIGHT_PX)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '16px monospace'
  ctx.fillStyle = MARKER
  ctx.fillText('COIN TOSS', VIEW_WIDTH_PX / 2, 22)
  const team = sheet[coin.face]
  const cx = VIEW_WIDTH_PX / 2
  const cy = VIEW_HEIGHT_PX / 2 + 4 - coin.liftPx
  ctx.beginPath()
  ctx.ellipse(cx, cy, Math.max(1, TOSS_COIN_PX * coin.width), TOSS_COIN_PX, 0, 0, 2 * Math.PI)
  ctx.fillStyle = team.kit.shirt
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = MARKER
  ctx.stroke()
  if (coin.width > 0.5) {
    ctx.fillStyle = team.kit.shorts
    ctx.fillText(team.name.slice(0, 1).toUpperCase(), cx, cy + 1)
  }
  if (coin.landed) {
    const other = upTeam === 'home' ? 'away' : 'home'
    ctx.font = '8px monospace'
    ctx.fillStyle = LINE
    ctx.fillText(`${sheet[upTeam].name.toUpperCase()} ATTACK UP`, cx, VIEW_HEIGHT_PX - 40)
    ctx.fillText(`${sheet[other].name.toUpperCase()} ATTACK DOWN`, cx, VIEW_HEIGHT_PX - 28)
  }
  ctx.textAlign = 'start'
}

/**
 * The volume, for a moment after M, − or + (#27), top right: a speaker and ten bars rising
 * left to right, lit up to the volume; muted, the speaker is crossed out and the bars dim.
 * No words, so it needs no translation.
 */
function drawSoundMeter(ctx: CanvasRenderingContext2D, sound: SoundSettings): void {
  const barW = 2
  const gap = 1
  const width = 10 + MAX_VOLUME * (barW + gap) + 4
  const left = VIEW_WIDTH_PX - width - 4
  const top = 4
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
  ctx.fillRect(left, top, width, 11)
  // The speaker: a box and its cone.
  ctx.fillStyle = sound.muted ? '#9e9e9e' : LINE
  ctx.fillRect(left + 3, top + 4, 2, 3)
  ctx.fillRect(left + 5, top + 3, 1, 5)
  ctx.fillRect(left + 6, top + 2, 1, 7)
  if (sound.muted) {
    ctx.fillStyle = RED_CARD
    for (let i = 0; i < 7; i++) ctx.fillRect(left + 2 + i, top + 2 + i, 1, 1)
  }
  for (let step = 0; step < MAX_VOLUME; step++) {
    const lit = step < sound.volume
    ctx.fillStyle = !lit ? 'rgba(232, 245, 233, 0.2)' : sound.muted ? '#757575' : MARKER
    const height = 2 + Math.round((step * 6) / (MAX_VOLUME - 1))
    ctx.fillRect(left + 11 + step * (barW + gap), top + 9 - height, barW, height)
  }
}

/**
 * A replay is on screen (#30): REPLAY top right, under the sound meter, with a red light that
 * blinks while it plays and the speed when it is not 1. The viewer adds its keys along the
 * bottom and the tick, so a bug report can say exactly when.
 */
function drawReplayMark(paint: Paint, tick: number, mark: ReplayMark): void {
  const label =
    mark.speed === 0 ? 'REPLAY  PAUSED' : mark.speed === 1 ? 'REPLAY' : `REPLAY  X${mark.speed}`
  const text = mark.viewer ? `${label}  TICK ${tick}` : label
  const pad = 3
  const light = 5
  const width = light + pad + textWidthPx(text) + pad * 2
  const left = VIEW_WIDTH_PX - width - 4
  const top = 18
  paint.rect(left, top, width, 11, 'rgba(0, 0, 0, 0.6)')
  const blinkOn = mark.speed === 0 || Math.floor(tick / 30) % 2 === 0
  if (blinkOn) paint.rect(left + pad, top + 3, light, light, RED_CARD)
  paint.text(text, left + pad + light + pad, top + 2, { colour: LINE })
  if (!mark.viewer) return
  const keys = 'SPACE PAUSE  < > GOALS  UP/DOWN SPEED  ESC BACK'
  const keysW = textWidthPx(keys) + pad * 2
  const keysLeft = Math.round((VIEW_WIDTH_PX - keysW) / 2)
  const keysTop = VIEW_HEIGHT_PX - 30
  paint.rect(keysLeft, keysTop, keysW, 11, 'rgba(0, 0, 0, 0.6)')
  paint.text(keys, keysLeft + pad, keysTop + 2, { colour: LINE })
}

/** The coin's radius, in pixels. */
const TOSS_COIN_PX = 22

/** The pause screen's text, kept while the match stands still on one tick. */
let paused: { state: Frame['state']; tick: number; text: ReturnType<typeof pauseScreen> } | null =
  null

/**
 * Paused, the whole view darkens under PAUSED, the match so far (as the report sums it up at
 * full time) on the left and the keys on the right.
 */
function drawPauseScreen(ctx: CanvasRenderingContext2D, frame: Frame): void {
  const { tick } = frame.state
  if (paused === null || paused.state !== frame.state || paused.tick !== tick) {
    paused = {
      state: frame.state,
      tick,
      text: pauseScreen(
        buildReport(frame.state),
        frame.sheet,
        frame.canQuit,
        frame.state.control.side === 'none',
        frame.canSub,
      ),
    }
  }
  const { summary, keys } = paused.text
  ctx.fillStyle = 'rgba(0, 0, 0, 0.8)'
  ctx.fillRect(0, 0, VIEW_WIDTH_PX, VIEW_HEIGHT_PX)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '16px monospace'
  ctx.fillStyle = MARKER
  ctx.fillText('PAUSED', VIEW_WIDTH_PX / 2, 16)
  ctx.textAlign = 'start'
  ctx.textBaseline = 'top'
  ctx.font = '8px monospace'
  const column = (lines: readonly string[], x: number, heading: string) => {
    ctx.fillStyle = MARKER
    ctx.fillText(heading, x, PAUSE_TOP_PX)
    ctx.fillStyle = LINE
    lines.forEach((line, i) => ctx.fillText(line, x, PAUSE_TOP_PX + (i + 2) * PAUSE_LINE_PX))
  }
  column(summary, 12, 'MATCH')
  column(keys, VIEW_WIDTH_PX / 2 + 24, 'KEYS')
}

/** Where the pause screen's columns start, and its line height, in pixels. */
const PAUSE_TOP_PX = 34
const PAUSE_LINE_PX = 10

/** A player as the referee's banner names them (#143): their team and shirt number. */
function whoFouled(frame: Frame): (slot: number) => string {
  const { state, sheet } = frame
  return (slot) => {
    const p = state.players[slot]!
    const team = p.side === 'home' ? sheet.home : sheet.away
    return `${team.name.toUpperCase()} ${shirtNumbers(sheet).get(p.id) ?? ''}`.trim()
  }
}

function clockText(frame: Frame): string {
  const { phase } = frame.state.clock
  if (phase === 'halfTime') return 'HT'
  if (phase === 'fullTime') return 'FT'
  const { minute, stoppage } = matchMinute(frame.state)
  return stoppage > 0 ? `${minute}+${stoppage}'` : `${minute}'`
}

function banner(ctx: CanvasRenderingContext2D, text: string): void {
  ctx.font = '16px monospace'
  // A long team name shrinks the text to fit the view, with a margin.
  const fits = Math.floor((16 * (VIEW_WIDTH_PX - 24)) / ctx.measureText(text).width)
  if (fits < 16) ctx.font = `${fits}px monospace`
  ctx.textBaseline = 'middle'
  const width = ctx.measureText(text).width + 16
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)'
  ctx.fillRect((VIEW_WIDTH_PX - width) / 2, VIEW_HEIGHT_PX / 2 - 14, width, 28)
  ctx.fillStyle = MARKER
  ctx.textAlign = 'center'
  ctx.fillText(text, VIEW_WIDTH_PX / 2, VIEW_HEIGHT_PX / 2)
  ctx.textAlign = 'start'
}
