import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { filingDocFooter, filingDocPdfBlob, filingPdfFilename, type FilingDocBlock } from '../jobsDocuments/lienFilingDocuments'
import { markLienDeskItemSent } from './lienDeskIo'
import { earliestSendDay, sentAtForTypedDay } from './lienSentAt'
import { clearOneShotLienClaimCorrection } from './lienClaimCorrectionIo'
import { TRACKING_CONFLICT } from './lienSendTracking'
import { duplicateRecipientTracking, runCourtesyCopies, runCourtesyEmailWords, runCoverNoteBlocks, runFilingPayload, runNoticeBlocks, type RunCourtesySend, type RunNotice, type RunSendRecord, type CoverWindow, recipientViaDocsmit } from './lienDeskRun'
import { combinedFilingPayloads, type CombinedRunNotice } from './lienNoticeCombine'
import { buildDemandLetterPacket, mergePdfBlobs } from '../jobsDocuments/demandLetterPacket'
import { buildPhysicalInvoicePdfBlob } from '../physicalInvoicePdf'
import { noticeInvoiceExhibitInputs, type NoticeInvoiceDoc } from './noticeInvoiceEnclosure'
import { buildLienWaiverPdfBlob } from '../jobsDocuments/lienWaiverRelease'
import { issueNoticeRelease } from './lienNoticeReleaseIo'
import { lienMailedCopyDocument } from './lienMailedCopies'

/**
 * Recording the run: for every notice, email the envelopes sent by email (the
 * resend id becomes the tracking), insert the `job_lien_filings` row naming
 * every month, and mark the desk item sent. Then the courtesy PDFs (punch list
 * #87 B): the original contractor's copy, emailed beside the paper one. One
 * notice failing never stops the others, and a courtesy email failing never
 * un-records its notice; the caller gets every list.
 */

/**
 * The PDF one copy of a notice travels as by email: the copy's form with its letter, release,
 * pay page and unpaid bills stacked as the printed packet stacks them. The send attaches it, and
 * the run window's courtesy-email preview (v2.5073) shows it, so the preview is the attachment.
 */
export async function buildRunNoticePdf(n: RunNotice, recipientKey: 'owner' | 'original_contractor', invoiceDocs: readonly NoticeInvoiceDoc[], payBlocks: readonly FilingDocBlock[] = [], opts: { window?: CoverWindow | null } = {}): Promise<Blob> {
  const r = n.recipients.find((x) => x.key === recipientKey)!
  const form = await filingDocPdfBlob(runNoticeBlocks(n, r), { footer: filingDocFooter(n.kind) })
  // The run's cover letter (v2.3482) rides in front of the owner's copy, as the printed packet prints it;
  // the pay page (v2.3758) rides behind the form, in front of the invoices it points at.
  const parts: Blob[] = []
  // The window envelope (the Docsmit train, PR 4): a copy that mails through a provider carries the recipient block at the window zone and the pay page's code under it.
  if (recipientKey === 'owner' && n.coverLetter) parts.push(await filingDocPdfBlob(runCoverNoteBlocks({ ...n, withInvoices: invoiceDocs.length > 0, window: opts.window ?? null }), { fit: 'one-page' }))
  // The conditional release (v2.4729): behind the owner's letter, behind the GC's form — as the printed packet stacks it.
  const release = n.release ? await buildLienWaiverPdfBlob(n.release.formType, n.release.fields, n.release.signature) : null
  if (recipientKey === 'owner' && release) parts.push(release)
  parts.push(form)
  if (recipientKey !== 'owner' && release) parts.push(release)
  if (payBlocks.length > 0) parts.push(await filingDocPdfBlob([...payBlocks], { footer: filingDocFooter(n.kind) }))
  const notice = parts.length > 1 ? await mergePdfBlobs(parts) : form
  // The unpaid invoices ride behind the notice, stamped INVOICE (v2.3437, § 53.056(a-3)).
  return invoiceDocs.length > 0 ? (await buildDemandLetterPacket(notice, await noticeInvoiceExhibitInputs(invoiceDocs, buildPhysicalInvoicePdfBlob))).blob : notice
}

async function emailNoticePdf(n: RunNotice, recipientKey: 'owner' | 'original_contractor', toEmail: string, invoiceDocs: readonly NoticeInvoiceDoc[], payBlocks: readonly FilingDocBlock[] = [], words?: { subject: string; text: string }): Promise<string> {
  const blob = await buildRunNoticePdf(n, recipientKey, invoiceDocs, payBlocks)
  const buf = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < buf.length; i += 0x8000) binary += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  const { data, error } = await supabase.functions.invoke('send-lien-filing-email', {
    body: { job_id: n.jobId, source_ids: (n as CombinedRunNotice).parts?.map(p => p.itemId) ?? [n.itemId], covered_job_ids: (n as CombinedRunNotice).parts?.map(part => part.jobId), to_email: toEmail, recipient_label: recipientKey, pdf_base64: btoa(binary), pdf_filename: filingPdfFilename(n.kind, n.jobNumber), ...(words ? { subject: words.subject, email_text: words.text } : {}) },
  })
  if (error || (data as { error?: string } | null)?.error) throw new Error((data as { error?: string } | null)?.error || 'email failed')
  return ((data as { resend_email_id?: string | null } | null)?.resend_email_id ?? '') || 'sent'
}

/**
 * The pay offer's money side (v2.4704): once the notice is recorded and its item sent, the
 * `lien-pay-offer` function puts the Stripe credit on every enclosed bill. Never throws — a
 * notice is recorded whatever happens to the credit — but what did not go on is said back.
 */
export type RunOfferResult = { jobId: string; applied: number; skipped: number; failed: number; reason: string }

async function applyLienPayOffer(filingId: string, result: RunRecordResult, jobId: string): Promise<void> {
  try {
    const { data, error } = await supabase.functions.invoke('lien-pay-offer', { body: { action: 'apply', filing_id: filingId } })
    const d = (data ?? null) as { ok?: boolean; error?: string; applied?: unknown[]; skipped?: { reason: string }[]; failed?: { reason: string }[]; reason?: string } | null
    if (error || !d?.ok) throw new Error(d?.error || (error as { message?: string } | null)?.message || 'the offer could not be put on the bills')
    result.offers.push({ jobId, applied: d.applied?.length ?? 0, skipped: d.skipped?.length ?? 0, failed: d.failed?.length ?? 0, reason: d.failed?.[0]?.reason ?? d.reason ?? '' })
  } catch (e) {
    result.offers.push({ jobId, applied: 0, skipped: 0, failed: 1, reason: e instanceof Error && e.message ? e.message : 'the offer could not be put on the bills' })
  }
}

/** The piece behind a provider send learns its filings once they exist (`mail_pieces.source_ids`), so the poll can write the number back. Best effort: the notice is recorded regardless. */
async function linkMailPiecesToFilings(sends: ReadonlyArray<RunSendRecord>, filingIds: string[]): Promise<void> {
  if (filingIds.length === 0) return
  // `mail_pieces` is not in the generated types until the regeneration chore lands; the loosely typed client reads it.
  const db = supabase as unknown as SupabaseClient
  for (const s of sends) {
    if (!s.piece_id) continue
    try {
      const { data } = await db.from('mail_pieces').select('source_ids').eq('id', s.piece_id).maybeSingle()
      const have = Array.isArray((data as { source_ids?: unknown } | null)?.source_ids) ? ((data as { source_ids: string[] }).source_ids) : []
      const next = [...new Set([...have, ...filingIds])]
      await db.from('mail_pieces').update({ source_ids: next }).eq('id', s.piece_id)
    } catch {
      /* the poll's next read-back writes the number by piece id; the filing link can be set by hand */
    }
  }
}

export type RunRecordResult = {
  recorded: string[]
  failed: { itemId: string; label: string; reason: string }[]
  /** The enclosed releases (v2.4729) that could not be issued as the run recorded — the notice is recorded regardless. */
  releaseFailed: { label: string; reason: string }[]
  courtesySent: RunCourtesySend[]
  courtesyFailed: (RunCourtesySend & { reason: string })[]
  /** The pay offer (v2.4704): what went on the bills per recorded notice that carried one. */
  offers: RunOfferResult[]
}

type RecordOpts = Parameters<typeof recordLienDeskRun>[1]

/** The courtesy PDFs of one recorded notice, the same pages its envelope holds. Never throws. */
async function emailCourtesyCopies(n: RunNotice, opts: RecordOpts, result: RunRecordResult): Promise<void> {
  for (const r of runCourtesyCopies(n)) {
    const to = r.email.trim()
    try {
      await emailNoticePdf(n, r.key, to, opts.invoiceDocsByJob?.[n.jobId] ?? [], opts.payBlocksByJob?.[n.jobId]?.[r.key] ?? [], runCourtesyEmailWords(n, r.method))
      result.courtesySent.push({ itemId: n.itemId, label: n.label, email: to })
    } catch (e) {
      result.courtesyFailed.push({ itemId: n.itemId, label: n.label, email: to, reason: e instanceof Error && e.message ? e.message : 'email failed' })
    }
  }
}

export async function recordLienDeskRun(
  notices: ReadonlyArray<CombinedRunNotice>,
  opts: {
    userId: string | null
    todayYmd: string
    invoiceDocsByJob?: Readonly<Record<string, readonly NoticeInvoiceDoc[]>>
    /** The pay page's blocks per job and copy (v2.3758), merged behind the emailed form. */
    payBlocksByJob?: Readonly<Record<string, Partial<Record<'owner' | 'original_contractor', readonly FilingDocBlock[]>>>>
    /** The saved copy (v2.3763): a Drive link to the paper as sent, with a note. */
    document?: { url?: string | null; note?: string | null }
    /** The day the envelopes went to the post office (v2.4119); today when not given. */
    mailedOn?: string
  },
): Promise<RunRecordResult> {
  const result: RunRecordResult = { recorded: [], failed: [], releaseFailed: [], courtesySent: [], courtesyFailed: [], offers: [] }
  for (const n of notices) {
    try {
      if (duplicateRecipientTracking(n.recipients)) throw new Error(TRACKING_CONFLICT)
      if (n.dispatchBlock) throw new Error(n.dispatchBlock)
      if (n.ownerUnconfirmed) throw new Error(n.ownerHold ?? 'Review the owner first.')
      const sends: RunSendRecord[] = []
      for (const r of n.recipients) {
        let tracking = r.tracking.trim()
        if (r.method === 'email') {
          if (!r.email) throw new Error(`${r.label}: no email on file`)
          const id = await emailNoticePdf(n, r.key, r.email, opts.invoiceDocsByJob?.[n.jobId] ?? [], opts.payBlocksByJob?.[n.jobId]?.[r.key] ?? [])
          tracking = `resend:${id} → ${r.email}`
        }
        // A copy that went through Docsmit (PR 5b): the provider and the piece ride with the send; the poll fills the number.
        // Recorded in a later sitting (v2.5532), it carries the day USPS took it, as the poll would write it.
        sends.push({ recipient: r.key, ...(r.method === 'certified_mail' || r.method === 'traceable_courier' ? { destination: [r.name, r.address].map(x => x.trim().replace(/\s+/g, ' ').toLowerCase()).join(' · ') } : {}), method: r.method, tracking, sent_on: (recipientViaDocsmit(r) && r.pieceMailedOn) || opts.mailedOn || opts.todayYmd, ...(recipientViaDocsmit(r) ? { via: r.via, piece_id: r.pieceId } : {}), ...(r.method !== 'email' && (r.receiptUrl ?? '').trim() ? { receipt_url: (r.receiptUrl ?? '').trim() } : {}) })
      }
      if (n.parts && n.parts.length > 1) {
        // One notice for the jobs at a property (#35 PR 3): one filing per job on one packet, each item sent.
        const packetId = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`
        const rows = await withSupabaseRetry<{ id: string; job_id: string }[]>(
          () => supabase.from('job_lien_filings').insert(combinedFilingPayloads(n, sends, { userId: opts.userId, packetId, document: lienMailedCopyDocument(n.mailedCopies ?? [], opts.document ?? {}) }) as never).select('id, job_id'),
          'lien desk run: record combined notice',
        )
        const filingByJob = new Map((rows ?? []).map((r) => [r.job_id, r.id]))
        await linkMailPiecesToFilings(sends, (rows ?? []).map((r) => r.id))
        for (const part of n.parts) {
          const filingId = filingByJob.get(part.jobId)
          if (filingId) await markLienDeskItemSent(part.itemId, filingId, sentAtForTypedDay(earliestSendDay(sends), opts.todayYmd))
          await clearOneShotLienClaimCorrection(part.jobId).catch(() => undefined)
          result.recorded.push(part.itemId)
          if (part.release) await issueNoticeRelease(part.release.id).catch((e: unknown) => result.releaseFailed.push({ label: part.label, reason: e instanceof Error && e.message ? e.message : 'could not issue the release' }))
          // Each part is its own filing and its own desk item; the lead's offer is the combined notice's (the function reads each item's own).
          if (filingId && n.offer) await applyLienPayOffer(filingId, result, part.jobId)
        }
        await emailCourtesyCopies(n, opts, result)
        continue
      }
      const filing = await withSupabaseRetry<{ id: string }>(
        () => supabase.from('job_lien_filings').insert(runFilingPayload(n, sends, opts.userId, lienMailedCopyDocument(n.mailedCopies ?? [], opts.document ?? {})) as never).select('id').single(),
        'lien desk run: record notice',
      )
      // Recorded in a later sitting (v2.5532), the item says it went on the Mailed on day, not today (punch list #243).
      await markLienDeskItemSent(n.itemId, filing.id, sentAtForTypedDay(earliestSendDay(sends), opts.todayYmd))
      await linkMailPiecesToFilings(sends, [filing.id])
      // A claim corrected for this notice only (v2.3682) is done now; a carried one stays for the next.
      await clearOneShotLienClaimCorrection(n.jobId).catch(() => undefined)
      result.recorded.push(n.itemId)
      // The enclosed release (v2.4729) is issued as the paper leaves; a failure here never un-records the notice.
      if (n.release) await issueNoticeRelease(n.release.id).catch((e: unknown) => result.releaseFailed.push({ label: n.label, reason: e instanceof Error && e.message ? e.message : 'could not issue the release' }))
      if (n.offer) await applyLienPayOffer(filing.id, result, n.jobId)
      await emailCourtesyCopies(n, opts, result)
    } catch (e) {
      result.failed.push({ itemId: n.itemId, label: n.label, reason: e instanceof Error && e.message ? e.message : 'could not record' })
    }
  }
  return result
}
