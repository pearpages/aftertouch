import type { MatchReport, MatchSheet } from '@aftertouch/contract'
import {
  buildReport,
  createMatch,
  step,
  type BinaryAngle,
  type Command,
  type MatchState,
} from '@aftertouch/engine'
import { followTarget, newCamera } from '../camera/camera.ts'
import { toDirection } from '../input/direction.ts'
import type { InputSource, Renderer, WallClock } from '../ports.ts'
import { stepsDue } from './fixed-step.ts'

export interface MatchLoop {
  readonly state: MatchState
  /** The slot the human controls, or −1 in a match with no human. */
  readonly controlled: number
  /** Commands sent so far: a move each time the arrows change, a kick each time fire is let go. */
  readonly commandsSent: number
  start(): void
  stop(): void
}

const NONE: readonly Command[] = []
const BODIES = 23 // 22 players and the ball
/** Ticks fire must be held for a full-power kick (0.5 s); a one-tick tap is power 0. */
export const FULL_POWER_TICKS = 30

/**
 * Runs a match from a valid sheet: on each screen frame it steps the engine as many 60 Hz
 * ticks as wall time owes, turning the human's input into commands (arrows to move, fire held
 * then let go to kick, harder the longer it was held), moves the camera after the ball, and
 * draws once. At full time it calls `onFullTime` once with the match report, and keeps drawing.
 * The outside world comes in through `deps`, so a test drives it with fakes.
 *
 * @example
 * const loop = createMatchLoop(sheet, { clock, input, renderer })
 * loop.start()
 */
export function createMatchLoop(
  sheet: MatchSheet,
  deps: { clock: WallClock; input: InputSource; renderer: Renderer },
  options: { onFullTime?: (report: MatchReport) => void } = {},
): MatchLoop {
  const state = createMatch(sheet)
  const controlled = humanPlayer(state, sheet.humanSide)
  const camera = newCamera(state.ball.x, state.ball.y)
  const previous = { x: new Float64Array(BODIES), y: new Float64Array(BODIES) }
  let carryMs = 0
  let lastMs = 0
  let direction: BinaryAngle | null = null
  let fireTicks = 0
  let commandsSent = 0
  let cancel: (() => void) | null = null
  let reported = false

  const remember = () => {
    state.players.forEach((p, i) => {
      previous.x[i] = p.x
      previous.y[i] = p.y
    })
    previous.x[BODIES - 1] = state.ball.x
    previous.y[BODIES - 1] = state.ball.y
  }

  const tick = () => {
    remember()
    const commands = controlled >= 0 ? humanCommands() : NONE
    commandsSent += commands.length
    step(state, commands)
    followTarget(camera, state.ball.x, state.ball.y)
  }

  const humanCommands = (): readonly Command[] => {
    const held = deps.input.read()
    const commands: Command[] = []
    const wanted = toDirection(held)
    if (wanted !== direction) {
      direction = wanted
      commands.push({ type: 'move', player: controlled, direction: wanted })
    }
    if (held.fire) {
      fireTicks += 1
    } else if (fireTicks > 0) {
      const power = Math.min(1, (fireTicks - 1) / FULL_POWER_TICKS)
      commands.push({ type: 'kick', player: controlled, power })
      fireTicks = 0
    }
    return commands
  }

  const frame = (nowMs: number) => {
    const due = stepsDue(carryMs, nowMs - lastMs)
    lastMs = nowMs
    carryMs = due.carryMs
    for (let i = 0; i < due.steps; i++) tick()
    if (!reported && state.clock.phase === 'fullTime') {
      reported = true
      options.onFullTime?.(buildReport(state))
    }
    deps.renderer.draw({ state, previous, alpha: due.alpha, camera, controlled, sheet })
  }

  remember()
  return {
    state,
    controlled,
    get commandsSent() {
      return commandsSent
    },
    start() {
      if (cancel !== null) return
      lastMs = deps.clock.now()
      cancel = deps.clock.onFrame(frame)
    },
    stop() {
      cancel?.()
      cancel = null
    },
  }
}

/** The human's player at kickoff: the one on their side nearest the ball. */
function humanPlayer(state: MatchState, side: MatchSheet['humanSide']): number {
  if (side === 'none') return -1
  let best = -1
  let bestDistance = Infinity
  state.players.forEach((p, i) => {
    if (p.side !== side) return
    const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y)
    if (d < bestDistance) {
      best = i
      bestDistance = d
    }
  })
  return best
}
