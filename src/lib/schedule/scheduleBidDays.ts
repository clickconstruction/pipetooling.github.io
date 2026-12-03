/**
 * The bids of a day on the Schedule (punch list #469, step 6). A schedule block on the office job, on a day whose
 * bids the person kept at clock out, reads *Bids · 9* where the office job stood, and a press on it shows the bids
 * as labels. This file turns the rows of `list_schedule_bid_days` into that: one entry a person a day, with its
 * count and its labels. Pure.
 *
 * What a label claims. The bid's number and name, and what was done on it: the word People → Hours says. It carries
 * no size and no time of day: the read hands out neither. A day with no kept list has no entry, so its block reads
 * as the office job. The app does not guess a day's bids.
 */
import { BID_DAY_COLORS } from '../clock/bidDay'
import { bidDayDidWord, bidDayJobWords, type BidDayLabelKind } from '../clock/bidDayLabels'

/** One row of `list_schedule_bid_days`. */
export type ScheduleBidDayRow = {
  user_id: string
  work_date: string
  bid_id: string
  bid_number: string | null
  project_name: string | null
  service_type_id: string | null
  source: string
  changed: boolean
  tab: string | null
}

export type ScheduleBidLabel = {
  bidId: string
  number: string
  name: string
  kind: BidDayLabelKind
  /** What was done, in a word or two: 'priced', 'opened', 'added'. */
  did: string
  color: string
}

export type ScheduleBidDay = {
  userId: string
  workDate: string
  /** 'Bids · 9' */
  title: string
  /** Most work first: changed, then opened, then added. */
  labels: ScheduleBidLabel[]
}

export const scheduleBidDayKey = (userId: string, workDate: string) => `${userId}|${workDate}`

const KIND_ORDER: Record<BidDayLabelKind, number> = { changed: 0, opened: 1, added: 2 }

/**
 * One entry a person a day, keyed by `scheduleBidDayKey`. `numberOf` writes a bid's number as the app says it
 * ('BP412'). A second row of the same person, day and bid is left out.
 */
export function buildScheduleBidDays(
  rows: ReadonlyArray<ScheduleBidDayRow>,
  numberOf: (serviceTypeId: string | null, bidNumber: string | null) => string,
): Map<string, ScheduleBidDay> {
  const byKey = new Map<string, Array<Omit<ScheduleBidLabel, 'color'>>>()
  for (const r of rows) {
    if (!r.user_id || !r.work_date || !r.bid_id) continue
    const key = scheduleBidDayKey(r.user_id, r.work_date)
    const list = byKey.get(key) ?? []
    if (list.some((l) => l.bidId === r.bid_id)) continue
    const kind: BidDayLabelKind = r.source === 'person' ? 'added' : r.changed ? 'changed' : 'opened'
    list.push({
      bidId: r.bid_id,
      number: numberOf(r.service_type_id, r.bid_number),
      name: (r.project_name ?? '').trim() || '—',
      kind,
      did: bidDayDidWord(kind, r.tab ? [r.tab] : []),
    })
    byKey.set(key, list)
  }
  const out = new Map<string, ScheduleBidDay>()
  for (const [key, list] of byKey) {
    const [userId = '', workDate = ''] = key.split('|')
    const ordered = list
      .map((l, i) => ({ l, i }))
      .sort((a, b) => KIND_ORDER[a.l.kind] - KIND_ORDER[b.l.kind] || a.i - b.i)
      .map(({ l }, i) => ({ ...l, color: BID_DAY_COLORS[i % BID_DAY_COLORS.length] ?? BID_DAY_COLORS[0] }))
    out.set(key, { userId, workDate, title: `Bids · ${ordered.length}`, labels: ordered })
  }
  return out
}

/**
 * The entry a block draws, or null when it reads as its job: only a block on the office job, on a day the person
 * kept a list. A block on a bid or on a job in the field never reads as bids.
 */
export function scheduleBlockBidDay(
  days: ReadonlyMap<string, ScheduleBidDay>,
  block: { userId: string | null | undefined; workDate: string | null | undefined; jobId: string | null | undefined },
  officeJobId: string | null,
): ScheduleBidDay | null {
  if (!officeJobId || !block.userId || !block.workDate || block.jobId !== officeJobId) return null
  const day = days.get(scheduleBidDayKey(block.userId, block.workDate))
  if (!day) return null
  return bidDayJobWords({ bids: day.labels.length, onBid: false, jobId: block.jobId, officeJobId }) ? day : null
}

/** The window's lead under its title: whose day and which. */
export function scheduleBidDayLead(who: string, dayWords: string): string {
  return `${who.trim() || 'This person'} kept these bids at clock out on ${dayWords}.`
}
