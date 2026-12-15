import type { LienAffidavitFields } from '../jobsDocuments/lienAffidavitFieldsType'
import { filingDeadlineForMonth, noticeDeadlineForMonth } from './lienDeadlines'
import { conflictingTracking, parseLienSends, trackedMethod } from './lienSendTracking'
import { lienLastWorkDayProblem } from './lienLastWorkDay'
import { parseLienMailedCopies } from './lienMailedCopies'

type Notice = {
  id: string; amount: number; printed: number | null; packet: string | null
  months: string[]; fields: { claimAmount?: string; originalContractorName?: string } | null
  sends: unknown; url: string | null; copies: unknown[] | null; conflict: boolean
  pieces: [string, string, string, string | null, string | null, string | null, string | null][] | null
}
export type PaperFacts = {
  first: string | null; last: string | null; hand: string | null; note: string | null
  sub: boolean; paid: number; amount: number; filed: boolean; notices: Notice[]
  token: string; current: boolean; review: { scope: string; reason: string } | null
}

// The notary's county is selected at the printer, independently of the property and claim.
export function swornPaper(fields: LienAffidavitFields) {
  const paper = { ...fields }
  delete paper.signingCounty
  return paper
}

export function potentialDays(first: string | null | undefined, end: string | null | undefined, kind: string, sub: boolean) {
  if (!first || !end || first.slice(0, 7) >= end.slice(0, 7)) return ''
  return 'Verify scope from ' + first + ' · possible earlier ' + (sub ? 'notice ' + noticeDeadlineForMonth(first, kind) + ', ' : '') + 'filing ' + filingDeadlineForMonth(first, kind)
}

const cents = (value: unknown) => Math.round(Number(value) * 100)
const clean = (v?: string) => (v ?? '').trim().replace(/\s+/g, ' ').toLowerCase()

export function comparePaper(f: PaperFacts, paper: LienAffidavitFields, months: readonly string[], today: string) {
  const stop: string[] = []
  const review: string[] = []
  const end = f.hand || f.last
  if (f.filed) stop.push('Already filed. Open the filing for copies.')
  if (!end || lienLastWorkDayProblem(end, today)) stop.push('Set the actual last work day. A bill or creation date cannot establish it.')
  else if (end !== paper.workEnd || (f.first && (f.first > end || f.first !== paper.workStart))) stop.push('Work days disagree. Check the clock and the last day set by hand, then refresh.')
  if (!f.first) review.push('The start is estimated. Verify the first day on the paper against field records.')
  if (f.hand && f.last && f.hand !== f.last) review.push('The clock and the day set by hand disagree. Identify the work on each day.')
  if (cents(f.amount) <= 0 || cents(f.amount) !== cents(paper.unpaidAmount)) stop.push('Refresh the balance and claim correction before review.')
  const rows = f.notices.map(n => {
    const sends = parseLienSends(n.sends)
    const files = [...new Set([n.url, ...(n.copies ?? []).flatMap(c => parseLienMailedCopies(c).map(x => x.url))].filter((v): v is string => !!v && /^https?:\/\//i.test(v)))]
    const flags: string[] = []
    if (n.conflict || conflictingTracking(sends)) stop.push('Check duplicate tracking on notice ' + n.id.slice(0, 8) + '. Correct the receipts first.')
    if (!files.length && !n.pieces?.some(p => p[5])) flags.push('Missing mailed page. Identify the original copy and its source.')
    if (n.fields?.originalContractorName && clean(n.fields.originalContractorName) !== clean(paper.originalContractorName)) flags.push('Contractor differs from the mailed page.')
    const printed = n.printed ?? n.amount
    if (n.fields?.claimAmount && cents(n.fields.claimAmount) !== cents(printed)) flags.push('Saved printed amount differs from the filing.')
    if (cents(n.amount) > cents(paper.unpaidAmount)) flags.push('Lower proposed claim. Reconcile payments or credits against this job.')
    if (cents(n.amount) < cents(paper.unpaidAmount)) flags.push('Proposed claim exceeds this job’s share. Check other notices and amounts.')
    if (n.months.some(m => !months.includes(m))) flags.push(n.packet ? 'Check which combined months belong to this job.' : 'Mailed months outside the proposed claim.')
    for (const s of sends) {
      const destination = s.recipient === 'owner' ? [paper.ownerName, paper.ownerAddress] : [paper.originalContractorName, paper.originalContractorAddress]
      if (s.destination && clean(s.destination) !== destination.map(clean).join(' · ')) flags.push('Destination differs for ' + s.recipient.replace('_', ' ') + '.')
      if (!s.destination && trackedMethod(s.method)) flags.push('Verify the ' + s.recipient.replace('_', ' ') + ' address on the original receipt.')
      if (trackedMethod(s.method) && !s.tracking.trim()) flags.push('Missing tracking for ' + s.recipient + '.')
      if (!s.piece_id && trackedMethod(s.method) && !s.receipt_url) flags.push('Check receipt for ' + s.recipient + '.')
    }
    for (const p of n.pieces ?? []) if (/return|sender|attempt|unclaimed|refused|notice.left|undeliverable/i.test(p[2] + ' ' + p[3])) flags.push(p[1] + ' · check USPS ' + (p[3] || p[2]))
    return { n, files, flags, sends }
  })
  if (f.sub) {
    if (!rows.length) stop.push('Record the actual mailed notice before proceeding.')
    if (!months.length) review.push('The proposed paper lists no work months.')
    for (const m of months) for (const recipient of ['owner', 'original_contractor']) {
      if (!rows.some(({ n, sends }) => n.months.includes(m) && sends.some(s => s.recipient === recipient && !!s.sent_on && !lienLastWorkDayProblem(s.sent_on, today)))) review.push(m + ' · no dated copy to ' + recipient.replace('_', ' '))
    }
  }
  return { rows, stop, review }
}
