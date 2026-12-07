import type { MatchSheet } from '@aftertouch/contract'
import {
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
  /** Move commands sent so far: one each time the arrows change, not one per tick. */
  readonly commandsSent: number
  start(): void
  stop(): void
}

const NONE: readonly Command[] = []
const BODIES = 23 // 22 players and the ball

/**
 * Runs a match from a valid sheet: on each screen frame it steps the engine as many 60 Hz
 * ticks as wall time owes, turning the human's input into move commands, moves the camera,
 * and draws once. The outside world comes in through `deps`, so a test drives it with fakes.
 *
 * @example
 * const loop = createMatchLoop(sheet, { clock, input, renderer })
 * loop.start()
 */
export function createMatchLoop(
  sheet: MatchSheet,
  deps: { clock: WallClock; input: InputSource; renderer: Renderer },
): MatchLoop {
  const state = createMatch(sheet)
  const controlled = humanPlayer(state, sheet.humanSide)
  const focus = state.players[controlled] ?? state.ball
  const camera = newCamera(focus.x, focus.y)
  const previous = { x: new Float64Array(BODIES), y: new Float64Array(BODIES) }
  let carryMs = 0
  let lastMs = 0
  let direction: BinaryAngle | null = null
  let commandsSent = 0
  let cancel: (() => void) | null = null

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
    let commands = NONE
    if (controlled >= 0) {
      const wanted = toDirection(deps.input.read())
      if (wanted !== direction) {
        direction = wanted
        commandsSent += 1
        commands = [{ type: 'move', player: controlled, direction: wanted }]
      }
    }
    step(state, commands)
    // Until the ball moves (#12) the camera follows the human's player; then it follows the ball.
    const target = state.players[controlled] ?? state.ball
    followTarget(camera, target.x, target.y)
  }

  const frame = (nowMs: number) => {
    const due = stepsDue(carryMs, nowMs - lastMs)
    lastMs = nowMs
    carryMs = due.carryMs
    for (let i = 0; i < due.steps; i++) tick()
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
