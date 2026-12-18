import { NO_PLAYER, type EngineEvent } from '@aftertouch/engine'
import { describe, expect, it } from 'vitest'
import { kickWatch, scoredAgoTicks } from './moments.ts'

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
