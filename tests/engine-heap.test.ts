import v8 from 'node:v8'
import vm from 'node:vm'
import { describe, expect, it } from 'vitest'
import { createMatch, step } from '@aftertouch/engine'
import { NONE, record, replay, SHEET } from './support/recorded-match.ts'

/**
 * P11 (ADR-0015): our code allocates nothing per tick, but V8 boxes every float written to an
 * object field, so a tick leaves a little garbage. This test keeps that garbage bounded, so a
 * change that makes it jump (an object, array or closure per tick) fails here.
 *
 * V8 allocates more while it is still optimising, so the engine is warmed up on two whole
 * matches first, and the measuring loop on a third. Then a fourth is stepped in windows of
 * 1,000 ticks with a full collection before each: what the heap gains in a window is what
 * those ticks allocated.
 */

v8.setFlagsFromString('--expose_gc')
const collectGarbage = vm.runInNewContext('gc') as () => void
const heapUsed = () => process.memoryUsage().heapUsed

/**
 * A typical tick today leaves about 590 bytes: the boxed floats of about 20 running players
 * and the ball (median window, Node 24.16 as pinned in mise.toml). The limit leaves room for
 * noise, not for an object, array or closure per player per tick, which adds hundreds. If a
 * change has to raise it, say why in the PR; the way to lower it is #42.
 */
const TYPICAL_BYTES_PER_TICK = 800
/** The worst window today is about 650 bytes a tick, around goals and kickoffs included. */
const WORST_BYTES_PER_TICK = 1024
/** What a whole match keeps: its event log, a few dozen small events. */
const RETAINED_BYTES = 64 * 1024

describe('the heap while a match is stepped (P11)', () => {
  const { recording } = record()
  for (let warm = 0; warm < 2; warm++) replay(recording)

  /** Steps a fresh match in windows of 1,000 ticks, with a full collection before each: what each window allocated, per tick. */
  const measure = (): number[] => {
    const state = createMatch(SHEET)
    // A function, so TypeScript does not narrow the phase across `step`, which changes it.
    const playing = () => state.clock.phase !== 'fullTime'
    const perTick: number[] = []
    while (playing()) {
      collectGarbage()
      const before = heapUsed()
      let ticks = 0
      for (; ticks < 1000 && playing(); ticks++) {
        step(state, recording.get(state.tick) ?? NONE)
      }
      perTick.push((heapUsed() - before) / ticks)
    }
    return perTick
  }

  it('leaves at most a little garbage per tick, in every part of the match', () => {
    // This loop is new code to V8 too: run it once on a throwaway match, so its first windows
    // are not measured while V8 is still optimising it (a flaky 2–3 KB a tick at the start).
    measure()
    const perTick = measure()
    const windows = `windows: ${perTick.map((b) => b.toFixed(0)).join(', ')} B/tick`
    const sorted = [...perTick].sort((a, b) => a - b)
    expect(sorted[Math.floor(sorted.length / 2)], windows).toBeLessThan(TYPICAL_BYTES_PER_TICK)
    expect(sorted.at(-1), windows).toBeLessThan(WORST_BYTES_PER_TICK)
  })

  it('keeps nothing from a whole match but its event log', () => {
    collectGarbage()
    const before = heapUsed()
    const state = replay(recording)
    collectGarbage()
    expect(heapUsed() - before).toBeLessThan(RETAINED_BYTES)
    expect(state.events.length).toBeGreaterThan(10)
  })
})
