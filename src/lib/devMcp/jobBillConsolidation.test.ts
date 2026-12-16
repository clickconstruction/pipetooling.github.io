import { expect, it } from 'vitest'
import { consolidate, type BillingIO } from '../../../supabase/functions/dev-mcp/consolidation'

const job = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'
const items = ['1', '2', '3'].map((i) => ({ id: job.slice(0, -1) + i, label: 'Draw ' + i }))
const request = { job_id: job, mode: 'test', expected_cents: 6125, items }
function fixture() {
  const j = { id: job, customer_id: job, status: 'billed', payments_made: 50, revenue: 111.25, job_name: 'Example' }
  const payer = { name: 'Example Inc', stripe_customer_id_test: 'cus_Example' }
  const rows = items.map(({ id }, index) => ({
    id,
    amount: [70, 30, 11.25][index]!,
    status: 'billed',
    stripe_mode: 'test',
    stripe_invoice_id: 'in_ABC' + index,
  }))
  const payment = { id: 'paid', invoice_id: items[0]!.id, amount: 50, mercury_transaction_id: 'bank' }
  const originals = rows.map((r, index) => ({
    id: r.stripe_invoice_id,
    number: 'item' + index,
    status: 'open',
    customer: 'cus_Example',
    total: r.amount * 100,
    amount_remaining: r.amount * 100,
    amount_paid: 0,
    currency: 'usd',
    livemode: false,
    collection_method: 'send_invoice',
    payment_intent: { status: 'requires_payment_method' },
  }))
  let saved: Awaited<ReturnType<BillingIO['existing']>> = null
  const writes: string[] = []
  const lines: Record<string, unknown>[] = []
  const draft = {
    id: 'in_example',
    number: 'combined',
    status: 'draft',
    amount_due: 6125,
    total: 6125,
    amount_remaining: 6125,
    amount_paid: 0,
    lines: { data: lines, has_more: false },
    customer: 'cus_Example',
    currency: 'usd',
    livemode: false,
    collection_method: 'send_invoice',
    auto_advance: false,
    metadata: { pt_consolidation: '' },
    payment_settings: { payment_method_types: ['card'] },
    hosted_invoice_url: 'https://invoice.stripe.com/example',
  }
  const io: BillingIO = {
    rows: async (table) =>
      ({ jobs_ledger: [j], customers: [payer], jobs_ledger_invoices: rows, jobs_ledger_payments: [payment] })[table] ??
      [],
    existing: async () => saved,
    reserve: async (s) => {
      saved = s
    },
    activate: async (s) => {
      expect(originals.every((x) => x.status === 'void')).toBe(true)
      s.state = 'collecting'
    },
    stripe: async (path, body, key) => {
      if (body) {
        expect(key).toBeTruthy()
        writes.push(path)
      }
      if (path === 'invoices') {
        draft.metadata.pt_consolidation = body!['metadata[pt_consolidation]']!
        return draft
      }
      if (path === 'invoiceitems') {
        lines.push({ amount: Number(body!.amount), description: body!.description })
        return {}
      }
      if (path.startsWith('invoices/in_example')) {
        if (path.endsWith('finalize')) {
          expect(saved?.state).toBe('collecting')
          draft.status = 'open'
        }
        return draft
      }
      const b = originals.find((o) => path.includes(o.id))!
      if (path.endsWith('/void')) b.status = 'void'
      return b
    },
  }
  const preview = async () => String((await consolidate(io, 'dev', request, false)).plan_hash)
  const apply = (hash: string) => consolidate(io, 'dev', request, true, hash)
  return { preview, apply, draft, writes, originals, payment, io, lines }
}
it('plans without writing, applies one card bill, and safely reads the link back on retry', async () => {
  const f = fixture()
  const hash = await f.preview()
  expect(f.writes).toEqual([])
  await expect(f.apply('stale')).rejects.toThrow('Plan changed')
  expect(f.writes).toEqual([])
  const result = await f.apply(hash)
  expect(result).toMatchObject({ amount_cents: 6125, sent: false, link: f.draft.hosted_invoice_url })
  expect(f.lines.map((l) => l.amount)).toEqual([2000, 3000, 1125])
  expect(await f.apply(hash)).toEqual(result)
  expect(f.writes).toEqual([
    'invoices',
    'invoiceitems',
    'invoiceitems',
    'invoiceitems',
    ...f.originals.map((b) => 'invoices/' + b.id + '/void'),
    'invoices/in_example/finalize',
  ])
})
it('fails closed on duplicate sources, changing payments, processing, wrong customer or mode', async () => {
  const f = fixture()
  const hash = await f.preview()
  await expect(consolidate(f.io, 'dev', { ...request, items: [items[0], items[0]] }, false)).rejects.toThrow()
  for (const patch of [
    { customer: 'cus_other' },
    { livemode: true },
    { status: 'paid' },
    { amount_remaining: 1 },
    { payment_intent: { status: 'processing' } },
  ]) {
    const b = f.originals[0]!,
      old = { ...b }
    Object.assign(b, patch)
    await expect(f.apply(hash)).rejects.toThrow()
    Object.assign(b, old)
  }
  f.payment.amount = 51
  await expect(f.apply(hash)).rejects.toThrow()
  expect(f.writes).toEqual([])
})
it('never voids originals on a draft discrepancy', async () => {
  const f = fixture()
  f.draft.amount_due += 10
  await expect(f.apply(await f.preview())).rejects.toThrow('Replacement')
  expect(f.originals.every((x) => x.status === 'open')).toBe(true)
})
it('holds after a failed void and resumes the original draft once', async () => {
  const f = fixture()
  const hash = await f.preview()
  const stripe = f.io.stripe
  f.io.stripe = async (...args) => {
    if (args[0].endsWith('ABC1/void')) throw Error('interrupted')
    return stripe(...args)
  }
  await expect(f.apply(hash)).rejects.toThrow('interrupted')
  expect(f.draft.status).toBe('draft')
  f.io.stripe = stripe
  await f.apply(hash)
  expect(f.writes.filter((x) => x === 'invoices')).toHaveLength(1)
  expect(f.originals.every((x) => x.status === 'void')).toBe(true)
})
