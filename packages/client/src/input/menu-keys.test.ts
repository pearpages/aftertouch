import { describe, expect, it } from 'vitest'
import { menuKeyOf } from './menu-keys.ts'

describe('menuKeyOf', () => {
  it('reads the arrows and I J K L to move, Enter to choose and Esc to go back', () => {
    expect(['ArrowUp', 'KeyI', 'ArrowLeft', 'KeyJ', 'KeyK', 'KeyL'].map(menuKeyOf)).toEqual([
      'up',
      'up',
      'left',
      'left',
      'down',
      'right',
    ])
    expect([menuKeyOf('Enter'), menuKeyOf('Escape'), menuKeyOf('KeyF')]).toEqual([
      'choose',
      'back',
      null,
    ])
  })
})
