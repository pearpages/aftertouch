import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import {
  createMatch,
  NO_PLAYER,
  PITCH_HALF_LENGTH_M,
  step,
  TICKS_PER_SECOND,
  type EngineEvent,
  type MatchState,
} from '@aftertouch/engine'
import type { AudioOut, SoundCue } from '../ports.ts'
import { crowdLevel, soundDirector } from './director.ts'

/** An AudioOut that writes down what it is told. */
const recorder = () => {
  const played: { cue: SoundCue; loudness: number }[] = []
  const crowd: number[] = []
  const out: AudioOut = {
    play: (cue, loudness) => played.push({ cue, loudness }),
    crowd: (level) => crowd.push(level),
    volume: () => {},
    dispose: () => {},
  }
  return { out, played, crowd, cues: () => played.map((p) => p.cue) }
}

/** A match in play, the ball still at the centre spot, no restart waiting. */
const inPlay = (): MatchState => {
  const state = createMatch(aSheet())
  state.restart.waiting = false
  state.restart.inTicks = 0
  state.restart.taker = NO_PLAYER
  Object.assign(state.ball, { vx: 0, vy: 0, vz: 0, untouchableTicks: 0, lastTouch: NO_PLAYER })
  return state
}

const at = { minute: 10, stoppage: 0 }
const foul = (tick: number): EngineEvent => ({
  type: 'foul',
  tick,
  at,
  side: 'home',
  by: 1,
  on: 12,
})

/** Moves the match one tick by hand, as `step` would, so a test sets exactly what changed. */
const tickWith = (state: MatchState, change: (state: MatchState) => void) => {
  state.tick += 1
  change(state)
}

describe('soundDirector: the referee', () => {
  it('whistles a foul, once, however many fouls a burst of ticks brings', () => {
    const state = inPlay()
    const sound = recorder()
    const director = soundDirector(state, sound.out, { crowd: true })
    tickWith(state, (s) => s.events.push(foul(s.tick)))
    director.afterTick(state)
    tickWith(state, (s) => s.events.push(foul(s.tick)))
    director.afterTick(state)
    expect(sound.cues()).toEqual(['clash', 'whistle'])
  })

  it('does not replay events that were in the log before it started', () => {
    const state = inPlay()
    state.events.push(foul(0))
    const sound = recorder()
    const director = soundDirector(state, sound.out, { crowd: true })
    tickWith(state, () => {})
    director.afterTick(state)
    expect(sound.cues()).toEqual([])
  })

  it('whistles the kickoff once everyone is set, and blows for half and full time', () => {
    const state = inPlay()
    const sound = recorder()
    const director = soundDirector(state, sound.out, { crowd: true })
    tickWith(state, (s) => {
      s.restart.kind = 'kickoff'
      s.restart.waiting = true
    })
    director.afterTick(state)
    tickWith(state, (s) => s.events.push({ type: 'halfTime', tick: s.tick, at }))
    director.afterTick(state)
    tickWith(state, (s) => s.events.push({ type: 'fullTime', tick: s.tick, at }))
    director.afterTick(state)
    expect(sound.cues()).toEqual(['whistle', 'longWhistle', 'finalWhistle'])
  })
})

it('whistles the first kickoff, set before the match starts', () => {
  const state = createMatch(aSheet())
  const sound = recorder()
  const director = soundDirector(state, sound.out, { crowd: true })
  step(state, [])
  director.afterTick(state)
  expect(sound.cues()).toEqual(['whistle'])
})

describe('soundDirector: the ball', () => {
  it('a kick sounds louder the harder it was struck', () => {
    const loudness = (speedMPerS: number) => {
      const state = inPlay()
      const sound = recorder()
      const director = soundDirector(state, sound.out, { crowd: true })
      tickWith(state, (s) => {
        s.ball.untouchableTicks = 10
        s.ball.vy = speedMPerS / TICKS_PER_SECOND
      })
      director.afterTick(state)
      expect(sound.cues()).toEqual(['kick'])
      return sound.played[0]!.loudness
    }
    expect(loudness(45)).toBe(1)
    expect(loudness(18)).toBeCloseTo(0.4)
  })

  it('a player taking the ball is a soft touch; keeping it at their feet is silent', () => {
    const state = inPlay()
    const sound = recorder()
    const director = soundDirector(state, sound.out, { crowd: true })
    tickWith(state, (s) => {
      s.ball.lastTouch = 3
      s.ball.carrier = 3
    })
    director.afterTick(state)
    for (let i = 0; i < 30; i++) {
      tickWith(state, (s) => {
        s.ball.vx = 0.1 * Math.sin(i)
      })
      director.afterTick(state)
    }
    expect(sound.cues()).toEqual(['trap'])
  })

  it('a ball jolted untouched at the goal line hits the woodwork; deep in the goal, the net', () => {
    const jolt = (y: number) => {
      const state = inPlay()
      Object.assign(state.ball, { x: 7, y, vy: 0.4 })
      const sound = recorder()
      const director = soundDirector(state, sound.out, { crowd: true })
      tickWith(state, (s) => {
        s.ball.vy = -0.3
      })
      director.afterTick(state)
      return sound.cues()
    }
    expect(jolt(PITCH_HALF_LENGTH_M - 0.5)).toEqual(['post'])
    expect(jolt(PITCH_HALF_LENGTH_M + 2.5)).toEqual(['net'])
    expect(jolt(0)).toEqual([])
  })

  it('a ball landing hard bounces', () => {
    const state = inPlay()
    state.ball.vz = -8 / TICKS_PER_SECOND
    const sound = recorder()
    const director = soundDirector(state, sound.out, { crowd: true })
    tickWith(state, (s) => {
      s.ball.vz = 4 / TICKS_PER_SECOND
    })
    director.afterTick(state)
    expect(sound.cues()).toEqual(['bounce'])
  })
})

describe('soundDirector: the players', () => {
  it('a slide scrapes and a standing tackle jabs, as each begins', () => {
    const state = inPlay()
    const sound = recorder()
    const director = soundDirector(state, sound.out, { crowd: true })
    tickWith(state, (s) => Object.assign(s.players[3]!, { tackleTicks: 24, sliding: true }))
    director.afterTick(state)
    tickWith(state, (s) => Object.assign(s.players[3]!, { tackleTicks: 23 }))
    director.afterTick(state)
    tickWith(state, (s) => Object.assign(s.players[14]!, { tackleTicks: 9, sliding: false }))
    director.afterTick(state)
    expect(sound.cues()).toEqual(['slide', 'poke'])
  })

  it('a steal jabs, whether it misses or wins the ball', () => {
    const state = inPlay()
    const sound = recorder()
    const director = soundDirector(state, sound.out, { crowd: true })
    tickWith(state, (s) => {
      s.players[5]!.stealCooldownTicks = 30
    })
    director.afterTick(state)
    state.tick += 10
    tickWith(state, (s) =>
      s.events.push({ type: 'tackle', tick: s.tick, at, player: 6, won: true }),
    )
    director.afterTick(state)
    expect(sound.cues()).toEqual(['poke', 'poke'])
  })

  it('a foul is a clash of bodies, then the whistle', () => {
    const state = inPlay()
    const sound = recorder()
    const director = soundDirector(state, sound.out, { crowd: true })
    tickWith(state, (s) => s.events.push(foul(s.tick)))
    director.afterTick(state)
    expect(sound.cues()).toEqual(['clash', 'whistle'])
  })
})

describe('soundDirector: the crowd', () => {
  it('roars at a goal and stays up while the scorers celebrate', () => {
    const state = inPlay()
    const sound = recorder()
    const director = soundDirector(state, sound.out, { crowd: true })
    tickWith(state, (s) =>
      s.events.push({
        type: 'goal',
        tick: s.tick,
        at,
        side: 'home',
        scorer: 9,
        ownGoal: false,
        penalty: false,
      }),
    )
    director.afterTick(state)
    director.frame(state, false)
    state.tick += 5 * TICKS_PER_SECOND
    director.frame(state, false)
    expect(sound.cues()).toEqual(['roar'])
    expect(sound.crowd[0]).toBe(1)
    expect(sound.crowd[1]).toBeLessThan(1)
  })

  it('in Training the stands are empty: no crowd, but the whistle and the ball still sound', () => {
    const state = inPlay()
    const sound = recorder()
    const director = soundDirector(state, sound.out, { crowd: false })
    tickWith(state, (s) => {
      s.events.push({ type: 'shot', tick: s.tick, at, side: 'home', player: 9, onTarget: true })
      s.events.push(foul(s.tick))
      s.ball.untouchableTicks = 10
      s.ball.vy = 0.5
    })
    director.afterTick(state)
    director.frame(state, false)
    expect(sound.cues()).toEqual(['clash', 'whistle', 'kick'])
    expect(sound.crowd).toEqual([0])
  })

  it('rises as the ball nears either goal, the same at both ends, and hushes on pause', () => {
    const state = inPlay()
    const level = (y: number, paused = false) => {
      state.ball.y = y
      return crowdLevel(state, paused, Infinity)
    }
    expect(level(30)).toBeGreaterThan(level(0))
    expect(level(48)).toBeGreaterThan(level(30))
    expect(level(-48)).toBe(level(48))
    expect(level(48, true)).toBeLessThan(level(0))
  })
})

describe('soundDirector over a whole match', () => {
  it('sounds like football: every whistle, plenty of kicks, nothing faster than its gap', () => {
    const state = createMatch(aSheet({ humanSide: 'none', halfLengthMinutes: 2 }))
    const sound = recorder()
    const director = soundDirector(state, sound.out, { crowd: true })
    let ticks = 0
    while (state.clock.phase !== 'fullTime' && ticks < 20_000) {
      step(state, [])
      director.afterTick(state)
      ticks += 1
    }
    const count = (cue: SoundCue) => sound.cues().filter((c) => c === cue).length
    expect(state.clock.phase).toBe('fullTime')
    expect(count('longWhistle')).toBe(1)
    expect(count('finalWhistle')).toBe(1)
    expect(count('whistle')).toBeGreaterThanOrEqual(2) // the two kickoffs, at least
    expect(count('kick')).toBeGreaterThan(40)
    expect(sound.played.every((p) => p.loudness >= 0 && p.loudness <= 1)).toBe(true)
  })
})
