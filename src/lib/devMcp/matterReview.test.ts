import { describe, expect, it, vi } from 'vitest'
import type { MatterArgs, MatterContext } from '../../../supabase/functions/_shared/matterContext'
import { replyText } from '../../../supabase/functions/_shared/devMcpDoor'
import { reviewMatter } from '../../../supabase/functions/_shared/matterReview'

const matter_id = '11111111-1111-4111-8111-111111111111'
const job_id = '22222222-2222-4222-8222-222222222222'
const change = '33333333-3333-4333-8333-333333333333'
const id = '44444444-4444-4444-8444-444444444444'
const other = '55555555-5555-4555-8555-555555555555'
const scope = { sources: ['local', 'messages'], job_ids: [job_id, change] }
const file = (part_id: string, ...pages: string[]) => ({
  part_id, pages, page_count: pages.length, name: 'copy.pdf', available: true,
  content_base64: 'SECRET_BYTES', sha256: 'synthetic-digest',
})
const item = {
  job_id, id, source: 'local', source_id: 'example', sent_at: '2026-03-20T03:12:00Z',
  fidelity: 'reconstructed', body: '', subject: '', files: [] as MatterArgs[],
  digest: 'version-1', metadata: { private: 'SECRET_METADATA' },
}

function context(items: MatterArgs[], override?: (action: string, input: MatterArgs) => MatterArgs | undefined) {
  const forbidden = vi.fn(async (): Promise<never> => { throw new Error('Unexpected access') })
  const archive = vi.fn(async (action: string, input: MatterArgs) => {
    expect(input.matter_id).toBe(matter_id)
    const result = override?.(action, input)
    if (result) return result
    if (action === 'archive_sources') return scope
    if (action !== 'get_matter_communications') return forbidden()
    const matches = items.filter(i => !input.job_id || i.job_id === input.job_id)
    if (input.id) return { items: matches.filter(i => i.id === input.id) }
    const start = Number(input.offset)
    return {
      items: matches.slice(start, start + Number(input.limit)).map(i => ({ id: i.id, body: 'SECRET_PREVIEW' })),
      total: matches.length, coverage: { unavailable: 2 },
    }
  })
  return { archive, userId: 'synthetic', reader: { rows: forbidden, rpc: forbidden }, invoke: forbidden } satisfies MatterContext
}

describe('matter archive review', () => {
  it('compares successive applications in cents by job and number, keeping approval, disbursement and receipt distinct', async () => {
    const ctx = context([{ ...item, files: [
      file('late', 'Pay application #2\nWork period February\nScheduled value: $2,110\nStored materials: $250.30\nRetainage: $50\nChange orders: $110',
        'Carry forward: $1,010.05\nLess previous certificates for payment: $900\nBilled: $100.10\nApproved: $90\nDisbursed: $70\nReceived: $60'),
      file('early', 'Pay app #1\nSchedule of values: $2,000\nMaterials presently stored: $300.31\nRetainage: $100\nChange orders: $0\nTotal completed and stored to date: $1,000.05\nTotal earned less retainage: $900'),
    ] }])
    const out = await reviewMatter('reconcile_pay_apps', { matter_id, job_id }, ctx)
    expect(out).toMatchObject({
      inputs: { matter_id, job_id, limit: 10, offset: 0 },
      applications: [{ number: 1 }, { number: 2 }],
      comparisons: expect.arrayContaining([
        expect.objectContaining({ check: 'billed_to_approved', delta_cents: -1010 }),
        expect.objectContaining({ check: 'approved_to_disbursed', delta_cents: -2000 }),
        expect.objectContaining({ check: 'disbursed_to_received', delta_cents: -1000 }),
        expect.objectContaining({ check: 'schedule', delta_cents: 11000 }),
        expect.objectContaining({ check: 'stored', delta_cents: -5001 }),
        expect.objectContaining({ check: 'retainage', delta_cents: -5000 }),
        expect.objectContaining({ check: 'changes', delta_cents: 11000 }),
        expect.objectContaining({ check: 'carry_forward_certificates', delta_cents: 0 }),
        expect.objectContaining({ flag: 'unexplained_carry_forward', delta_cents: 1000,
          from: expect.objectContaining({ id, page: 1, part_id: 'early' }),
          to: expect.objectContaining({ id, page: 2, part_id: 'late' }) }),
      ]),
    })
    expect(ctx.invoke).not.toHaveBeenCalled()
    expect(JSON.stringify(out)).not.toContain('SECRET')
  })

  it('does not total duplicate amounts, versions, percentages or separate jobs', async () => {
    const ctx = context([
      { ...item, files: [
        file('v1', 'Pay app #1\nStored materials: $80\nRetainage: 10%\nBilled: $55\nBilled: $56'),
        file('v2', 'Pay app #1\nStored materials: $50'),
        file('v3', 'Pay app #2\nStored materials: $80'),
      ] },
      { ...item, id: other, job_id: change, files: [file('v4', 'Pay app #3\nStored materials: $10')] },
    ])
    const out = await reviewMatter('reconcile_pay_apps', { matter_id }, ctx)
    expect(out).toMatchObject({
      comparisons: [],
      gaps: expect.arrayContaining([
        expect.objectContaining({ field: 'billed', reason: 'ambiguous_amount' }),
        expect.objectContaining({ reason: 'multiple_versions_of_application' }),
        expect.objectContaining({ reason: 'missing_or_ambiguous_predecessor_pair' }),
      ]),
    })
    expect(JSON.stringify(out)).not.toContain('"field":"retainage"')
  })

  it('compares only requested parts and pages and does not trust caller-supplied text or sources', async () => {
    const ctx = context([{ ...item, body: 'SECRET_BODY', files: [
      file('a', 'Subcontract between Maple Works and Birch Crew\nRev 1\nTermination after written notice.'),
      file('b', 'SECRET_OMITTED', 'Agreement revision 2\nTermination upon default.\nCure within five days.\nPayment terms.\nClaim notice.\nPrime contract incorporated.'),
      file('c', 'SECRET_UNSELECTED'),
    ] }])
    const documents = [{ id, part_id: 'a' }, { id, part_id: 'b', pages: [2] }]
    const out = await reviewMatter('compare_contract_terms', {
      matter_id, documents, sources: ['SECRET_SOURCE'], text: 'SECRET_TEXT', items: [{ id: other }],
    }, ctx)
    expect(out).toMatchObject({
      inputs: { matter_id, documents },
      documents: [{ part_id: 'a', digest: 'version-1' }, { part_id: 'b', pages_read: [2] }],
      comparison: expect.arrayContaining([expect.objectContaining({ topic: 'termination', versions: [
        expect.objectContaining({ excerpts: [expect.objectContaining({ page: 1 })] }),
        expect.objectContaining({ excerpts: [expect.objectContaining({ page: 2 })] }),
      ] })]),
      gaps: expect.arrayContaining([expect.objectContaining({ reason: 'no_matching_text', field: 'receipt' })]),
    })
    expect(JSON.stringify(out)).not.toContain('SECRET')
    expect(ctx.archive).toHaveBeenCalledTimes(3)
  })

  it('separates bond service leads by recipient and leaves proof open, including unavailable pages', async () => {
    const ctx = context([{ ...item, source: 'messages', fidelity: 'truncated', body: 'Service sent to Maple Team on Feb 3',
      files: [{ ...file('b', 'Payment bond\nSurety: Lake Mutual\nPrincipal: Maple Team\nObligee: Hill Works',
        'Rider dated March 2\nSecond tier\nWork month February\nDelivered to Lake Mutual via courier', ''), page_count: 4 }],
    }, { ...item, id: other }], action => action === 'read_evidence_page' ? { error: 'SECRET_REASON' } : undefined)
    const out = await reviewMatter('get_public_bond_review', { matter_id, q: 'bond', limit: 1 }, ctx)
    expect(out).toMatchObject({
      coverage: { total: 2, next_offset: 1, archive_coverage: { unavailable: 2 } },
      by_topic: { amendment: [{ part_id: 'b', page: 2 }], work_month: [{ page: 2 }], tier: [{ page: 2 }] },
      service_records: [
        { recipient_text: 'Maple Team', page: null, proof_gaps: expect.arrayContaining(['no_proof_reference_on_line']) },
        { recipient_text: 'Lake Mutual', page: 2, proof_gaps: ['verify_recipient_date_contents_and_proof'] },
      ],
      gaps: expect.arrayContaining([
        expect.objectContaining({ reason: 'truncated_source' }),
        expect.objectContaining({ reason: 'more_archive_items' }),
        expect.objectContaining({ reason: 'no_extracted_text', page: 3 }),
        expect.objectContaining({ reason: 'page_unavailable', page: 4 }),
      ]),
    })
    expect(ctx.archive).toHaveBeenCalledWith('get_matter_communications', { matter_id, q: 'bond', limit: 1, offset: 0, view: 'all' })
    expect(JSON.stringify(out)).not.toContain('SECRET')
  })

  it('refuses a revoked grant even after reading the first matching item', async () => {
    let checks = 0
    const ctx = context([{ ...item, body: 'Bond SECRET' }], action =>
      action === 'archive_sources' && ++checks > 1 ? { ...scope, sources: [] } : undefined)
    await expect(reviewMatter('get_public_bond_review', { matter_id }, ctx)).rejects.toThrow('access changed')
  })

  it.each([{ source: 'other' }, { job_id: other }, { matter_id: other }])('rejects mismatched detail scope %o', patch => {
    const ctx = context([{ ...item, ...patch }])
    return expect(reviewMatter('compare_contract_terms', { matter_id, documents: [{ id }] }, ctx)).rejects.toThrow('scope mismatch')
  })

  it('denies unavailable scopes and malformed selections before reading documents', async () => {
    const ctx = context([], () => { throw new Error('SECRET') })
    await expect(reviewMatter('get_public_bond_review', { matter_id, documents: [{ id, pages: [0] }] }, ctx)).rejects.toThrow('1-based')
    await expect(reviewMatter('apply_matter_import', { matter_id }, ctx)).rejects.toThrow('Unknown')
    expect(ctx.archive).not.toHaveBeenCalled()
    await expect(reviewMatter('compare_contract_terms', { matter_id }, ctx)).rejects.toThrow('Archive read unavailable')
    expect(ctx.archive).toHaveBeenCalledTimes(1)
  })

  it('reports limits without claiming complete review or using partial operands', async () => {
    const ctx = context([{ ...item, files: [file('long', 'Pay app #1\nBilled: $10\n' + 'Retainage\n'.repeat(300))] }])
    const out = await reviewMatter('reconcile_pay_apps', { matter_id }, ctx)
    expect(out).toMatchObject({ coverage: { capped: true }, applications: [], comparisons: [],
      gaps: expect.arrayContaining([expect.objectContaining({ reason: 'review_limit' })]) })
  })

  it('restricts explicit IDs to those records and never widens an empty or mixed selection', async () => {
    const ctx = context([{ ...item, body: 'Bond 3' }, { ...item, id: other, body: 'Bond SECRET' }])
    const result = await reviewMatter('get_public_bond_review', { matter_id, ids: [id] }, ctx)
    expect(result).toMatchObject({ inputs: { matter_id, ids: [id] }, documents: [{ id }] })
    expect(JSON.stringify(result)).not.toContain('SECRET')
    expect(ctx.archive).toHaveBeenCalledTimes(3)
    for (const bad of [{ ids: [] }, { ids: [id], documents: [{ id: other }] }, { ids: [id], q: 'bond' }]) {
      await expect(reviewMatter('get_public_bond_review', { matter_id, ...bad }, ctx)).rejects.toThrow('archive ids')
    }
    expect(ctx.archive).toHaveBeenCalledTimes(3)
  })

  it('returns a version-matched page, withholds mismatched pages and flags unavailable items', async () => {
    const ctx = context([{ ...item, files: [{ ...file('x'), page_count: 2 }] }], (action, input) =>
      action === 'read_evidence_page' ? {
        ...input, source: item.source, job_id, digest: input.page === 1 ? item.digest : 'different',
        text: input.page === 1 ? 'Principal: Cedar Works' : 'Principal: SECRET',
      } : undefined)
    const result = await reviewMatter('get_public_bond_review', { matter_id, ids: [id, other] }, ctx)
    expect(result).toMatchObject({
      documents: [{ hits: [{ page: 1, excerpt: 'Principal: Cedar Works' }] }],
      gaps: expect.arrayContaining([
        expect.objectContaining({ reason: 'page_unavailable', page: 2 }),
        expect.objectContaining({ reason: 'item_unavailable', id: other }),
      ]),
    })
    expect(JSON.stringify(result)).not.toContain('SECRET')
  })

  it('keeps the matched words from long OCR lines and marks unpaginated extracts', async () => {
    const ctx = context([{ ...item, files: [
      file('scan', 'Contract ' + 'a'.repeat(1200) + ' Termination requires notice.'),
      { part_id: 'draft', name: 'draft.txt', text: 'Correction period is five days.' },
    ] }])
    const result = await reviewMatter('compare_contract_terms', { matter_id }, ctx)
    expect(result).toMatchObject({
      documents: [
        { hits: [{ page: 1, column: 1 }, { page: 1, excerpt: expect.stringContaining('Termination requires notice.') }] },
        { hits: [{ page: null, topics: ['correction'] }] },
      ],
      gaps: expect.arrayContaining([expect.objectContaining({ part_id: 'draft', reason: 'unpaginated_text' })]),
    })
  })

  it('keeps oversized reviews valid through the MCP reply formatter', async () => {
    const page = ('Agreement rev 2. Correction, payment and termination notice. ' + 'a'.repeat(320) + '\n').repeat(75)
    const ctx = context([{ ...item, files: [file('dense', page)] }])
    const out = await reviewMatter('compare_contract_terms', { matter_id }, ctx)
    expect(JSON.parse(replyText(out))).toMatchObject({
      coverage: { capped: true },
      documents: [{ part_id: 'dense' }],
      gaps: expect.arrayContaining([expect.objectContaining({ reason: 'analysis_omitted_for_size' })]),
    })
  })

  it('compares separately documented payments by job and application without summing duplicate remittances', async () => {
    const receipt = file('receipt', 'Application No. 3\nPayment received: $83.00')
    const ctx = context([
      { ...item, files: [
        file('app', 'Application No. 3\nAmount billed: $100.00\nAmount certified: $90.00'),
        file('check', 'Application No. 3\nAmount paid: $85.00'), receipt,
      ] },
      { ...item, id: other, files: [receipt] },
    ])
    const single = await reviewMatter('reconcile_pay_apps', { matter_id, ids: [id] }, ctx)
    expect(single).toMatchObject({
      applications: [{ number: 3 }],
      payment_records: [{ part_id: 'check' }, { part_id: 'receipt' }],
      comparisons: expect.arrayContaining([
        expect.objectContaining({ check: 'approved_to_disbursed', delta_cents: -500 }),
        expect.objectContaining({ check: 'disbursed_to_received', delta_cents: -200 }),
      ]),
    })
    const duplicate = await reviewMatter('reconcile_pay_apps', { matter_id }, ctx)
    expect(duplicate).toMatchObject({
      gaps: expect.arrayContaining([expect.objectContaining({ reason: 'multiple_payment_records', field: 'received' })]),
      comparisons: expect.not.arrayContaining([expect.objectContaining({ check: 'disbursed_to_received' })]),
    })
  })
})
