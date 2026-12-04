/**
 * People → Overhead: a day's office hours that were split onto bids show under those bids (punch list #475, the
 * person's answer P7). Pure.
 *
 * `list_bid_hours` answers, a person a day a bid, the office hours the split gave that bid. Overhead already draws
 * that time as office labor, on the person's office sessions. This moves it: the person's office lines of the day
 * give up the split's hours, and one line a bid takes them, in the bid bucket, at the dollars they were costed at.
 *
 * What does not change. The day's total, its hours and the pool: office labor goes down by exactly what bid labor
 * goes up. So no overhead rate moves, and nothing that reads the pool's total needs this.
 *
 * Held to what Overhead holds. Overhead reads sessions on the office job, and the split also counts sessions on no
 * job. So a split can ask for more than the person's office lines of that day hold. The move is then cut to what
 * they hold, each bid by its share.
 *
 * Whose line it is. A line names its session and not its login, so the page hands over which login each session
 * is (`splitSessionRead` says which sessions to ask for). A line whose session is not in that map stays as it was.
 */
import type { BidHoursRow } from './bids/bidHours'
import type { OverheadDailyBuildResult, OverheadDayAggregate, OverheadSessionDetailLine } from './overheadDailyLabor'
import type { OverheadPoolTrend } from './overheadPoolTrend'
import type { ManHoursEntry } from './manHours/manHoursByPeriod'

/** What a moved line says of itself, where a session's line says its notes. */
export const OVERHEAD_BID_SPLIT_NOTE = 'Split from the office day'

/** A moved line's id starts with this, since it stands for no session. */
const SPLIT_LINE_ID = 'split:'

/** True for a line the move made: office hours of a day shown under a bid, and not a clock session. */
export function isOverheadSplitLine(l: { sessionId?: string | null; id?: string | null }): boolean {
  return (l.sessionId ?? l.id ?? '').startsWith(SPLIT_LINE_ID)
}

/** Hours under this are dust left by the arithmetic, and no line is kept for them. */
const DUST_HOURS = 1e-9

type Want = { bidId: string; seconds: number }

/** The split's seconds, a person a day: `userId|ymd` → the bids and what each took. */
function wantsByPersonDay(split: ReadonlyArray<BidHoursRow>): Map<string, Want[]> {
  const out = new Map<string, Map<string, number>>()
  for (const r of split) {
    if (r.kind !== 'split' || !r.userId || !(r.seconds > 0)) continue
    const key = `${r.userId}|${r.workDate}`
    const byBid = out.get(key) ?? new Map<string, number>()
    out.set(key, byBid)
    byBid.set(r.bidId, (byBid.get(r.bidId) ?? 0) + r.seconds)
  }
  const flat = new Map<string, Want[]>()
  for (const [key, byBid] of out) {
    flat.set(key, [...byBid.entries()].map(([bidId, seconds]) => ({ bidId, seconds })).sort((a, b) => a.bidId.localeCompare(b.bidId)))
  }
  return flat
}

/**
 * The sessions whose logins the move needs: those of the split's people, from the split's first day on. Null where
 * the split names nobody, so the page makes no read.
 */
export function splitSessionRead(split: ReadonlyArray<BidHoursRow>): { userIds: string[]; fromYmd: string } | null {
  const rows = split.filter((r) => r.kind === 'split' && r.userId && r.seconds > 0)
  if (rows.length === 0) return null
  return {
    userIds: [...new Set(rows.map((r) => r.userId as string))].sort(),
    fromYmd: rows.reduce((min, r) => (r.workDate < min ? r.workDate : min), rows[0]!.workDate),
  }
}

/**
 * One day's lines with the split moved under its bids, and the dollars that moved. Lines of people with no split
 * that day come back as they were.
 */
export function moveSplitInDay(
  workDate: string,
  lines: ReadonlyArray<OverheadSessionDetailLine>,
  wants: ReadonlyMap<string, Want[]>,
  userIdBySession: ReadonlyMap<string, string>,
): { lines: OverheadSessionDetailLine[]; movedUsd: number; moved: boolean } {
  const userOf = (l: OverheadSessionDetailLine): string | undefined => (l.bucket === 'office' ? userIdBySession.get(l.sessionId) : undefined)
  const moving = [...new Set(lines.map(userOf).filter((u): u is string => !!u && wants.has(`${u}|${workDate}`)))].sort()
  if (moving.length === 0) return { lines: [...lines], movedUsd: 0, moved: false }

  const added: OverheadSessionDetailLine[] = []
  let movedUsd = 0
  // What each moving person's office lines give up, as a share of each line.
  const shareOf = new Map<string, number>()
  for (const userId of moving) {
    const office = lines.filter((l) => userOf(l) === userId)
    const officeHours = office.reduce((s, l) => s + l.hours, 0)
    const want = wants.get(`${userId}|${workDate}`) ?? []
    const wantHours = want.reduce((s, w) => s + w.seconds, 0) / 3600
    if (!(officeHours > 0) || !(wantHours > 0)) continue
    const movedHours = Math.min(officeHours, wantHours)
    const share = movedHours / officeHours
    shareOf.set(userId, share)
    const usd = office.reduce((s, l) => s + l.laborUsd, 0) * share
    movedUsd += usd
    const missingWage = office.some((l) => l.missingWage)
    for (const w of want) {
      const part = w.seconds / 3600 / wantHours
      const hours = movedHours * part
      if (!(hours > DUST_HOURS)) continue
      added.push({
        sessionId: `${SPLIT_LINE_ID}${userId}:${workDate}:${w.bidId}`,
        workDate,
        userName: office[0]?.userName ?? 'Unknown',
        bucket: 'bid',
        hours,
        laborUsd: usd * part,
        missingWage,
        jobLedgerId: null,
        bidId: w.bidId,
        notes: OVERHEAD_BID_SPLIT_NOTE,
        approved: office.every((l) => l.approved !== false),
        wageUsdPerHour: missingWage ? null : usd / movedHours,
      })
    }
  }
  const kept: OverheadSessionDetailLine[] = []
  for (const l of lines) {
    const userId = userOf(l)
    const share = userId ? shareOf.get(userId) : undefined
    if (share == null) {
      kept.push(l)
      continue
    }
    const hours = l.hours * (1 - share)
    if (!(hours > DUST_HOURS)) continue
    kept.push({ ...l, hours, laborUsd: l.laborUsd * (1 - share) })
  }
  // Hours can move with no dollars, for a person with no wage on file: `moved` says a line changed either way.
  return { lines: [...kept, ...added], movedUsd, moved: shareOf.size > 0 }
}

/** Lines of many days with the split moved under its bids, and the dollars that moved on each day. */
export function moveSplitInLines(
  lines: ReadonlyArray<OverheadSessionDetailLine>,
  split: ReadonlyArray<BidHoursRow>,
  userIdBySession: ReadonlyMap<string, string>,
): { lines: OverheadSessionDetailLine[]; movedUsdByDay: Map<string, number> } {
  const wants = wantsByPersonDay(split)
  const movedUsdByDay = new Map<string, number>()
  if (wants.size === 0 || userIdBySession.size === 0) return { lines: [...lines], movedUsdByDay }
  const byDay = new Map<string, OverheadSessionDetailLine[]>()
  for (const l of lines) {
    const day = byDay.get(l.workDate) ?? []
    byDay.set(l.workDate, day)
    day.push(l)
  }
  const out: OverheadSessionDetailLine[] = []
  for (const [workDate, dayLines] of byDay) {
    const moved = moveSplitInDay(workDate, dayLines, wants, userIdBySession)
    out.push(...moved.lines)
    if (moved.movedUsd !== 0) movedUsdByDay.set(workDate, moved.movedUsd)
  }
  return { lines: out, movedUsdByDay }
}

/**
 * Overhead's labor with every split moved under its bids. The same days come back, each with the same total and
 * the same hours: only the office and bid columns and the lines behind them change.
 */
export function moveSplitOntoBids(
  labor: OverheadDailyBuildResult,
  split: ReadonlyArray<BidHoursRow>,
  userIdBySession: ReadonlyMap<string, string>,
): OverheadDailyBuildResult {
  const wants = wantsByPersonDay(split)
  if (wants.size === 0 || userIdBySession.size === 0) return labor
  const movedByDay = new Map<string, number>()
  const detailByDay = new Map<string, OverheadSessionDetailLine[]>()
  let anyMoved = false
  for (const [workDate, lines] of labor.detailByDay) {
    const moved = moveSplitInDay(workDate, lines, wants, userIdBySession)
    detailByDay.set(workDate, moved.lines)
    anyMoved = anyMoved || moved.moved
    if (moved.movedUsd !== 0) movedByDay.set(workDate, moved.movedUsd)
  }
  if (!anyMoved) return labor
  const byDay: OverheadDayAggregate[] = labor.byDay.map((d) => {
    const usd = movedByDay.get(d.work_date) ?? 0
    return usd === 0 ? d : { ...d, officeLaborUsd: d.officeLaborUsd - usd, bidLaborUsd: d.bidLaborUsd + usd }
  })
  return { byDay, detailByDay }
}

/**
 * The pool's trend with the moved dollars under bid labor: each day's office and bid parts, and the window's two
 * totals. A day's total, the trailing average and the direction are the pool's, and stay.
 */
export function moveSplitInPoolTrend(trend: OverheadPoolTrend, movedUsdByDay: ReadonlyMap<string, number>): OverheadPoolTrend {
  if (movedUsdByDay.size === 0) return trend
  let moved = 0
  const days = trend.days.map((d) => {
    // Never more than the day's office labor, so a bar's part cannot go under zero.
    const usd = Math.min(movedUsdByDay.get(d.ymd) ?? 0, d.officeLaborUsd)
    if (!(usd > 0)) return d
    moved += usd
    return { ...d, officeLaborUsd: d.officeLaborUsd - usd, bidLaborUsd: d.bidLaborUsd + usd }
  })
  if (moved === 0) return trend
  return { ...trend, days, totals: { ...trend.totals, officeLaborUsd: trend.totals.officeLaborUsd - moved, bidLaborUsd: trend.totals.bidLaborUsd + moved } }
}

/**
 * The Man hours card's entries with the split moved to the bid side. Each office entry of a person's day gives up
 * the same share of its hours, and a bid entry takes them with the office entry's own waiting mark. So a period's
 * total, its waiting hours and its office share stay, and its office and bid hours agree with the week table's.
 * Time on no job stays where it is, as on the week table, which does not hold it.
 */
export function moveSplitInManHours(entries: ReadonlyArray<ManHoursEntry>, split: ReadonlyArray<BidHoursRow>): ManHoursEntry[] {
  const wants = wantsByPersonDay(split)
  if (wants.size === 0) return [...entries]
  const officeHours = new Map<string, number>()
  for (const e of entries) {
    const key = `${e.userId}|${e.workDate}`
    if (e.side === 'office' && wants.has(key)) officeHours.set(key, (officeHours.get(key) ?? 0) + e.hours)
  }
  if (officeHours.size === 0) return [...entries]
  const out: ManHoursEntry[] = []
  for (const e of entries) {
    const key = `${e.userId}|${e.workDate}`
    const held = e.side === 'office' ? officeHours.get(key) : undefined
    if (!held || !(held > 0)) {
      out.push(e)
      continue
    }
    const wantHours = (wants.get(key) ?? []).reduce((sum, w) => sum + w.seconds, 0) / 3600
    const share = Math.min(held, wantHours) / held
    const moved = e.hours * share
    if (e.hours - moved > DUST_HOURS) out.push({ ...e, hours: e.hours - moved })
    if (moved > DUST_HOURS) out.push({ ...e, side: 'bid', hours: moved })
  }
  return out
}
