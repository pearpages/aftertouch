import { describe, expect, it } from 'vitest'
import { BALL, drawOrder } from './depth.ts'

describe('drawOrder: farthest up the screen first, the ball among the players', () => {
  it('draws the players from the top of the screen down', () => {
    expect(drawOrder([0, 10, 5], -100, -1)).toEqual([1, 2, 0, BALL])
  })

  it('a ball beyond a player is drawn before them, so their legs hide it', () => {
    // Player 0 at y = 0; the ball 0.3 m further up the pitch.
    expect(drawOrder([0], 0.3, -1)).toEqual([BALL, 0])
  })

  it('a ball nearer the camera, or level, is drawn after them', () => {
    expect(drawOrder([0], -0.3, -1)).toEqual([0, BALL])
    expect(drawOrder([0], 0, -1)).toEqual([0, BALL])
  })

  it("a ball in a keeper's hands is drawn just in front of the keeper", () => {
    // The ball's own y is beyond the keeper, yet it shows in their hands.
    expect(drawOrder([0, 20, -5], 0.5, 0)).toEqual([1, 0, BALL, 2])
  })
})
