import { describe, expect, it } from 'vitest'
import {
  firstScreen,
  isTrainingHash,
  nextScreen,
  screenForHash,
  type FlowEvent,
  type Screen,
} from './flow.ts'

describe('the demo screen flow (#126)', () => {
  it('opens on the intro, or straight on Training from its route', () => {
    expect(firstScreen('')).toBe('intro')
    expect(firstScreen('#/')).toBe('intro')
    expect(firstScreen('#/training')).toBe('training')
    expect(firstScreen('#/training/short-pass')).toBe('training')
    expect(firstScreen('#/trainingwheels')).toBe('intro')
  })

  it.each<[Screen, FlowEvent, Screen]>([
    ['intro', 'introDone', 'menu'],
    ['menu', 'playMatch', 'matchLineups'],
    ['menu', 'watchMatch', 'watchLineups'],
    ['matchLineups', 'kickOff', 'match'],
    ['watchLineups', 'kickOff', 'watch'],
    ['matchLineups', 'backToMenu', 'menu'],
    ['watchLineups', 'backToMenu', 'menu'],
    ['menu', 'training', 'training'],
    ['match', 'quit', 'menu'],
    ['watch', 'quit', 'menu'],
    ['watch', 'fullTime', 'report'],
    ['match', 'fullTime', 'report'],
    ['report', 'backToMenu', 'menu'],
    ['report', 'watchReplay', 'replay'],
    ['replay', 'leaveReplay', 'report'],
    ['training', 'backToMenu', 'menu'],
  ])('goes from %s on %s to %s', (from, event, to) => {
    expect(nextScreen(from, event)).toBe(to)
  })

  it('stays put on an event that means nothing there', () => {
    expect(nextScreen('intro', 'playMatch')).toBe('intro')
    expect(nextScreen('menu', 'quit')).toBe('menu')
    expect(nextScreen('match', 'training')).toBe('match')
    expect(nextScreen('menu', 'fullTime')).toBe('menu')
    expect(nextScreen('menu', 'kickOff')).toBe('menu')
    expect(nextScreen('matchLineups', 'fullTime')).toBe('matchLineups')
    expect(nextScreen('report', 'quit')).toBe('report')
    expect(nextScreen('training', 'quit')).toBe('training')
    expect(nextScreen('training', 'introDone')).toBe('training')
  })

  it('follows the hash: into Training on its route, back to the menu when it goes', () => {
    expect(isTrainingHash('#/training/tactics')).toBe(true)
    expect(screenForHash('menu', '#/training')).toBe('training')
    expect(screenForHash('match', '#/training/short-pass')).toBe('training')
    expect(screenForHash('training', '')).toBe('menu')
    expect(screenForHash('training', '#/training/tactics')).toBe('training')
    expect(screenForHash('match', '')).toBe('match')
    expect(screenForHash('intro', '#/')).toBe('intro')
  })
})
