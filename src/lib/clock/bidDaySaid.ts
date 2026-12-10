/**
 * What a person said of a day's quiet time (punch list #475, pick 3 of the owner's ask of 2026-12-09). The app
 * guesses where a quiet stretch went, and the person may say otherwise: it went to another bid of the day, or to no
 * bid. This file holds the rules of that press, apart from the screen and from the read. Pure.
 *
 * The rows live in `bid_day_said_stretches`, and `save_my_bid_day_stretch` writes them. The database holds the same
 * rules and is the one that refuses: a person's own day, the last seven days, a bid they can read.
 */

import { NOT_ON_A_BID, type BidDayQuietStretch, type BidDaySaidStretch } from './bidDayLabels'

/** How many days back a person may still say where their time went. The database keeps the same count. */
export const SAID_DAYS_BACK = 7

/** What the choice holds for time on no bid. A bid's own id is its value. */
export const SAID_NONE = 'none'

/** One row of `bid_day_said_stretches` as a reader gets it. */
export type SaidStretchDbRow = { user_id: string; work_date: string; from_at: string; to_at: string; bid_id: string | null }

/** The rows of one person's day for the kernel. A row whose times cannot be read, or that runs backwards, is left out. */
export function saidStretchesFromDb(rows: readonly SaidStretchDbRow[]): BidDaySaidStretch[] {
  const out: BidDaySaidStretch[] = []
  for (const r of rows) {
    const fromMs = Date.parse(r.from_at)
    const toMs = Date.parse(r.to_at)
    if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || !(toMs > fromMs)) continue
    out.push({ fromMs, toMs, bidId: r.bid_id ?? null })
  }
  return out.sort((a, b) => a.fromMs - b.fromMs || a.toMs - b.toMs)
}

const YMD = /^\d{4}-\d{2}-\d{2}$/

/** The day `days` before a 'YYYY-MM-DD' day. */
function daysBefore(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map((n) => Number.parseInt(n, 10))
  return new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, (d ?? 1) - days)).toISOString().slice(0, 10)
}

/**
 * Why a quiet stretch cannot be changed here, or null when it can. Only the person says where their own time went,
 * and only for the last seven days: after that the day stands as it read.
 */
export function sayLock(input: { editingSelf: boolean; workDate: string; today: string }): string | null {
  if (!input.editingSelf) return 'Only the person can say where their own quiet time went.'
  if (!YMD.test(input.workDate) || !YMD.test(input.today)) return 'This day cannot be changed.'
  if (input.workDate > input.today) return 'This day has not come yet.'
  if (input.workDate < daysBefore(input.today, SAID_DAYS_BACK)) return `A day can be changed for ${SAID_DAYS_BACK} days. This one is older.`
  return null
}

/** The choices of the press: each bid of the day, then time on no bid. */
export function quietChoices(bids: ReadonlyArray<{ bidId: string; number: string; name: string }>): Array<{ value: string; label: string }> {
  return [...bids.map((b) => ({ value: b.bidId, label: `${b.number} · ${b.name}` })), { value: SAID_NONE, label: NOT_ON_A_BID }]
}

/** What the choice holds for a stretch: '' when the app guessed it, the bid's id, or `SAID_NONE`. */
export function quietValue(stretch: Pick<BidDayQuietStretch, 'by' | 'bidId'>): string {
  if (stretch.by !== 'said') return ''
  return stretch.bidId ?? SAID_NONE
}

/** What `save_my_bid_day_stretch` takes. */
export type SayStretchArgs = { p_work_date: string; p_from: string; p_to: string; p_say: 'bid' | 'none' | 'guess'; p_bid: string | null }

/**
 * The save for one stretch. `picked` is the choice's value: a bid's id, `SAID_NONE`, or '' to hand the stretch back
 * to the app's guess. The times are sent to the whole second, widened outward: a stretch's ends sit where a block of
 * seen time ends, which is rarely on a second, and seen time is never written over, so a wider row costs nothing and
 * a narrower one would leave a sliver to the guess.
 */
export function sayStretchArgs(input: { workDate: string; fromMs: number; toMs: number; picked: string }): SayStretchArgs {
  const from = new Date(Math.floor(input.fromMs / 1000) * 1000).toISOString()
  const to = new Date(Math.ceil(input.toMs / 1000) * 1000).toISOString()
  const say = input.picked === '' ? 'guess' : input.picked === SAID_NONE ? 'none' : 'bid'
  return { p_work_date: input.workDate, p_from: from, p_to: to, p_say: say, p_bid: say === 'bid' ? input.picked : null }
}
