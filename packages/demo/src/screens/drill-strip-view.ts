import { PALETTE, pixelScreen, textWidthPx } from '@aftertouch/client'
import { wrapWords } from './training-list.ts'

/** The strip's view, in fine pixels (ADR-0025): the match's width; five lines of the font, six with the tactics. */
export const STRIP_W_PX = 768
const LINE_PX = 10
const stripHeightPx = (lines: number): number => 4 + lines * LINE_PX + 2
const TRY_CHARS = 124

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
    heightPx: stripHeightPx(withTactics ? 6 : 5),
    scaleWith: pitch,
    fine: true,
  })
  let frameId = 0
  const draw = () => {
    const t = text()
    screen.draw((p) => {
      p.fill(PALETTE.night)
      p.rect(0, p.heightPx - 2, p.widthPx, 2, PALETTE.leaf)
      const at = (line: number) => 4 + line * LINE_PX
      const group = `${t.group} · `
      p.text(group, 8, at(0), { colour: PALETTE.leaf })
      p.text(t.name, 8 + textWidthPx(group) + 1, at(0), { colour: PALETTE.marker })
      p.text(t.position, p.widthPx - 8, at(0), { align: 'right', colour: PALETTE.dim })
      wrapWords(t.tryThis, TRY_CHARS, 2).forEach((line, i) => p.text(line, 8, at(i + 1)))
      p.text(t.outcome ?? 'PLAYING...', 8, at(3), {
        colour: t.outcome === null ? PALETTE.dim : PALETTE.marker,
      })
      let line = 4
      if (withTactics) {
        const [ours, rival] = t.tactics ?? ['...', '...']
        const you = `YOU ${ours}`
        p.text(you, 8, at(line))
        p.text(`RIVAL ${rival}`, 8 + textWidthPx(you) + 24, at(line++), { colour: PALETTE.rival })
      }
      p.text(t.keys, 8, at(line), { colour: PALETTE.dim })
    })
    frameId = requestAnimationFrame(draw)
  }
  frameId = requestAnimationFrame(draw)
  return () => {
    cancelAnimationFrame(frameId)
    screen.dispose()
  }
}
