import { NO_PLAYER, type EngineEvent } from '@aftertouch/engine'
import { describe, expect, it } from 'vitest'
import { kickWatch, scoredAgoTicks, tackleWatch, type TackleScene } from './moments.ts'

describe('kickWatch: a kick read off the ball', () => {
  it('a sudden jump in the ball speed is a kick by the last to touch it', () => {
    const kicks = kickWatch()
    kicks.observe({ vx: 0.02, vy: 0, lastTouch: 3 }, 10)
    kicks.observe({ vx: 0.3, vy: 0, lastTouch: 3 }, 11)
    expect(kicks.agoTicks(3, 15)).toBe(4)
    expect(kicks.agoTicks(4, 15)).toBe(Infinity)
  })

  it('dribbling, slowing down or nobody touching it is no kick', () => {
    const kicks = kickWatch()
    kicks.observe({ vx: 0.05, vy: 0, lastTouch: 2 }, 1)
    kicks.observe({ vx: 0.1, vy: 0, lastTouch: 2 }, 2)
    kicks.observe({ vx: 0.05, vy: 0, lastTouch: 2 }, 3)
    kicks.observe({ vx: 0.5, vy: 0, lastTouch: NO_PLAYER }, 4)
    expect(kicks.agoTicks(2, 5)).toBe(Infinity)
  })

  it('forgets the kicks when time goes back (a new run)', () => {
    const kicks = kickWatch()
    kicks.observe({ vx: 0, vy: 0, lastTouch: 1 }, 100)
    kicks.observe({ vx: 0.4, vy: 0, lastTouch: 1 }, 101)
    kicks.observe({ vx: 0, vy: 0, lastTouch: NO_PLAYER }, 0)
    expect(kicks.agoTicks(1, 5)).toBe(Infinity)
  })
})

describe('scoredAgoTicks', () => {
  const at = { minute: 1, stoppage: 0 }
  const goal = (tick: number, side: 'home' | 'away'): EngineEvent => ({
    type: 'goal',
    tick,
    at,
    side,
    scorer: 0,
    ownGoal: false,
    penalty: false,
  })
  const events: EngineEvent[] = [
    goal(100, 'away'),
    { type: 'halfTime', tick: 150, at },
    goal(200, 'home'),
  ]

  it('is the ticks since that side last scored, within the window', () => {
    expect(scoredAgoTicks(events, 'home', 230, 180)).toBe(30)
    expect(scoredAgoTicks(events, 'away', 230, 180)).toBe(130)
    expect(scoredAgoTicks(events, 'away', 400, 180)).toBe(Infinity)
    expect(scoredAgoTicks([], 'home', 10, 180)).toBe(Infinity)
  })
})

/** Two players, the given events, and a dead ball for `inTicks` more ticks after a `kind`. */
const scene = (
  tick: number,
  events: EngineEvent[],
  cooldowns = [0, 0],
  restart: TackleScene['restart'] = { inTicks: 0, kind: 'kickoff' },
): TackleScene => ({
  tick,
  events,
  players: [
    { x: 0, y: 0, stealCooldownTicks: cooldowns[0]! },
    { x: 0, y: 1, stealCooldownTicks: cooldowns[1]! },
  ],
  restart,
})
const at = { minute: 1, stoppage: 0 }
const tackle = (tick: number, player: number, won: boolean): EngineEvent => ({
  type: 'tackle',
  tick,
  at,
  player,
  won,
})
const foul = (tick: number, by: number, on: number): EngineEvent => ({
  type: 'foul',
  tick,
  at,
  side: 'home',
  by,
  on,
})

describe('tackleWatch: a steal or tackle tried, and who a foul put down', () => {
  it('a tackle or a steal, won or fouled, is a try by its player', () => {
    const watch = tackleWatch()
    watch.observe(scene(10, [tackle(10, 0, true)]))
    expect(watch.pokeAgoTicks(0, 14)).toBe(4)
    expect(watch.pokeAgoTicks(1, 14)).toBe(Infinity)
  })

  it('a missed steal logs no event: its cooldown starting is the try', () => {
    const watch = tackleWatch()
    watch.observe(scene(10, []))
    watch.observe(scene(11, [], [0, 30]))
    watch.observe(scene(12, [], [0, 29]))
    expect(watch.pokeAgoTicks(1, 12)).toBe(1)
    expect(watch.pokeAgoTicks(0, 12)).toBe(Infinity)
  })

  it('the fouled player lies while the ball is dead after the foul, head the way they were pushed', () => {
    const watch = tackleWatch()
    const dead = { inTicks: 40, kind: 'freeKick' } as const
    watch.observe(scene(20, [tackle(20, 0, false), foul(20, 0, 1)], [0, 0], dead))
    // Player 0 at (0, 0) fouled player 1 at (0, 1): pushed up the pitch, a binary 256.
    expect(watch.fallen(dead)).toEqual({ on: 1, facing: 256 })
    expect(watch.fallen({ inTicks: 0, kind: 'freeKick' })).toBeNull()
    expect(watch.fallen({ inTicks: 40, kind: 'goalKick' })).toBeNull()
  })

  it('forgets everything when time goes back (a new run)', () => {
    const watch = tackleWatch()
    const dead = { inTicks: 40, kind: 'penalty' } as const
    watch.observe(scene(20, [tackle(20, 0, false), foul(20, 0, 1)], [0, 0], dead))
    watch.observe(scene(0, [], [0, 0], dead))
    expect(watch.pokeAgoTicks(0, 5)).toBe(Infinity)
    expect(watch.fallen(dead)).toBeNull()
  })
})
