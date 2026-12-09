import { describe, expect, it } from 'vitest'
import { describeEnd, routeOf, stepThrough } from './training-route.ts'

const names = ['short-pass', 'one-two', 'through-ball']

describe('routeOf: what the hash asks for', () => {
  it('is the match with no drill route', () => {
    expect(routeOf('', names)).toEqual({ page: 'match' })
    expect(routeOf('#/other', names)).toEqual({ page: 'match' })
  })

  it('is the list at #/training, with or without a trailing slash', () => {
    expect(routeOf('#/training', names)).toEqual({ page: 'list' })
    expect(routeOf('#/training/', names)).toEqual({ page: 'list' })
  })

  it('is one drill at #/training/<name>, with its place in the list', () => {
    expect(routeOf('#/training/one-two', names)).toEqual({ page: 'drill', index: 1 })
  })

  it('is a not-found page for a name nobody wrote', () => {
    expect(routeOf('#/training/rabona', names)).toEqual({ page: 'unknown', name: 'rabona' })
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
    expect(describeEnd({ kind: 'foul', by: 14, on: 6, card: 'none' })).toBe(
      'Foul by away 3 on home 6',
    )
    expect(describeEnd({ kind: 'foul', by: 6, on: 20, card: 'secondYellow' })).toBe(
      'Foul by home 6 on away 9: second yellow, red card',
    )
    expect(describeEnd({ kind: 'foul', by: 14, on: 6, card: 'yellow' })).toBe(
      'Foul by away 3 on home 6: yellow card',
    )
    expect(describeEnd({ kind: 'foul', by: 14, on: 6, card: 'red' })).toBe(
      'Foul by away 3 on home 6: red card',
    )
    expect(describeEnd({ kind: 'out', restart: 'goalKick' })).toBe('Ball out: goal kick')
    expect(describeEnd({ kind: 'out', restart: 'throwIn' })).toBe('Ball out: throw-in')
    expect(describeEnd({ kind: 'time', seconds: 10 })).toBe('Time up: 10 s')
  })
})
