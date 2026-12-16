import type { LienDeskData } from './lienDeskData'
import type { LienDeskItemRow } from './lienDesk'
import { conflictingRunItems, runNoticeProblems, type RunNotice } from './lienDeskRun'
import { lienRunNoticesStopped } from './lienRunPacket'
import { holdLienRunPapers, type LienGetItRight } from './lienGetItRight'
import { lienLeaveOutReasonWords } from './lienLeftOut'
import { parseLienDeskDraftFields } from './lienNoticeDraft'
import { parseLienSends } from './lienSendTracking'
import { lienMailProof } from './lienMailProof'
import type { LienNextUpRow } from './lienNextUp'
import type { LienRunPrinted } from './lienRunPrinted'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'

export function lienThroughDay(today: string, days: number) {
  const d = new Date(today + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().split('T')[0]!
}

export type LienCandidate = { key: string; item: LienDeskItemRow; notice?: RunNotice; version: string }
type Printing = LienRunPrinted & { failed: boolean; reading: boolean }
type DailyInput = {
  data: LienDeskData
  run: LienGetItRight | null
  rows: readonly LienNextUpRow[]
  printed: Printing | null
  notices: RunNotice[]
  affidavits: readonly { jobId: string; fields: unknown }[]
  through: string
  today: string
  reviews?: ReadonlyMap<string, string> | null
  missing: string[]
}

export function lienDailyPlan({ data, run, rows, printed, notices, affidavits, today, through, missing, reviews }: DailyInput) {
  const reasons = new Map<string, string>()
  const eligible: LienCandidate[] = []
  const conflicts = conflictingRunItems(notices)
  const stopped = new Map(lienRunNoticesStopped(notices).map((s) => [s.itemId, s.why]))
  const held = new Map<string, string>(reviews ?? [])
  const printedIds = new Set([...(printed?.printedSame ?? []), ...(printed?.stoodAffidavits ?? [])])
  for (const p of printed?.changed ?? []) held.set(p.key, 'Changed since printed · review the differences before proceeding.')
  for (const key of printed?.unverified ?? []) if (!held.has(key)) held.set(key, 'Previous print cannot be verified. Compare the saved copy.')
  for (const l of [...(run?.leftOut ?? []), ...(run?.asked ?? [])]) {
    reasons.set(l.key, 'Left out · ' + (l.leftOut ? lienLeaveOutReasonWords(l.leftOut) : 'Review the previous run.'))
  }
  for (const l of run?.settle ?? []) reasons.set(l.key, [l.stage, l.detail].filter(Boolean).join(' · '))
  const inspect = (key: string, jobId: string, due: string | null, item: LienDeskItemRow | null, kind: 'notice' | 'affidavit' | 'retainage') => {
    if (held.has(key)) return
    const stop = (why: string) => { held.set(key, why) }
    if (missing.length) return stop('Checks incomplete · refresh the desk.')
    if (!due) return stop('Confirm the deadline.')
    if (!item || item.status !== 'approved' || item.voided_at || !item.updated_at || item.job_id !== jobId) return stop('Check the current approval and version.')
    const job = data.jobsById[jobId]
    if (!job) return stop('Job details unavailable.')
    const filings = data.filingsByJob[jobId] ?? []
    if (data.dispatchBlocks?.[jobId]) return stop(data.dispatchBlocks[jobId]!)
    if (kind === 'affidavit') {
      if (filings.some((f) => f.kind === 'affidavit' && !f.voided_at && f.filed_at)) return stop('Earlier filing on record · check the instrument.')
      const paper = affidavits.find((a) => a.jobId === jobId)
      if (!paper) return stop('Review affidavit gates and form.')
      if (printedIds.has(jobId)) return void reasons.set(key, 'Printed · confirm notarization and record filing proof.')
      if (due < today) return stop('Past deadline · review before printing.')
      eligible.push({ key, item, version: JSON.stringify([item.updated_at, job.master_user_id, job.lien_retainage_held, paper.fields]) })
      return
    }
    const n = notices.find((v) => v.itemId === item.id && v.jobId === jobId)
    if (!n || !n.recipients.length) return stop('Confirm the current recipients.')
    if (filings.some((f) => !f.voided_at && f.kind === n.kind && (kind === 'retainage' || !f.months_covered?.length || f.months_covered.some((m) => n.months.includes(m))))) return stop('Prior notice · verify the covered work.')
    if (conflicts.has(item.id)) return stop('Conflicting mail numbers.')
    if (!Number.isFinite(n.amount) || n.amount <= 0) return stop('Nothing to claim · review payments and retained balances.')
    const problem = runNoticeProblems(n)[0] || stopped.get(item.id)
    if (problem) return stop(problem)
    if (parseLienDeskDraftFields(item.fields)?.releaseId && !n.release) return stop('Check the attached release.')
    if (n.signature?.mode === 'draw' && !n.signature.pngDataUrl) return stop('Signature image unavailable.')
    if (!n.signature) return stop('Awaiting a current signature.')
    if (n.recipients.some((r) => !r.name.trim() || (r.method !== 'email' && !r.address.trim()))) return stop('Check each recipient and address.')
    if (kind === 'retainage' && item.printed_at) return stop('Printed retainage notice · check the saved copy and mailing proof.')
    if (item.printed_at || n.printedAt) return void reasons.set(key, 'Printed · verify mailing and add the receipt.')
    if (due < today) return stop('Past deadline · review before printing.')
    eligible.push({ key, item, notice: n, version: JSON.stringify([item.updated_at, job.master_user_id, job.lien_retainage_held, n.amount, n.months, n.mailBy, n.fields, n.moneyNow, n.recipients, n.signature, n.release, n.coverLetter]) })
  }
  for (const l of run?.right ?? []) {
    const entry = (l.kind === 'notice' ? data.queue : data.affidavits).entries.find((e) => e.jobId === l.jobId)
    inspect(l.key, l.jobId, l.dueYmd, entry?.item ?? null, l.kind)
  }
  for (const e of data.retainage.piles.ready) {
    if (e.deadline && e.deadline > through) continue
    const key = 'retainage:' + e.jobId
    if (e.noticed) held.set(key, 'Earlier retainage notice on record · check proof.')
    else if (!e.ready) held.set(key, e.gates.filter((g) => !g.ok).map((g) => g.label).join(' · ') || 'Check retained amount and contract dates.')
    else inspect(key, e.jobId, e.deadline, e.item, 'retainage')
  }
  for (const [key, why] of held) reasons.set(key, why)
  const tasks = rows.map((row) => {
    const reason = reasons.get(row.key)
    const excluded = reason ?? (eligible.some((c) => c.key === row.key) ? null : row.sub)
    const proof = row.action === 'file_affidavit' ? 'Prepare for the notary · filing proof pending' : null
    const detail = held.get(row.key) ?? (reason && (row.action === 'add_tracking' || row.action === 'file_affidavit') ? reason : proof)
    return { excluded, row: detail ? { ...row, sub: detail, detail, why: detail, button: row.button ? (held.has(row.key) ? 'Review' : row.button) : null } : row }
  })
  return { eligible, tasks, run: holdLienRunPapers(run, held), reasons }
}

export type LienDailyPlan = ReturnType<typeof lienDailyPlan>

export function lienDuty(row: LienNextUpRow, leader?: string | null) {
  if (row.action === 'await_bank') return 'Bank clearance · office follows up'
  if (['approve', 'confirm_pen', 'sign', 'review_hold'].includes(row.action) || row.detail?.includes('not signed')) return leader || 'Leader unconfirmed'
  return 'Lien office'
}

export function lienEvidence(data: LienDeskData, through: string) {
  const sent = new Map(data.items.map((i) => [i.sent_filing_id, i]))
  for (const e of data.retainage.entries ?? []) {
    if (e.item?.sent_filing_id) sent.set(e.item.sent_filing_id, e.item)
  }
  return Object.values(data.filingsByJob).flatMap((fs) => fs.flatMap((f) => {
    if (f.voided_at) return []
    const item = sent.get(f.id)
    const sentDay = parseLienSends(f.sends).map((s) => s.sent_on).filter(Boolean).sort()[0]
    const day = f.filed_at || (item?.sent_at ? calendarYmdInAppTzFromIso(item.sent_at) : null) || (f.kind === 'notice_53_056' || f.kind === 'retainage_53_057' ? sentDay : null)
    if (day && day > through) return []
    const proof = lienMailProof({ kind: f.kind, sends: f.sends, servedAt: f.served_at, documentUrl: f.document_url, documentNote: f.document_note, mailedCopies: item?.mailed_copies, hasContractor: Boolean(data.jobsById[f.job_id]?.gc_customer_id) })
    const gaps: string[] = []
    if (!day) gaps.push('Verify the recorded day')
    if (proof && !proof.files.length) gaps.push(proof.filesLabel + ' missing')
    if (proof && !proof.envelopes.some((e) => e.recipient === 'owner')) gaps.push('Verify owner and mailing proof')
    if (proof && data.jobsById[f.job_id]?.gc_customer_id && !proof.envelopes.some((e) => e.recipient === 'original_contractor')) gaps.push('Verify contractor and mailing proof')
    for (const e of proof?.envelopes ?? []) {
      if (!e.mailed) gaps.push(e.who + ' · record mailing')
      else if (e.wantsNumber) gaps.push(e.who + ' · check mail number')
      if (e.mailed && e.wantsReceipt && !e.receiptUrl) gaps.push(e.who + ' · receipt missing')
    }
    if (!proof && !f.document_url) gaps.push('Check filing proof')
    const label = f.kind === 'affidavit' ? 'Affidavit' : f.kind === 'release_of_record' ? 'Release' : f.kind === 'retainage_53_057' ? 'Retainage' : 'Notice'
    return [{ id: f.id, jobId: f.job_id, day, label, gaps }]
  }))
}
