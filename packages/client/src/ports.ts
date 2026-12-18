/**
 * The client's only interfaces: the outside world (ADR-0010). The loop, camera and input
 * mapping are plain functions over these, so tests pass fakes and need no browser.
 */
import type { MatchSheet } from '@aftertouch/contract'
import type { MatchState } from '@aftertouch/engine'

/** The wall clock and the screen's frames. */
export interface WallClock {
  /** Milliseconds, monotonic. */
  now(): number
  /** Calls `callback` with the time on every screen frame; returns a function that stops it. */
  onFrame(callback: (nowMs: number) => void): () => void
}

/** What the player is holding down right now. */
export interface InputState {
  readonly up: boolean
  readonly down: boolean
  readonly left: boolean
  readonly right: boolean
  /** Shoot: let go to kick, harder the longer it was held; without the ball, a tackle. */
  readonly shoot: boolean
  /** Pass: let go to pass to the nearest team-mate in front (#69), or, held longer, into space (#70); without the ball, steal (#57). */
  readonly pass: boolean
  readonly switch: boolean
  /** Sprint while held (#56), as long as the player's energy lasts. */
  readonly sprint: boolean
  /** Pause and resume, on each press. */
  readonly pause: boolean
  /** Quit, while paused, where the host allows it (#126). */
  readonly quit: boolean
  /** The number key held, 0–9, or −1 for none: a tactic in drills (ADR-0021). */
  readonly digit: number
  /** Shift was down when the number key went down: it sets the rival's tactic instead. */
  readonly shift: boolean
}

export const NO_INPUT: InputState = {
  up: false,
  down: false,
  left: false,
  right: false,
  shoot: false,
  pass: false,
  switch: false,
  sprint: false,
  pause: false,
  quit: false,
  digit: -1,
  shift: false,
}

/** A keyboard, a gamepad (#23) or a test. */
export interface InputSource {
  read(): InputState
  /** Stops listening to the device. */
  dispose(): void
}

/** Where the camera is looking, in pitch metres. */
export interface Camera {
  x: number
  y: number
}

/**
 * Everything one drawn frame needs. `previous` holds each body's position one tick earlier
 * (22 players, then the ball), so the renderer can interpolate by `alpha`.
 */
export interface Frame {
  readonly state: MatchState
  readonly previous: { readonly x: Float64Array; readonly y: Float64Array }
  /** How far between the previous tick and this one the screen is, 0–1. */
  readonly alpha: number
  readonly camera: Camera
  /** The slot of the player the human controls, or `NO_PLAYER` when nobody does. */
  readonly controlled: number
  readonly sheet: MatchSheet
  /** The human paused the match: nothing steps until they resume. */
  readonly paused: boolean
  /** Q quits from the pause screen: the host passed `onQuit` (#126). */
  readonly canQuit: boolean
  /** A shot or pass being held (#98): its power so far, 0–1; null when neither is. */
  readonly charge: Charge | null
  /** The coin toss before kickoff, 0–1 of the way through; null once it is over or without one. */
  readonly toss: number | null
}

/**
 * Shoot or pass held down: what letting go now would send. With the ball a shot or a pass;
 * without it a tackle or a steal (ADR-0020).
 */
export interface Charge {
  readonly kind: 'shoot' | 'pass' | 'tackle' | 'steal'
  /** 0–1, the power of the kick or pass, or the force of the tackle or steal. */
  readonly power: number
}

export interface Renderer {
  draw(frame: Frame): void
}
