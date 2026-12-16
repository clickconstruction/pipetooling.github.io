import { describe, it, expect } from 'vitest'
import {
  closeout,
  closeoutTools,
  conflicts,
  type Facts,
  type CloseoutIO,
} from '../../../supabase/functions/dev-mcp/closeout'
import { mcpHandler, mcpText } from '../../../supabase/functions/_shared/mcpJsonRpc'
import { duplicateRecipientTracking } from '../jobs/lienDeskRun'
const id = (n: number) => '11111111-1111-1111-1111-' + String(n).padStart(12, '0')
const args = {
  job_id: id(1),
  invoice_id: id(2),
  item_id: id(3),
  reason: 'Signed agreement matches the posted checks',
  approve_ledger: true,
  mode: 'test',
  agreed_cents: 3250000,
  reduce_cents: 100000,
  credit_cents: 100000,
  outside_cents: 570000,
  line_id: id(4),
  evidence_id: id(5),
}
function setup() {
  const payments = [
    {
      job_id: id(1),
      id: id(10),
      amount: 26800,
      invoice_id: id(6),
      mercury_transaction_id: id(7),
    },
    {
      job_id: id(1),
      id: id(11),
      amount: 5700,
      invoice_id: id(2),
      mercury_transaction_id: id(8),
    },
  ]
  const bank = {
    status: 'sent',
    currency: 'USD',
    posted_at: '2026-01-04T17:00:00Z',
  }
  const f: Facts = {
    job: {
      id: id(1),
      revenue: 33500,
      paid: 32500,
      status: 'billed',
      customer_test: 'cus_ZZ',
    },
    property: {},
    payments,
    lines: [
      {
        id: id(4),
        line_kind: 'work',
        name: 'Contract',
        line_unit_price: 33500,
        count: 1,
      },
    ],
    evidence: [{ id: id(5), eligible: true, amount_cents: 3250000 }],
    bank: [
      {
        ...bank,
        id: id(7),
        amount: 27000,
        splits: [payments[0]!, { ...payments[0]!, id: id(12), job_id: id(9), amount: 200 }],
      },
      { ...bank, id: id(8), amount: 5700, splits: [payments[1]!] },
      {
        ...bank,
        id: id(13),
        amount: 5700,
        splits: [],
        status: 'failed',
        returned: true,
        replaced_by_mercury_transaction_id: id(8),
      },
    ],
    bills: [
      {
        id: id(6),
        status: 'paid',
        amount: 26800,
        stripe_invoice_id: null,
        stripe_mode: 'test',
      },
      {
        id: id(2),
        status: 'billed',
        amount: 6700,
        stripe_mode: 'test',
        stripe_invoice_id: 'in_ZZ',
        stripe_invoice_status: 'open',
      },
    ],
    papers: [
      {
        id: id(3),
        kind: 'notice_53_056',
        status: 'approved',
        signed_at: 'earlier',
        printed_at: 'later',
        months: ['2026-03'],
        claim: '6700',
      },
    ],
    waivers: [{ form_type: 'unconditional_final', signed_at: 'earlier' }],
    filings: [],
    mail: [],
    claim_correction: null,
  }
  const state: Awaited<ReturnType<CloseoutIO['read']>> = {
    facts: f,
    run: null,
    revision: 'start',
  }
  const calls: string[] = []
  const s = {
    id: 'in_ZZ',
    currency: 'usd',
    status: 'open',
    customer: 'cus_ZZ',
    total: 670000,
    amount_remaining: 670000,
    amount_paid: 0,
    pre_payment_credit_notes_amount: 0,
    post_payment_credit_notes_amount: 0,
    paid_out_of_band: false,
    collection_method: 'send_invoice',
    livemode: false,
  }
  const notes: Record<string, unknown>[] = []
  const responses = new Map<string, Record<string, unknown>>()
  let fail = ''
  const io: CloseoutIO = {
    read: async () => state,
    advance: async (step, _hash, plan, credit) => {
      if (state.run?.phase === 'done') return state.run
      if (!state.run)
        state.run = {
          phase: 'reserved',
          plan,
          facts_hash: state.revision,
          credit_id: null,
          created_at: 'today',
        }
      if (step === 'ledger' && state.run.phase === 'reserved') {
        calls.push(step)
        state.run = { ...state.run, phase: 'ledger', credit_id: credit ?? null }
        f.job.status = 'paid'
        f.job.revenue = 32500
        f.bills[1]!.amount = 5700
        f.bills[1]!.status = 'paid'
        f.lines[0]!.line_unit_price = 32500
      }
      if (step === 'finish') {
        calls.push(step)
        state.run = { ...state.run, phase: 'done' }
      }
      return state.run
    },
    stripe: (mode) => async (path, body, key) => {
      expect(mode).toBe('test')
      if (!body) return path.startsWith('credit_notes') ? { data: notes } : s
      expect(key).toMatch(/^closeout-[0-9a-f]{64}-/)
      if (responses.has(String(key))) return responses.get(String(key))!
      calls.push(path)
      if (path === 'credit_notes') {
        expect(body.amount).toBe('100000')
        notes.push({
          id: 'cn_ZZ',
          type: 'pre_payment',
          amount: 100000,
          invoice: s.id,
          metadata: { closeout: body['metadata[closeout]'] },
          status: 'issued',
        })
        s.amount_remaining -= 100000
        s.pre_payment_credit_notes_amount += 100000
      } else {
        expect(path).toBe('invoices/in_ZZ/pay')
        expect(body).toEqual({ paid_out_of_band: 'true' })
        expect(f.bills[1]!.status).toBe('paid')
        s.amount_remaining = 0
        s.paid_out_of_band = true
        s.amount_paid = 570000
        s.status = 'paid'
      }
      responses.set(String(key), path === 'credit_notes' ? notes[0]! : s)
      if (fail === path) throw new Error('response lost')
      return path === 'credit_notes' ? notes[0]! : s
    },
  }
  const call = (name: string, input: Record<string, unknown>) => closeout(io, id(90), name, input)
  const plan = async () => {
    const result = await call('plan_job_closeout', args)
    if (!('plan_hash' in result)) throw Error()
    return result.plan_hash
  }
  const apply = (hash: string) => call('apply_job_closeout', { ...args, plan_hash: hash })
  return {
    call,
    plan,
    apply,
    calls,
    state,
    f,
    s,
    notes,
    lose: (path: string) => {
      fail = path
    },
  }
}
describe('verified closeout', () => {
  it('keeps a simultaneous double press to one provider effect and one ledger commit', async () => {
    const t = setup()
    const h = await t.plan()
    const results = await Promise.allSettled([t.apply(h), t.apply(h)])
    expect(results.some((r) => r.status === 'fulfilled')).toBe(true)
    expect(t.calls).toEqual(['credit_notes', 'ledger', 'invoices/in_ZZ/pay', 'finish'])
  })
  it('separates billing correction, outside settlement and an individual paid affidavit', async () => {
    const t = setup()
    const {
      job_id,
      invoice_id,
      reason,
      approve_ledger,
      agreed_cents,
      line_id,
      evidence_id,
      reduce_cents,
      mode,
      credit_cents,
      outside_cents,
    } = args
    const bill = { job_id, invoice_id, reason, approve_ledger, agreed_cents }
    t.f.bills[1]!.stripe_invoice_id = null
    await expect(
      t.call('plan_billing_correction', { ...bill, line_id, evidence_id, reduce_cents }),
    ).resolves.toMatchObject({ steps: [{ source_line: line_id }, { bill: invoice_id }] })
    t.f.job.status = 'paid'
    t.f.job.revenue = 32500
    t.f.lines[0]!.line_unit_price = 32500
    t.f.bills[1]!.amount = 5700
    t.f.bills[1]!.status = 'paid'
    t.f.papers[0]!.kind = 'affidavit'
    await expect(t.call('plan_lien_close_paid', { job_id, item_id: id(3), reason })).resolves.toMatchObject({
      steps: [{ kind: 'affidavit', close_paid: id(3) }],
    })
    t.f.bills[1]!.stripe_invoice_id = 'in_ZZ'
    await expect(
      t.call('plan_stripe_reconciliation', { ...bill, mode, credit_cents, outside_cents }),
    ).resolves.toMatchObject({
      steps: [{ credit_invoice: 'in_ZZ' }, { bill: invoice_id }, { mark_paid_outside: 'in_ZZ' }],
    })
    expect(t.calls).toEqual([])
  })
  it('reports the stopped original and its posted replacement without crediting it twice', async () => {
    const t = setup()
    const trace = await t.call('get_bank_payment_trace', { job_id: id(1) })
    expect(trace).toMatchObject({
      deposits: [
        { verified: true, allocated_cents: 2700000 },
        { verified: true, allocated_cents: 570000 },
        { verified: false, allocated_cents: 0, replaced_by_mercury_transaction_id: id(8) },
      ],
    })
  })
  it('discovers all 13 tools on a fresh MCP connection', async () => {
    const handler = mcpHandler({
      name: 'dev',
      version: 'test',
      tools: closeoutTools,
      instructions: '',
      authHeaders: [],
      callTool: async () => mcpText(''),
    })
    for (const method of ['initialize', 'tools/list']) {
      const r = await handler(
        new Request('https://example.test', {
          method: 'POST',
          body: JSON.stringify({ id: 1, jsonrpc: '2.0', method }),
        }),
      )
      const data = await r.json()
      if (method === 'tools/list')
        expect(new Set(data.result.tools.map((t: { name: string }) => t.name)).size).toBe(13)
    }
  })
  it.each(['', 'credit_notes', 'invoices/in_ZZ/pay'])('settles exactly once even after losing %s', async (path) => {
    const t = setup()
    const h = await t.plan()
    expect(t.calls).toEqual([])
    t.lose(path)
    if (path) await expect(t.apply(h)).rejects.toThrow('response lost')
    expect(await t.apply(h)).toMatchObject({ phase: 'done', new_payments: 0 })
    await t.apply(h)
    expect(t.calls).toEqual(['credit_notes', 'ledger', 'invoices/in_ZZ/pay', 'finish'])
    expect(t.f.payments).toHaveLength(2)
    expect(t.f.bills[0]!.amount).toBe(26800)
  })
  it('binds the operation and every input, checks fresh data and refuses unapproved money', async () => {
    const t = setup()
    const hash = await t.plan()
    await expect(
      t.call('apply_job_closeout', {
        ...args,
        plan_hash: hash,
        reason: 'something else',
      }),
    ).rejects.toThrow()
    await expect(t.call('plan_job_closeout', { ...args, approve_ledger: false })).rejects.toThrow()
    t.state.revision = 'changed'
    await expect(t.apply(hash)).rejects.toThrow('Stale')
    expect(t.calls).toEqual([])
  })
  it('stops after a partial credit if the bank changes or the credit belongs to someone else', async () => {
    const t = setup()
    const hash = await t.plan()
    t.lose('credit_notes')
    await expect(t.apply(hash)).rejects.toThrow()
    t.notes[0]!.metadata = {}
    await expect(t.apply(hash)).rejects.toThrow('credit')
    t.state.revision = 'returned'
    await expect(t.apply(hash)).rejects.toThrow('changed')
    expect(t.calls).toEqual(['credit_notes'])
  })
  it.each(['bank', 'split', 'sent', 'evidence', 'filed', 'wrong_job', 'wrong_mode', 'paid_line', 'mail'])(
    'refuses %s conflict',
    async (conflict) => {
      const t = setup()
      if (conflict === 'bank') t.f.bank[1]!.returned = true
      if (conflict === 'split') t.f.bank[0]!.amount = 26800
      if (conflict === 'sent') t.f.papers[0]!.sent_at = 'yesterday'
      if (conflict === 'evidence') t.f.evidence = []
      if (conflict === 'filed') t.f.filings = [{ kind: 'notice_53_056', months_covered: ['2026-03'], sends: [] }]
      if (conflict === 'wrong_job') t.f.papers = []
      if (conflict === 'wrong_mode') t.s.livemode = true
      if (conflict === 'paid_line') t.f.lines[0]!.invoice_id = id(6)
      if (conflict === 'mail') t.f.mail = [{ source_ids: [id(3)], status: 'mailed' }]
      await expect(t.plan()).rejects.toThrow()
      expect(t.calls).toEqual([])
    },
  )
  it('allows a precautionary hold without money authority and refuses added instructions', async () => {
    const t = setup()
    const input = {
      job_id: id(1),
      item_id: id(3),
      reason: 'Check returned mail',
    }
    await expect(t.call('plan_lien_hold', input)).resolves.toMatchObject({
      steps: [{ hold: id(3) }],
    })
    await expect(t.call('plan_lien_hold', { ...input, credit_cents: 123 })).rejects.toThrow()
  })
  it('flags conflicts, returned mail and differently formatted duplicate tracking', () => {
    const t = setup()
    t.f.mail = [
      {
        recipient: 'owner',
        usps_tracking: '123 456',
        source_ids: [],
        status: 'returned',
      },
      {
        recipient: 'original_contractor',
        usps_tracking: '123456',
        source_ids: [],
      },
    ]
    const text = conflicts(t.f, []).join(' ')
    for (const message of ['Duplicate', 'Returned', 'waiver', 'stale', 'Stripe', 'Agreement', 'claim'])
      expect(text).toContain(message)
    expect(
      duplicateRecipientTracking([
        { tracking: '123-456', key: 'owner', method: 'hand' },
        { tracking: '123456', key: 'original_contractor', method: 'hand' },
      ]),
    ).toBe(true)
  })
})
