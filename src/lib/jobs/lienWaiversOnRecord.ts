/**
 * A waiver and release kept on a job, read for the Lien desk's Affidavits pane (v2.9737, punch list #513, piece 2a).
 *
 * The app has kept each waiver and release it makes since v2.2582 (`job_lien_releases`, made on Bill Customer and
 * signed through its own loop). The Lien desk never read them: a claim was worked out from a job's open bills while a
 * signed waiver for part of that money was on file. This kernel turns the job's rows into the lines the pane draws
 * under *Ask the attorney before this is filed*, so the person who files sees the paper before the claim is sworn.
 *
 * Words: this is **a signed waiver and release**, the paper given for a payment. It is never called a release of
 * record, which on this desk is a different paper: the release of a filed lien, recorded with the county
 * (`lienReleaseStanding.ts`).
 *
 * Which rows warn: every live row that is past a draft. A draft is not a paper yet, and a voided row was taken back.
 * A row that was printed and not signed in the app still warns, in its own words, since a printed copy may have been
 * signed by hand and sent.
 *
 * The app shows the paper and does not judge what it does to the claim.
 * Pure: no network and no browser globals.
 */
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'

export type LienWaiverOnRecordForm = 'conditional_progress' | 'unconditional_progress' | 'conditional_final' | 'unconditional_final'
/** Where the paper stands: signed in the app, printed on paper, sent for a signature, or printed for a notary. */
export type LienWaiverOnRecordState = 'signed' | 'printed' | 'awaiting_signature' | 'out_for_notary'

export type LienWaiverOnRecord = {
  id: string
  jobId: string
  form: LienWaiverOnRecordForm
  state: LienWaiverOnRecordState
  /** 'YYYY-MM-DD': the day on the signature block, else the day it was signed in the app, else the day it was made. */
  dayYmd: string
  /** 'YYYY-MM-DD': progress payments covered through this day. '' on a final form or when none was typed. */
  throughYmd: string
  amount: number
  /** The bills it names, as their ids. */
  invoiceIds: string[]
}

/** What the desk holds: each job's papers, and the place of each bill a paper names. */
export type LienWaiversOnRecordRead = { byJob: Record<string, LienWaiverOnRecord[]>; billLabels: Record<string, string> }
export const EMPTY_LIEN_WAIVERS_ON_RECORD: LienWaiversOnRecordRead = { byJob: {}, billLabels: {} }

/** The columns the read asks for. */
export const LIEN_WAIVER_ON_RECORD_COLS = 'id, job_id, form_type, status, amount, through_date, signed_date, signed_at, created_at, invoice_ids, voided_at'

const FORMS: readonly LienWaiverOnRecordForm[] = ['conditional_progress', 'unconditional_progress', 'conditional_final', 'unconditional_final']
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/
const ymd = (v: unknown): string => (typeof v === 'string' && YMD_RE.test(v.slice(0, 10)) && v.length === 10 ? v : '')
const dayOfIso = (v: unknown): string => (typeof v === 'string' && v.trim() !== '' ? calendarYmdInAppTzFromIso(v) || '' : '')

/** One `job_lien_releases` row as the desk reads it. Null for a draft, a voided row, a bid's waiver and a row that does not read. */
export function parseLienWaiverOnRecord(row: unknown): LienWaiverOnRecord | null {
  const r = row as { id?: unknown; job_id?: unknown; form_type?: unknown; status?: unknown; amount?: unknown; through_date?: unknown; signed_date?: unknown; signed_at?: unknown; created_at?: unknown; invoice_ids?: unknown; voided_at?: unknown } | null
  if (!r || typeof r.id !== 'string' || typeof r.job_id !== 'string' || r.job_id === '') return null
  if (r.voided_at) return null
  const form = FORMS.find((f) => f === r.form_type)
  if (!form) return null
  const status = typeof r.status === 'string' ? r.status.trim() : ''
  if (status === 'draft') return null
  // Any status the app does not name reads as issued, as `lienReleaseStatus` reads it: a paper that was printed.
  const state: LienWaiverOnRecordState = status === 'signed' ? 'signed' : status === 'awaiting_signature' ? 'awaiting_signature' : status === 'out_for_notary' ? 'out_for_notary' : 'printed'
  const amount = Number(r.amount)
  return {
    id: r.id,
    jobId: r.job_id,
    form,
    state,
    dayYmd: ymd(r.signed_date) || dayOfIso(r.signed_at) || dayOfIso(r.created_at),
    throughYmd: form.endsWith('_final') ? '' : ymd(r.through_date),
    amount: Number.isFinite(amount) && amount > 0 ? amount : 0,
    invoiceIds: Array.isArray(r.invoice_ids) ? r.invoice_ids.filter((v): v is string => typeof v === 'string' && v !== '') : [],
  }
}

/** The rows by job, each job's oldest paper first. */
export function lienWaiversOnRecordByJob(rows: readonly unknown[]): Record<string, LienWaiverOnRecord[]> {
  const out: Record<string, LienWaiverOnRecord[]> = {}
  for (const raw of rows) {
    const w = parseLienWaiverOnRecord(raw)
    if (w) (out[w.jobId] ??= []).push(w)
  }
  for (const list of Object.values(out)) list.sort((a, b) => (a.dayYmd === b.dayYmd ? a.id.localeCompare(b.id) : a.dayYmd < b.dayYmd ? -1 : 1))
  return out
}

/** "bill 2" for a bill's id, from the job's bills: `sequence_order` starts at 0. Ids that do not read are left out. */
export function lienWaiverBillLabels(invoices: readonly unknown[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const raw of invoices) {
    const r = raw as { id?: unknown; sequence_order?: unknown } | null
    if (r && typeof r.id === 'string' && typeof r.sequence_order === 'number' && Number.isFinite(r.sequence_order)) out[r.id] = `bill ${r.sequence_order + 1}`
  }
  return out
}

const FORM_WORDS: Record<LienWaiverOnRecordForm, string> = {
  conditional_progress: 'conditional, on a progress payment',
  unconditional_progress: 'unconditional, on a progress payment',
  conditional_final: 'conditional, on final payment',
  unconditional_final: 'unconditional, on final payment',
}

const usd = (n: number): string => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const listWords = (items: readonly string[]): string => (items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`)

/** "bill 1 and bill 3", "2 bills" when a bill's place is not known, '' when the paper names none. */
function billsWords(w: LienWaiverOnRecord, labels: Readonly<Record<string, string>>): string {
  if (w.invoiceIds.length === 0) return ''
  const known = w.invoiceIds.map((id) => labels[id]).filter((l): l is string => Boolean(l))
  if (known.length !== w.invoiceIds.length) return w.invoiceIds.length === 1 ? '1 bill' : `${w.invoiceIds.length} bills`
  return listWords([...new Set(known)].sort((a, b) => Number(a.slice(5)) - Number(b.slice(5))))
}

/**
 * One line a paper, for the box under *Ask the attorney before this is filed*: its form, where it stands, its day,
 * the amount, the through date and the bills it names. `formatDay` draws a 'YYYY-MM-DD' the way the surface does.
 */
export function lienWaiverOnRecordLine(w: LienWaiverOnRecord, labels: Readonly<Record<string, string>> = {}, formatDay: (ymd: string) => string = (d) => d): string {
  const day = w.dayYmd ? formatDay(w.dayYmd) : ''
  const lead =
    w.state === 'signed'
      ? `This job has a signed waiver and release, ${FORM_WORDS[w.form]}${day ? `, signed ${day}` : ''}.`
      : w.state === 'awaiting_signature'
        ? `This job has a waiver and release sent for a signature, ${FORM_WORDS[w.form]}${day ? `, dated ${day}` : ''}. It is not signed in the app yet.`
        : w.state === 'out_for_notary'
          ? `This job has a waiver and release printed for a notary, ${FORM_WORDS[w.form]}${day ? `, dated ${day}` : ''}. It is not marked signed in the app.`
          : `This job has a waiver and release printed on paper, ${FORM_WORDS[w.form]}${day ? `, dated ${day}` : ''}. The app does not know if it was signed.`
  const bills = billsWords(w, labels)
  const covers = `It covers ${usd(w.amount)}${w.throughYmd ? ` through ${formatDay(w.throughYmd)}` : ''}${bills ? ` on ${bills}` : ''}.`
  return `${lead} ${covers}`
}

/** A job's lines, oldest paper first. Empty when the job has none, and the pane then draws nothing new. */
export function lienWaiverOnRecordLines(waivers: readonly LienWaiverOnRecord[] | null | undefined, labels: Readonly<Record<string, string>> = {}, formatDay: (ymd: string) => string = (d) => d): string[] {
  return (waivers ?? []).map((w) => lienWaiverOnRecordLine(w, labels, formatDay))
}
