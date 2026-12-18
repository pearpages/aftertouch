import { describe, expect, it } from 'vitest'
import { aSheet } from '@aftertouch/contract/testing'
import { matchInPlay as createMatch } from '../../testing.ts'
import { NO_PLAYER, type MatchState } from '../../model/state.ts'
import { updateControl } from './update-control.ts'

/** A home match with every player far away, so each test places only the ones it needs. */
const scene = (humanSide: 'home' | 'away' | 'none' = 'home') => {
  const state = createMatch(aSheet({ humanSide }))
  state.players.forEach((p, i) => Object.assign(p, { x: -30 + (i % 11) * 2, y: -40 }))
  Object.assign(state.ball, { x: 0, y: 20, lastTouch: NO_PLAYER })
  return state
}
const place = (state: MatchState, slot: number, x: number, y: number) =>
  Object.assign(state.players[slot]!, { x, y })

describe('who the human controls', () => {
  it('starts on the home outfield player nearest the centre spot', () => {
    const state = createMatch(aSheet())
    const p = state.players[state.control.player]!
    expect(p.side).toBe('home')
    expect(p.position).not.toBe('GK')
  })

  it('switches to the outfield player nearest the ball, never the keeper', () => {
    const state = scene()
    state.control.player = 5
    place(state, 0, 0, 19) // the keeper, nearest of all
    place(state, 9, 0, 15)
    updateControl(state)
    expect(state.control.player).toBe(9)
  })

  it('does not flicker: switches only to a player 1 m nearer the ball', () => {
    const state = scene()
    place(state, 5, 0, 10)
    place(state, 9, 0, 10.5)
    state.control.player = 5
    updateControl(state)
    expect(state.control.player).toBe(5)
    place(state, 9, 0, 11.5)
    updateControl(state)
    expect(state.control.player).toBe(9)
  })

  it('defending, follows the player nearest the rival with the ball, not the ball', () => {
    const state = scene()
    place(state, 14, 0, 20) // the rival carrying it
    Object.assign(state.ball, { x: 0, y: 20.7, lastTouch: 14, carrier: 14 })
    place(state, 9, 0, 18) // 2 m from the rival, 2.7 m from the ball
    place(state, 5, 0, 23.6) // 3.6 m from the rival, 2.9 m from the ball
    state.control.player = 5
    updateControl(state)
    expect(state.control.player).toBe(9)
  })

  it("hands control to the pass's receiver once the ball is within 5 m of them", () => {
    const state = scene()
    place(state, 5, 0, 0)
    place(state, 9, 0, 20)
    state.control.player = 5
    Object.assign(state.ball, { x: 0, y: 14, lastTouch: 5, carrier: NO_PLAYER, passTo: 9 })
    updateControl(state)
    expect(state.control.player).toBe(5)
    state.ball.y = 15.5
    updateControl(state)
    expect(state.control.player).toBe(9)
  })

  it('into space, hands control to the team-mate nearest the ball once it is within 5 m of them', () => {
    const state = scene()
    place(state, 5, 0, 0)
    place(state, 9, 3, 20)
    place(state, 10, -10, 20)
    state.control.player = 5
    Object.assign(state.ball, { x: 0, y: 14, lastTouch: 5, carrier: NO_PLAYER, passTo: NO_PLAYER })
    updateControl(state)
    expect(state.control.player).toBe(5)
    Object.assign(state.ball, { x: 1, y: 16 })
    updateControl(state)
    expect(state.control.player).toBe(9)
  })

  it('follows the ball to the team-mate who receives it', () => {
    const state = scene()
    place(state, 5, 0, 19)
    place(state, 9, 10, 30)
    state.control.player = 5
    state.ball.lastTouch = 9
    updateControl(state)
    expect(state.control.player).toBe(9)
  })

  it('hands control to the keeper when they win the ball, and off them after their pass (#59)', () => {
    const state = scene()
    place(state, 5, 0, 19)
    place(state, 0, 0, 20)
    state.control.player = 5
    Object.assign(state.ball, { lastTouch: 0, carrier: 0 })
    updateControl(state)
    expect(state.control.player).toBe(0)
    Object.assign(state.ball, { lastTouch: 5, carrier: 5 }) // the keeper's pass reaches a team-mate
    updateControl(state)
    expect(state.control.player).toBe(5)
  })

  it('hands control to the keeper who catches a shot, but not to one who parries it (#45)', () => {
    const caught = scene()
    place(caught, 5, 0, 30)
    caught.control.player = 5
    Object.assign(caught.ball, { lastTouch: 0, carrier: 0, hands: 0 })
    updateControl(caught)
    expect(caught.control.player).toBe(0)
    const parried = scene()
    place(parried, 5, 0, 30)
    parried.control.player = 5
    Object.assign(parried.ball, { lastTouch: 0, carrier: NO_PLAYER })
    updateControl(parried)
    expect(parried.control.player).toBe(5)
  })

  it('hands the keeper back to the AI the moment the other side has the ball (#59)', () => {
    const state = scene()
    place(state, 0, 0, 20.5)
    place(state, 5, 0, 30)
    state.control.player = 0
    state.ball.lastTouch = 0
    updateControl(state)
    expect(state.control.player).toBe(0)
    state.ball.lastTouch = 14 // an opponent wins it
    updateControl(state)
    expect(state.control.player).toBe(5)
  })

  it('never follows the ball onto the keeper by itself, nor switches to them', () => {
    const state = scene()
    place(state, 5, 0, 30)
    place(state, 0, 0, 20.5) // the keeper nearest the loose ball
    state.control.player = 5
    state.ball.lastTouch = 14
    updateControl(state)
    expect(state.control.player).toBe(5)
  })

  it('switches on request when defending, to the next one nearest the ball, and stays there until another touch', () => {
    const state = scene()
    place(state, 5, 0, 19)
    place(state, 9, 0, 10)
    state.control.player = 5
    state.ball.lastTouch = 14 // an opponent
    state.control.switchRequested = true
    updateControl(state)
    expect(state.control.player).toBe(9)
    expect(state.control.switchRequested).toBe(false)
    // However long, until someone else touches the ball: then it follows the ball again.
    for (let t = 0; t < 600; t++) updateControl(state)
    expect(state.control.player).toBe(9)
    state.ball.lastTouch = 13
    updateControl(state)
    expect(state.control.player).toBe(5)
  })

  it('goes round every player near the ball, nearest first, not back and forth between two', () => {
    const state = scene()
    place(state, 5, 0, 19) // 1 m from the ball
    place(state, 9, 0, 15) // 5 m
    place(state, 7, 8, 20) // 8 m
    place(state, 3, 0, 8) // 12 m
    place(state, 6, 0, 50) // 30 m: too far to switch to
    state.control.player = 5
    state.ball.lastTouch = 14
    const seen: number[] = []
    for (let k = 0; k < 5; k++) {
      state.control.switchRequested = true
      updateControl(state)
      seen.push(state.control.player)
    }
    expect(seen).toEqual([9, 7, 3, 5, 9])
  })

  it('stops the player it leaves: they drop the human’s run and sprint', () => {
    const state = scene()
    place(state, 5, 0, 19)
    place(state, 9, 0, 15)
    state.control.player = 5
    Object.assign(state.players[5]!, { intent: 256, sprinting: true })
    state.control.switchRequested = true
    updateControl(state)
    expect(state.control.player).toBe(9)
    expect(state.players[5]!.intent).toBe(null)
    expect(state.players[5]!.sprinting).toBe(false)
  })

  it('ignores a switch while the human’s player has the ball at their feet', () => {
    const state = scene()
    place(state, 5, 0, 19)
    place(state, 9, 0, 10)
    state.control.player = 5
    state.ball.lastTouch = 5
    state.control.switchRequested = true
    updateControl(state)
    expect(state.control.player).toBe(5)
    expect(state.control.switchRequested).toBe(false)
  })

  it('switches when attacking, off the ball, and a later touch by the same player does not undo it (#55)', () => {
    const state = scene()
    place(state, 5, 0, 10) // just passed: the ball is on its way up the pitch
    place(state, 7, 4, 22)
    place(state, 9, -4, 24)
    state.control.player = 5
    state.ball.lastTouch = 5
    updateControl(state) // the pass: control stays with the passer
    expect(state.control.player).toBe(5)
    state.control.switchRequested = true
    updateControl(state)
    expect(state.control.player).toBe(7) // the next one nearest the ball
    for (let t = 0; t < 90; t++) updateControl(state)
    expect(state.control.player).toBe(7) // not pulled back to the passer
    state.ball.lastTouch = 9 // a team-mate receives it
    updateControl(state)
    expect(state.control.player).toBe(9)
  })

  it('controls away players when the human plays away, and nobody when there is no human', () => {
    const away = scene('away')
    place(away, 15, 0, 15)
    updateControl(away)
    expect(away.players[away.control.player]!.side).toBe('away')
    const none = scene('none')
    updateControl(none)
    expect(none.control.player).toBe(NO_PLAYER)
  })

  it('hands the human their side’s restart taker, the keeper for a goal kick too (#59)', () => {
    const state = scene()
    state.control.player = 5
    Object.assign(state.restart, { waiting: true, taker: 9, side: 'home', kind: 'throwIn' })
    updateControl(state)
    expect(state.control.player).toBe(9)
    state.control.player = 5
    Object.assign(state.restart, { taker: 0, kind: 'goalKick' })
    updateControl(state)
    expect(state.control.player).toBe(0)
  })

  it('moves control at once off a player sent off, to the team-mate nearest the ball', () => {
    const state = scene()
    state.control.player = 5
    state.control.heldTouch = -1
    place(state, 9, 0, 15)
    state.players[5]!.outOfPlay = true
    updateControl(state)
    expect(state.control.player).toBe(9)
  })

  it('hands control to the runner of a pass into space at once, however far the ball (#92)', () => {
    const state = scene()
    // Home 5 had the ball and has just passed it.
    Object.assign(state.control, { player: 5, received: 5 })
    place(state, 5, 0, 0)
    place(state, 9, 25, 30)
    Object.assign(state.ball, {
      x: 0,
      y: 1,
      lastTouch: 5,
      carrier: NO_PLAYER,
      passTo: 9,
      passIntoSpace: true,
    })
    updateControl(state)
    expect(state.control.player).toBe(9)
  })

  it('still waits for the ball to near a team-mate on a pass to their feet (#75)', () => {
    const state = scene()
    // Home 5 had the ball and has just passed it.
    Object.assign(state.control, { player: 5, received: 5 })
    place(state, 5, 0, 0)
    place(state, 9, 25, 30)
    Object.assign(state.ball, {
      x: 0,
      y: 1,
      lastTouch: 5,
      carrier: NO_PLAYER,
      passTo: 9,
      passIntoSpace: false,
    })
    updateControl(state)
    expect(state.control.player).toBe(5)
  })
})
