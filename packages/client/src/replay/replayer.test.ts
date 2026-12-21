import { createMatch, hashState, step } from '@aftertouch/engine'
import { describe, expect, it } from 'vitest'
import { playRecorded, SHEET } from './played-match.test-support.ts'
import { checkpointBefore, createRecorder, restore } from './recording.ts'
import { createReplayer } from './replayer.ts'

const played = playRecorded(600)
const { recording } = played.recorder

describe('createRecorder', () => {
  it('keeps a checkpoint at the start and one every `everyTicks`', () => {
    const ticks = recording.checkpoints.map((checkpoint) => checkpoint.state.tick)
    expect(ticks[0]).toBe(0)
    expect(ticks.slice(1).every((tick, index) => tick - ticks[index]! === 600)).toBe(true)
    expect(ticks.length).toBe(Math.ceil(played.state.tick / 600))
  })

  it('copies the state without its event log, and says how much of the log it had', () => {
    const last = recording.checkpoints.at(-1)!
    expect(last.state.events).toEqual([])
    expect(last.eventCount).toBeGreaterThan(0)
    expect(last.eventCount).toBeLessThanOrEqual(recording.events.length)
  })

  it('keeps only the ticks that sent commands', () => {
    expect([...recording.commands.values()].every((commands) => commands.length > 0)).toBe(true)
  })
})

describe('restore', () => {
  it('rebuilds the log and leaves the recording as it was', () => {
    const checkpoint = recording.checkpoints.at(-1)!
    const restored = restore(recording, checkpoint)
    restored.ball.x += 10
    restored.events.length = 0
    expect(restore(recording, checkpoint).events).toHaveLength(checkpoint.eventCount)
    expect(checkpoint.state.ball.x).not.toBe(restored.ball.x)
  })
})

describe('checkpointBefore', () => {
  it('picks the latest checkpoint not after the tick, or the first one', () => {
    expect(checkpointBefore(recording, 1199).state.tick).toBe(600)
    expect(checkpointBefore(recording, 1200).state.tick).toBe(1200)
    expect(checkpointBefore(recording, -5).state.tick).toBe(0)
  })
})

describe('createReplayer', () => {
  it('replays the whole match to the same state, bit for bit (P2)', () => {
    const replayer = createReplayer(recording)
    while (replayer.state.clock.phase !== 'fullTime') replayer.step()
    expect(hashState(replayer.state)).toBe(hashState(played.state))
  })

  it('seeks to any tick and finds the match as it was then', () => {
    const replayer = createReplayer(recording)
    expect(played.hashes.size).toBeGreaterThan(10)
    for (const [tick, hash] of [...played.hashes].reverse()) {
      replayer.seek(tick)
      expect(replayer.state.tick).toBe(tick)
      expect(hashState(replayer.state)).toBe(hash)
    }
  })

  it('stops a seek past the end at full time', () => {
    const replayer = createReplayer(recording)
    replayer.seek(played.state.tick + 5000)
    expect(replayer.state.clock.phase).toBe('fullTime')
    expect(replayer.state.tick).toBe(played.state.tick)
  })

  it('keeps where each body was one tick earlier, for the renderer', () => {
    const replayer = createReplayer(recording)
    replayer.seek(900)
    const ballX = replayer.state.ball.x
    replayer.step()
    expect(replayer.previous.x[22]).toBe(ballX)
  })
})

describe('a recording of a match not over yet', () => {
  it('replays up to the last tick recorded, and no further', () => {
    const live = createMatch(SHEET)
    const recorder = createRecorder(SHEET, live, 600)
    while (live.tick < 2000) {
      recorder.beforeStep(live, [])
      step(live, [])
    }
    expect(recorder.recording.endTick).toBe(2000)
    const replayer = createReplayer(recorder.recording)
    replayer.seek(5000)
    replayer.step()
    expect(replayer.state.tick).toBe(2000)
    expect(hashState(replayer.state)).toBe(hashState(live))
  })
})
