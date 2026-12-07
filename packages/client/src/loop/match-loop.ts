import type { MatchReport, MatchSheet } from '@aftertouch/contract'
import {
  buildReport,
  createMatch,
  hasBall,
  step,
  type BinaryAngle,
  type Command,
  type MatchState,
} from '@aftertouch/engine'
import { followTarget, newCamera } from '../camera/camera.ts'
import { toDirection } from '../input/direction.ts'
import type { Charge, InputSource, Renderer, WallClock } from '../ports.ts'
import { stepsDue } from './fixed-step.ts'

export interface MatchLoop {
  readonly state: MatchState
  /** The slot the human controls now (the engine switches it), or −1 in a match with no human. */
  readonly controlled: number
  /**
   * Commands sent so far: a move each time the arrows change or control passes to another
   * player, a kick each time shoot is let go, a pass each time pass is let go, a switch each
   * time the switch key goes down.
   */
  readonly commandsSent: number
  start(): void
  stop(): void
}

const NONE: readonly Command[] = []
const BODIES = 23 // 22 players and the ball
/** Ticks shoot must be held for full power (0.5 s), the hardest shot; a one-tick tap is power 0. */
export const FULL_POWER_TICKS = 30
/**
 * Ticks pass must be held for full power (0.8 s), the longest ball into space. Slower than a
 * shot, so half the bar, where a pass stops going to a team-mate, is about 0.4 s (#100).
 */
export const FULL_PASS_POWER_TICKS = 48

/** The power of a key held for `ticks`: 0 for a one-tick tap, 1 from `fullTicks`. */
export const powerOf = (ticks: number, fullTicks: number): number =>
  Math.min(1, (ticks - 1) / fullTicks)

/** What a shot or pass held so far would send if let go now (#98), or null for neither. */
export function chargeOf(shootTicks: number, passTicks: number): Charge | null {
  if (shootTicks > 0) return { kind: 'shoot', power: powerOf(shootTicks, FULL_POWER_TICKS) }
  if (passTicks > 0) return { kind: 'pass', power: powerOf(passTicks, FULL_PASS_POWER_TICKS) }
  return null
}

/**
 * Runs a match from a valid sheet: on each screen frame it steps the engine as many 60 Hz
 * ticks as wall time owes, turning the human's input into commands for the player they
 * control (I J K L to move, shoot held then let go to kick, harder the longer it was held, shoot
 * pressed without the ball to tackle, pass held then let go to pass, further the longer it was
 * held, or pressed without the ball to steal, sprint held to sprint, switch to take the next player nearest the ball), moves the
 * camera after the ball, and draws once. Pause stops and resumes the match on each press; the
 * engine knows nothing of it, since no tick runs while paused. The engine's AI plays everyone else. At full time it calls `onFullTime` once with the match report, and keeps drawing.
 * The outside world comes in through `deps`, so a test drives it with fakes.
 *
 * @example
 * const loop = createMatchLoop(sheet, { clock, input, renderer })
 * loop.start()
 */
export function createMatchLoop(
  sheet: MatchSheet,
  deps: { clock: WallClock; input: InputSource; renderer: Renderer },
  options: {
    onFullTime?: (report: MatchReport) => void
    /** A prepared state to play from instead of the kickoff (a scenario, #85); the sheet must match it. */
    from?: MatchState
  } = {},
): MatchLoop {
  const state = options.from ?? createMatch(sheet)
  const camera = newCamera(state.ball.x, state.ball.y)
  const previous = { x: new Float64Array(BODIES), y: new Float64Array(BODIES) }
  let carryMs = 0
  let lastMs = 0
  let direction: BinaryAngle | null = null
  /** The slot the last move went to: when control moves, the held direction goes to the new one. */
  let movedSlot = state.control.player
  let switchHeld = false
  let pauseHeld = false
  let paused = false
  let shootTicks = 0
  /** Shoot went down without the ball: it was a tackle, so letting go kicks nothing. */
  let shootTackled = false
  let sprintSent = false
  /** The slot the last sprint command went to. */
  let sprintSlot = state.control.player
  let passTicks = 0
  /** Pass went down without the ball: it was a steal, so letting go passes nothing. */
  let passIdle = false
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
    const commands = state.control.player >= 0 ? humanCommands() : NONE
    commandsSent += commands.length
    step(state, commands)
    followTarget(camera, state.ball.x, state.ball.y)
  }

  const humanCommands = (): readonly Command[] => {
    const held = deps.input.read()
    const commands: Command[] = []
    const controlled = state.control.player
    const wanted = toDirection(held)
    if (wanted !== direction || controlled !== movedSlot) {
      direction = wanted
      movedSlot = controlled
      commands.push({ type: 'move', player: controlled, direction: wanted })
    }
    if (held.sprint !== sprintSent || controlled !== sprintSlot) {
      sprintSent = held.sprint
      sprintSlot = controlled
      commands.push({ type: 'sprint', player: controlled, on: held.sprint })
    }
    if (held.shoot && shootTicks === 0 && !shootTackled && !hasBall(state, controlled)) {
      commands.push({ type: 'tackle', player: controlled })
      shootTackled = true
    } else if (held.shoot && !shootTackled) {
      shootTicks += 1
    } else if (!held.shoot && shootTackled) {
      shootTackled = false
    } else if (!held.shoot && shootTicks > 0) {
      commands.push({
        type: 'kick',
        player: controlled,
        power: powerOf(shootTicks, FULL_POWER_TICKS),
      })
      shootTicks = 0
    }
    if (held.pass && passTicks === 0 && !passIdle && !hasBall(state, controlled)) {
      // Without the ball, pass is a steal from the carrier they are locked on (#57).
      commands.push({ type: 'steal', player: controlled })
      passIdle = true
    } else if (held.pass && !passIdle) {
      passTicks += 1
    } else if (!held.pass && passIdle) {
      passIdle = false
    } else if (!held.pass && passTicks > 0) {
      commands.push({
        type: 'pass',
        player: controlled,
        power: powerOf(passTicks, FULL_PASS_POWER_TICKS),
      })
      passTicks = 0
    }
    if (held.switch && !switchHeld) commands.push({ type: 'switch' })
    switchHeld = held.switch
    return commands
  }

  const frame = (nowMs: number) => {
    const pause = deps.input.read().pause
    if (pause && !pauseHeld) paused = !paused
    pauseHeld = pause
    // While paused the wall time is let go, so resuming does not catch it up.
    const due = stepsDue(paused ? 0 : carryMs, paused ? 0 : nowMs - lastMs)
    lastMs = nowMs
    carryMs = due.carryMs
    for (let i = 0; i < due.steps; i++) tick()
    if (!reported && state.clock.phase === 'fullTime') {
      reported = true
      options.onFullTime?.(buildReport(state))
    }
    deps.renderer.draw({
      state,
      previous,
      alpha: due.alpha,
      camera,
      controlled: state.control.player,
      sheet,
      paused,
      charge: chargeOf(shootTicks, passTicks),
    })
  }

  remember()
  return {
    state,
    get controlled() {
      return state.control.player
    },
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
