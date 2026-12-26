/**
 * Which bar of a bar chart a touch lands on (punch list #520). The chart is an SVG drawn to a `viewWidth` of its own
 * and scaled to the room it has, with `count` bars of one width between a left and a right margin. A bar on a phone
 * can be 3 px wide, too thin for a fingertip, so the chart reads the touch's place across its whole width and picks
 * the bar under it. A touch in a margin picks the nearest bar. Null when there is nothing to pick. Pure.
 */
export function chartBarAtX(o: { clientX: number; left: number; width: number; viewWidth: number; padLeft: number; padRight: number; count: number }): number | null {
  if (o.count <= 0 || !(o.width > 0) || !Number.isFinite(o.clientX)) return null
  const plot = o.viewWidth - o.padLeft - o.padRight
  if (!(plot > 0)) return null
  const x = ((o.clientX - o.left) / o.width) * o.viewWidth
  const i = Math.floor(((x - o.padLeft) / plot) * o.count)
  return Math.max(0, Math.min(o.count - 1, i))
}

/** The bar one step from `index`, held inside the chart. With nothing picked yet, a step lands on the last bar, the newest day. */
export function chartBarStep(index: number | null, step: -1 | 1, count: number): number | null {
  if (count <= 0) return null
  if (index == null) return count - 1
  return Math.max(0, Math.min(count - 1, index + step))
}
