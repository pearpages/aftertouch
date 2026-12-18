import {
  GOAL_HALF_WIDTH_M,
  NO_PLAYER,
  PENALTY_AREA_HALF_WIDTH_M,
  PITCH_HALF_LENGTH_M,
  TICKS_PER_SECOND,
  type EngineEvent,
  type MatchState,
} from '@aftertouch/engine'
import type { AudioOut, SoundCue } from '../ports.ts'

/**
 * Decides what a match sounds like (#27, ADR-0028), from what the engine already gives: the
 * event log for the referee and the crowd's big moments, and the ball's state, tick by tick,
 * for every touch, since the log keeps no touches. It only reads the state and only talks to
 * `AudioOut`, so the engine and its determinism are untouched.
 */
export interface SoundDirector {
  /** After each engine tick: plays that tick's cues. */
  afterTick(state: Readonly<MatchState>): void
  /** Once per drawn frame: sets the crowd's murmur, hushed while `paused`. */
  frame(state: Readonly<MatchState>, paused: boolean): void
}

/**
 * A director playing into `out`. With `crowd: false` (Training, #27) the stands are empty: no
 * murmur, no roar, no gasp; the whistle and the ball still sound.
 *
 * @example
 * const sound = soundDirector(state, out, { crowd: true })
 * step(state, commands); sound.afterTick(state)
 * sound.frame(state, paused)
 */
export function soundDirector(
  state: Readonly<MatchState>,
  out: AudioOut,
  options: { crowd: boolean },
): SoundDirector {
  // Events already in the log (a drill set up mid-play) were heard before; only new ones sound.
  let eventsHeard = state.events.length
  const ball = { ...ballNow(state), untouchable: state.ball.untouchableTicks }
  // Not yet heard as set, so a match that starts with its kickoff ready still gets the whistle.
  let waiting = false
  /** The tick each cue last played: one cue can't repeat faster than its gap. */
  const lastPlayed: Partial<Record<SoundCue, number>> = {}
  /** The tick of the last goal, so the crowd stays up while the scorers celebrate. */
  let goalAt = -Infinity
  /** Each player's tackle and steal cooldown last tick: a rise is a tackle or a steal tried. */
  const tackleTicks = Int32Array.from(state.players, (p) => p.tackleTicks)
  const stealCooldown = Int32Array.from(state.players, (p) => p.stealCooldownTicks)

  const play = (cue: SoundCue, loudness: number, tick: number) => {
    if (!options.crowd && CROWD_CUES.has(cue)) return
    const last = lastPlayed[cue]
    if (last !== undefined && tick - last < GAP_TICKS[cue]) return
    lastPlayed[cue] = tick
    out.play(cue, Math.max(0, Math.min(1, loudness)))
  }

  const hearEvent = (now: Readonly<MatchState>, event: EngineEvent, tick: number) => {
    switch (event.type) {
      case 'goal':
        goalAt = tick
        return play('roar', 1, tick)
      case 'shot':
        return play('gasp', event.onTarget ? 1 : 0.7, tick)
      case 'foul':
        play('clash', 1, tick)
        return play('whistle', 1, tick)
      case 'yellowCard':
      case 'redCard':
        return play('gasp', event.type === 'redCard' ? 1 : 0.6, tick)
      case 'halfTime':
        return play('longWhistle', 1, tick)
      case 'fullTime':
        return play('finalWhistle', 1, tick)
      case 'tacticChange':
        return play('blip', 0.5, tick)
      case 'tackle':
        // A tackle sounded as it began; a tackle event from someone not tackling is a steal.
        if (now.players[event.player]!.tackleTicks === 0) play('poke', STEAL_LOUDNESS, tick)
        return
      case 'penalty':
      case 'corner':
      case 'stoppageTime':
        return
    }
  }

  /** A tackle begun: a slide scrapes the grass, a standing one jabs. A steal missed jabs too. */
  const hearPlayers = (now: Readonly<MatchState>) => {
    const tick = now.tick
    for (let slot = 0; slot < now.players.length; slot++) {
      const p = now.players[slot]!
      if (p.tackleTicks > tackleTicks[slot]!) {
        if (p.sliding) play('slide', 1, tick)
        else play('poke', TACKLE_LOUDNESS, tick)
      }
      if (p.stealCooldownTicks > stealCooldown[slot]!) play('poke', STEAL_LOUDNESS, tick)
      tackleTicks[slot] = p.tackleTicks
      stealCooldown[slot] = p.stealCooldownTicks
    }
  }

  const hearBall = (now: Readonly<MatchState>) => {
    const b = now.ball
    const tick = now.tick
    const kicked = b.untouchableTicks > ball.untouchable
    if (kicked) {
      play('kick', speedMPerS(b.vx, b.vy, b.vz) / KICK_FULL_M_PER_S, tick)
    } else if (b.lastTouch !== ball.lastTouch && b.lastTouch !== NO_PLAYER) {
      play('trap', TRAP_LOUDNESS, tick)
    } else {
      const dv = speedMPerS(b.vx - ball.vx, b.vy - ball.vy, 0)
      // The net first: deep in the goal a jolt is the net, at the line it is the woodwork.
      if (dv > NET_JOLT_M_PER_S && inNet(b.x, b.y)) play('net', dv / KICK_FULL_M_PER_S, tick)
      else if (dv > WOODWORK_JOLT_M_PER_S && atWoodwork(b.x, b.y)) play('post', 1, tick)
      else if (ball.vz < -BOUNCE_FROM_M_PER_S / TICKS_PER_SECOND && b.vz > 0 && b.z < 0.5) {
        play('bounce', (-ball.vz * TICKS_PER_SECOND) / BOUNCE_FULL_M_PER_S, tick)
      }
    }
    Object.assign(ball, ballNow(now))
    ball.untouchable = b.untouchableTicks
  }

  return {
    afterTick(now) {
      const tick = now.tick
      for (; eventsHeard < now.events.length; eventsHeard++)
        hearEvent(now, now.events[eventsHeard]!, tick)
      // The referee whistles the kickoff and a penalty once everyone is set.
      const set = now.restart.waiting && !waiting
      if (set && (now.restart.kind === 'kickoff' || now.restart.kind === 'penalty')) {
        play('whistle', 1, tick)
      }
      waiting = now.restart.waiting
      hearPlayers(now)
      hearBall(now)
    },
    frame(now, paused) {
      if (!options.crowd) return out.crowd(0)
      out.crowd(crowdLevel(now, paused, now.tick - goalAt))
    },
  }
}

/**
 * How loud the crowd is, 0–1: a murmur, rising as the ball nears either goal, more in the
 * box, quieter while it is dead, on its feet for a while after a goal. Neutral ground for
 * now: both goals excite it the same (#27).
 */
export function crowdLevel(
  state: Readonly<MatchState>,
  paused: boolean,
  sinceGoalTicks: number,
): number {
  if (paused) return CROWD.paused
  if (sinceGoalTicks < ROAR_TICKS) return 1
  if (state.clock.phase !== 'play') return CROWD.break
  const { x, y } = state.ball
  const fromGoalM = PITCH_HALF_LENGTH_M - Math.abs(y)
  const near = Math.max(0, 1 - fromGoalM / CROWD.dangerFromM)
  const inBox = Math.abs(x) <= PENALTY_AREA_HALF_WIDTH_M && fromGoalM <= 16.5
  const level = CROWD.murmur + CROWD.danger * near * near + (inBox ? CROWD.box : 0)
  return state.restart.inTicks > 0 ? level * CROWD.deadBall : Math.min(1, level)
}

const CROWD_CUES: ReadonlySet<SoundCue> = new Set(['roar', 'gasp'])

/** The fewest ticks between two of the same cue, so a burst of steps never stutters. */
const GAP_TICKS: Readonly<Record<SoundCue, number>> = {
  whistle: 30,
  longWhistle: 60,
  finalWhistle: 120,
  kick: 4,
  trap: 6,
  bounce: 8,
  post: 20,
  net: 60,
  roar: 120,
  gasp: 60,
  blip: 6,
  slide: 10,
  poke: 6,
  clash: 30,
}

/** The hardest kick there is, 45 m/s (`KICK_SPEED_M_PER_TICK.max`): full loudness. */
const KICK_FULL_M_PER_S = 45
/** Taking the ball is a soft touch, whatever its pace. */
const TRAP_LOUDNESS = 0.4
/** A standing tackle jabs harder than a steal, a toe poked in. */
const TACKLE_LOUDNESS = 0.8
const STEAL_LOUDNESS = 0.5
/** A ball dropping faster than this bounces audibly; at `BOUNCE_FULL_M_PER_S` it is loudest. */
const BOUNCE_FROM_M_PER_S = 3
const BOUNCE_FULL_M_PER_S = 12
/** A change of pace this sharp, untouched, near a post or the bar, is the woodwork. */
const WOODWORK_JOLT_M_PER_S = 6
/** Inside the goal, the net stopping the ball. */
const NET_JOLT_M_PER_S = 4
/** How near the posts and the bar a jolt counts as the woodwork, in metres. */
const WOODWORK_NEAR_M = 1.5
/** After a goal the crowd stays on its feet for 4 s, the celebration. */
const ROAR_TICKS = 4 * TICKS_PER_SECOND

/** The crowd's levels: a match always murmurs, danger near a goal adds up to `danger` more. */
const CROWD = {
  murmur: 0.3,
  danger: 0.45,
  box: 0.15,
  /** The ball within this of a goal line starts to excite them. */
  dangerFromM: 35,
  deadBall: 0.7,
  break: 0.15,
  paused: 0.1,
}

const ballNow = (state: Readonly<MatchState>) => ({
  vx: state.ball.vx,
  vy: state.ball.vy,
  vz: state.ball.vz,
  lastTouch: state.ball.lastTouch,
})

const speedMPerS = (vx: number, vy: number, vz: number): number =>
  Math.sqrt(vx * vx + vy * vy + vz * vz) * TICKS_PER_SECOND

const atWoodwork = (x: number, y: number): boolean =>
  Math.abs(PITCH_HALF_LENGTH_M - Math.abs(y)) <= WOODWORK_NEAR_M &&
  Math.abs(x) <= GOAL_HALF_WIDTH_M + WOODWORK_NEAR_M

/** Past the goal line by more than the woodwork's reach, between the side nets. */
const inNet = (x: number, y: number): boolean =>
  Math.abs(y) > PITCH_HALF_LENGTH_M + WOODWORK_NEAR_M && Math.abs(x) <= GOAL_HALF_WIDTH_M
