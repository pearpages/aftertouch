import type { MatchReport, MatchSheet, Side } from '@aftertouch/contract'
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
import { TACTIC_KEYS, type TacticKey } from '../input/tactics.ts'
import {
  SILENT,
  type AudioOut,
  type Charge,
  type InputSource,
  type InputState,
  type PointerSource,
  type Renderer,
  type ReplayMark,
  type SoundSettings,
  type WallClock,
} from '../ports.ts'
import { openSubs, subsAfterKey, subsAfterPointer, type SubsState } from '../render/subs.ts'
import { soundDirector } from '../sound/director.ts'
import { adjustSound, DEFAULT_SOUND, gainOf, type SoundKey } from '../sound/settings.ts'
import { goalReplays } from '../replay/goal-replay.ts'
import type { Playback } from '../replay/playback.ts'
import { createRecorder, type Recording } from '../replay/recording.ts'
import { newBodies, rememberBodies } from './bodies.ts'
import { stepsDue } from './fixed-step.ts'

export interface MatchLoop {
  readonly state: MatchState
  /** The slot the human controls now (the engine switches it), or `NO_PLAYER` in a match with no human. */
  readonly controlled: number
  /**
   * Commands sent so far: a move each time the arrows change or control passes to another
   * player, a kick each time shoot is let go, a pass each time pass is let go, a switch each
   * time the switch key goes down.
   */
  readonly commandsSent: number
  /** The match as played so far, to play again (#30): complete once it reaches full time. */
  readonly recording: Recording
  start(): void
  stop(): void
}

const NONE: readonly Command[] = []
/** Ticks shoot must be held for full power (0.5 s), the hardest shot; a one-tick tap is power 0. */
export const FULL_POWER_TICKS = 30
/** How long the coin toss before kickoff lasts, in milliseconds: the spin, then the result. */
export const TOSS_MS = 3000
/**
 * Ticks pass must be held for full power (0.8 s), the longest ball into space. Slower than a
 * shot, so half the bar, where a pass stops going to a team-mate, is about 0.4 s (#100).
 */
export const FULL_PASS_POWER_TICKS = 48
/** Ticks F or D must be held without the ball for a full-force tackle or steal (0.5 s, ADR-0020). */
export const FULL_FORCE_TICKS = 30
/** How long the volume meter stays on screen after M, − or +, in milliseconds. */
export const SOUND_SHOWN_MS = 1500
/** With the tactic keys on, both sides start on key 6, 4-4-2 Balanced (index 5, ADR-0029). */
const START_TACTIC_KEY = 5

/** A goal's replay plays at normal speed, with no keys to show. */
const GOAL_REPLAY_MARK: ReplayMark = { speed: 1, viewer: false }

const SOUND_KEYS: readonly SoundKey[] = ['mute', 'quieter', 'louder']

/** The power of a key held for `ticks`: 0 for a one-tick tap, 1 from `fullTicks`. */
export const powerOf = (ticks: number, fullTicks: number): number =>
  Math.min(1, (ticks - 1) / fullTicks)

/**
 * What shoot or pass held so far would send if let go now (#98), or null for neither: with
 * the ball a shot or pass; pressed without it (`tackling`, `stealing`), a tackle or a steal,
 * by force (ADR-0020).
 */
export function chargeOf(
  shootTicks: number,
  passTicks: number,
  tackling = false,
  stealing = false,
): Charge | null {
  if (shootTicks > 0) {
    return tackling
      ? { kind: 'tackle', power: powerOf(shootTicks, FULL_FORCE_TICKS) }
      : { kind: 'shoot', power: powerOf(shootTicks, FULL_POWER_TICKS) }
  }
  if (passTicks > 0) {
    return stealing
      ? { kind: 'steal', power: powerOf(passTicks, FULL_FORCE_TICKS) }
      : { kind: 'pass', power: powerOf(passTicks, FULL_PASS_POWER_TICKS) }
  }
  return null
}

/**
 * Runs a match from a valid sheet: on each screen frame it steps the engine as many 60 Hz
 * ticks as wall time owes, turning the human's input into commands for the player they
 * control (I J K L to move, shoot held then let go to kick, harder the longer it was held, or
 * without the ball to tackle, harder the longer; pass held then let go to pass, further the
 * longer it was held, or without the ball to steal, harder the longer; sprint held to sprint, switch to take the next player nearest the ball), moves the
 * camera after the ball, and draws once. Pause stops and resumes the match on each press; the
 * engine knows nothing of it, since no tick runs while paused. The engine's AI plays everyone else. At full time it calls `onFullTime` once with the match report, and keeps drawing.
 * After every tick the sound director hears it and plays into `deps.audio` (#27); M, − and +
 * change the sound settings. The outside world comes in through `deps`, so a test drives it
 * with fakes.
 *
 * @example
 * const loop = createMatchLoop(sheet, { clock, input, renderer })
 * loop.start()
 */
export function createMatchLoop(
  sheet: MatchSheet,
  deps: {
    clock: WallClock
    input: InputSource
    renderer: Renderer
    audio?: AudioOut
    /** The mouse over the screen, for the subs screen (#171); none in tests that don't need it. */
    pointer?: PointerSource
  },
  options: {
    onFullTime?: (report: MatchReport) => void
    /**
     * The match's sound (#27): `crowd: false` empties the stands (Training); `settings` are
     * the last ones kept, and `onSettings` gets each change, for the host to keep.
     */
    sound?: {
      crowd?: boolean
      settings?: SoundSettings
      onSettings?: (settings: SoundSettings) => void
    }
    /** A prepared state to play from instead of the kickoff (a drill, #85); the sheet must match it. */
    from?: MatchState
    /**
     * Drill tactics (ADR-0021): Shift with a number key picks the rival's tactic, and both
     * sides start on key 6 (ADR-0029). In a match the keys change only the human's side, from the
     * sheet's tactic, since the manager decides the other side's (P3).
     */
    tacticKeys?: boolean
    /**
     * Before kickoff, a coin toss shows which way each team plays (the engine's toss); the
     * match starts once it is over. A match has one; a drill does not.
     */
    toss?: boolean
    /**
     * Watch mode: in a match with no human side (the AI plays both), the number keys set this
     * side's tactic, so the player coaches it from the bench. Ignored when the sheet has a human.
     */
    coachSide?: Side
    /**
     * The tactic the number keys picked before kickoff (on the line-ups), for the side they
     * change: the human's, or in watch mode the `coachSide`. Sent before the first tick.
     */
    kickoffTactic?: TacticKey
    /** Called when a number key sends a tactic, with the side and the key's tactic. */
    onTactic?: (side: Side, key: TacticKey) => void
    /**
     * Esc or Q on the pause screen calls it once (#126), and the pause screen lists them; while
     * the match plays, either one pauses first, so one stray press loses nothing. The host
     * decides what quitting means; the loop keeps running until it is stopped.
     */
    onQuit?: () => void
    /**
     * B on the pause screen opens the subs screen for the human's side (#171), and the subs
     * queued there are made on the first tick after resuming. True unless the host turns it
     * off (a drill); never with no human side (P3).
     */
    subs?: boolean
    /**
     * After each goal, its replay (#30): the match stands still while the seconds before it
     * play again, and Space, Enter or Esc skips it. True unless the host turns it off (a drill).
     */
    goalReplays?: boolean
  } = {},
): MatchLoop {
  const state = options.from ?? createMatch(sheet)
  const camera = newCamera(state.ball.x, state.ball.y)
  const previous = newBodies()
  let carryMs = 0
  let lastMs = 0
  let direction: BinaryAngle | null = null
  /** The slot the last move went to: when control moves, the held direction goes to the new one. */
  let movedSlot = state.control.player
  let switchHeld = false
  let pauseHeld = false
  let paused = false
  /** Both line-ups show (Tab): the match stands still, as when paused, without the pause screen. */
  let lineups = false
  let quitHeld = false
  let quit = false
  let digitHeld = -1
  /** When the coin toss began: −2 before its first frame, −1 with no toss or once it is over. */
  let tossFromMs = options.toss ? -2 : -1
  /** Tactics picked by a number key and subs queued on the subs screen, sent with the next tick's commands. */
  const queuedCommands: Command[] = []
  const canSub = options.subs !== false && state.control.side !== 'none'
  /**
   * The subs screen and what is queued on it, kept while paused (closed: back on the pause
   * screen), so opening it again shows the queue; null once the match resumes (#171).
   */
  let subs: SubsState | null = null
  let shootTicks = 0
  /** Shoot went down without the ball: letting go tackles instead of kicking. */
  let tackling = false
  let sprintSent = false
  /** The slot the last sprint command went to. */
  let sprintSlot = state.control.player
  let passTicks = 0
  /** Pass went down without the ball: letting go steals instead of passing. */
  let stealing = false
  let commandsSent = 0
  let cancel: (() => void) | null = null
  let reported = false
  const audio = deps.audio ?? SILENT
  const sound = soundDirector(state, audio, { crowd: options.sound?.crowd ?? true })
  let soundSettings = options.sound?.settings ?? DEFAULT_SOUND
  /** Until when the volume meter shows; −∞ until a sound key is pressed. */
  let soundShownUntilMs = -Infinity
  audio.volume(gainOf(soundSettings))
  const recorder = createRecorder(sheet, state)
  const replays =
    options.goalReplays === false
      ? null
      : goalReplays(recorder.recording, audio, { crowd: options.sound?.crowd ?? true })

  const remember = () => rememberBodies(state, previous)

  const tick = () => {
    remember()
    let commands = state.control.player >= 0 ? humanCommands() : NONE
    if (queuedCommands.length > 0) {
      commands = [...commands, ...queuedCommands]
      queuedCommands.length = 0
    }
    commandsSent += commands.length
    recorder.beforeStep(state, commands)
    step(state, commands)
    sound.afterTick(state)
    followTarget(camera, state.ball.x, state.ball.y)
    replays?.afterTick(state)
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
    // What a key does is fixed when it goes down: with the ball a kick or pass, without it a
    // tackle or a steal (#57), by force (ADR-0020). Each is sent when the key is let go.
    if (held.shoot) {
      if (shootTicks === 0) tackling = !hasBall(state, controlled)
      shootTicks += 1
    } else if (shootTicks > 0) {
      commands.push(
        tackling
          ? { type: 'tackle', player: controlled, power: powerOf(shootTicks, FULL_FORCE_TICKS) }
          : { type: 'kick', player: controlled, power: powerOf(shootTicks, FULL_POWER_TICKS) },
      )
      shootTicks = 0
    }
    if (held.pass) {
      if (passTicks === 0) stealing = !hasBall(state, controlled)
      passTicks += 1
    } else if (passTicks > 0) {
      commands.push(
        stealing
          ? { type: 'steal', player: controlled, power: powerOf(passTicks, FULL_FORCE_TICKS) }
          : {
              type: 'pass',
              player: controlled,
              power: powerOf(passTicks, FULL_PASS_POWER_TICKS),
            },
      )
      passTicks = 0
    }
    if (held.switch && !switchHeld) commands.push({ type: 'switch' })
    switchHeld = held.switch
    return commands
  }

  /**
   * Key 1 is the first tactic, 0 the tenth, for the human's side (in watch mode, the coached
   * side); with Shift, in drills only, the other side's. Nothing without either.
   */
  const pickTactic = (held: InputState) => {
    const own = state.control.side === 'none' ? (options.coachSide ?? 'none') : state.control.side
    if (own === 'none' || (held.shift && !options.tacticKeys)) return
    const side: Side = held.shift ? (own === 'home' ? 'away' : 'home') : own
    sendTactic(side, TACTIC_KEYS[(held.digit + 9) % 10]!)
  }

  const sendTactic = (side: Side, key: TacticKey) => {
    queuedCommands.push({ type: 'tactic', side, formation: key.formation, tactic: key.tactic })
    options.onTactic?.(side, key)
  }

  const frame = (nowMs: number) => {
    // The toss plays out before anything else: no tick, no key, until it is over.
    if (tossFromMs !== -1) {
      if (tossFromMs === -2) tossFromMs = nowMs
      const toss = (nowMs - tossFromMs) / TOSS_MS
      lastMs = nowMs
      if (toss < 1) {
        changeSound(deps.input.read(), nowMs)
        sound.frame(state, false)
        drawFrame(0, toss, nowMs)
        return
      }
      tossFromMs = -1
    }
    const held = deps.input.read()
    const pointer = deps.pointer?.read() ?? null
    changeSound(held, nowMs)
    const pausePressed = held.pause && !pauseHeld
    const quitPressed = held.quit && !quitHeld
    pauseHeld = held.pause
    quitHeld = held.quit
    const replay = replays?.showing ?? null
    if (replay !== null) {
      // A goal's replay has the screen: the match stands still, and the keys only skip it.
      const skip =
        pausePressed ||
        quitPressed ||
        held.menuKeys.some((key) => key === 'choose' || key === 'back')
      const alpha = replays!.frame(nowMs - lastMs, skip)
      lastMs = nowMs
      carryMs = 0
      drawReplay(replay, alpha, nowMs)
      return
    }
    if (subs !== null && !subs.closed) {
      // The subs screen has the keys and the pointer: nothing else happens until it closes.
      for (const key of held.menuKeys) subs = subsAfterKey(subs, key)
      if (pointer !== null) subs = subsAfterPointer(subs, pointer.x, pointer.y, pointer.pressed)
    } else {
      if (held.lineups) lineups = !lineups
      // Space, Esc or Q while the line-ups show only closes them.
      if (lineups && (pausePressed || quitPressed)) lineups = false
      else {
        if (pausePressed) paused = !paused
        if (quitPressed && !quit && options.onQuit) {
          if (paused) {
            quit = true
            options.onQuit()
          } else paused = true
        }
      }
      if (paused && !lineups && held.bench && canSub) openSubsScreen()
      if (!paused && subs !== null) makeQueuedSubs()
      if (held.digit !== -1 && held.digit !== digitHeld) pickTactic(held)
    }
    digitHeld = held.digit
    // While paused the wall time is let go, so resuming does not catch it up.
    const still = paused || lineups
    const due = stepsDue(still ? 0 : carryMs, still ? 0 : nowMs - lastMs)
    lastMs = nowMs
    carryMs = due.carryMs
    for (let i = 0; i < due.steps; i++) {
      tick()
      // A goal's replay starts: the match stops on this tick until it is over.
      if (replays?.showing) break
    }
    if (!reported && state.clock.phase === 'fullTime') {
      reported = true
      options.onFullTime?.(buildReport(state))
    }
    sound.frame(state, still)
    drawFrame(due.alpha, null, nowMs)
  }

  const openSubsScreen = () => {
    const side = state.control.side
    if (side === 'none') return
    subs =
      subs === null
        ? openSubs(sheet, state, side)
        : { ...subs, closed: false, picked: null, cursor: { column: 'pitch', row: 0 } }
  }

  /** On resuming, the subs queued on the screen go to the engine with the next tick. */
  const makeQueuedSubs = () => {
    for (const sub of subs!.queue) queuedCommands.push({ type: 'substitute', ...sub })
    subs = null
  }

  /**
   * Each press of M, − or + changes the sound, plays a blip to hear it, and shows the meter.
   * They are presses, read once (`InputState`), so this reads them from the frame's first read.
   */
  const changeSound = (held: InputState, nowMs: number) => {
    for (const key of SOUND_KEYS) {
      if (!held[key]) continue
      soundSettings = adjustSound(soundSettings, key)
      audio.volume(gainOf(soundSettings))
      audio.play('blip', 1)
      options.sound?.onSettings?.(soundSettings)
      soundShownUntilMs = nowMs + SOUND_SHOWN_MS
    }
  }

  const drawFrame = (alpha: number, toss: number | null, nowMs: number) =>
    deps.renderer.draw({
      state,
      previous,
      alpha,
      camera,
      controlled: state.control.player,
      sheet,
      paused,
      lineups,
      canQuit: options.onQuit !== undefined,
      canSub,
      subs: subs !== null && !subs.closed ? subs : null,
      charge: chargeOf(shootTicks, passTicks, tackling, stealing),
      toss,
      sound: nowMs < soundShownUntilMs ? soundSettings : null,
      replay: null,
    })

  const drawReplay = (playback: Playback, alpha: number, nowMs: number) =>
    deps.renderer.draw({
      state: playback.replayer.state,
      previous: playback.replayer.previous,
      alpha,
      camera: playback.camera,
      controlled: playback.replayer.state.control.player,
      sheet,
      paused: false,
      lineups: false,
      canQuit: false,
      canSub: false,
      subs: null,
      charge: null,
      toss: null,
      sound: nowMs < soundShownUntilMs ? soundSettings : null,
      replay: GOAL_REPLAY_MARK,
    })

  // Drill tactics start both sides on key 5, the human's last so its banner shows.
  if (options.tacticKeys) {
    const own: Side = state.control.side === 'away' ? 'away' : 'home'
    sendTactic(own === 'home' ? 'away' : 'home', TACTIC_KEYS[START_TACTIC_KEY]!)
    sendTactic(own, TACTIC_KEYS[START_TACTIC_KEY]!)
  }
  if (options.kickoffTactic) {
    const own = state.control.side === 'none' ? (options.coachSide ?? 'none') : state.control.side
    if (own !== 'none') sendTactic(own, options.kickoffTactic)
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
    recording: recorder.recording,
    start() {
      if (cancel !== null) return
      lastMs = deps.clock.now()
      cancel = deps.clock.onFrame(frame)
    },
    stop() {
      cancel?.()
      cancel = null
      audio.crowd(0)
    },
  }
}
