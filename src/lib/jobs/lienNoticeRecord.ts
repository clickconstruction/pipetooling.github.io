import { lienStandInFlag, lienStandInLine, type LienStandInSource } from './lienBillMonths'
import { lienAffidavitMethodWords, lienAffidavitNoticesWords, type LienAffidavitNoticeRow, type LienAffidavitOwnerSend } from './lienAffidavitNotices'
import { lienAffidavitNoticeCheck, lienNoticeCheckLines, lienNoticeCheckShortLines } from './lienAffidavitNoticeCheck'
import { lienCommercialClock } from './lienDeadlines'
import { describeNoticeMonths } from './lienNoticeDraft'
import { parseLienSends, sendNeedsTracking, sendTrackingComing } from './lienSendTracking'
import type { LienNoticeFields } from '../jobsDocuments/lienFilingDocuments'

/**
 * The notice record behind a lien affidavit (punch list #322). Pure: what the job's record holds, laid out for a
 * person who has to be sure of the paper before it is signed and filed.
 *
 * The short form swears two things off the § 53.056 notices on the job: the months payment is requested for
 * (sentence 5) and the day and method each notice went to the owner (sentence 6). A paper with two days in sentence 6
 * and an **Ask first** on its help sheet left the reader with a warning and no way to see what went, when, to whom, by
 * what mail number, for which months, and whether each was on time. This reads the same rows the paper is filled from
 * (`job_lien_filings`, kind `notice_53_056`, not voided) and says all of that, with nothing guessed: a copy the record
 * lacks is a row that says so, and a number nobody typed is named as missing.
 *
 * Three things come out. The notices, one row for each copy mailed, each with the words it was recorded with, so a
 * copy of it can print behind the page (the owner, 2026-11-12: *I want to see copies of what was sent*). The months
 * the paper swears, each with its last day to mail and whether the owner's copy and the original contractor's went on
 * time (`lienAffidavitNoticeCheck`, so this record and the help sheet's check cannot disagree): the page prints the
 * check's lines and no table of the months, which the owner asked not to see. And the paper's two sentences read
 * against the record, as one line a reader can follow without the paper beside it (`lienNoticeRecordPaperLine`).
 */

/** A recorded filing, as much of it as this reads. The desk and the Lien window both hold the whole row. */
export type LienNoticeRecordFiling = LienAffidavitNoticeRow & {
  id?: string | null
  created_at?: string | null
  amount?: number | string | null
  /** The paper's own total, when one notice stood for several jobs and this job's share is less. */
  printed_claim?: number | string | null
  /** Recorded after the fact: the paper went out by hand and the office typed in what it knew. */
  by_hand?: boolean | null
  document_url?: string | null
  document_note?: string | null
  /** The notice's own fields as they were when it was recorded (`LienNoticeFields`): what a copy of it is drawn from. */
  fields?: unknown
}

export type LienNoticeRecordRecipient = 'owner' | 'original_contractor'

/** Where a copy's mail number stands: on the record, coming from the mail provider, owed by the office, or not a thing this method has. */
export type LienNoticeRecordNumber = 'held' | 'coming' | 'owed' | 'none'

/** One copy of one notice. `onRecord` false is a copy the record does not hold: the row says so and states nothing else. */
export type LienNoticeRecordCopy = {
  recipient: LienNoticeRecordRecipient
  onRecord: boolean
  /** 'YYYY-MM-DD'; '' when the record has no day. */
  sentOn: string
  method: string
  /** As recorded: a certified mail number, a courier's, who signed for it, or an email's id and address. */
  tracking: string
  number: LienNoticeRecordNumber
  /** A photo of the mail receipt is on the job. */
  receipt: boolean
}

export type LienNoticeRecordNotice = {
  /** 1 for the first notice mailed, counting up. The month table names a notice by this. */
  n: number
  /** The day the office entered it in the app, 'YYYY-MM-DD'; '' when the row has none. */
  recordedOn: string
  byHand: boolean
  /** Every month the notice named, oldest first. */
  months: string[]
  /** This job's amount on the notice; null when the row has none. */
  claim: number | null
  /** The paper's total, when it is not this job's amount: one paper over several jobs, or a figure set by hand. */
  printedClaim: number | null
  savedCopy: boolean
  savedNote: string
  copies: LienNoticeRecordCopy[]
  /** The notice's words as the row keeps them (`LienNoticeFields`), for a printed copy; null when the row keeps none. */
  snapshot: LienNoticeFields | null
}

/** One recipient's notice for one month: when it went, which notice, and how it stands against the month's last day. */
export type LienNoticeRecordSide = { state: 'on_time' | 'late' | 'missing'; sentOn: string; notice: number | null; daysLate: number }

export type LienNoticeRecordMonth = { month: string; dueOn: string; owner: LienNoticeRecordSide; contractor: LienNoticeRecordSide }

/**
 * A line of the paper read against the record: `ok` they agree, `ask` they do not, `note` a fact beside them. The
 * first line is always the paper's own (`lienNoticeRecordPaperLine`), the one `ok` or `ask`; the notes follow it.
 */
export type LienNoticeRecordLine = { state: 'ok' | 'ask' | 'note'; lead: string; words: string }

/** One thing the record does not hold: a lead that says what to do about it, and the thing by its notice. */
export type LienNoticeRecordGap = { lead: string; words: string }

export type LienNoticeRecord = {
  notices: LienNoticeRecordNotice[]
  months: LienNoticeRecordMonth[]
  /** What the help sheet says under **Ask first**: that the month is a stand-in (v2.7224), then the notice check's own lines (`lienNoticeCheckLines`). None when the month is from recorded work and every month is on time to both. */
  flags: string[]
  /** The same check in the fewest sentences that still say which copy (`lienNoticeCheckShortLines`): what the box at the record's foot says. Empty exactly when `flags` is. */
  flagsShort: string[]
  lines: LienNoticeRecordLine[]
  /** What the record does not hold, each with its lead: a thing to add in the app, one to wait for, or one to check. */
  gaps: LienNoticeRecordGap[]
  /** Voided notices handed in. They are counted here and nowhere else. */
  voided: number
  /** The commercial clock applies: the last day is the 15th of the third month, not the second. */
  commercial: boolean
}

const YMD = /^\d{4}-\d{2}-\d{2}$/
const MONTH = /^\d{4}-\d{2}$/

const money = (v: number | string | null | undefined): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

const dayNumber = (ymd: string): number => Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10))) / 86_400_000

/** Whole days from `fromYmd` to `toYmd`; 0 when either is not a day. */
export function lienNoticeRecordDaysBetween(fromYmd: string, toYmd: string): number {
  return YMD.test(fromYmd) && YMD.test(toYmd) ? Math.round(dayNumber(toYmd) - dayNumber(fromYmd)) : 0
}

const RECIPIENTS: ReadonlyArray<LienNoticeRecordRecipient> = ['owner', 'original_contractor']

const isRecipient = (r: string): r is LienNoticeRecordRecipient => r === 'owner' || r === 'original_contractor'

function copiesOf(sends: unknown): LienNoticeRecordCopy[] {
  const out: LienNoticeRecordCopy[] = []
  for (const s of parseLienSends(sends)) {
    if (!isRecipient(s.recipient)) continue
    const tracking = (s.tracking ?? '').trim()
    out.push({
      recipient: s.recipient,
      onRecord: true,
      sentOn: YMD.test(s.sent_on ?? '') ? (s.sent_on as string) : '',
      method: s.method,
      tracking,
      number: tracking ? 'held' : sendTrackingComing(s) ? 'coming' : sendNeedsTracking(s) ? 'owed' : 'none',
      receipt: Boolean((s.receipt_url ?? '').trim()),
    })
  }
  // The owner's copy first, then the original contractor's; a copy the record lacks is a row of its own.
  const rows: LienNoticeRecordCopy[] = []
  for (const recipient of RECIPIENTS) {
    const held = out.filter((c) => c.recipient === recipient).sort((a, b) => (a.sentOn < b.sentOn ? -1 : a.sentOn > b.sentOn ? 1 : 0))
    if (held.length > 0) rows.push(...held)
    else rows.push({ recipient, onRecord: false, sentOn: '', method: '', tracking: '', number: 'none', receipt: false })
  }
  return rows
}

const text = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '')

/**
 * A row's stored fields as a notice a copy can be drawn from: every line the form prints, blank where the row has
 * none. Null when the row keeps no word of the notice (an empty object, or something that is not the form), so a copy
 * is never a page of blanks passed off as what was mailed.
 */
export function lienNoticeSnapshot(fields: unknown): LienNoticeFields | null {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return null
  const f = fields as Record<string, unknown>
  if (!text(f.claimantName).trim() && !text(f.claimAmount).trim() && !text(f.projectDescription).trim()) return null
  return {
    noticeDate: text(f.noticeDate),
    projectDescription: text(f.projectDescription),
    claimantName: text(f.claimantName),
    laborMaterialsType: text(f.laborMaterialsType),
    originalContractorName: text(f.originalContractorName),
    contractedWithIfDifferent: text(f.contractedWithIfDifferent),
    claimAmount: text(f.claimAmount),
    contactPerson: text(f.contactPerson),
    claimantAddress: text(f.claimantAddress),
    ...(text(f.claimSplit).trim() ? { claimSplit: text(f.claimSplit) } : {}),
    ...(f.homesteadStatement === true ? { homesteadStatement: true } : {}),
    ...(text(f.retainageIncluded).trim() ? { retainageIncluded: text(f.retainageIncluded) } : {}),
  }
}

const firstDay = (copies: ReadonlyArray<LienNoticeRecordCopy>): string =>
  copies
    .filter((c) => c.onRecord && c.sentOn)
    .map((c) => c.sentOn)
    .sort()[0] ?? ''

/** The live § 53.056 notices as the record holds them, the first mailed first. A notice with no day on any copy sorts by the day it was entered. */
export function lienNoticeRecordNotices(filings: ReadonlyArray<LienNoticeRecordFiling> | null | undefined): LienNoticeRecordNotice[] {
  const live = (filings ?? []).filter((f) => f.kind === 'notice_53_056' && !f.voided_at)
  const drawn = live.map((f, i) => {
    const copies = copiesOf(f.sends)
    const recordedOn = (f.created_at ?? '').slice(0, 10)
    const claim = money(f.amount)
    const printed = money(f.printed_claim)
    return {
      i,
      key: firstDay(copies) || (YMD.test(recordedOn) ? recordedOn : '9999-99-99'),
      notice: {
        n: 0,
        recordedOn: YMD.test(recordedOn) ? recordedOn : '',
        byHand: f.by_hand === true,
        months: [...new Set((f.months_covered ?? []).filter((m) => MONTH.test(m)))].sort(),
        claim,
        printedClaim: printed !== null && (claim === null || Math.abs(printed - claim) >= 0.005) ? printed : null,
        savedCopy: Boolean((f.document_url ?? '').trim()),
        savedNote: (f.document_note ?? '').trim(),
        copies,
        snapshot: lienNoticeSnapshot(f.fields),
      } satisfies LienNoticeRecordNotice,
    }
  })
  return drawn
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.notice.recordedOn < b.notice.recordedOn ? -1 : a.notice.recordedOn > b.notice.recordedOn ? 1 : a.i - b.i))
    .map((d, i) => ({ ...d.notice, n: i + 1 }))
}

function sideOf(notices: ReadonlyArray<LienNoticeRecordNotice>, month: string, recipient: LienNoticeRecordRecipient, sentOn: string | null, dueOn: string): LienNoticeRecordSide {
  if (sentOn === null) return { state: 'missing', sentOn: '', notice: null, daysLate: 0 }
  const from = notices.find((n) => n.months.includes(month) && n.copies.some((c) => c.onRecord && c.recipient === recipient && c.sentOn === sentOn))
  const daysLate = dueOn ? Math.max(0, lienNoticeRecordDaysBetween(dueOn, sentOn)) : 0
  return { state: daysLate > 0 ? 'late' : 'on_time', sentOn, notice: from?.n ?? null, daysLate }
}

/** The owner's copies as sentence 6 counts them, read off the record's own rows: each day and method once, oldest first. */
export function lienNoticeRecordOwnerSends(notices: ReadonlyArray<LienNoticeRecordNotice>): LienAffidavitOwnerSend[] {
  const seen = new Set<string>()
  const out: LienAffidavitOwnerSend[] = []
  for (const n of notices) {
    for (const c of n.copies) {
      if (!c.onRecord || c.recipient !== 'owner' || !c.sentOn) continue
      const key = `${c.method}|${c.sentOn}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push({ method: c.method, sentOn: c.sentOn })
    }
  }
  return out.sort((a, b) => (a.sentOn !== b.sentOn ? (a.sentOn < b.sentOn ? -1 : 1) : a.method.localeCompare(b.method)))
}

/** Every month from one day's month through another's, as keys; none when either end is not a day or they are out of order. */
export function lienNoticeRecordSpanMonths(workStartYmd: string | null | undefined, workEndYmd: string | null | undefined): string[] {
  const from = (workStartYmd ?? '').trim()
  const to = (workEndYmd ?? '').trim()
  if (!YMD.test(from) || !YMD.test(to) || from.slice(0, 7) > to.slice(0, 7)) return []
  const out: string[] = []
  let y = Number(from.slice(0, 4))
  let m = Number(from.slice(5, 7))
  const end = to.slice(0, 7)
  // A job that runs for years is not a thing; the cap keeps a typo from filling the page.
  for (let i = 0; i < 120; i += 1) {
    const key = `${y}-${String(m).padStart(2, '0')}`
    out.push(key)
    if (key === end) break
    m += 1
    if (m > 12) {
      m = 1
      y += 1
    }
  }
  return out
}

/** Whose copy, as a line names it: *the owner’s copy of notice 1*. */
const copyOf = (r: LienNoticeRecordRecipient, n: number): string => `${r === 'owner' ? 'the owner’s' : 'the original contractor’s'} copy of notice ${n}`

const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1)

/** A copy the record does not hold. *If mailed* is deliberate: the line asks for a copy that really went out, never for a blank to be filled. */
export const LIEN_RECORD_GAP_ADD_IF_MAILED = 'To add, if mailed.'

/** A thing the office types in: a day, a mail number, a saved copy, the months. */
export const LIEN_RECORD_GAP_ADD = 'To add.'

/** A number the mail provider has yet to send: nothing for the office to type. */
export const LIEN_RECORD_GAP_WAITING = 'Waiting.'

/** One mail number typed on both copies: one of them is wrong, and only the receipts say which. */
export const LIEN_RECORD_GAP_CHECK = 'To check.'

/** A notice whose row keeps none of its words: nothing to add, and the page says why no copy of it prints. */
export const LIEN_RECORD_GAP_NO_COPY = 'No copy prints.'

/**
 * What the record does not hold, notice by notice, in the order a reader meets them on the page. Each carries its own
 * lead (the owner, 2026-11-14, on *Missing. Notice 1 has no copy to the original contractor on record.*: the block
 * said the fact three times and never what to do), so a line says what to do and names the thing.
 */
export function lienNoticeRecordGaps(notices: ReadonlyArray<LienNoticeRecordNotice>): LienNoticeRecordGap[] {
  const gaps: LienNoticeRecordGap[] = []
  const add = (lead: string, words: string) => gaps.push({ lead, words })
  for (const n of notices) {
    if (n.months.length === 0) add(LIEN_RECORD_GAP_ADD, `The months of work for notice ${n.n}.`)
    for (const c of n.copies) {
      if (!c.onRecord) add(LIEN_RECORD_GAP_ADD_IF_MAILED, `${capital(copyOf(c.recipient, n.n))}.`)
      else {
        if (!c.sentOn) add(LIEN_RECORD_GAP_ADD, `The day mailed for ${copyOf(c.recipient, n.n)}.`)
        if (c.number === 'owed') add(LIEN_RECORD_GAP_ADD, `The mail number for ${copyOf(c.recipient, n.n)}.`)
        if (c.number === 'coming') add(LIEN_RECORD_GAP_WAITING, `The mail provider has yet to send the number for ${copyOf(c.recipient, n.n)}.`)
      }
    }
    const numbers = n.copies.filter((c) => c.onRecord && c.number === 'held' && (c.method === 'certified_mail' || c.method === 'traceable_courier'))
    if (numbers.length > 1 && new Set(numbers.map((c) => c.tracking.replace(/[^a-z0-9]/gi, '').toUpperCase())).size === 1) add(LIEN_RECORD_GAP_CHECK, `Notice ${n.n} has the same mail number on both copies. Each envelope has its own.`)
    if (!n.savedCopy && !n.savedNote) add(LIEN_RECORD_GAP_ADD, `A saved copy of notice ${n.n}.`)
    if (!n.snapshot) add(LIEN_RECORD_GAP_NO_COPY, `Notice ${n.n} has no record of its words.`)
  }
  return gaps
}

/** The lead of the paper's line when its months and its notice days are the record's. */
export const LIEN_RECORD_MATCH = 'The paper matches the record.'

/** The lead when the paper says one thing and the record another. */
export const LIEN_RECORD_DIFFER = 'The paper and the record differ.'

/** The lead when nothing disagrees and the paper has a blank, because the record has nothing to fill it from. */
export const LIEN_RECORD_BLANK = 'The paper is not complete.'

/** What closes a line that does not match: one instruction, by what is wrong. */
export const LIEN_RECORD_FIX_ONE = 'Fix one before this is signed.'
export const LIEN_RECORD_FIX_BOTH = 'Fix both before this is signed.'
export const LIEN_RECORD_ADD_MISSING = 'Add what is missing before this is signed.'

type PaperHalf = { state: 'ok' | 'differ' | 'blank'; words: string }

/**
 * The paper read against the record, in one line (the owner, 2026-11-14, on *Sentences 5 and 6 match the record.*:
 * *I don't understand… What does that mean? I need better context*). The short form's fifth sentence swears the months
 * of work and its sixth the method and day each notice went to the owner. A reader of the record has the table in
 * front of them and not the paper's sentence numbers, so the line says what the paper swears and never a number.
 *
 * What is compared is what always was: the paper's months against the months the job's notices name (`sworn`, each
 * one backed by a notice in `noticed`), and the paper's method and days against the owner's copies on record. It is a
 * proofreading check and says nothing of whether a notice was on time; the verdict at the record's foot says that.
 *
 * - Both agree: `ok`, *The paper matches the record.* and what it swears.
 * - One or both do not: `ask`, one lead, what each says, and one instruction. The lead is said once however many differ.
 * - A blank on the paper with nothing on record to fill it is not a difference, and is not called one. A blank the
 *   record could fill is a difference.
 */
export function lienNoticeRecordPaperLine(input: {
  paperMonthsWords: string
  paperNoticesWords: string
  /** The months the paper swears, as keys: what the notices name for this job. */
  sworn: ReadonlyArray<string>
  /** Every month a live notice names. */
  noticed: ReadonlyArray<string>
  /** The owner's copies on record, as the paper would say them (`lienAffidavitNoticesWords`). */
  recordNoticesWords: string
}): LienNoticeRecordLine {
  const paperMonths = input.paperMonthsWords.trim()
  const recordMonths = describeNoticeMonths([...input.sworn])
  const unbacked = input.sworn.filter((m) => !input.noticed.includes(m))
  const months: PaperHalf = !paperMonths
    ? recordMonths
      ? { state: 'differ', words: `The paper names no month. The record shows ${recordMonths}.` }
      : { state: 'blank', words: 'The paper names no month. No notice on record names a month of this job’s work.' }
    : paperMonths === recordMonths && unbacked.length === 0
      ? { state: 'ok', words: paperMonths }
      : paperMonths === recordMonths
        ? { state: 'differ', words: `The paper says the work was in ${paperMonths}. No notice on record names ${describeNoticeMonths(unbacked)}.` }
        : { state: 'differ', words: `The paper says the work was in ${paperMonths}. The record shows ${recordMonths || 'no month'}.` }

  const paperNotices = input.paperNoticesWords.trim()
  const recordNotices = input.recordNoticesWords.trim()
  const days: PaperHalf = !paperNotices
    ? recordNotices
      ? { state: 'differ', words: `The paper has a blank where the day goes. The record shows ${recordNotices}.` }
      : { state: 'blank', words: 'The paper has a blank where the day goes. No copy to the owner is on record with a day.' }
    : paperNotices === recordNotices
      ? { state: 'ok', words: paperNotices }
      : { state: 'differ', words: `The paper says ${paperNotices}. The record shows ${recordNotices || 'no copy to the owner'}.` }

  if (months.state === 'ok' && days.state === 'ok') return { state: 'ok', lead: LIEN_RECORD_MATCH, words: `It swears ${months.words}, and ${days.words}.` }
  const wrong = [months, days].filter((h) => h.state !== 'ok')
  const differs = wrong.some((h) => h.state === 'differ')
  const close = !differs ? LIEN_RECORD_ADD_MISSING : wrong.length > 1 ? LIEN_RECORD_FIX_BOTH : LIEN_RECORD_FIX_ONE
  return { state: 'ask', lead: differs ? LIEN_RECORD_DIFFER : LIEN_RECORD_BLANK, words: [...wrong.map((h) => h.words), close].join(' ') }
}

/**
 * The record behind one paper. `swornMonths` are the months the paper swears (`lienAffidavitSwornMonths`), and the two
 * `paper…Words` are sentences 5 and 6 as the paper prints them. Null on a job contracted with the owner: an original
 * contractor owes no monthly notice, and the paper has neither sentence.
 */
export function lienNoticeRecord(input: {
  isSub: boolean
  propertyKind: string | null | undefined
  swornMonths: ReadonlyArray<string>
  filings: ReadonlyArray<LienNoticeRecordFiling> | null | undefined
  paperMonthsWords: string
  paperNoticesWords: string
  /** The job's work dates as the paper's fields hold them, 'YYYY-MM-DD'. */
  workStart?: string | null
  workEnd?: string | null
  /** The paper's month is a stand-in, from a bill or the job's creation (v2.7224): the record says so first and never reads *On record*. */
  monthStandIn?: LienStandInSource | null
  /** A person confirmed that month (v2.7280, `lienMonthCheckedSheetRow`): the flag goes, and a note line names the check. */
  monthCheck?: { lead: string; words: string } | null
}): LienNoticeRecord | null {
  if (!input.isSub) return null
  const filings = input.filings ?? []
  const notices = lienNoticeRecordNotices(filings)
  // The job's work months ride along (punch list #356), so a paper that swears none while a notice is on record says why on the record's flags too.
  const check = lienAffidavitNoticeCheck({ isSub: true, propertyKind: input.propertyKind, months: input.swornMonths, filings, work: lienNoticeRecordSpanMonths(input.workStart, input.workEnd) })
  const months = check.months.map((m): LienNoticeRecordMonth => ({
    month: m.month,
    dueOn: m.dueOn,
    owner: sideOf(notices, m.month, 'owner', m.ownerSentOn, m.dueOn),
    contractor: sideOf(notices, m.month, 'original_contractor', m.contractorSentOn, m.dueOn),
  }))

  const sworn = check.months.map((m) => m.month)
  const noticed = [...new Set(notices.flatMap((n) => n.months))].sort()
  const lines: LienNoticeRecordLine[] = []

  // The paper's own line first: its months (sentence 5) and its notice days (sentence 6) against the record.
  lines.push(lienNoticeRecordPaperLine({ paperMonthsWords: input.paperMonthsWords, paperNoticesWords: input.paperNoticesWords, sworn, noticed, recordNoticesWords: lienAffidavitNoticesWords(lienNoticeRecordOwnerSends(notices)) }))

  // Beside them: a month a notice names that the paper leaves off, and a month of the job's work no notice names.
  const span = lienNoticeRecordSpanMonths(input.workStart, input.workEnd)
  const outside = noticed.filter((m) => !sworn.includes(m))
  // One sentence, so it fits a line of the printed block (the owner, 2026-11-14: the two it had "could almost fit on one line").
  if (outside.length > 0) lines.push({ state: 'note', lead: 'Left off the paper.', words: `${describeNoticeMonths(outside)} ${outside.length === 1 ? 'is' : 'are'} on the notice but outside this job’s work dates.` })
  const unnamed = span.filter((m) => !noticed.includes(m))
  if (unnamed.length > 0) lines.push({ state: 'note', lead: 'No notice.', words: `This job’s work dates take in ${describeNoticeMonths(unnamed)}. No notice on record names ${unnamed.length === 1 ? 'it' : 'them'}.` })
  // The stand-in month a person confirmed (v2.7280): the record names the check where the flag was.
  if (input.monthCheck) lines.push({ state: 'note', lead: input.monthCheck.lead, words: input.monthCheck.words })

  const standIn = input.monthCheck ? null : input.monthStandIn
  return {
    notices,
    months,
    flags: [lienStandInFlag(standIn), ...lienNoticeCheckLines(check)].filter(Boolean),
    flagsShort: [lienStandInLine(standIn), ...lienNoticeCheckShortLines(check)].filter(Boolean),
    lines,
    gaps: lienNoticeRecordGaps(notices),
    voided: filings.filter((f) => f.kind === 'notice_53_056' && Boolean(f.voided_at)).length,
    commercial: lienCommercialClock(input.propertyKind),
  }
}

/** True when the record raises a question for the attorney: a month late or missing, or a sentence the record does not back. */
export function lienNoticeRecordAsks(record: LienNoticeRecord): boolean {
  return record.flags.length > 0 || record.lines.some((l) => l.state === 'ask')
}

const METHOD_CELL: Record<string, string> = { certified_mail: 'Certified mail', traceable_courier: 'Courier with receipt', hand: 'By hand', email: 'Email' }

/** The method in a table cell: a few words with a capital. An unknown one prints as recorded. */
export function lienNoticeRecordMethodWords(method: string): string {
  const words = METHOD_CELL[method] ?? lienAffidavitMethodWords(method)
  return words.charAt(0).toUpperCase() + words.slice(1)
}
