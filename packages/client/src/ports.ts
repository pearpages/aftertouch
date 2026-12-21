/**
 * The client's only interfaces: the outside world (ADR-0010). The loop, camera and input
 * mapping are plain functions over these, so tests pass fakes and need no browser.
 */
import type { MatchSheet } from '@aftertouch/contract'
import type { MatchState } from '@aftertouch/engine'
import type { SubsState } from './render/subs.ts'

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
  /**
   * Tab was pressed since the last read: show both starting line-ups, or hide them. A press,
   * like M; the match stands still while they show.
   */
  readonly lineups: boolean
  /** The number key held, 0–9, or −1 for none: a tactic in drills (ADR-0021). */
  readonly digit: number
  /** Shift was down when the number key went down: it sets the rival's tactic instead. */
  readonly shift: boolean
  /**
   * M was pressed since the last read: sound off, or on again (#27). These three are presses,
   * not keys held: a read sees each press once.
   */
  readonly mute: boolean
  /** − was pressed, or repeated while held, since the last read: one step quieter. */
  readonly quieter: boolean
  /** + was pressed, or repeated while held, since the last read: one step louder. */
  readonly louder: boolean
  /** B was pressed since the last read: on the pause screen, the subs screen (#171). A press. */
  readonly bench: boolean
  /**
   * What the keys pressed since the last read do on a menu, in order, repeats included: the
   * arrows or I J K L move, Enter chooses, Esc goes back (#171). Empty with none.
   */
  readonly menuKeys: readonly MenuKey[]
}

/** What a key does on a menu (#171). */
export type MenuKey = 'up' | 'down' | 'left' | 'right' | 'choose' | 'back'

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
  lineups: false,
  digit: -1,
  shift: false,
  mute: false,
  quieter: false,
  louder: false,
  bench: false,
  menuKeys: [],
}

/** A keyboard, a gamepad (#23) or a test. */
export interface InputSource {
  read(): InputState
  /** Stops listening to the device. */
  dispose(): void
}

/** A mouse or a finger over the screen, in view pixels (#171). */
export interface PointerState {
  readonly x: number
  readonly y: number
  /** Pressed since the last read, not only moved. */
  readonly pressed: boolean
}

/** Where the pointer is, read on each frame. */
export interface PointerSource {
  /** Where it moved or was pressed since the last read, or null if it did neither. */
  read(): PointerState | null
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
  /** Both starting line-ups show over the pitch (Tab): nothing steps until they close. */
  readonly lineups: boolean
  /** Q quits from the pause screen: the host passed `onQuit` (#126). */
  readonly canQuit: boolean
  /** B opens the subs screen from the pause screen: a human side, in a match (#171). */
  readonly canSub: boolean
  /** The subs screen, open over the pause screen; null when it is not (#171). */
  readonly subs: SubsState | null
  /** A shot or pass being held (#98): its power so far, 0–1; null when neither is. */
  readonly charge: Charge | null
  /** The coin toss before kickoff, 0–1 of the way through; null once it is over or without one. */
  readonly toss: number | null
  /** The sound settings, shown for a moment after M, − or + changed them; null otherwise. */
  readonly sound: SoundSettings | null
  /** A replay is on screen (#30), not the match being played; null in play. */
  readonly replay: ReplayMark | null
}

/** How the renderer marks a replay (#30), so nobody takes it for live play. */
export interface ReplayMark {
  /** How fast it plays: 1, 2 or 4 times; 0 while the viewer stands still. */
  readonly speed: number
  /** The replay viewer, not a goal's replay: its keys show, and the tick, for bug reports. */
  readonly viewer: boolean
}

/** How loud the match is (#27): kept between matches by the host. */
export interface SoundSettings {
  /** 0–10 steps; 0 is silent. */
  readonly volume: number
  /** Silenced with M, keeping the volume for when it comes back. */
  readonly muted: boolean
}

/**
 * A sound the match makes once (#27). Whistles are the referee's; `kick`, `trap`, `bounce`,
 * `post` and `net` the ball's; `slide`, `poke` (a standing tackle or a steal) and `clash` (a
 * foul's contact) the players'; `roar` and `gasp` the crowd's; `blip` a change the human made.
 */
export type SoundCue =
  | 'whistle'
  | 'longWhistle'
  | 'finalWhistle'
  | 'kick'
  | 'trap'
  | 'bounce'
  | 'post'
  | 'net'
  | 'slide'
  | 'poke'
  | 'clash'
  | 'roar'
  | 'gasp'
  | 'blip'

/**
 * Where the match's sound goes: Web Audio in the browser, a recorder in tests. It only plays
 * what it is told; what to play, and when, is decided by the sound director.
 */
export interface AudioOut {
  /** Plays `cue` once, `loudness` 0–1 (a soft tap to a full shot). */
  play(cue: SoundCue, loudness: number): void
  /** The crowd's murmur, 0 (silent) to 1 (on its feet); the sound glides to it. */
  crowd(level: number): void
  /** The master volume, 0–1, already curved for the ear; 0 is silent. */
  volume(gain: number): void
  /** Stops every sound and lets the device go. */
  dispose(): void
}

/** An AudioOut that plays nothing: a match with no sound, and the default in tests. */
export const SILENT: AudioOut = {
  play: () => {},
  crowd: () => {},
  volume: () => {},
  dispose: () => {},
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
