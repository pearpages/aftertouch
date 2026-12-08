import { SHEET_ROWS, SPRITE_SHEET, spriteSheet } from '@aftertouch/client/testing'
import { sampleSheet } from '../sample-sheets.ts'
import './sprites.css'

/**
 * The sprite sheet, in `pnpm dev` only (#95): `#/sprites` shows every player sprite in both
 * sample kits, scaled up as large as fits, the run and the celebration animated, on the grass.
 */
export function mountSprites(host: HTMLElement): void {
  const legend = document.createElement('div')
  legend.className = 'sprites__legend'
  legend.innerHTML = `<strong>Sprites</strong> · ${sampleSheet.home.name} | ${sampleSheet.away.name}
    <br>Columns: ↓ ↘ → ↗ ↑ ↖ ← ↙
    <br>Rows: ${SHEET_ROWS.join(' · ')}
    <br>Bottom: a slide each way, in the columns' order (a fall is one turned round), then a dive → and ←; the ball's frames, then rolling`

  const screen = document.createElement('canvas')
  screen.className = 'sprites__screen'
  const sheet = document.createElement('canvas')
  sheet.width = SPRITE_SHEET.width
  sheet.height = SPRITE_SHEET.height
  const sheetCtx = sheet.getContext('2d')!
  const draw = spriteSheet(sheetCtx, [sampleSheet.home.kit, sampleSheet.away.kit], () =>
    document.createElement('canvas'),
  )
  host.append(legend, screen)

  const resize = () => {
    const scale = Math.max(
      1,
      Math.min(
        Math.floor(innerWidth / SPRITE_SHEET.width),
        Math.floor(innerHeight / SPRITE_SHEET.height),
      ),
    )
    screen.width = SPRITE_SHEET.width * scale
    screen.height = SPRITE_SHEET.height * scale
  }
  resize()
  addEventListener('resize', resize)

  const screenCtx = screen.getContext('2d')!
  const start = performance.now()
  const frame = (now: number) => {
    draw(Math.floor(((now - start) * 60) / 1000))
    screenCtx.imageSmoothingEnabled = false
    screenCtx.drawImage(sheet, 0, 0, screen.width, screen.height)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
