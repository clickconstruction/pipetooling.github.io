import { it, expect, vi } from 'vitest'
const base = '../../../supabase/functions/dev-mcp/review/'
const { office, hostedReview } = await import(base + 'hosted.js')
const { compareBalances } = await import(base + 'balances.js')
const { groupMail } = await import(base + 'evidence-mail.js')
const { sourceRegister } = await import(base + 'register.js')
const { attachment, withHistory } = await import(base + 'evidence-store.js')
const { searchEvidence } = await import(base + 'evidence.js')
const id = '11111111-1111-4111-8000-111111111111'
const entry = '22222222-2222-4222-8000-111111111111'
it('refuses an inactive identity, hidden job, wrong reader scope and arbitrary calls', async () => {
  for (const role of ['controller', 'assistant', 'dev', 'master_technician'])
    expect(office({ role })).toBe(true)
  for (const profile of [
    { role: 'dev', archived_at: 'y' },
    { role: 'dev', is_sample: true },
    { role: 'dev', is_digital_twin: true },
    { role: 'estimator' },
  ])
    expect(office(profile)).toBe(false)
  const read = vi.fn()
  const options = {
    who: { role: 'assistant' },
    authorize: async () => true,
    read,
  }
  await expect(
    hostedReview(
      'get_job_case_brief',
      { job_id: id },
      { ...options, authorize: async () => false },
    ),
  ).rejects.toThrow('Job access')
  await expect(
    hostedReview(
      'search_job_evidence',
      { job_id: id, sources: ['mail'] },
      options,
    ),
  ).rejects.toThrow('developer')
  await expect(
    hostedReview(
      'search_job_evidence',
      { job_id: id, sources: ['case'], table: 'users' },
      options,
    ),
  ).rejects.toThrow('fields')
  await expect(
    hostedReview('apply_bill', { job_id: id }, options),
  ).rejects.toThrow('Unknown')
  await expect(withHistory('', id, read, { jobId: entry })).rejects.toThrow(
    'authorization',
  )
  expect(read).not.toHaveBeenCalled()
})
it('binds dated office evidence to its job and honors a later withdrawal', () => {
  const row = {
    job_id: id,
    id: entry,
    review_source: {
      kind: 'deed',
      url: 'https://example.org/d',
      as_of: '2026-10-01',
      name: 'Sample',
    },
  }
  expect(sourceRegister([row], id).identities[0].name).toBe('Sample')
  expect(sourceRegister([row], entry).identities).toHaveLength(0)
  expect(
    sourceRegister(
      [
        { job_id: id, id, review_source: { kind: 'withdraw', target: entry } },
        row,
      ],
      id,
    ).identities,
  ).toHaveLength(0)
})
it('compares the linked job balance in cents using only authenticated live invoice references', async () => {
  const rows = async () => [
    { job_id: id, id: entry, stripe_invoice_id: 'in_ABC', stripe_mode: 'live' },
  ]
  const financials = {
    invoices: [{ id: entry, amount: 100, allocated: 90, status: 'billed' }],
  }
  const fetcher = vi.fn(async () => ({
    ok: true,
    json: async () => ({
      id: 'in_ABC',
      currency: 'usd',
      livemode: true,
      amount_remaining: 10000,
      status: 'open',
      hosted_invoice_url: 'never-return',
    }),
  }))
  const report = await compareBalances(
    financials,
    id,
    { rows },
    () => 'secret',
    fetcher,
  )
  expect(report.invoices[0].ledger_open).toBe(10)
  expect(report.conflicts[0].code).toBe('bill_balance')
  expect(JSON.stringify(report)).not.toMatch(/secret|never-return/)
  await compareBalances(financials, entry, { rows }, () => 'secret', fetcher)
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect(fetcher).toHaveBeenCalledWith(
    'https://api.stripe.com/v1/invoices/in_ABC',
    expect.objectContaining({ method: 'GET' }),
  )
})
it('groups probable cross-mailbox copies and preserves distinct messages', () => {
  const a = {
    account: 'a',
    id: 'a1',
    from: 'sender',
    date: '2026-11-01T02:00:00Z',
    snippet: 'same',
  }
  const b = { ...a, account: 'b', id: 'b1' }
  const rows = groupMail([a, b, { ...b, id: 'b2', snippet: 'different' }])
  expect(rows).toHaveLength(2)
  expect(
    rows.map((r: { copies: unknown[] }) => r.copies.length).sort(),
  ).toEqual([1, 2])
})
it('revalidates the original even on a cache hit and honors restricted reads', async () => {
  const source = { account: 'a', name: 'receipt', id: 'a1' }
  const file = {
    ...source,
    sha256: 'a'.repeat(64),
    offset: 0,
    next_offset: null,
    chars: 4,
    text: 'read',
  }
  const run = vi.fn(async () => file)
  const data = new Map()
  const cache = {
    cached: (k: string) => data.get(k),
    store: (k: string, v: unknown) => data.set(k, v),
  }
  for (const opt of [true, true, false])
    await attachment({ run }, cache, source, '', opt, {}, {})
  expect(run).toHaveBeenCalledTimes(5)
})
it('separates returning a snippet from reviewing a version and retains incremental search coverage', async () => {
  const state = { seen: {}, queries: {}, reviewed: {}, pages: {} }
  const base = {
    jobId: id,
    transact: (fn: (arg: unknown) => unknown) => fn(state),
  }
  let body = 'review'
  const call = async (verb: string) =>
    verb === 'whoami'
      ? { reads_as: { email: 'example@example.org' } }
      : verb === 'get_job'
        ? { job: { id } }
        : { data: [{ job_id: id, id: entry, entry_no: 1, kind: 'note', body }] }
  const opts = { base, call, registerFor: async () => ({}) }
  const args = { job_id: id, sources: ['case'], changes_only: true }
  const a = await searchEvidence(args, opts)
  expect(a.results[0].reviewed_at).toBeUndefined()
  expect(a.coverage.baseline).toBe(true)
  await searchEvidence({ job_id: id, reviewed: [a.results[0].ref] }, opts)
  expect((await searchEvidence(args, opts)).results).toHaveLength(0)
  body = 'updated'
  const b = await searchEvidence(args, opts)
  expect(b.results[0].reviewed_at).toBeUndefined()
  expect(b.coverage_report).toContain('Changes since')
})
it('retains conflicting reviewed parcels and postal exceptions when external checks are offline', async () => {
  const { verifyCase } = await import(base + 'verification.js')
  const report = await verifyCase({
    core: { job: { job: { id } }, context: {}, liens: {} },
    data: { property: [{ parcel_id: 'R1' }] },
    register: {
      identities: [{ role: 'reviewed parcel', parcel_id: 'R2' }],
      observations: [
        { tracking: '12345678901234567890', fact: 'returned to sender' },
      ],
    },
    today: '2026-12-14',
    live: false,
  })
  expect(report.conflicts.map((c: { code: string }) => c.code)).toEqual(
    expect.arrayContaining(['parcel', 'postal_exception']),
  )
  expect(report.verification.coverage).toContain('0 of 1')
})

it('only clears an original link warning after checking both the void and replacement', async () => {
  const { checkReplacement } = await import(base + 'balances.js')
  const report = {
    invoices: [
      { invoice_id: id, mode: 'live', ledger_open: 7, status: 'void' },
    ],
    gaps: [],
    conflicts: [{ code: 'bill_balance' }],
  }
  const saved = {
    replacement: 'in_Z',
    plan_hash: 'hash',
    state: 'collecting',
    plan: {
      mode: 'live',
      lines: [{ id, due: 700, number: 'example' }],
      total: 700,
      customer: 'cus_Z',
    },
  }
  const fetcher = async () => ({
    ok: true,
    json: async () => ({
      id: 'in_Z',
      livemode: true,
      currency: 'usd',
      total: 700,
      amount_remaining: 700,
      number: 'combined',
      customer: 'cus_Z',
      status: 'open',
      metadata: { pt_consolidation: 'hash' },
    }),
  })
  const check = () => checkReplacement(report, saved, () => 'test', fetcher)
  expect((await check()).combined.open).toBe(7)
  saved.plan.total = 500
  expect((await check()).conflicts).toHaveLength(2)
  saved.plan.total = 700
  report.invoices[0]!.status = 'open'
  expect((await check()).combined).toBeUndefined()
})
