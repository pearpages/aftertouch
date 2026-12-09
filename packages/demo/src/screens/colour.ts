/**
 * Between two `#rrggbb` colours, `t` of the way from `a` to `b`, as CSS.
 *
 * @example mix('#000000', '#ffffff', 0.5) // 'rgb(128, 128, 128)'
 */
export function mix(a: string, b: string, t: number): string {
  const channel = (k: number) => {
    const from = parseInt(a.slice(1 + k * 2, 3 + k * 2), 16)
    const to = parseInt(b.slice(1 + k * 2, 3 + k * 2), 16)
    return Math.round(from + (to - from) * t)
  }
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`
}
