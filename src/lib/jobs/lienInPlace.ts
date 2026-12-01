/**
 * Every lien on record, sorted into where it stands after it is filed (v2.9141; the owner's words of 2026-12-01 on the
 * Board's last bin, *Use "lien in place"*, then *I want a section below that for "Paid awaiting release" … and then
 * below that … a section called lien released and this should all be a part of that greater flow chart with arrows
 * going to them*, and on the drawing, *please build it right now*).
 *
 * The Board's last bin held a lien for the thirty days after the desk marked it filed, so two chips stood beside ten
 * filed liens on Payoffs. This kernel reads the liens Payoffs reads, every filed affidavit on record that is not
 * voided (`lienPayoffPlaces` over `readLienPayoffFacts`), and asks Payoffs' own rule where each one stands
 * (`lienPayoffStep`), so the Board and Payoffs cannot count differently:
 *
 * - **in place**: money is still owed (`money`). It carries its suit day, § 53.158, a year from the last day the
 *   affidavit could have been filed (`suitDeadlineFor`). The days left show on its chip from ninety days, amber, and
 *   are red from thirty.
 * - **lapsed**: still owed and the suit day has passed. A closed end. It stays until someone records a decision.
 * - **paid awaiting release**: paid, and the county has recorded no release (`bank`, `release`, `county`).
 * - **released**: the county recorded the release (`done`). Kept ninety days from that day.
 *
 * The suit day hangs on the job's filing deadline, which the desk reads only for a job still in its affidavit rows.
 * Where it does not read, the lien stands in place with no day and no colour. The kernel never guesses one.
 *
 * Pure: Payoffs' rows and a filing deadline by job in, the four lists out.
 */
import { daysBetweenYmd, formatYmdMonthDay } from './billedExpectedPay'
import { LIEN_SUIT_COUNSEL_LEAD_DAYS, suitDeadlineFor } from './lienDeadlines'
import type { LienPayoffRow } from './lienPayoff'

export type LienFlowBin = 'in_place' | 'paid' | 'released' | 'lapsed'

/** Counsel is due, and a chip says its days left, from this many days before the suit day. */
export const LIEN_SUIT_AMBER_DAYS = LIEN_SUIT_COUNSEL_LEAD_DAYS
/** A chip is red from this many days before the suit day. */
export const LIEN_SUIT_RED_DAYS = 30
/** A released lien stays on the Board this many days after the county recorded its release. */
export const LIEN_RELEASED_KEEP_DAYS = 90

export type LienFlowLien = {
  affidavitId: string
  jobId: string
  jobNumber: string
  bin: LienFlowBin
  /** The suit day (YYYY-MM-DD) of a lien in place or lapsed; null when the job's filing deadline does not read. */
  suitYmd: string | null
  /** Whole days to the suit day, negative once past; null with no suit day. */
  daysLeft: number | null
  tone: 'red' | 'amber' | 'quiet'
  /** The words after the job's number on the chip; '' when the number says it all. */
  note: string
  /** What the job's sent bills still owe. */
  open: number
}

export type LienFlow = {
  inPlace: LienFlowLien[]
  paid: LienFlowLien[]
  released: LienFlowLien[]
  lapsed: LienFlowLien[]
  /** Released liens older than the ninety days, left off the Board. */
  releasedOlder: number
  /** The line under *Lien in place*: the soonest suit day and how many liens counsel is due on. '' with no suit day. */
  inPlaceFoot: string
  /** The line under *Lien released*; '' with none. */
  releasedFoot: string
}

/**
 * A suit day as the line under *Lien in place* says it (v2.9145, finding 765): with its year whenever that is not this
 * year. The line read *Next suit day Dec 15* for a day a year off, which reads as two weeks off.
 */
export function suitDayWords(suitYmd: string, todayYmd: string): string {
  const year = suitYmd.slice(0, 4)
  return year && year !== todayYmd.slice(0, 4) ? `${formatYmdMonthDay(suitYmd)}, ${year}` : formatYmdMonthDay(suitYmd)
}

const daysWords = (n: number): string => (n === 0 ? 'today' : `${n} ${n === 1 ? 'day' : 'days'}`)

function paidNote(row: Pick<LienPayoffRow, 'step'>): string {
  switch (row.step.step) {
    case 'bank':
      return 'at the bank'
    case 'county':
      return 'at the county'
    default:
      return 'release owed'
  }
}

/** Where every lien on record stands. One lien a job a list: a job with two filed liens keeps the one with the soonest day. */
export function lienFlowOf(rows: ReadonlyArray<LienPayoffRow>, opts: { todayYmd: string; /** The last day the job's affidavit could have been filed, or nothing when the desk does not read one. */ filingDeadline: (jobId: string) => string | null | undefined }): LienFlow {
  const inPlace: LienFlowLien[] = []
  const paid: LienFlowLien[] = []
  const released: LienFlowLien[] = []
  const lapsed: LienFlowLien[] = []
  let releasedOlder = 0
  for (const row of rows) {
    const base = { affidavitId: row.affidavitId, jobId: row.jobId, jobNumber: row.jobNumber, open: row.open }
    if (row.step.step === 'done') {
      const recorded = row.step.recordedYmd ?? ''
      const age = recorded ? daysBetweenYmd(recorded, opts.todayYmd) : null
      if (age != null && age > LIEN_RELEASED_KEEP_DAYS) {
        releasedOlder += 1
        continue
      }
      released.push({ ...base, bin: 'released', suitYmd: null, daysLeft: null, tone: 'quiet', note: row.step.copiesOwed ? 'copy to mail' : '' })
      continue
    }
    if (row.step.step !== 'money') {
      paid.push({ ...base, bin: 'paid', suitYmd: null, daysLeft: null, tone: row.step.warnTone === 'red' ? 'red' : 'quiet', note: paidNote(row) })
      continue
    }
    const suitYmd = suitDeadlineFor((opts.filingDeadline(row.jobId) ?? '').slice(0, 10)) || null
    const daysLeft = suitYmd ? daysBetweenYmd(opts.todayYmd, suitYmd) : null
    if (suitYmd && daysLeft != null && daysLeft < 0) {
      lapsed.push({ ...base, bin: 'lapsed', suitYmd, daysLeft, tone: 'quiet', note: '' })
      continue
    }
    const due = daysLeft != null && daysLeft <= LIEN_SUIT_AMBER_DAYS
    inPlace.push({ ...base, bin: 'in_place', suitYmd, daysLeft, tone: daysLeft != null && daysLeft <= LIEN_SUIT_RED_DAYS ? 'red' : due ? 'amber' : 'quiet', note: due ? daysWords(daysLeft!) : '' })
  }
  // The soonest suit day first, then the liens with no day, by job number.
  const byNumber = (a: LienFlowLien, b: LienFlowLien) => a.jobNumber.localeCompare(b.jobNumber, undefined, { numeric: true })
  const byDay = (a: LienFlowLien, b: LienFlowLien) => (a.daysLeft != null && b.daysLeft != null && a.daysLeft !== b.daysLeft ? a.daysLeft - b.daysLeft : (a.daysLeft == null ? 1 : 0) - (b.daysLeft == null ? 1 : 0) || byNumber(a, b))
  const onePerJob = (list: LienFlowLien[], order: (a: LienFlowLien, b: LienFlowLien) => number): LienFlowLien[] => {
    const seen = new Set<string>()
    return [...list].sort(order).filter((l) => (seen.has(l.jobId) ? false : (seen.add(l.jobId), true)))
  }
  const placed = onePerJob(inPlace, byDay)
  const next = placed.find((l) => l.suitYmd)
  const counsel = placed.filter((l) => l.daysLeft != null && l.daysLeft <= LIEN_SUIT_AMBER_DAYS).length
  const kept = onePerJob(released, byNumber)
  return {
    inPlace: placed,
    paid: onePerJob(paid, byNumber),
    released: kept,
    lapsed: onePerJob(lapsed, byDay),
    releasedOlder,
    inPlaceFoot: next ? `Next suit day ${suitDayWords(next.suitYmd!, opts.todayYmd)}${counsel > 0 ? ` · counsel is due on ${counsel}` : ''}` : '',
    releasedFoot: kept.length > 0 || releasedOlder > 0 ? `The last ${LIEN_RELEASED_KEEP_DAYS} days${releasedOlder > 0 ? ` · ${releasedOlder} older on Payoffs` : ''}` : '',
  }
}
