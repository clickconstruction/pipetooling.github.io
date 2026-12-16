/**
 * Whether the Development page's desk strip fits (finding 968's second half, v2.9409). A look's name never gives way,
 * so on a width between a phone's and a desk's, a turned phone's 750 points, the names ran over the next look's ring.
 * The strip measures its looks and, when one spills, draws the sliding row a phone has until it is wider than that.
 */

/** One look as measured: its own edges, and the edges of its ring and name together. */
export type LookMeasure = { left: number; right: number; contentLeft: number; contentRight: number }

/** True when any look's ring or name lies outside the look. Half a point is rounding, not a spill. */
export function looksSpill(looks: readonly LookMeasure[]): boolean {
  return looks.some((l) => l.contentLeft < l.left - 0.5 || l.contentRight > l.right + 0.5)
}

/** The widest strip seen to spill, kept for the count of looks it was measured with. */
export type LooksTight = { looks: number; width: number }

/** A spill at `width` with `looks` looks: the mark only ever widens, and a new count of looks starts it again. */
export function markLooksTight(was: LooksTight, looks: number, width: number): LooksTight {
  if (was.looks === looks && was.width >= width) return was
  return { looks, width: was.looks === looks ? Math.max(was.width, width) : width }
}

/** The sliding row is drawn at this width: only once a spill was measured, and up to the widest width it was seen at. */
export function looksSlideAt(tight: LooksTight, looks: number, width: number | null): boolean {
  return width != null && width > 0 && tight.looks === looks && tight.width > 0 && width <= tight.width
}
