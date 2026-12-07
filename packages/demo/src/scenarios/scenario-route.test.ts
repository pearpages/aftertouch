import { describe, expect, it } from 'vitest'
import { describeEnd, routeOf, stepThrough } from './scenario-route.ts'

const names = ['short-pass', 'one-two', 'through-ball']

describe('routeOf: what the hash asks for', () => {
  it('is the match with no scenario route', () => {
    expect(routeOf('', names)).toEqual({ page: 'match' })
    expect(routeOf('#/other', names)).toEqual({ page: 'match' })
  })

  it('is the list at #/scenarios, with or without a trailing slash', () => {
    expect(routeOf('#/scenarios', names)).toEqual({ page: 'list' })
    expect(routeOf('#/scenarios/', names)).toEqual({ page: 'list' })
  })

  it('is one scenario at #/scenarios/<name>, with its place in the list', () => {
    expect(routeOf('#/scenarios/one-two', names)).toEqual({ page: 'scenario', index: 1 })
  })

  it('is a not-found page for a name nobody wrote', () => {
    expect(routeOf('#/scenarios/rabona', names)).toEqual({ page: 'unknown', name: 'rabona' })
  })
})

describe('stepThrough: N and P go round the list', () => {
  it('goes to the next and the previous, wrapping at the ends', () => {
    expect(stepThrough(0, 1, 3)).toBe(1)
    expect(stepThrough(2, 1, 3)).toBe(0)
    expect(stepThrough(0, -1, 3)).toBe(2)
  })
})

describe('describeEnd: how a run ended, for the band', () => {
  it('names the end and the players in it', () => {
    expect(describeEnd({ kind: 'goal', side: 'home', scorer: 9 })).toBe('Goal for home (home 9)')
    expect(describeEnd({ kind: 'foul', by: 14, on: 6 })).toBe('Foul by away 3 on home 6')
    expect(describeEnd({ kind: 'out', restart: 'goalKick' })).toBe('Ball out: goal kick')
    expect(describeEnd({ kind: 'out', restart: 'throwIn' })).toBe('Ball out: throw-in')
    expect(describeEnd({ kind: 'time', seconds: 10 })).toBe('Time up: 10 s')
  })
})
