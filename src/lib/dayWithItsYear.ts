/**
 * A day in words that names its year when the year is not this one (punch list #416, a fault the Document builder's
 * walks named): a certificate good to `2027-11-24`, read on `2026-11-24`, said *Nov 24* and looked a year short.
 * Inside this year the day reads as before, *Nov 24*. In any other year it reads *Nov 24, 2027*.
 *
 * `today` is the app's calendar day, passed in. Pure: no clock, no React, no supabase. It stands apart from
 * `utils/dateUtils.ts` and `lib/gc/words.ts` on purpose: both ride the edge functions' kernel copy, and this is the
 * office's own screens.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

const YMD = /^(\d{4})-(\d{2})-(\d{2})/

export function dayWithItsYear(day: string | null | undefined, today: string): string {
  const raw = (day ?? '').trim()
  if (!raw) return ''
  const m = YMD.exec(raw)
  if (!m) return raw
  const month = MONTHS[Number(m[2]) - 1]
  if (!month) return raw
  const words = `${month} ${Number(m[3])}`
  const thisYear = YMD.exec(today.trim())?.[1]
  return thisYear === m[1] ? words : `${words}, ${m[1]}`
}
