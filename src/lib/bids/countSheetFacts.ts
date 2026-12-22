/**
 * The count sheet's totals line (v2.9860): the facts beside the view switch, and the words on the press
 * that shows the rows with no plan page. They live apart from `countSheet.ts` because that file is copied
 * to the edge functions, which never draw this line.
 */

import { formatUnitTotal } from './countRowUnit'
import type { CountSheetSummary } from './countSheet'

/** One fact on the sheet's totals line: the value the eye reads, then the words that say what it counts. */
export type CountSheetFact = {
  key: 'items' | 'ea' | 'ft' | 'sqft' | 'px' | 'pages' | 'alternates'
  value: string
  words: string
  title?: string
  /** `red` is a total that is itself the warning (unscaled lines); `amber` marks alternates. */
  tone?: 'red' | 'amber'
  /** Nothing of this kind on the sheet yet: drawn muted. */
  quiet?: boolean
}

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many)

/**
 * The totals line beside the sheet's view switch (v2.9860; it was a strip of tiles). Counts and line
 * feet stay apart, as v2.2113 has them; square feet, unscaled lines and alternates show only when the
 * sheet holds some. The rows with no plan page are the line's one press, worded by `countSheetNoPageWords`.
 */
export function countSheetFacts(summary: CountSheetSummary, pagesCited: number): CountSheetFact[] {
  const { ea, ft, sqft, px } = summary.byUnit
  const facts: CountSheetFact[] = [
    { key: 'items', value: String(summary.items), words: plural(summary.items, 'item', 'items') },
    { key: 'ea', value: formatUnitTotal(ea.total, 'ea'), words: `ea · ${ea.items} ${plural(ea.items, 'item', 'items')}`, title: 'Rows counted each: fixtures, tie-ins, fittings', quiet: ea.items === 0 },
    { key: 'ft', value: formatUnitTotal(ft.total, 'ft'), words: `ft · ${ft.items} ${plural(ft.items, 'line type', 'line types')}`, title: 'Rows measured in feet: line types from the takeoff (“ft of …”)', quiet: ft.items === 0 },
  ]
  if (sqft.items > 0) facts.push({ key: 'sqft', value: formatUnitTotal(sqft.total, 'sqft'), words: `sq ft · ${sqft.items} ${plural(sqft.items, 'item', 'items')}`, title: 'Rows measured in square feet' })
  if (px.items > 0) facts.push({ key: 'px', value: formatUnitTotal(px.total, 'px'), words: `px unscaled · ${px.items} ${plural(px.items, 'run', 'runs')}`, title: 'Lines exported without a scale: pixel lengths, not feet. Set the scale in CountTooling and re-copy.', tone: 'red' })
  facts.push({ key: 'pages', value: String(pagesCited), words: plural(pagesCited, 'plan page', 'plan pages'), title: 'Plan pages the rows cite' })
  if (summary.alternates > 0) facts.push({ key: 'alternates', value: String(summary.alternates), words: plural(summary.alternates, 'alternate', 'alternates'), title: "Groups the customer wants priced with and without, from CountTooling's alternate heading or the Alternate switch on a group's heading in By group", tone: 'amber' })
  return facts
}

/**
 * The press at the end of the totals line: how many rows cite no plan page. While it filters the sheet to
 * those rows it also says how to lift the filter, and it outlives the last such row so the filter can
 * always be lifted. Null when every row has a page and nothing is filtered.
 */
export function countSheetNoPageWords(noPageCount: number, filtering = false): string | null {
  if (filtering) return noPageCount > 0 ? `${noPageCount} with no page · show all` : 'Show all rows'
  return noPageCount > 0 ? `${noPageCount} with no page` : null
}
