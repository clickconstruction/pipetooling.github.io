/**
 * The pay ledger on paper (punch list #467, step 3): one person's pay, a week at a time, for a range the office
 * picks. Each week says what was earned, every Additional and Less line that sits on it, every payment with its day
 * and how it was sent, and what is left on the week. A totals box adds it up: earned, taken out, paid, still owed.
 *
 * It replaces the Pay statement, which listed payments and so left out a week that had none, and with it a Less
 * line that closed the week by itself. Here a week is on the paper because its REPORT is in the range, whatever was
 * paid on it.
 *
 * What it shows is the person's own pay and nothing of the company's: hours, their rate, their lines and their
 * payments. A payment's memo is the office's own note and is never printed. Only how it was sent, the Cash App id
 * and "part of $500.00" for a send split across weeks are read off it.
 *
 * Pure. `src/lib/peopleDocuments/buildPayLedgerHtml.ts` draws the page.
 */

import { payDayCounts } from './payCountingStart'
import { paySourceKindFromMemo, paySourceLabel, isPaySourceKind } from './paySources'

export type LedgerPaperStub = { id: string; period_start: string; period_end: string; hours_total: number; gross_pay: number }
export type LedgerPaperPayment = { pay_stub_id: string; amount: number; paid_at: string; memo: string | null; source_kind?: string | null; source_id?: string | null }
export type LedgerPaperLess = { pay_stub_id: string; description: string | null; amount: number }
export type LedgerPaperAdditional = { pay_stub_id: string; description: string | null; line_total: number }
export type LedgerPaperDay = { workDate: string; hours: number }

export type LedgerPaperLine = {
  kind: 'earned' | 'additional' | 'less' | 'paid'
  label: string
  /** Signed as it moves what is owed: earned and additional are +, less and paid are −. */
  amount: number
}

export type LedgerPaperWeek = {
  stubId: string
  periodStart: string
  periodEnd: string
  hours: number
  lines: LedgerPaperLine[]
  /** Earned plus Additional less Less. */
  net: number
  paid: number
  /** Net less paid. Under zero the week was paid past its net. */
  left: number
  state: 'closed' | 'owed' | 'over'
}

export type LedgerPaper = {
  from: string
  to: string
  /** The day pay is counted from, when one is set. */
  countFrom: string | null
  weeks: LedgerPaperWeek[]
  totals: { earned: number; additional: number; takenOut: number; paid: number; payments: number; owed: number }
  /** Approved hours in the range on no pay report. Not in the totals. */
  unreported: { weeks: number; hours: number; dollars: number | null }
}

const round2 = (n: number) => Math.round(n * 100) / 100
const EPS = 0.005
const usd = (n: number) => `$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** `Jul 29` in the range's year, `Jul 29, 2025` in another. */
export function ledgerDayWords(ymd: string, year: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  if (!y || !m || !d) return ymd
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(y === year ? {} : { year: 'numeric' }), timeZone: 'UTC' })
}

/**
 * `Earned, 40.48 h at $16.75`. The rate is said only when it is known to be the week's rate: the person's wage on
 * file, when the hours times it is the gross within what rounding the hours to two places can move it, or else a
 * rate that gives the gross to the cent. A week at an older wage, or at two rates, says its hours alone.
 */
export function earnedLineWords(hours: number, gross: number, wage?: number | null): string {
  if (!(hours > 0)) return 'Earned'
  const h = `${hours.toLocaleString('en-US', { maximumFractionDigits: 2 })} h`
  if (wage != null && wage > 0 && Math.abs(hours * wage - gross) <= 0.05 + 0.0025 * hours) return `Earned, ${h} at ${usd(wage)}`
  const rate = round2(gross / hours)
  if (rate > 0 && Math.abs(round2(hours * rate) - gross) <= 0.011) return `Earned, ${h} at ${usd(rate)}`
  return `Earned, ${h}`
}

/**
 * How a payment was sent, read off its columns and, for a row older than the columns, its memo's first words:
 * `Cash App #D-71R7P87EO`, `Mercury`, `Apple Pay`. Nothing when neither says. A send split across weeks adds
 * `part of $500.00`. The memo's own words are never returned.
 */
export function paymentSentWords(p: Pick<LedgerPaperPayment, 'memo' | 'source_kind' | 'source_id'>): string {
  const kind = isPaySourceKind(p.source_kind) ? p.source_kind : paySourceKindFromMemo(p.memo)
  const parts: string[] = []
  if (kind) {
    const id = kind === 'cashapp' ? ((p.source_id ?? '').trim() || (/#D-[A-Z0-9]+/i.exec(p.memo ?? '')?.[0] ?? '')) : ''
    parts.push(id ? `${paySourceLabel(kind)} ${id.toUpperCase()}` : paySourceLabel(kind))
  }
  const split = /\b\d+ of \d+ from (\$[\d,]+(?:\.\d{2})?)/.exec(p.memo ?? '')
  if (split) parts.push(`part of ${split[1]}`)
  return parts.join(' · ')
}

/** The Sunday on or before a day. */
function weekStartSunday(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1))
  date.setUTCDate(date.getUTCDate() - date.getUTCDay())
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

/** A payment's calendar day, read from the first ten characters of a day-only value or in the given zone. */
export type PaidDay = (paidAtIso: string) => string

export function buildPayLedgerPaper(args: {
  stubs: readonly LedgerPaperStub[]
  payments: readonly LedgerPaperPayment[]
  less: readonly LedgerPaperLess[]
  additional: readonly LedgerPaperAdditional[]
  /** Approved days, for the hours on no report. */
  dayHours: readonly LedgerPaperDay[]
  hourlyWage: number | null
  from: string
  to: string
  countFrom: string | null
  paidDay: PaidDay
}): LedgerPaper {
  const year = Number(args.to.slice(0, 4))
  const inRange = args.stubs.filter((s) => s.period_end >= args.from && s.period_start <= args.to).sort((a, b) => a.period_start.localeCompare(b.period_start))
  const by = <T extends { pay_stub_id: string }>(rows: readonly T[]) => {
    const m = new Map<string, T[]>()
    for (const r of rows) m.set(r.pay_stub_id, [...(m.get(r.pay_stub_id) ?? []), r])
    return m
  }
  const lessBy = by(args.less)
  const addBy = by(args.additional)
  const payBy = by(args.payments)

  const totals = { earned: 0, additional: 0, takenOut: 0, paid: 0, payments: 0, owed: 0 }
  const weeks: LedgerPaperWeek[] = inRange.map((s) => {
    const gross = round2(Number(s.gross_pay) || 0)
    const hours = round2(Number(s.hours_total) || 0)
    const lines: LedgerPaperLine[] = [{ kind: 'earned', label: earnedLineWords(hours, gross, args.hourlyWage), amount: gross }]
    let additional = 0
    for (const a of addBy.get(s.id) ?? []) {
      const amount = round2(Number(a.line_total) || 0)
      if (Math.abs(amount) < EPS) continue
      additional += amount
      lines.push({ kind: 'additional', label: `Additional: ${(a.description ?? '').trim() || 'added to this week'}`, amount })
    }
    let takenOut = 0
    for (const d of lessBy.get(s.id) ?? []) {
      const amount = round2(Number(d.amount) || 0)
      if (Math.abs(amount) < EPS) continue
      takenOut += amount
      lines.push({ kind: 'less', label: `Less: ${(d.description ?? '').trim() || 'taken off this week'}`, amount: -amount })
    }
    let paid = 0
    const pays = [...(payBy.get(s.id) ?? [])].sort((a, b) => a.paid_at.localeCompare(b.paid_at))
    for (const p of pays) {
      const amount = round2(Number(p.amount) || 0)
      if (Math.abs(amount) < EPS) continue
      paid += amount
      const sent = paymentSentWords(p)
      lines.push({ kind: 'paid', label: `Paid ${ledgerDayWords(args.paidDay(p.paid_at), year)}${sent ? ` · ${sent}` : ''}`, amount: -amount })
      totals.payments += 1
    }
    const net = round2(gross + additional - takenOut)
    const left = round2(net - paid)
    totals.earned += gross
    totals.additional += additional
    totals.takenOut += takenOut
    totals.paid += paid
    totals.owed += left
    return { stubId: s.id, periodStart: s.period_start, periodEnd: s.period_end, hours, lines, net, paid: round2(paid), left, state: left > EPS ? 'owed' : left < -EPS ? 'over' : 'closed' }
  })

  // Hours on no report, inside the range and on or after the day pay is counted from.
  const hoursByWeek = new Map<string, number>()
  for (const d of args.dayHours) {
    const hours = Number(d.hours)
    if (!Number.isFinite(hours) || hours <= 0) continue
    if (d.workDate < args.from || d.workDate > args.to) continue
    if (!payDayCounts(d.workDate, args.countFrom)) continue
    if (args.stubs.some((s) => d.workDate >= s.period_start && d.workDate <= s.period_end)) continue
    const ws = weekStartSunday(d.workDate)
    hoursByWeek.set(ws, (hoursByWeek.get(ws) ?? 0) + hours)
  }
  const unreportedHours = round2([...hoursByWeek.values()].reduce((a, h) => a + h, 0))
  const wage = args.hourlyWage != null && args.hourlyWage > 0 ? args.hourlyWage : null

  return {
    from: args.from,
    to: args.to,
    countFrom: args.countFrom,
    weeks,
    totals: { earned: round2(totals.earned), additional: round2(totals.additional), takenOut: round2(totals.takenOut), paid: round2(totals.paid), payments: totals.payments, owed: round2(totals.owed) },
    unreported: { weeks: hoursByWeek.size, hours: unreportedHours, dollars: wage == null ? null : round2(unreportedHours * wage) },
  }
}

/**
 * The range the window opens on: from the day pay is counted from (or the first report, or the start of the year)
 * to today.
 */
export function defaultLedgerRange(args: { countFrom: string | null; firstPeriodStart: string | null; todayYmd: string }): { from: string; to: string } {
  const floor = args.countFrom
  const first = args.firstPeriodStart
  const from = floor != null ? (first != null && first > floor ? first : floor) : (first ?? `${args.todayYmd.slice(0, 4)}-01-01`)
  return { from: from > args.todayYmd ? args.todayYmd : from, to: args.todayYmd }
}

/** Why a typed From or To cannot be kept, or null. */
export function ledgerRangeCheck(args: { from: string; to: string; countFrom: string | null; todayYmd: string }): string | null {
  if (args.from > args.to) return 'The first day is after the last day.'
  if (args.countFrom != null && args.from < args.countFrom) return 'Pay is not counted before that day.'
  if (args.to > args.todayYmd) return 'The last day cannot be after today.'
  return null
}

/** The foot's sentence for hours on no report, or null. */
export function ledgerUnreportedWords(u: LedgerPaper['unreported']): string | null {
  if (u.weeks === 0) return null
  const hours = `${u.hours.toLocaleString('en-US', { maximumFractionDigits: 2 })} h`
  const weeks = `${u.weeks} week${u.weeks === 1 ? '' : 's'}`
  return `Hours not yet on a pay report: ${weeks}, ${hours}${u.dollars != null ? `, about ${usd(u.dollars)}` : ''}. They are not in the totals above.`
}
