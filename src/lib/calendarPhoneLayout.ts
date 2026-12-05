/**
 * The Calendar on a phone (findings 953 and 954 of run 23's walk on the iPhone Simulator, 375 points).
 *
 * 953: the month's head row holds the back arrow, the month's name, the next arrow and Today on one line. The
 * name kept a least width of 200, so the row needed about 386 points and the whole page slid sideways.
 *
 * 954: an Upcoming row is one line of four pieces, and its date kept a least width of 120. The name was left a
 * column about 75 points wide, so a six word name stood six lines tall and the status broke in two.
 *
 * Pure: the page asks with its own phone flag (`CALENDAR_MOBILE_CHROME_MQ`) and spreads what comes back.
 */
import type { CSSProperties } from 'react'

/** The least width of the month's name between its arrows: room to keep the arrows still on a desk, none on a phone. */
export function monthNameMinWidth(phone: boolean): number {
  return phone ? 0 : 200
}

export type UpcomingRowLayout = {
  /** The row itself: one line on a desk, a row that wraps on a phone. */
  row: CSSProperties
  /** The date: a column of its own width on a desk, a line of its own on a phone. */
  date: CSSProperties
  /** The status at the row's right end: never broken in two on a phone. */
  status: CSSProperties
}

const DESK: UpcomingRowLayout = {
  row: { display: 'flex', alignItems: 'center', gap: '1rem' },
  date: { minWidth: 120 },
  status: { marginLeft: 'auto' },
}

const PHONE: UpcomingRowLayout = {
  row: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.15rem 0.75rem' },
  date: { flexBasis: '100%' },
  status: { marginLeft: 'auto', whiteSpace: 'nowrap' },
}

/** How an Upcoming row lays out its date, its name and its status. */
export function upcomingRowLayout(phone: boolean): UpcomingRowLayout {
  return phone ? PHONE : DESK
}
