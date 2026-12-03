import type { Database } from '../../types/database'
import { sendsTrackingOwed } from './lienSendTracking'

/**
 * The Chapter 53 deadline clock (v2.2645, Lien Instruments phase 4).
 *
 * Legal frame (verified against the post-HB 2237 statute):
 * - § 53.056(a-1): a SUB's notice of claim is due by the 15th day of the 2nd
 *   (residential) / 3rd (non-residential) month after each month labor or
 *   materials were provided. Original contractors send no monthly notice.
 * - § 53.052: the lien affidavit files by the 15th day of the 3rd (res) / 4th
 *   (non-res) month after the last month of the claimant's work.
 * - § 53.055: a copy of the filed affidavit is served by the 5th CALENDAR day
 *   after filing.
 * - § 53.003: a deadline on a Saturday/Sunday/legal holiday rolls to the next
 *   business day (holidays are not modeled — a holiday 15th shows the earlier,
 *   safe date).
 *
 * Honest approximation, stated in the UI: the app does not track per-month
 * billing, so the clock keys on the job's LAST work month; the recorded
 * notice's `months_covered` is what the office attests it covers.
 *
 * A property whose kind is not set dates as residential (v2.5031; the owner's call of
 * 2026-10-09): the earlier date is the safe one — a house read as commercial loses its
 * lien a month late. Only `non_residential` gets the later month, here and in the SQL
 * twins `lien_notice_deadline` / `lien_filing_deadline`; every screen still asks for the kind.
 */

export type JobLienFilingRow = Database['public']['Tables']['job_lien_filings']['Row']

function rollWeekend(d: Date): Date {
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1)
  return d
}

/** 15th of the Nth month after the furnishing month, weekend-rolled. */
export function statutoryFifteenth(furnishYmd: string, monthsAfter: number): string {
  const d = (furnishYmd ?? '').trim()
  if (!/^\d{4}-\d{2}(-\d{2})?$/.test(d)) return ''
  const base = new Date(d.slice(0, 7) + '-15T12:00:00')
  if (Number.isNaN(base.getTime())) return ''
  base.setMonth(base.getMonth() + monthsAfter)
  return rollWeekend(base).toISOString().slice(0, 10)
}

/** True when the later, commercial clock applies — only a property set `non_residential`; a blank kind is read as a house. */
export function lienCommercialClock(propertyKind: string | null | undefined): boolean {
  return (propertyKind ?? '').trim() === 'non_residential'
}

export function noticeDeadlineForMonth(furnishYmd: string, propertyKind: string): string {
  return statutoryFifteenth(furnishYmd, lienCommercialClock(propertyKind) ? 3 : 2)
}

export function filingDeadlineForMonth(furnishYmd: string, propertyKind: string): string {
  return statutoryFifteenth(furnishYmd, lienCommercialClock(propertyKind) ? 4 : 3)
}

/**
 * The § 53.057 retainage-notice deadline (v2.3753): 30 days after the
 * claimant's contract on the job was completed, terminated or abandoned
 * (§ 53.057(b) — the earlier of that and 30 days after the ORIGINAL contract
 * is terminated or abandoned; the owner's date is PR 3's fact), weekend-rolled
 * per § 53.003. '' while the contract is open. Mirrors `lien_retainage_deadline`.
 */
export const RETAINAGE_NOTICE_DAYS = 30

export function retainageDeadlineFor(contractEndedYmd: string | null | undefined): string {
  const d = (contractEndedYmd ?? '').trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return ''
  const base = new Date(d + 'T12:00:00')
  if (Number.isNaN(base.getTime())) return ''
  base.setDate(base.getDate() + RETAINAGE_NOTICE_DAYS)
  return rollWeekend(base).toISOString().slice(0, 10)
}

/**
 * § 53.158: the first anniversary of the last day the affidavit could have
 * been filed, weekend-rolled (§ 53.003). '' when the filing deadline is unknown.
 */
export function suitDeadlineFor(filingDeadlineYmd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(filingDeadlineYmd ?? '')
  if (!m) return ''
  const base = new Date(`${Number(m[1]) + 1}-${m[2]}-${m[3]}T12:00:00`)
  if (Number.isNaN(base.getTime())) return ''
  return rollWeekend(base).toISOString().slice(0, 10)
}

/** How far ahead of the § 53.158 deadline counsel is named — the strip's *counsel by* and the Dashboard's suit watch share it (v2.3781). */
export const LIEN_SUIT_COUNSEL_LEAD_DAYS = 90

/** 5th calendar day after filing (§ 53.055), weekend-rolled per § 53.003. */
export function serveDueForFiling(filedYmd: string): string {
  const d = (filedYmd ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return ''
  const base = new Date(d + 'T12:00:00')
  if (Number.isNaN(base.getTime())) return ''
  base.setDate(base.getDate() + 5)
  return rollWeekend(base).toISOString().slice(0, 10)
}

export type JobLienClock = {
  /** 'YYYY-MM' the clock keys on (the job's last work month) — '' when unknown. */
  workMonth: string
  /** '' for original contractors (no monthly notice) or when unknown. */
  noticeDeadline: string
  filingDeadline: string
}

export function computeJobLienClock(params: {
  lastWorkYmd: string | null | undefined
  propertyKind: string
  isSub: boolean
}): JobLienClock {
  const d = (params.lastWorkYmd ?? '').trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return { workMonth: '', noticeDeadline: '', filingDeadline: '' }
  return {
    workMonth: d.slice(0, 7),
    noticeDeadline: params.isSub ? noticeDeadlineForMonth(d, params.propertyKind) : '',
    filingDeadline: filingDeadlineForMonth(d, params.propertyKind),
  }
}

// ---------- company-wide watch assessment ----------

export function liveFilings(rows: JobLienFilingRow[]): JobLienFilingRow[] {
  return rows.filter((r) => r.voided_at == null)
}

/**
 * A release row the county has recorded: its `filed_at` holds the county's day. A release saved with no county day is
 * a paper still to record, and the lien stands until it is (v2.9213, finding 831: the suit watch, the billed clocks and
 * the Legal packet each took any release row as a release).
 */
export function isRecordedRelease(f: { kind: string; filed_at?: string | null }): boolean {
  return f.kind === 'release_of_record' && Boolean(f.filed_at)
}

export type LienWatchJob = {
  id: string
  isSub: boolean
  lastWorkYmd: string | null
  openBalance: number
  propertyKind: string
}

export type LienWatchResult = {
  /** Sub jobs whose work-month notice window is open and closing, no notice recorded. */
  noticeDue: { jobId: string; deadline: string; openBalance: number }[]
  /** Noticed (or original-contractor) unpaid jobs whose filing window is closing. */
  filingDue: { jobId: string; deadline: string; openBalance: number }[]
  /** Filed affidavits not yet served — due (or overdue). */
  serveDue: { jobId: string; filingId: string; serveDue: string }[]
  /** Filed, unreleased, unpaid liens whose year to sue (§ 53.158) ends inside the counsel lead — or has run out (v2.3781). */
  suitDue: { jobId: string; filingId: string; suitDate: string; daysLeft: number; openBalance: number }[]
  /** Recorded notices whose certified or courier send has no tracking number yet (v2.4119). */
  trackingOwed: { jobId: string; filingId: string; recipients: string[]; sentOn: string }[]
}

export const LIEN_WATCH_MIN_OPEN_BALANCE = 500
export const LIEN_NOTICE_WATCH_WINDOW_DAYS = 14
export const LIEN_FILING_WATCH_WINDOW_DAYS = 21

function ymdAddDays(ymd: string, days: number): string {
  const base = new Date(ymd + 'T12:00:00')
  base.setDate(base.getDate() + days)
  return base.toISOString().slice(0, 10)
}

export function assessLienWatch(
  jobs: LienWatchJob[],
  filings: JobLienFilingRow[],
  todayYmd: string,
): LienWatchResult {
  const live = liveFilings(filings)
  const byJob = new Map<string, JobLienFilingRow[]>()
  for (const f of live) {
    const list = byJob.get(f.job_id)
    if (list) list.push(f)
    else byJob.set(f.job_id, [f])
  }
  const noticeDue: LienWatchResult['noticeDue'] = []
  const filingDue: LienWatchResult['filingDue'] = []
  for (const j of jobs) {
    if (j.openBalance < LIEN_WATCH_MIN_OPEN_BALANCE) continue
    const clock = computeJobLienClock({ lastWorkYmd: j.lastWorkYmd, propertyKind: j.propertyKind, isSub: j.isSub })
    if (!clock.workMonth) continue
    const jobFilings = byJob.get(j.id) ?? []
    const noticeCoveringMonth = jobFilings.some(
      (f) => f.kind === 'notice_53_056' && (f.months_covered ?? []).includes(clock.workMonth),
    )
    const anyAffidavit = jobFilings.some((f) => f.kind === 'affidavit')
    if (j.isSub && clock.noticeDeadline && !noticeCoveringMonth) {
      // Actionable while the window is open; a missed window is dropped (can't fix).
      if (todayYmd <= clock.noticeDeadline && clock.noticeDeadline <= ymdAddDays(todayYmd, LIEN_NOTICE_WATCH_WINDOW_DAYS)) {
        noticeDue.push({ jobId: j.id, deadline: clock.noticeDeadline, openBalance: j.openBalance })
      }
    }
    const noticeSatisfied = !j.isSub || noticeCoveringMonth
    if (noticeSatisfied && !anyAffidavit && clock.filingDeadline) {
      if (todayYmd <= clock.filingDeadline && clock.filingDeadline <= ymdAddDays(todayYmd, LIEN_FILING_WATCH_WINDOW_DAYS)) {
        filingDue.push({ jobId: j.id, deadline: clock.filingDeadline, openBalance: j.openBalance })
      }
    }
  }
  // The tail (v2.3781): a filed affidavit, no release of record, money still open — the year runs from the last day the affidavit could file.
  const suitDue: LienWatchResult['suitDue'] = []
  for (const j of jobs) {
    if (j.openBalance < LIEN_WATCH_MIN_OPEN_BALANCE) continue
    const jobFilings = byJob.get(j.id) ?? []
    const filed = jobFilings.filter((f) => f.kind === 'affidavit' && f.filed_at).sort((a, b) => (a.filed_at ?? '').localeCompare(b.filed_at ?? ''))[0]
    // A release the county has not recorded yet stops no clock (v2.9213, finding 831): the lien stands, so the suit day still runs.
    if (!filed || jobFilings.some(isRecordedRelease)) continue
    const clock = computeJobLienClock({ lastWorkYmd: j.lastWorkYmd, propertyKind: j.propertyKind, isSub: j.isSub })
    const suitDate = suitDeadlineFor(clock.filingDeadline)
    if (!suitDate) continue
    const daysLeft = Math.round((new Date(suitDate + 'T12:00:00').getTime() - new Date(todayYmd + 'T12:00:00').getTime()) / 86_400_000)
    if (daysLeft <= LIEN_SUIT_COUNSEL_LEAD_DAYS) suitDue.push({ jobId: j.id, filingId: filed.id, suitDate, daysLeft, openBalance: j.openBalance })
  }
  const serveDue: LienWatchResult['serveDue'] = []
  for (const f of live) {
    if (f.kind !== 'affidavit' || !f.filed_at || f.served_at || !f.serve_due) continue
    // Show from 3 days out and keep showing until served (missing service has remedies).
    if (f.serve_due <= ymdAddDays(todayYmd, 3)) {
      serveDue.push({ jobId: f.job_id, filingId: f.id, serveDue: f.serve_due })
    }
  }
  // Proof of service owed (v2.4119): a recorded notice whose certified or courier send has no number yet.
  const trackingOwed: LienWatchResult['trackingOwed'] = []
  for (const f of live) {
    if (f.kind !== 'notice_53_056' && f.kind !== 'retainage_53_057') continue
    const owed = sendsTrackingOwed(f.sends)
    if (owed.length === 0) continue
    trackingOwed.push({ jobId: f.job_id, filingId: f.id, recipients: owed.map((o) => o.recipient), sentOn: owed[0]?.sent_on ?? '' })
  }
  return { noticeDue, filingDue, serveDue, suitDue, trackingOwed }
}
