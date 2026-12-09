import { PALETTE, pixelScreen, textWidthPx } from '@aftertouch/client'
import { wrapWords } from './training-list.ts'

/** The strip's view: the match's width; five lines of the font, seven with the tactics. */
export const STRIP_W_PX = 384
const LINE_PX = 9
const stripHeightPx = (lines: number): number => 3 + lines * LINE_PX + 1
const TRY_CHARS = 61

/** What the strip says about the drill in play; the page changes it as the run goes. */
export interface StripText {
  readonly group: string
  readonly name: string
  /** `3/5`: the drill's place in the list. */
  readonly position: string
  readonly tryThis: string
  /** How the last run ended, or null while it plays. */
  readonly outcome: string | null
  /** Each team's tactic, ours then the rival's, in a drill where the number keys pick them; else null. */
  readonly tactics: readonly [string, string] | null
  readonly keys: string
}

/**
 * The strip above the pitch in a drill (#127): the group and name, what to try, how the last
 * run ended, each team's tactic when the keys pick them (`withTactics`), and the keys. It
 * takes the pitch canvas's scale (`pitch`), so its pixels match. `text` is read on every frame.
 * Returns what removes it.
 */
export function mountDrillStrip(
  host: HTMLElement,
  pitch: HTMLCanvasElement,
  withTactics: boolean,
  text: () => StripText,
): () => void {
  const screen = pixelScreen(host, {
    widthPx: STRIP_W_PX,
    heightPx: stripHeightPx(withTactics ? 7 : 5),
    scaleWith: pitch,
  })
  let frameId = 0
  const draw = () => {
    const t = text()
    screen.draw((p) => {
      p.fill(PALETTE.night)
      p.rect(0, p.heightPx - 1, p.widthPx, 1, PALETTE.leaf)
      const group = `${t.group} · `
      p.text(group, 4, 3, { colour: PALETTE.leaf })
      p.text(t.name, 4 + textWidthPx(group) + 1, 3, { colour: PALETTE.marker })
      p.text(t.position, p.widthPx - 4, 3, { align: 'right', colour: PALETTE.dim })
      wrapWords(t.tryThis, TRY_CHARS, 2).forEach((line, i) =>
        p.text(line, 4, 3 + (i + 1) * LINE_PX),
      )
      p.text(t.outcome ?? 'PLAYING...', 4, 3 + 3 * LINE_PX, {
        colour: t.outcome === null ? PALETTE.dim : PALETTE.marker,
      })
      let line = 4
      if (withTactics) {
        const [ours, rival] = t.tactics ?? ['...', '...']
        p.text(`YOU   ${ours}`, 4, 3 + line++ * LINE_PX)
        p.text(`RIVAL ${rival}`, 4, 3 + line++ * LINE_PX, { colour: PALETTE.rival })
      }
      p.text(t.keys, 4, 3 + line * LINE_PX, { colour: PALETTE.dim })
    })
    frameId = requestAnimationFrame(draw)
  }
  frameId = requestAnimationFrame(draw)
  return () => {
    cancelAnimationFrame(frameId)
    screen.dispose()
  }
}
