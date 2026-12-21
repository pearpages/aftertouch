import { describe, expect, it } from 'vitest'
import { TACTIC_KEYS } from '../input/tactics.ts'
import { aSheet } from '@aftertouch/contract/testing'
import { NO_PLAYER, type MatchState } from '@aftertouch/engine'
import {
  NO_INPUT,
  type AudioOut,
  type Frame,
  type SoundSettings,
  type InputSource,
  type InputState,
  type Renderer,
  type WallClock,
} from '../ports.ts'
import { GOAL_REPLAY_DELAY_TICKS } from '../replay/goal-replay.ts'
import { STEP_MS } from './fixed-step.ts'
import {
  chargeOf,
  createMatchLoop,
  FULL_FORCE_TICKS,
  FULL_PASS_POWER_TICKS,
  FULL_POWER_TICKS,
  SOUND_SHOWN_MS,
  TOSS_MS,
} from './match-loop.ts'

/** A wall clock the test drives: `frame(ms)` advances time and runs the frame callback. */
const fakeClock = () => {
  let now = 0
  let callback: ((ms: number) => void) | null = null
  const clock: WallClock = {
    now: () => now,
    onFrame: (cb) => {
      callback = cb
      return () => (callback = null)
    },
  }
  const frame = (ms: number) => {
    now += ms
    callback?.(now)
  }
  return { clock, frame, running: () => callback !== null }
}

const fakeInput = () => {
  let state: InputState = NO_INPUT
  const input: InputSource = { read: () => state, dispose: () => {} }
  return { input, hold: (keys: Partial<InputState>) => (state = { ...NO_INPUT, ...keys }) }
}

const fakeRenderer = () => {
  const frames: Frame[] = []
  const renderer: Renderer = { draw: (f) => frames.push({ ...f }) }
  return { renderer, frames }
}

/** Everyone on their kickoff spot and the ball in play, instead of waiting for the kickoff taker. */
const inPlay = (state: MatchState) => {
  for (const p of state.players) Object.assign(p, { x: p.kickoffX, y: p.kickoffY })
  state.restart.waiting = false
  state.restart.taker = NO_PLAYER
}

const setup = () => {
  const clock = fakeClock()
  const input = fakeInput()
  const render = fakeRenderer()
  const loop = createMatchLoop(aSheet(), {
    clock: clock.clock,
    input: input.input,
    renderer: render.renderer,
  })
  inPlay(loop.state)
  return { clock, input, render, loop }
}

describe('the match loop', () => {
  it('steps the engine at 60 Hz of wall time and draws once per frame', () => {
    const { clock, render, loop } = setup()
    loop.start()
    for (let i = 0; i < 30; i++) clock.frame(1000 / 30)
    expect(loop.state.tick).toBe(60)
    expect(render.frames).toHaveLength(30)
  })

  it('runs the human’s player the way the arrows point, sending a command only when they change', () => {
    const { clock, input, loop } = setup()
    loop.start()
    const slot = loop.controlled
    const startY = loop.state.players[slot]!.y
    input.hold({ up: true })
    // One second: long enough to cover ground, short enough that control stays with them (#132).
    for (let i = 0; i < 60; i++) clock.frame(STEP_MS)
    expect(loop.controlled).toBe(slot)
    expect(loop.state.players[slot]!.y).toBeGreaterThan(startY + 3)
    expect(loop.state.players[slot]!.intent).toBe(256)
    expect(loop.commandsSent).toBe(1)
    input.hold({})
    clock.frame(STEP_MS)
    expect(loop.state.players[slot]!.intent).toBe(null)
    expect(loop.commandsSent).toBe(2)
  })

  it('kicks when shoot is let go, harder the longer it was held', () => {
    const kickAfterHolding = (ticks: number) => {
      const { clock, input, loop } = setup()
      const p = loop.state.players[loop.controlled]!
      Object.assign(p, { x: 0, y: -0.5, facing: 256 })
      loop.start()
      input.hold({ shoot: true })
      for (let i = 0; i < ticks; i++) clock.frame(STEP_MS)
      expect(Math.hypot(loop.state.ball.vx, loop.state.ball.vy)).toBe(0)
      input.hold({})
      clock.frame(STEP_MS)
      expect(loop.commandsSent).toBe(1)
      return Math.hypot(loop.state.ball.vx, loop.state.ball.vy)
    }
    const tap = kickAfterHolding(1)
    const full = kickAfterHolding(FULL_POWER_TICKS + 1)
    expect(tap).toBeGreaterThan(0)
    expect(full).toBeGreaterThan(2 * tap)
    expect(kickAfterHolding(FULL_POWER_TICKS * 3)).toBe(full)
  })

  it('moves the camera after the ball', () => {
    const { clock, render, loop } = setup()
    loop.start()
    loop.state.ball.vy = 20 / 60
    for (let i = 0; i < 60; i++) clock.frame(STEP_MS)
    expect(render.frames.at(-1)!.camera.y).toBeGreaterThan(5)
  })

  it('hands over the match report once, at full time', () => {
    const clock = fakeClock()
    const reports: unknown[] = []
    const loop = createMatchLoop(
      aSheet({ halfLengthMinutes: 2 }),
      { clock: clock.clock, input: fakeInput().input, renderer: fakeRenderer().renderer },
      { onFullTime: (r) => reports.push(r) },
    )
    loop.start()
    Object.assign(loop.state.clock, { half: 2, halfTick: loop.state.clock.halfTicks - 2 })
    clock.frame(STEP_MS)
    expect(reports).toHaveLength(0)
    clock.frame(STEP_MS)
    clock.frame(STEP_MS * 3)
    expect(reports).toEqual([expect.objectContaining({ score: { home: 0, away: 0 } })])
  })

  it('controls a home player when the human plays at home', () => {
    const { loop } = setup()
    expect(loop.state.players[loop.controlled]!.side).toBe('home')
  })

  it('gives the renderer how far it is between two ticks, for interpolation', () => {
    const { clock, render, loop } = setup()
    loop.start()
    clock.frame(STEP_MS * 1.25)
    expect(render.frames.at(-1)!.alpha).toBeCloseTo(0.25, 9)
  })

  it('stops stepping and drawing when stopped', () => {
    const { clock, render, loop } = setup()
    loop.start()
    clock.frame(STEP_MS)
    loop.stop()
    expect(clock.running()).toBe(false)
    clock.frame(STEP_MS * 10)
    expect(loop.state.tick).toBe(1)
    expect(render.frames).toHaveLength(1)
  })
})

describe('tackling', () => {
  it('tackles when shoot is let go without the ball, harder the longer it was held (ADR-0020)', () => {
    const tackleAfter = (ticks: number) => {
      const { clock, input, loop } = setup()
      loop.start()
      Object.assign(loop.state.ball, { x: 20, y: 20 })
      // An opponent near enough to tackle at all (#57).
      const me = loop.state.players[loop.controlled]!
      Object.assign(loop.state.players[14]!, { x: me.x + 2, y: me.y })
      input.hold({ shoot: true })
      for (let i = 0; i < ticks; i++) clock.frame(STEP_MS)
      expect(me.tackleTicks).toBe(0) // nothing yet while held
      input.hold({})
      clock.frame(STEP_MS)
      expect(loop.commandsSent).toBe(1)
      expect(loop.state.events.some((e) => e.type === 'shot')).toBe(false)
      return me
    }
    expect(tackleAfter(1).tackleForce).toBe(0)
    expect(tackleAfter(FULL_FORCE_TICKS / 2 + 1).tackleForce).toBe(1)
    expect(tackleAfter(FULL_FORCE_TICKS + 1)).toMatchObject({ tackleForce: 2, sliding: true })
  })
})

describe('the power bar (#98)', () => {
  it('tells the renderer the power a held shot or pass would have, or the force of a tackle or steal', () => {
    const charges = (key: 'shoot' | 'pass', ballAtFeet: boolean) => {
      const { clock, input, render, loop } = setup()
      const p = loop.state.players[loop.controlled]!
      Object.assign(p, { x: 0, y: -0.5, facing: 256 })
      Object.assign(loop.state.ball, ballAtFeet ? { x: 0, y: 0 } : { x: 20, y: 20 })
      loop.start()
      input.hold({ [key]: true })
      for (let i = 0; i < FULL_PASS_POWER_TICKS + 5; i++) clock.frame(STEP_MS)
      input.hold({})
      clock.frame(STEP_MS)
      return render.frames.map((f) => f.charge)
    }
    const shot = charges('shoot', true)
    expect(shot[0]).toEqual({ kind: 'shoot', power: 0 })
    expect(shot[FULL_POWER_TICKS / 2]!.power).toBeCloseTo(0.5, 1)
    expect(shot.at(-2)).toEqual({ kind: 'shoot', power: 1 })
    expect(shot.at(-1)).toBeNull()
    const pass = charges('pass', true)
    // The pass bar fills slower (#100): halfway, where a pass turns into one into space, at 0.4 s.
    expect(pass[FULL_POWER_TICKS]!.power).toBeCloseTo(0.6, 1)
    expect(pass[24]!.power).toBeCloseTo(0.5, 1)
    expect(pass.at(-2)).toEqual({ kind: 'pass', power: 1 })
    const tackle = charges('shoot', false)
    expect(tackle[0]).toEqual({ kind: 'tackle', power: 0 })
    expect(tackle[FULL_FORCE_TICKS]).toEqual({ kind: 'tackle', power: 1 })
    const steal = charges('pass', false)
    expect(steal[FULL_FORCE_TICKS / 2]!.power).toBeCloseTo(0.5, 1)
    expect(steal.at(-2)).toEqual({ kind: 'steal', power: 1 })
  })

  it('is the same power the kick or pass is sent with', () => {
    expect(chargeOf(0, 0)).toBeNull()
    expect(chargeOf(1, 0)).toEqual({ kind: 'shoot', power: 0 })
    expect(chargeOf(FULL_POWER_TICKS + 1, 0)).toEqual({ kind: 'shoot', power: 1 })
    expect(chargeOf(0, FULL_POWER_TICKS + 1)).toEqual({ kind: 'pass', power: 0.625 })
    expect(chargeOf(0, FULL_PASS_POWER_TICKS + 1)).toEqual({ kind: 'pass', power: 1 })
    expect(chargeOf(FULL_FORCE_TICKS + 1, 0, true)).toEqual({ kind: 'tackle', power: 1 })
    expect(chargeOf(0, 1, false, true)).toEqual({ kind: 'steal', power: 0 })
  })
})

describe('passing (#54)', () => {
  it('passes when pass is let go: to the nearest team-mate up to about 0.4 s, into space after (#69, #70, #100)', () => {
    const passAfterHolding = (ticks: number) => {
      const { clock, input, loop } = setup()
      const slot = loop.controlled
      const p = loop.state.players[slot]!
      Object.assign(p, { x: 0, y: -0.5, facing: 256 })
      Object.assign(loop.state.ball, { x: 0, y: 0 })
      loop.start()
      input.hold({ pass: true })
      for (let i = 0; i < ticks; i++) clock.frame(STEP_MS)
      input.hold({})
      clock.frame(STEP_MS)
      expect(loop.commandsSent).toBe(1)
      return { vx: loop.state.ball.vx, vy: loop.state.ball.vy }
    }
    const tap = passAfterHolding(1)
    expect(Math.hypot(tap.vx, tap.vy)).toBeGreaterThan(0)
    // The same pass to the same team-mate, who has moved a little with the block meanwhile.
    for (const ticks of [FULL_POWER_TICKS / 2, 23]) {
      const held = passAfterHolding(ticks)
      expect(held.vx).toBeCloseTo(tap.vx, 1)
      expect(held.vy).toBeCloseTo(tap.vy, 1)
    }
    const full = passAfterHolding(FULL_PASS_POWER_TICKS)
    expect(full).not.toEqual(tap)
    expect(full.vy).toBeGreaterThan(0) // the way the player faces
  })

  it('steals when pass is let go without the ball, once per press, and passes nothing (#57)', () => {
    const { clock, input, loop } = setup()
    loop.start()
    Object.assign(loop.state.ball, { x: 20, y: 20 })
    input.hold({ pass: true })
    for (let i = 0; i < 10; i++) clock.frame(STEP_MS)
    input.hold({})
    clock.frame(STEP_MS)
    expect(loop.commandsSent).toBe(1)
    expect(loop.state.events).toEqual([])
  })
})

describe('sprinting (#56)', () => {
  it('sprints while sprint is held, sending a command only when it changes', () => {
    const { clock, input, loop } = setup()
    loop.start()
    const p = loop.state.players[loop.controlled]!
    input.hold({ up: true, sprint: true })
    for (let i = 0; i < 30; i++) clock.frame(STEP_MS)
    expect(p.sprinting).toBe(true)
    expect(p.energy).toBeLessThan(1)
    expect(loop.commandsSent).toBe(2) // one move and one sprint
    input.hold({ up: true })
    clock.frame(STEP_MS)
    expect(p.sprinting).toBe(false)
  })
})

describe('switching player', () => {
  it('sends a switch when the switch key goes down, once per press', () => {
    const { clock, input, loop } = setup()
    loop.start()
    const first = loop.controlled
    input.hold({ switch: true })
    clock.frame(STEP_MS)
    const second = loop.controlled
    expect(second).not.toBe(first)
    for (let i = 0; i < 10; i++) clock.frame(STEP_MS)
    expect(loop.controlled).toBe(second)
    input.hold({})
    clock.frame(STEP_MS)
    input.hold({ switch: true })
    clock.frame(STEP_MS)
    expect(loop.controlled).not.toBe(second)
  })

  it('gives the held direction to the new player when control moves', () => {
    const { clock, input, loop } = setup()
    loop.start()
    input.hold({ up: true })
    clock.frame(STEP_MS)
    input.hold({ up: true, switch: true })
    clock.frame(STEP_MS)
    clock.frame(STEP_MS)
    expect(loop.state.players[loop.controlled]!.intent).toBe(256)
  })
})

describe('pausing', () => {
  it('pauses on a press of pause and resumes on the next, without catching up the paused time', () => {
    const { clock, input, render, loop } = setup()
    loop.start()
    clock.frame(STEP_MS)
    input.hold({ pause: true })
    clock.frame(STEP_MS)
    const tick = loop.state.tick
    for (let i = 0; i < 30; i++) clock.frame(STEP_MS)
    input.hold({})
    clock.frame(STEP_MS * 60)
    expect(loop.state.tick).toBe(tick)
    expect(render.frames.at(-1)!.paused).toBe(true)
    input.hold({ pause: true })
    clock.frame(STEP_MS)
    expect(render.frames.at(-1)!.paused).toBe(false)
    expect(loop.state.tick).toBe(tick + 1)
  })

  it('sends no commands while paused', () => {
    const { clock, input, loop } = setup()
    loop.start()
    input.hold({ pause: true })
    clock.frame(STEP_MS)
    input.hold({ up: true, switch: true })
    for (let i = 0; i < 10; i++) clock.frame(STEP_MS)
    expect(loop.commandsSent).toBe(0)
  })
})

describe('the tactic picked before kickoff', () => {
  it('plays the human side on it from the first tick, and leaves the other side alone', () => {
    const clock = fakeClock()
    const input = fakeInput()
    const render = fakeRenderer()
    const loop = createMatchLoop(
      aSheet(),
      { clock: clock.clock, input: input.input, renderer: render.renderer },
      { kickoffTactic: TACTIC_KEYS[2]! },
    )
    inPlay(loop.state)
    loop.start()
    clock.frame(STEP_MS)
    expect(loop.state.teams.home).toEqual({ formation: '4-3-3', tactic: 80 })
    expect(loop.state.teams.away.formation).toBe('4-4-2')
  })
})

describe('the line-ups (Tab)', () => {
  it('shows them on a press of Tab, the match standing still, and hides them on the next', () => {
    const { clock, input, render, loop } = setup()
    loop.start()
    clock.frame(STEP_MS)
    input.hold({ lineups: true })
    clock.frame(STEP_MS)
    const tick = loop.state.tick
    input.hold({})
    clock.frame(STEP_MS * 60)
    expect(loop.state.tick).toBe(tick)
    expect(render.frames.at(-1)!.lineups).toBe(true)
    expect(render.frames.at(-1)!.paused).toBe(false)
    input.hold({ lineups: true })
    clock.frame(STEP_MS)
    expect(render.frames.at(-1)!.lineups).toBe(false)
    expect(loop.state.tick).toBe(tick + 1)
  })

  it('closes them on Space or Esc, which then neither pause nor quit', () => {
    let quits = 0
    const clock = fakeClock()
    const input = fakeInput()
    const render = fakeRenderer()
    const loop = createMatchLoop(
      aSheet(),
      { clock: clock.clock, input: input.input, renderer: render.renderer },
      { onQuit: () => (quits += 1) },
    )
    inPlay(loop.state)
    loop.start()
    for (const close of [{ pause: true }, { quit: true }]) {
      input.hold({ lineups: true })
      clock.frame(STEP_MS)
      input.hold({})
      clock.frame(STEP_MS)
      input.hold(close)
      clock.frame(STEP_MS)
      expect(render.frames.at(-1)!.lineups).toBe(false)
      expect(render.frames.at(-1)!.paused).toBe(false)
      input.hold({})
      clock.frame(STEP_MS)
    }
    expect(quits).toBe(0)
  })
})

describe('quitting from the pause screen (#126)', () => {
  const withQuit = () => {
    const clock = fakeClock()
    const input = fakeInput()
    const render = fakeRenderer()
    let quits = 0
    const loop = createMatchLoop(
      aSheet(),
      { clock: clock.clock, input: input.input, renderer: render.renderer },
      { onQuit: () => (quits += 1) },
    )
    inPlay(loop.state)
    return { clock, input, render, loop, quits: () => quits }
  }

  it('quits once on Q while paused, and says so on every frame', () => {
    const { clock, input, render, loop, quits } = withQuit()
    loop.start()
    input.hold({ pause: true })
    clock.frame(STEP_MS)
    input.hold({ quit: true })
    clock.frame(STEP_MS)
    clock.frame(STEP_MS)
    input.hold({})
    clock.frame(STEP_MS)
    input.hold({ quit: true })
    clock.frame(STEP_MS)
    expect(quits()).toBe(1)
    expect(render.frames.every((f) => f.canQuit)).toBe(true)
  })

  it('pauses on the first Esc or Q while the match plays, and quits on the next', () => {
    const { clock, input, render, loop, quits } = withQuit()
    loop.start()
    input.hold({ quit: true })
    for (let i = 0; i < 5; i++) clock.frame(STEP_MS)
    expect(quits()).toBe(0)
    expect(render.frames.at(-1)!.paused).toBe(true)
    input.hold({})
    clock.frame(STEP_MS)
    input.hold({ quit: true })
    clock.frame(STEP_MS)
    expect(quits()).toBe(1)
  })

  it('offers no quit to a host that passed no onQuit, as Futbol Manager', () => {
    const { clock, input, render, loop } = setup()
    loop.start()
    input.hold({ pause: true })
    clock.frame(STEP_MS)
    input.hold({ quit: true })
    clock.frame(STEP_MS)
    expect(render.frames.some((f) => f.canQuit)).toBe(false)
    input.hold({})
    clock.frame(STEP_MS)
    expect(render.frames.at(-1)!.paused).toBe(true)
  })
})

describe('the tactic keys (ADR-0021)', () => {
  const withKeys = (tacticKeys: boolean) => {
    const clock = fakeClock()
    const input = fakeInput()
    const picked: string[] = []
    const loop = createMatchLoop(
      aSheet(),
      { clock: clock.clock, input: input.input, renderer: fakeRenderer().renderer },
      { tacticKeys, onTactic: (side, key) => picked.push(`${side} ${key.name}`) },
    )
    inPlay(loop.state)
    loop.start()
    return { clock, input, loop, picked }
  }

  it('sets the human side’s tactic on a number key, once per press: 1 the most attacking, 0 the least', () => {
    const { clock, input, loop, picked } = withKeys(true)
    input.hold({ digit: 1 })
    for (let i = 0; i < 5; i++) clock.frame(STEP_MS)
    expect(loop.state.teams.home).toEqual({ formation: '4-2-4', tactic: 100 })
    input.hold({ digit: 0 })
    clock.frame(STEP_MS)
    expect(loop.state.teams.home).toEqual({ formation: '5-4-1', tactic: 0 })
    expect(picked.slice(2)).toEqual(['home All-out attack', 'home Park the bus'])
  })

  it('starts both sides on key 6, 4-4-2 Balanced, the human’s last (ADR-0029)', () => {
    const { clock, loop, picked } = withKeys(true)
    clock.frame(STEP_MS)
    expect(picked).toEqual(['away Balanced', 'home Balanced'])
    expect(loop.state.teams.home).toEqual({ formation: '4-4-2', tactic: 50 })
    expect(loop.state.teams.away).toEqual({ formation: '4-4-2', tactic: 50 })
  })

  it('sets the rival’s with Shift', () => {
    const { clock, input, loop } = withKeys(true)
    input.hold({ digit: 3, shift: true })
    clock.frame(STEP_MS)
    expect(loop.state.teams.away).toEqual({ formation: '4-3-3', tactic: 80 })
    expect(loop.state.teams.home.tactic).toBe(50)
  })

  it('in a match, starts on the sheet’s tactic and changes only the human’s side (P3)', () => {
    const { clock, input, loop, picked } = withKeys(false)
    clock.frame(STEP_MS)
    expect(loop.state.teams.home).toEqual({ formation: '4-4-2', tactic: 50 })
    input.hold({ digit: 3 })
    clock.frame(STEP_MS)
    expect(loop.state.teams.home).toEqual({ formation: '4-3-3', tactic: 80 })
    input.hold({ digit: 9, shift: true })
    clock.frame(STEP_MS)
    expect(loop.state.teams.away).toEqual({ formation: '4-4-2', tactic: 50 })
    expect(loop.state.teams.home.tactic).toBe(80)
    expect(picked).toEqual(['home Attacking'])
  })

  it('changes no tactic when nobody plays', () => {
    const clock = fakeClock()
    const input = fakeInput()
    const loop = createMatchLoop(aSheet({ humanSide: 'none' }), {
      clock: clock.clock,
      input: input.input,
      renderer: fakeRenderer().renderer,
    })
    loop.start()
    input.hold({ digit: 1 })
    clock.frame(STEP_MS)
    expect(loop.state.teams.home.tactic).toBe(50)
  })

  it('in watch mode, coaches only the coached side while the AI plays both (P3)', () => {
    const clock = fakeClock()
    const input = fakeInput()
    const picked: string[] = []
    const loop = createMatchLoop(
      aSheet({ humanSide: 'none' }),
      { clock: clock.clock, input: input.input, renderer: fakeRenderer().renderer },
      { coachSide: 'away', onTactic: (side, key) => picked.push(`${side} ${key.name}`) },
    )
    loop.start()
    input.hold({ digit: 9 })
    clock.frame(STEP_MS)
    expect(loop.state.teams.away).toEqual({ formation: '5-4-1', tactic: 10 })
    input.hold({ digit: 1, shift: true })
    clock.frame(STEP_MS)
    expect(loop.state.teams.home.tactic).toBe(50)
    expect(loop.controlled).toBe(NO_PLAYER)
    expect(picked).toEqual(['away Defensive'])
  })
})

describe('the coin toss before kickoff', () => {
  it('plays out first: no tick and no key until it is over, then the match starts', () => {
    const clock = fakeClock()
    const input = fakeInput()
    const render = fakeRenderer()
    const loop = createMatchLoop(
      aSheet(),
      { clock: clock.clock, input: input.input, renderer: render.renderer },
      { toss: true },
    )
    loop.start()
    input.hold({ up: true, pause: true })
    clock.frame(STEP_MS)
    clock.frame(TOSS_MS / 2)
    expect(loop.state.tick).toBe(0)
    expect(render.frames.at(-1)!.toss).toBeCloseTo(0.5, 1)
    input.hold({})
    clock.frame(TOSS_MS / 2)
    expect(render.frames.at(-1)!.toss).toBeNull()
    clock.frame(STEP_MS)
    expect(loop.state.tick).toBeGreaterThan(0)
    expect(render.frames.at(-1)!.paused).toBe(false)
  })

  it('has none without the option: a drill starts at once', () => {
    const { clock, render, loop } = setup()
    loop.start()
    clock.frame(STEP_MS)
    expect(render.frames.at(-1)!.toss).toBeNull()
    expect(loop.state.tick).toBe(1)
  })
})

describe('the match loop: sound (#27)', () => {
  const recorder = () => {
    const calls: string[] = []
    const audio: AudioOut = {
      play: (cue) => calls.push(cue),
      crowd: (level) => calls.push(`crowd ${level.toFixed(2)}`),
      volume: (gain) => calls.push(`volume ${gain}`),
      dispose: () => calls.push('dispose'),
    }
    return { audio, calls }
  }

  const soundSetup = (sound: Parameters<typeof createMatchLoop>[2] = {}) => {
    const clock = fakeClock()
    const input = fakeInput()
    const render = fakeRenderer()
    const out = recorder()
    const loop = createMatchLoop(
      aSheet(),
      { clock: clock.clock, input: input.input, renderer: render.renderer, audio: out.audio },
      sound,
    )
    inPlay(loop.state)
    return { clock, input, render, out, loop }
  }

  it('starts at the volume it was given', () => {
    const { out } = soundSetup({ sound: { settings: { volume: 5, muted: false } } })
    expect(out.calls).toEqual(['volume 0.25'])
  })

  it('every tick is heard: a foul in the log whistles', () => {
    const { clock, out, loop } = soundSetup()
    loop.start()
    loop.state.events.push({
      type: 'foul',
      tick: 0,
      at: { minute: 1, stoppage: 0 },
      side: 'home',
      by: 1,
      on: 12,
    })
    clock.frame(STEP_MS)
    expect(out.calls).toContain('whistle')
  })

  it('M mutes once per press, says so, shows the meter for a moment and tells the host', () => {
    const kept: SoundSettings[] = []
    const { clock, input, render, out, loop } = soundSetup({
      sound: { onSettings: (settings) => kept.push(settings) },
    })
    loop.start()
    input.hold({ mute: true })
    clock.frame(STEP_MS)
    input.hold({})
    clock.frame(STEP_MS)
    expect(kept).toEqual([{ volume: 7, muted: true }])
    expect(out.calls).toContain('volume 0')
    expect(out.calls).toContain('blip')
    expect(render.frames.at(-1)!.sound).toEqual({ volume: 7, muted: true })
    clock.frame(SOUND_SHOWN_MS)
    expect(render.frames.at(-1)!.sound).toBe(null)
  })

  it('a press in every frame steps the volume in every frame, as holding + does', () => {
    const kept: SoundSettings[] = []
    const { clock, input, loop } = soundSetup({
      sound: { onSettings: (settings) => kept.push(settings) },
    })
    loop.start()
    input.hold({ louder: true })
    for (let i = 0; i < 3; i++) clock.frame(STEP_MS)
    expect(kept.map((s) => s.volume)).toEqual([8, 9, 10])
  })

  it('− and + step the volume', () => {
    const kept: SoundSettings[] = []
    const { clock, input, loop } = soundSetup({
      sound: { onSettings: (settings) => kept.push(settings) },
    })
    loop.start()
    for (const key of ['louder', 'quieter', 'quieter'] as const) {
      input.hold({ [key]: true })
      clock.frame(STEP_MS)
      input.hold({})
      clock.frame(STEP_MS)
    }
    expect(kept.map((s) => s.volume)).toEqual([8, 7, 6])
  })

  it('the crowd murmurs each frame, hushes on pause and falls silent when the loop stops', () => {
    const { clock, input, out, loop } = soundSetup()
    loop.start()
    clock.frame(STEP_MS)
    const murmur = out.calls.at(-1)!
    input.hold({ pause: true })
    clock.frame(STEP_MS)
    const hushed = out.calls.at(-1)!
    loop.stop()
    expect([murmur, hushed, out.calls.at(-1)]).toEqual(['crowd 0.30', 'crowd 0.10', 'crowd 0.00'])
  })

  it('in Training the crowd stays silent', () => {
    const { clock, out, loop } = soundSetup({ sound: { crowd: false } })
    loop.start()
    clock.frame(STEP_MS)
    expect(out.calls.filter((c) => c.startsWith('crowd'))).toEqual(['crowd 0.00'])
  })
})

describe('substitutions from the pause screen (#171)', () => {
  /** Presses `keys` for one frame, then lets them go for the next. */
  const tap = (s: ReturnType<typeof setup>, keys: Partial<InputState>) => {
    s.input.hold(keys)
    s.clock.frame(STEP_MS)
    s.input.hold({})
    s.clock.frame(STEP_MS)
  }
  const lastFrame = (s: ReturnType<typeof setup>) => s.render.frames.at(-1)!

  it('opens the subs screen on B while paused, and not while the match plays', () => {
    const s = setup()
    s.loop.start()
    tap(s, { bench: true })
    expect(lastFrame(s).subs).toBeNull()
    tap(s, { pause: true })
    tap(s, { bench: true })
    expect(lastFrame(s).subs).toMatchObject({ side: 'home', subsLeft: 5 })
    expect(lastFrame(s).canSub).toBe(true)
  })

  it('makes the queued subs on the first tick after resuming, into the report', () => {
    const s = setup()
    s.loop.start()
    tap(s, { pause: true })
    tap(s, { bench: true })
    // Up twice to the number 9 (slot 9), pick him, down once to the second sub, bring him on.
    tap(s, { menuKeys: ['up', 'up', 'choose', 'down', 'choose'] })
    expect(lastFrame(s).subs!.queue).toEqual([{ off: 9, on: 'home-sub-1' }])
    const tick = s.loop.state.tick
    expect(s.loop.state.players[9]!.id).toBe('home-9')
    tap(s, { menuKeys: ['back'], quit: true })
    expect(lastFrame(s).subs).toBeNull()
    expect(lastFrame(s).paused).toBe(true)
    expect(s.loop.state.tick).toBe(tick)
    tap(s, { pause: true })
    expect(s.loop.state.players[9]!.id).toBe('home-sub-1')
    expect(s.loop.state.events.find((e) => e.type === 'substitution')).toMatchObject({
      off: 'home-9',
      on: 'home-sub-1',
    })
  })

  it('keeps the queue when the screen is opened again before resuming', () => {
    const s = setup()
    s.loop.start()
    tap(s, { pause: true })
    tap(s, { bench: true })
    tap(s, { menuKeys: ['choose', 'choose', 'back'] })
    tap(s, { bench: true })
    expect(lastFrame(s).subs!.queue).toEqual([{ off: 0, on: 'home-sub-0' }])
    expect(lastFrame(s).subs!.subsLeft).toBe(4)
  })

  it('moves and chooses with the pointer', () => {
    const s = setup()
    let next: { x: number; y: number; pressed: boolean } | null = null
    const loop = createMatchLoop(aSheet(), {
      clock: s.clock.clock,
      input: s.input.input,
      renderer: s.render.renderer,
      pointer: { read: () => [next, (next = null)][0] ?? null, dispose: () => {} },
    })
    loop.start()
    tap(s, { pause: true })
    tap(s, { bench: true })
    next = { x: 20, y: 40 + 3 * 12 + 5, pressed: true }
    s.clock.frame(STEP_MS)
    expect(s.render.frames.at(-1)!.subs).toMatchObject({ picked: 3 })
  })

  it('offers no subs with no human side, nor in a drill', () => {
    const clock = fakeClock()
    const input = fakeInput()
    const render = fakeRenderer()
    const s = { clock, input, render, loop: null as never }
    const watch = createMatchLoop(aSheet({ humanSide: 'none' }), {
      clock: clock.clock,
      input: input.input,
      renderer: render.renderer,
    })
    watch.start()
    tap(s, { pause: true })
    tap(s, { bench: true })
    expect(render.frames.at(-1)!.subs).toBeNull()
    expect(render.frames.at(-1)!.canSub).toBe(false)
    watch.stop()
    const drill = createMatchLoop(
      aSheet(),
      { clock: clock.clock, input: input.input, renderer: render.renderer },
      { subs: false },
    )
    drill.start()
    tap(s, { pause: true })
    tap(s, { bench: true })
    expect(render.frames.at(-1)!.subs).toBeNull()
    expect(render.frames.at(-1)!.canSub).toBe(false)
  })
})

describe('goal replays (#30)', () => {
  /** The ball a metre from a goal line, rolling over it: a goal on the next ticks. */
  const shotIn = (state: MatchState) => {
    inPlay(state)
    Object.assign(state.ball, { x: 0, y: 52, z: 0, vx: 0, vy: 0.5, vz: 0, carrier: NO_PLAYER })
  }
  const scoreThenWait = (options: { goalReplays?: boolean } = {}) => {
    const clock = fakeClock()
    const input = fakeInput()
    const render = fakeRenderer()
    const loop = createMatchLoop(
      aSheet(),
      { clock: clock.clock, input: input.input, renderer: render.renderer },
      options,
    )
    shotIn(loop.state)
    loop.start()
    // The goal, then the second the scorers celebrate, and a little more.
    for (let i = 0; i < GOAL_REPLAY_DELAY_TICKS + 20; i++) clock.frame(STEP_MS)
    return { clock, input, render, loop }
  }

  it('stands the match still after a goal and replays it, marked as a replay', () => {
    const { clock, render, loop } = scoreThenWait()
    const goal = loop.state.events.find((event) => event.type === 'goal')!
    expect(goal).toBeDefined()
    const stoodAt = loop.state.tick
    expect(stoodAt).toBe(goal.tick + GOAL_REPLAY_DELAY_TICKS)
    const replayFrames = render.frames.filter((frame) => frame.replay !== null)
    expect(replayFrames.length).toBeGreaterThan(0)
    expect(replayFrames[0]!.state).not.toBe(loop.state)
    expect(replayFrames.at(-1)!.state.tick).toBeLessThanOrEqual(goal.tick + 20)
    // It runs until the ball has been in the net a moment, then the match goes on.
    for (let i = 0; i < 400; i++) clock.frame(STEP_MS)
    expect(render.frames.at(-1)!.replay).toBeNull()
    expect(loop.state.tick).toBeGreaterThan(stoodAt)
  })

  it('skips the replay on Space, and the match does not pause', () => {
    const { clock, input, render, loop } = scoreThenWait()
    expect(render.frames.at(-1)!.replay).not.toBeNull()
    input.hold({ pause: true })
    clock.frame(STEP_MS)
    input.hold({})
    clock.frame(STEP_MS)
    expect(render.frames.at(-1)!.replay).toBeNull()
    expect(render.frames.at(-1)!.paused).toBe(false)
    const tick = loop.state.tick
    clock.frame(STEP_MS)
    expect(loop.state.tick).toBe(tick + 1)
  })

  it('records the match, for the replay viewer', () => {
    const { loop } = scoreThenWait()
    expect(loop.recording.checkpoints[0]!.state.tick).toBe(0)
    expect(loop.recording.events).toBe(loop.state.events)
  })

  it('shows no replay when the host turns them off (a drill)', () => {
    const { render, loop } = scoreThenWait({ goalReplays: false })
    expect(loop.state.events.some((event) => event.type === 'goal')).toBe(true)
    expect(render.frames.every((frame) => frame.replay === null)).toBe(true)
  })
})
