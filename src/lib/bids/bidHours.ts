/**
 * A bid's hours, a person a day (punch list #475): what `list_bid_hours` answers, read and added up. Pure.
 *
 * The read answers two kinds of row. `split` is a day's office hours shared over the bids the person kept that day:
 * the bid being changed keeps the clock, and a bid added by hand takes the time the person said. `clocked` is the
 * hours clocked straight onto the bid. Both are hours and never dollars. A page that may read wages works its own
 * dollars out of them.
 *
 * A `split` row on a day kept before the times of day were kept (2 Dec 2026) holds seen time only, and its `basis`
 * says so.
 */

export type BidHoursKind = 'split' | 'clocked'
export type BidHoursBasis = 'timed' | 'seen_only' | 'clocked'

export type BidHoursRow = {
  kind: BidHoursKind
  bidId: string
  /** The person's login, where the roster knows one. */
  userId: string | null
  personId: string | null
  personName: string
  /** The company day, `YYYY-MM-DD`. */
  workDate: string
  seconds: number
  basis: BidHoursBasis
}

/** The most bids one call of the read takes. */
export const BID_HOURS_BIDS_A_CALL = 500

/** What an older day's hours say of themselves. */
export const BID_HOURS_SEEN_ONLY_WORDS = 'seen time only before 2 Dec 2026'

const YMD = /^\d{4}-\d{2}-\d{2}$/

function text(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

/** The read's rows, with anything that is not a row of hours left out. */
export function readBidHours(data: unknown): BidHoursRow[] {
  if (!Array.isArray(data)) return []
  const out: BidHoursRow[] = []
  for (const raw of data) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Record<string, unknown>
    const kind = r.kind === 'split' || r.kind === 'clocked' ? r.kind : null
    const bidId = text(r.bid_id)
    const workDate = text(r.work_date).slice(0, 10)
    const seconds = typeof r.seconds === 'number' ? r.seconds : Number(r.seconds)
    if (!kind || !bidId || !YMD.test(workDate) || !Number.isFinite(seconds) || seconds <= 0) continue
    const basis: BidHoursBasis = kind === 'clocked' ? 'clocked' : r.basis === 'seen_only' ? 'seen_only' : 'timed'
    out.push({
      kind,
      bidId,
      userId: text(r.user_id) || null,
      personId: text(r.person_id) || null,
      personName: text(r.person_name).trim() || 'Someone',
      workDate,
      seconds,
      basis,
    })
  }
  return out
}

/** The ids to ask for, a call at a time: no id twice and no more than a call takes. */
export function bidHoursCalls(bidIds: ReadonlyArray<string>, size: number = BID_HOURS_BIDS_A_CALL): string[][] {
  const ids = [...new Set(bidIds.filter(Boolean))]
  const out: string[][] = []
  for (let i = 0; i < ids.length; i += Math.max(1, size)) out.push(ids.slice(i, i + Math.max(1, size)))
  return out
}

/** Hours to the minute: '3 h 32 min', '45 min', '2 h', and 'under a minute' for less. */
export function bidHoursWords(seconds: number): string {
  if (!(seconds > 0)) return '0 min'
  if (seconds < 30) return 'under a minute'
  const total = Math.max(1, Math.round(seconds / 60))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

export type BidHoursPerson = {
  /** The roster id, else the login, else the name: one key a person. */
  key: string
  personName: string
  personId: string | null
  userId: string | null
  splitSeconds: number
  clockedSeconds: number
  seconds: number
}

export type BidHoursSummary = {
  bidId: string
  splitSeconds: number
  clockedSeconds: number
  seconds: number
  /** Person-days of the split that hold seen time only. */
  seenOnlyDays: number
  people: BidHoursPerson[]
}

/** One key a person, however the row knows them. */
export function bidHoursPersonKey(r: Pick<BidHoursRow, 'personId' | 'userId' | 'personName'>): string {
  return r.personId ? `p:${r.personId}` : r.userId ? `u:${r.userId}` : `n:${r.personName}`
}

/** A bid's hours added up, with its people in order of the most hours. */
export function bidHoursByBid(rows: ReadonlyArray<BidHoursRow>): Map<string, BidHoursSummary> {
  const out = new Map<string, BidHoursSummary>()
  const people = new Map<string, Map<string, BidHoursPerson>>()
  const seenOnly = new Map<string, Set<string>>()
  for (const r of rows) {
    const sum = out.get(r.bidId) ?? { bidId: r.bidId, splitSeconds: 0, clockedSeconds: 0, seconds: 0, seenOnlyDays: 0, people: [] }
    out.set(r.bidId, sum)
    const byPerson = people.get(r.bidId) ?? new Map<string, BidHoursPerson>()
    people.set(r.bidId, byPerson)
    const key = bidHoursPersonKey(r)
    const p = byPerson.get(key) ?? { key, personName: r.personName, personId: r.personId, userId: r.userId, splitSeconds: 0, clockedSeconds: 0, seconds: 0 }
    byPerson.set(key, p)
    if (r.kind === 'split') {
      sum.splitSeconds += r.seconds
      p.splitSeconds += r.seconds
      if (r.basis === 'seen_only') {
        const days = seenOnly.get(r.bidId) ?? new Set<string>()
        seenOnly.set(r.bidId, days)
        days.add(`${key}|${r.workDate}`)
      }
    } else {
      sum.clockedSeconds += r.seconds
      p.clockedSeconds += r.seconds
    }
    sum.seconds += r.seconds
    p.seconds += r.seconds
  }
  for (const [bidId, sum] of out) {
    sum.seenOnlyDays = seenOnly.get(bidId)?.size ?? 0
    sum.people = [...(people.get(bidId)?.values() ?? [])].sort((a, b) => b.seconds - a.seconds || a.personName.localeCompare(b.personName))
  }
  return out
}

/** The line under a bid's hours when some of its days are older ones: '2 days are seen time only before 2 Dec 2026'. */
export function bidHoursSeenOnlyLine(days: number): string {
  if (!(days > 0)) return ''
  return days === 1 ? `1 day is ${BID_HOURS_SEEN_ONLY_WORDS}` : `${days.toLocaleString('en-US')} days are ${BID_HOURS_SEEN_ONLY_WORDS}`
}

/**
 * The dollars of a bid's split hours, for a reader who reads wages: each person's hours at the rate those hours were
 * paid at (the person's answer P8). `rateOf` answers that rate, or null where the reader reads none.
 */
export function bidSplitCost(rows: ReadonlyArray<BidHoursRow>, rateOf: (r: BidHoursRow) => number | null | undefined): number {
  let usd = 0
  for (const r of rows) {
    if (r.kind !== 'split') continue
    const rate = rateOf(r)
    if (typeof rate === 'number' && Number.isFinite(rate)) usd += (r.seconds / 3600) * rate
  }
  return usd
}

/**
 * What the Labor tab's *Bid labor recorded* line says after its hours, where some of them were split from office
 * days: '2.5 h of it split from office days', with the older days' line after it. '' where none was.
 */
export function bidLaborRecordedNote(splitHours: number | null | undefined, seenOnlyDays: number | null | undefined): string {
  if (!(splitHours != null && splitHours > 0)) return ''
  const split = `${splitHours.toLocaleString('en-US', { maximumFractionDigits: 1 })} h of it split from office days`
  const older = bidHoursSeenOnlyLine(seenOnlyDays ?? 0)
  return older ? `${split}, ${older}` : split
}
