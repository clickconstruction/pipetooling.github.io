/**
 * Recording the run (punch list #87 B): the notice is written first, then the
 * original contractor's courtesy PDF goes by email beside the paper copy. A
 * courtesy email failing never un-records the notice; an envelope sent by
 * email gets no second email.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RunNotice } from './lienDeskRun'
import type { CombinedRunNotice } from './lienNoticeCombine'

const db = vi.hoisted(() => ({
  events: [] as string[],
  inserts: [] as unknown[],
  invokes: [] as { name: string; body: Record<string, unknown> }[],
  insertError: null as string | null,
  invokeError: null as string | null,
}))

/** What each paper's PDF was asked to do, in the order drawn (v2.7071: the cover letter is asked to fit one page). */
const pdfAsks = vi.hoisted(() => [] as string[])
vi.mock('../supabase', () => ({
  supabase: {
    functions: {
      invoke: async (name: string, { body }: { body: Record<string, unknown> }) => {
        db.events.push(`email ${String(body.to_email)}`)
        db.invokes.push({ name, body })
        return db.invokeError ? { data: { error: db.invokeError }, error: null } : { data: { success: true, resend_email_id: 're_1' }, error: null }
      },
    },
    from: () => ({
      insert: (payload: unknown) => {
        db.events.push('insert')
        db.inserts.push(payload)
        const rows = (Array.isArray(payload) ? payload : [payload]).map((p, i) => ({ id: `f${i + 1}`, job_id: (p as { job_id: string }).job_id }))
        const res = db.insertError ? { data: null, error: { message: db.insertError } } : { data: rows, error: null }
        return {
          select: () => ({
            single: async () => (res.error ? res : { data: rows[0], error: null }),
            then: (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(res).then(ok, bad),
          }),
        }
      },
    }),
  },
}))
vi.mock('../../utils/errorHandling', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/errorHandling')>()),
  withSupabaseRetry: async (op: () => PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
    const r = await op()
    if (r.error) throw new Error(r.error.message)
    return r.data
  },
}))
vi.mock('../jobsDocuments/lienFilingDocuments', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../jobsDocuments/lienFilingDocuments')>()),
  filingDocPdfBlob: async (_blocks: unknown, opts?: { fit?: string }) => {
    pdfAsks.push(opts?.fit ?? '')
    return new Blob(['%PDF-1.4 notice'])
  },
}))
// The owner's copy with a letter is several PDFs joined: the join itself is the packet's own test.
vi.mock('../jobsDocuments/demandLetterPacket', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../jobsDocuments/demandLetterPacket')>()),
  mergePdfBlobs: async (parts: Blob[]) => parts[0]!,
}))
vi.mock('./lienDeskIo', () => ({ markLienDeskItemSent: async (itemId: string, _filingId: string, sentAt: string | null = null) => void db.events.push(`sent ${itemId}${sentAt ? ` on ${sentAt}` : ''}`) }))
vi.mock('./lienClaimCorrectionIo', () => ({ clearOneShotLienClaimCorrection: async () => undefined }))

import { buildRunNoticePdf, recordLienDeskRun } from './lienDeskRunIo'

function notice(partial: Partial<RunNotice> = {}): RunNotice {
  return {
    itemId: 'it1',
    jobId: 'j650',
    kind: 'notice_53_056',
    label: '650 · AXO Schertz',
    jobNumber: '650',
    months: ['2026-06', '2026-07'],
    amount: 33_500,
    fields: { noticeDate: '2026-10-06', projectDescription: 'AXO Schertz — 1204 Elwick Rd', claimantName: 'Click Plumbing and Electrical', laborMaterialsType: 'Plumbing labor and materials', originalContractorName: 'Lowbeck Contracting', contractedWithIfDifferent: '', claimAmount: '33500.00', contactPerson: 'Robert', claimantAddress: '5501 Balcones Dr' },
    extras: { refItems: ['Job #650'] },
    coverLetter: null,
    coverNote: null,
    ownerUnconfirmed: false,
    recipients: [
      { key: 'owner', label: 'Owner of record', name: 'Elwick Holdings LLC', address: '4 Example Way, Schertz, TX', email: 'owner@elwick.test', method: 'certified_mail', tracking: '9407 1' },
      { key: 'original_contractor', label: 'Original contractor', name: 'Lowbeck Contracting', address: '2904 Corporate Cr', email: 'office@lowbeck.test', method: 'certified_mail', tracking: '9407 2', courtesy: true },
    ],
    ...partial,
  }
}

const gcWith = (n: RunNotice, patch: Partial<RunNotice['recipients'][number]>): RunNotice => ({ ...n, recipients: n.recipients.map((r) => (r.key === 'original_contractor' ? { ...r, ...patch } : r)) })
const OPTS = { userId: 'u1', todayYmd: '2026-10-06' }

beforeEach(() => {
  db.events = []
  db.inserts = []
  db.invokes = []
  db.insertError = null
  db.invokeError = null
})

describe('recordLienDeskRun · the courtesy PDF (punch list #87 B)', () => {
  it('writes the notice first, then emails the GC its copy with words for the form and the mail', async () => {
    const result = await recordLienDeskRun([notice()], OPTS)
    expect(db.events).toEqual(['insert', 'sent it1', 'email office@lowbeck.test'])
    expect(db.invokes).toHaveLength(1)
    expect(db.invokes[0]!.name).toBe('send-lien-filing-email')
    expect(db.invokes[0]!.body).toMatchObject({
      job_id: 'j650',
      to_email: 'office@lowbeck.test',
      recipient_label: 'original_contractor',
      subject: 'Courtesy copy: notice of claim for unpaid labor or materials — 650 · AXO Schertz',
      email_text: 'Attached is a courtesy copy of our notice of claim for unpaid labor or materials (Tex. Prop. Code § 53.056). The notice itself is being delivered by certified mail. For questions call the office: (512) 360-0599',
    })
    // The statutory record is the paper: the courtesy email is not one of the sends.
    expect((db.inserts[0] as { sends: { recipient: string; method: string; tracking: string }[] }).sends).toMatchObject([
      { recipient: 'owner', method: 'certified_mail', tracking: '9407 1', sent_on: '2026-10-06' },
      { recipient: 'original_contractor', method: 'certified_mail', tracking: '9407 2', sent_on: '2026-10-06' },
    ])
    expect(result).toEqual({ recorded: ['it1'], failed: [], releaseFailed: [], courtesySent: [{ itemId: 'it1', label: '650 · AXO Schertz', email: 'office@lowbeck.test' }], courtesyFailed: [], offers: [] })
  })

  it('a courtesy email that fails leaves the notice recorded and says why', async () => {
    db.invokeError = 'Resend 502'
    const result = await recordLienDeskRun([notice()], OPTS)
    expect(result.recorded).toEqual(['it1'])
    expect(result.failed).toEqual([])
    expect(result.courtesySent).toEqual([])
    expect(result.courtesyFailed).toEqual([{ itemId: 'it1', label: '650 · AXO Schertz', email: 'office@lowbeck.test', reason: 'Resend 502' }])
  })

  it('a notice that fails to record sends no courtesy email', async () => {
    db.insertError = 'lock timeout'
    const result = await recordLienDeskRun([notice()], OPTS)
    expect(result.failed.map((f) => f.itemId)).toEqual(['it1'])
    expect(db.invokes).toEqual([])
    expect(result.courtesySent).toEqual([])
  })

  it('an unticked copy sends nothing, and an envelope sent by email gets one email, not two', async () => {
    await recordLienDeskRun([gcWith(notice(), { courtesy: false })], OPTS)
    expect(db.events).toEqual(['insert', 'sent it1'])
    expect(db.invokes).toEqual([])
    db.events = []
    db.inserts = []
    const result = await recordLienDeskRun([gcWith(notice(), { method: 'email', tracking: '' })], OPTS)
    expect(db.invokes).toHaveLength(1)
    // the email method's own send, before the record, with the function's own words
    expect(db.events.slice(0, 2)).toEqual(['email office@lowbeck.test', 'insert'])
    expect(db.invokes[0]!.body.subject).toBeUndefined()
    expect((db.inserts[0] as { sends: { recipient: string; tracking: string }[] }).sends[1]!.tracking).toBe('resend:re_1 → office@lowbeck.test')
    expect(result.courtesySent).toEqual([])
  })

  it('one notice for the jobs at a property emails its courtesy copy once, after every part is recorded', async () => {
    const combined: CombinedRunNotice = {
      ...notice({ label: 'AXO Schertz · 650 + 651', jobNumber: '650 + 651', amount: 38_000 }),
      parts: [
        { itemId: 'it1', jobId: 'j650', jobNumber: '650', label: '650 · AXO Schertz', amount: 33_500, months: ['2026-06', '2026-07'] },
        { itemId: 'it2', jobId: 'j651', jobNumber: '651', label: '651 · AXO Schertz annex', amount: 4_500, months: ['2026-08'] },
      ],
    }
    const result = await recordLienDeskRun([combined], OPTS)
    expect(db.events).toEqual(['insert', 'sent it1', 'sent it2', 'email office@lowbeck.test'])
    expect(result.recorded).toEqual(['it1', 'it2'])
    expect(result.courtesySent).toEqual([{ itemId: 'it1', label: 'AXO Schertz · 650 + 651', email: 'office@lowbeck.test' }])
  })

  it('a notice with a pay offer (v2.4704) asks lien-pay-offer for its filing once it is recorded, and a refusal never un-records it', async () => {
    const result = await recordLienDeskRun([gcWith(notice({ offer: { pct: 10, by: '2026-11-15' } }), { courtesy: false })], OPTS)
    expect(db.events).toEqual(['insert', 'sent it1', 'email undefined'])
    expect(db.invokes[0]).toMatchObject({ name: 'lien-pay-offer', body: { action: 'apply', filing_id: 'f1' } })
    expect(result.recorded).toEqual(['it1'])
    expect(result.offers).toHaveLength(1)
    expect(result.offers[0]).toMatchObject({ jobId: 'j650' })
  })
})

describe('recordLienDeskRun · a copy that went through Docsmit (v2.5532)', () => {
  it('records the piece, its USPS number and the day USPS took it; a paper copy keeps the Mailed on day', async () => {
    const viaDocsmit = { ...notice(), recipients: notice().recipients.map((r) => (r.key === 'owner' ? { ...r, tracking: '9407 9', via: 'docsmit' as const, pieceId: 'p1', pieceStatus: 'mailed' as const, pieceProblem: null, pieceMailedOn: '2026-10-03' } : r)) }
    await recordLienDeskRun([viaDocsmit], { ...OPTS, mailedOn: '2026-10-05' })
    expect((db.inserts[0] as { sends: unknown[] }).sends).toMatchObject([
      { recipient: 'owner', method: 'certified_mail', tracking: '9407 9', sent_on: '2026-10-03', via: 'docsmit', piece_id: 'p1' },
      { recipient: 'original_contractor', method: 'certified_mail', tracking: '9407 2', sent_on: '2026-10-05' },
    ])
  })

  it('a piece USPS has not taken yet records the Mailed on day, and the poll writes the real one later', async () => {
    const sentOnly = { ...notice(), recipients: notice().recipients.map((r) => (r.key === 'owner' ? { ...r, tracking: '', via: 'docsmit' as const, pieceId: 'p1', pieceStatus: 'sent' as const, pieceMailedOn: null } : r)) }
    await recordLienDeskRun([sentOnly], OPTS)
    expect((db.inserts[0] as { sends: Array<{ sent_on: string }> }).sends[0]).toMatchObject({ tracking: '', sent_on: '2026-10-06', via: 'docsmit', piece_id: 'p1' })
  })
})

describe('buildRunNoticePdf · the attachment the courtesy preview shows (v2.5073)', () => {
  it('asks for the owner’s cover letter on one page, and for no other paper (v2.7071)', async () => {
    pdfAsks.length = 0
    await buildRunNoticePdf(notice({ coverLetter: 'To the owner of the property:\n\n• Have the builder pay us.' }), 'owner', [], [])
    // The form is drawn first, then the letter that rides in front of it.
    expect(pdfAsks).toEqual(['', 'one-page'])
    pdfAsks.length = 0
    await buildRunNoticePdf(notice({ coverLetter: 'To the owner of the property:' }), 'original_contractor', [], [])
    expect(pdfAsks).toEqual([''])
  })

  it('is the PDF the courtesy email attaches, byte for byte', async () => {
    const shown = await buildRunNoticePdf(notice(), 'original_contractor', [], [])
    await recordLienDeskRun([notice()], OPTS)
    expect(db.invokes).toHaveLength(1)
    expect(btoa(await shown.text())).toBe(db.invokes[0]!.body.pdf_base64)
    expect(db.invokes[0]!.body.pdf_filename).toBe('notice-53-056-650.pdf')
  })
})

describe('the day the item says it went (punch list #243, PR 2)', () => {
  it('a run recorded in a later sitting marks the item sent at noon of the Mailed on day; one recorded the day it went leaves the stamp to the trigger', async () => {
    db.events = []
    await recordLienDeskRun([notice()], { ...OPTS, mailedOn: '2026-09-22' })
    expect(db.events).toContain('sent it1 on 2026-09-22T17:00:00.000Z')
    db.events = []
    await recordLienDeskRun([notice()], OPTS)
    expect(db.events).toContain('sent it1')
    expect(db.events.some((e) => e.startsWith('sent it1 on'))).toBe(false)
  })
})

describe('recordLienDeskRun · an envelope’s receipt (v2.7695)', () => {
  it('writes each paper copy’s receipt with its send, and none for a copy that has none', async () => {
    const n = notice()
    await recordLienDeskRun([{ ...n, recipients: n.recipients.map((r) => (r.key === 'owner' ? { ...r, receiptUrl: ' https://drive.google.com/file/d/r1/view ' } : r)) }], OPTS)
    const sends = (db.inserts[0] as { sends: Array<Record<string, string>> }).sends
    expect(sends[0]).toMatchObject({ recipient: 'owner', receipt_url: 'https://drive.google.com/file/d/r1/view' })
    expect('receipt_url' in sends[1]!).toBe(false)
  })
})
