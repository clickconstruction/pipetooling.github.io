import { BID_DAY_COLORS } from '../clock/bidDay'
import { bidDayDidWord, bidDayJobWords, bidDayTypedNote, type BidDayLabelKind, type BidLabelName } from '../clock/bidDayLabels'

/**
 * The week's office-job row on My time, reading as its bids (punch list #469).
 *
 * The week's detail is one row a job for the whole week, opened to the notes typed that week with hours a note.
 * The person's answers of 2026-12-03: the office job's row says 'Bids · 7' when any of its days kept a list, and
 * counts the bids of those days. Opened, it draws one line of labels above the notes. A label carries no hours:
 * how a day's hours fall on its bids is punch list #475's question, and this row does not answer it.
 *
 * It changes what the row says and nothing about where the hours are costed.
 */

/** One row of `bid_day_entries`, with its day. */
export type WeekKeptRow = {
  workDate: string
  bidId: string
  state: 'kept' | 'off'
  source: 'app' | 'person'
  seenSeconds: number | null
  /** Tab keys, the most time first. */
  tabs: readonly string[]
  changes: number
}

export type WeekBidLabel = {
  bidId: string
  number: string
  name: string
  /** Shown beside the name when the bid opened a job: 'J1007'. */
  jobLabel: string | null
  kind: BidDayLabelKind
  /** What was done, in a word or two: 'priced', 'follow-up', 'added'. */
  did: string
  color: string
}

export type WeekOfficeRowBids = {
  /** The office job, whose row this is. */
  jobId: string
  /** 'Bids · 7', in the job's place. */
  label: string
  /** One a bid, the changed ones first and the most work first. */
  labels: WeekBidLabel[]
}

const KIND_RANK: Record<BidDayLabelKind, number> = { changed: 0, opened: 1, added: 2 }

export function weekOfficeRowBids(input: {
  officeJobId: string | null
  /** The week's sessions, with the day and the job of each. */
  sessions: ReadonlyArray<{ work_date: string; job_ledger_id: string | null }>
  /** The person's kept rows. Rows of other days are left out here. */
  kept: readonly WeekKeptRow[]
  weekStart: string
  weekEnd: string
  nameOf: (bidId: string) => BidLabelName
}): WeekOfficeRowBids | null {
  const { officeJobId, weekStart, weekEnd } = input
  if (!officeJobId) return null
  const days = new Set<string>()
  for (const s of input.sessions) {
    if (s.job_ledger_id === officeJobId && s.work_date >= weekStart && s.work_date <= weekEnd) days.add(s.work_date)
  }
  if (days.size === 0) return null

  type Sum = { bidId: string; app: boolean; changes: number; seconds: number; tabs: string[]; tabsSeconds: number }
  const byBid = new Map<string, Sum>()
  for (const r of input.kept) {
    if (r.state !== 'kept' || !r.bidId || !days.has(r.workDate)) continue
    const sum = byBid.get(r.bidId) ?? { bidId: r.bidId, app: false, changes: 0, seconds: 0, tabs: [], tabsSeconds: -1 }
    const seconds = Math.max(0, r.seenSeconds ?? 0)
    if (r.source === 'app') sum.app = true
    sum.changes += Math.max(0, r.changes)
    sum.seconds += seconds
    // What was done reads from the day that gave the bid the most time.
    if (r.tabs.length > 0 && seconds > sum.tabsSeconds) {
      sum.tabs = [...r.tabs]
      sum.tabsSeconds = seconds
    }
    byBid.set(r.bidId, sum)
  }
  if (byBid.size === 0) return null

  const sums = [...byBid.values()].map((s) => {
    const kind: BidDayLabelKind = !s.app ? 'added' : s.changes > 0 ? 'changed' : 'opened'
    return { ...s, kind, name: input.nameOf(s.bidId) }
  })
  sums.sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || b.seconds - a.seconds || a.name.number.localeCompare(b.name.number) || a.bidId.localeCompare(b.bidId))
  const labels: WeekBidLabel[] = sums.map((s, i) => ({
    bidId: s.bidId,
    number: s.name.number,
    name: s.name.name,
    jobLabel: s.name.jobLabel ?? null,
    kind: s.kind,
    did: bidDayDidWord(s.kind, s.tabs),
    color: BID_DAY_COLORS[i % BID_DAY_COLORS.length] ?? BID_DAY_COLORS[0],
  }))
  const label = bidDayJobWords({ bids: labels.length, onBid: false, jobId: officeJobId, officeJobId })
  return label ? { jobId: officeJobId, label, labels } : null
}

export const WEEK_NOTE_UNSPECIFIED = 'Unspecified'

/**
 * The row's notes without the list a clock out wrote into them before v2.9158. Notes that read the same once the
 * list is left out are one line, with their hours added. `listNames` are the week's bids as the list named them.
 */
export function weekRowTypedNotes(children: ReadonlyArray<{ notes: string; seconds: number }>, listNames: readonly string[]): Array<{ notes: string; seconds: number }> {
  const byNote = new Map<string, number>()
  for (const c of children) {
    const typed = c.notes === WEEK_NOTE_UNSPECIFIED ? '' : bidDayTypedNote(c.notes, listNames)
    const key = typed || WEEK_NOTE_UNSPECIFIED
    byNote.set(key, (byNote.get(key) ?? 0) + c.seconds)
  }
  return [...byNote.entries()].map(([notes, seconds]) => ({ notes, seconds })).sort((a, b) => b.seconds - a.seconds)
}
