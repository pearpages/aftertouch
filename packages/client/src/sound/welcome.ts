import { browserStorage, gainOf, readSound } from './settings.ts'

/** A note: its MIDI pitch, or null for a rest, and how many steps it lasts. */
export type TuneNote = readonly [pitch: number | null, steps: number]

/** One step of the welcome tune, in seconds: an eighth note at 180 beats a minute. */
export const TUNE_STEP_S = 1 / 6

/**
 * The welcome tune on the home screens: a bright square-wave lead climbing in C major over a
 * triangle bass, C – F – G – C, about four seconds long. Written for this project (P1).
 */
// prettier-ignore
export const WELCOME_TUNE: { readonly lead: readonly TuneNote[]; readonly bass: readonly TuneNote[] } = {
  lead: [
    [72, 1], [76, 1], [79, 1], [84, 1], [83, 1], [79, 1], [76, 2],
    [77, 1], [81, 1], [84, 1], [81, 1], [79, 1], [83, 1], [86, 2],
    [84, 1], [79, 1], [76, 1], [79, 1], [84, 4],
  ],
  bass: [
    [48, 2], [55, 2], [48, 2], [55, 2],
    [53, 2], [53, 2], [55, 2], [55, 2],
    [48, 2], [43, 2], [48, 4],
  ],
}

/** How many steps a part of the tune lasts. */
export const tuneSteps = (part: readonly TuneNote[]): number =>
  part.reduce((sum, [, steps]) => sum + steps, 0)

/** A MIDI pitch in hertz. */
export const hertz = (pitch: number): number => 440 * 2 ** ((pitch - 69) / 12)

/**
 * Plays the welcome tune once, at the player's sound settings, on its own Web Audio context.
 * Browsers start audio only after a key or a click, so where the page has had neither the
 * tune waits for the first. Nothing plays when the sound is off or Web Audio is missing.
 * Returns what stops it.
 *
 * @example const stop = playWelcome(); stop() // on leaving the home screens
 */
export function playWelcome(
  target: Window = window,
  gain: number = gainOf(readSound(browserStorage())),
): () => void {
  const Context = (target as Window & { AudioContext?: typeof AudioContext }).AudioContext
  if (Context === undefined || gain <= 0) return () => {}
  const ctx = new Context()
  let played = false
  const play = () => {
    if (played || ctx.state === 'closed') return
    played = true
    unlisten()
    const out = ctx.createGain()
    out.gain.value = gain
    out.connect(ctx.destination)
    const at = ctx.currentTime + 0.05
    part(ctx, out, WELCOME_TUNE.lead, at, 'square', 0.12)
    part(ctx, out, WELCOME_TUNE.bass, at, 'triangle', 0.3)
  }
  const onGesture = () => {
    void ctx.resume().then(play)
  }
  const unlisten = () => {
    target.removeEventListener('keydown', onGesture)
    target.removeEventListener('pointerdown', onGesture)
  }
  if (ctx.state === 'running') play()
  else {
    target.addEventListener('keydown', onGesture)
    target.addEventListener('pointerdown', onGesture)
  }
  return () => {
    unlisten()
    if (ctx.state !== 'closed') void ctx.close()
  }
}

/** One part of the tune, note after note from `at`, each plucked and falling away. */
function part(
  ctx: AudioContext,
  out: AudioNode,
  notes: readonly TuneNote[],
  at: number,
  wave: OscillatorType,
  peak: number,
): void {
  let t = at
  for (const [pitch, steps] of notes) {
    const seconds = steps * TUNE_STEP_S
    if (pitch !== null) {
      const osc = ctx.createOscillator()
      osc.type = wave
      osc.frequency.value = hertz(pitch)
      const env = ctx.createGain()
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(peak, t + 0.01)
      env.gain.setValueAtTime(peak, t + seconds * 0.5)
      env.gain.exponentialRampToValueAtTime(0.0001, t + seconds * 0.95)
      osc.connect(env).connect(out)
      osc.start(t)
      osc.stop(t + seconds)
    }
    t += seconds
  }
}
