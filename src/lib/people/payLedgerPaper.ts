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
import { offsetTypeLabel } from './personLedger'
import { POSITIVE_OFFSET_TYPES } from '../partnerLedger/partnerLedgerJournal'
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
  /**
   * The charges and credits not yet taken from any pay, and the balance with them in it. Null when the paper was
   * handed no offsets or the person has none open: the paper is then the weeks alone, as it was before.
   */
  off: LedgerPaperOffReport | null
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
  /** The person's `person_offsets` rows. Those not yet taken from a week are put in line by their own date. */
  offsets?: readonly LedgerPaperOffset[]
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
  const off = args.offsets ? buildLedgerPaperOffReport({ offsets: args.offsets, from: args.from, to: args.to, owed: round2(totals.owed) }) : null

  return {
    from: args.from,
    to: args.to,
    countFrom: args.countFrom,
    weeks,
    totals: { earned: round2(totals.earned), additional: round2(totals.additional), takenOut: round2(totals.takenOut), paid: round2(totals.paid), payments: totals.payments, owed: round2(totals.owed) },
    unreported: { weeks: hoursByWeek.size, hours: unreportedHours, dollars: wage == null ? null : round2(unreportedHours * wage) },
    off: off && off.kinds.length > 0 ? off : null,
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

// ── Charges and credits that sit on no pay report (the owner's ask of 2026-12-02) ──────────────────────────────
//
// The paper above reads pay reports alone, so a back-charge, a damage or a credit shows only once it has been taken
// from a week and is that week's Less line. One that has not been taken from any pay was on no paper, while
// Payroll → Balances counted it. These kernels put it in line: by its own date between the weeks, with the kinds
// added up, and a balance that agrees with Balances. A paper handed no offsets is the weeks alone, as before.

/** A row of `person_offsets` as the paper reads it. `pay_stub_id` is set once the charge was taken from a week. */
export type LedgerPaperOffset = { id: string; type: string; amount: number; occurred_date: string; description: string | null; pay_stub_id?: string | null }

export type LedgerPaperOffLine = {
  id: string
  date: string
  type: string
  /** `Damage`, `Back-charge`, `Credit`: the kind's own name. */
  kind: string
  /** A credit adds to what the person is owed. Every other kind takes off it. */
  credit: boolean
  /** `Damage · Mar 3 · the words written on it`. */
  label: string
  /** The words as written on it, or an empty string. */
  words: string
  /** Signed as it moves what is owed: a credit is +, a charge is −. */
  amount: number
}

export type LedgerPaperOffReport = {
  /** The open charges and credits dated inside the paper's two dates, oldest first. */
  lines: LedgerPaperOffLine[]
  /** The open ones dated before the first date, as one sum. They are in `net` and `kinds`, not in `lines`. */
  broughtForward: { count: number; amount: number }
  /** One entry a kind that has any, in the order the kinds first appear: how many and their signed sum. */
  kinds: { kind: string; credit: boolean; count: number; amount: number }[]
  /** Everything open up to the last date, signed. */
  net: number
  /** What is still owed on the weeks, with `net` taken in: the figure Payroll → Balances shows for the same rows. */
  balance: number
}

/**
 * The charges and credits not yet taken from any pay, for a paper from `from` to `to`. One dated after `to` is
 * left off. One dated before `from` is carried in as a sum, because the day pay is counted from is about hours
 * and does not close a charge. Money is summed in cents.
 */
export function buildLedgerPaperOffReport(args: { offsets: readonly LedgerPaperOffset[]; from: string; to: string; owed: number }): LedgerPaperOffReport {
  const year = Number(args.to.slice(0, 4))
  const cents = (n: number) => Math.round((Number(n) || 0) * 100)
  const open = args.offsets
    .filter((o) => o.pay_stub_id == null && o.occurred_date <= args.to && Number.isFinite(o.amount) && cents(o.amount) !== 0)
    .sort((a, b) => a.occurred_date.localeCompare(b.occurred_date) || a.id.localeCompare(b.id))
  const lines: LedgerPaperOffLine[] = []
  const kinds = new Map<string, { kind: string; credit: boolean; count: number; cents: number }>()
  let netCents = 0
  let forwardCents = 0
  let forwardCount = 0
  for (const o of open) {
    const credit = POSITIVE_OFFSET_TYPES.has(o.type)
    // Signed as Balances signs it (`pendingOffsetSignedAmount`), so the two always agree.
    const signed = credit ? cents(o.amount) : -cents(o.amount)
    const kind = offsetTypeLabel(o.type)
    netCents += signed
    const k = kinds.get(kind) ?? { kind, credit, count: 0, cents: 0 }
    k.count += 1
    k.cents += signed
    kinds.set(kind, k)
    if (o.occurred_date < args.from) {
      forwardCents += signed
      forwardCount += 1
      continue
    }
    const words = (o.description ?? '').trim()
    lines.push({ id: o.id, date: o.occurred_date, type: o.type, kind, credit, label: [kind, ledgerDayWords(o.occurred_date, year), ...(words ? [words] : [])].join(' · '), words, amount: signed / 100 })
  }
  return {
    lines,
    broughtForward: { count: forwardCount, amount: forwardCents / 100 },
    kinds: [...kinds.values()].map((k) => ({ kind: k.kind, credit: k.credit, count: k.count, amount: k.cents / 100 })),
    net: netCents / 100,
    balance: (cents(args.owed) + netCents) / 100,
  }
}

export type LedgerPaperBlock = { kind: 'week'; week: LedgerPaperWeek } | { kind: 'offset'; line: LedgerPaperOffLine }

/**
 * The paper's blocks in the order a reader meets them: the weeks by their first day, and each open charge or
 * credit by its own date. One dated inside a week stands right after that week, and one dated between two weeks
 * stands between them.
 */
export function ledgerPaperSequence(weeks: readonly LedgerPaperWeek[], lines: readonly LedgerPaperOffLine[]): LedgerPaperBlock[] {
  const out: LedgerPaperBlock[] = []
  let i = 0
  for (const week of weeks) {
    while (i < lines.length && lines[i]!.date < week.periodStart) out.push({ kind: 'offset', line: lines[i++]! })
    out.push({ kind: 'week', week })
  }
  while (i < lines.length) out.push({ kind: 'offset', line: lines[i++]! })
  return out
}

/** How many of a kind are open, in words: `1 not yet taken from pay`, or for a credit `2 not yet paid`. */
export function ledgerOffKindWords(k: { kind: string; credit: boolean; count: number }): string {
  return `${k.kind}, ${k.count} ${ledgerOffMarkWords(k.credit).toLowerCase()}`
}

/** The mark on a line that sits on no pay report. A charge is taken from pay, and a credit is paid. */
export function ledgerOffMarkWords(credit: boolean): string {
  return credit ? 'Not yet paid' : 'Not yet taken from pay'
}

/** The last line of the totals box, by which way the balance stands. */
export function ledgerBalanceWords(balance: number): string {
  return balance > EPS ? 'Balance, still owed' : balance < -EPS ? 'Balance, owed back' : 'Balance, even'
}
