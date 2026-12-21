import { describe, expect, it } from 'vitest'
import { VIEW_WIDTH_PX } from '../camera/camera.ts'
import { textWidthPx } from './pixel-font.ts'
import { replayMarkText, VIEWER_KEYS } from './replay-mark.ts'

describe('replayMarkText', () => {
  it('says REPLAY for a goal’s replay, with no tick', () => {
    expect(replayMarkText(500, { speed: 1, viewer: false })).toBe('REPLAY')
  })

  it('adds the speed, or PAUSED, and the tick in the viewer', () => {
    expect(replayMarkText(1234, { speed: 2, viewer: true })).toBe('REPLAY  X2  TICK 1234')
    expect(replayMarkText(1234, { speed: 0, viewer: true })).toBe('REPLAY  PAUSED  TICK 1234')
  })

  it('fits the viewer’s keys across the screen', () => {
    expect(textWidthPx(VIEWER_KEYS)).toBeLessThan(VIEW_WIDTH_PX - 16)
  })
})
