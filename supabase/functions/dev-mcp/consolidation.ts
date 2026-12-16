import { planHash, planReply } from '../_shared/devMcpWrites.ts'

type Row = Record<string, unknown>
type Input = {
  job_id: string
  mode: 'live' | 'test'
  expected_cents: number
  items: { id: string; label: string }[]
}
type Line = { id: string; stripe: string; number: string; gross: number; due: number; description: string }
type Plan = {
  job: string
  mode: Input['mode']
  title: string
  customer: string
  payer: string
  total: number
  lines: Line[]
  payments: Row[]
}
type Saved = { plan_hash: string; replacement: string; state: string; plan: Plan; created_by: string }
export type BillingIO = {
  rows: (table: string, query: string) => Promise<Row[]>
  existing: (job: string) => Promise<Saved | null>
  reserve: (saved: Saved) => Promise<void>
  activate: (saved: Saved) => Promise<void>
  stripe: (path: string, body?: Record<string, string>, key?: string) => Promise<Row>
}

const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i
const invoice = /^in_[a-zA-Z0-9]+$/
function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new Error(reason)
}
function cents(x: unknown) {
  const n = Math.round(Number(x) * 100)
  check(x != null && Number.isSafeInteger(n) && n >= 0, 'Invalid ledger amount')
  return n
}
function inputOf(x: unknown): Input {
  const p = x as Input
  check(
    p &&
      uuid.test(p.job_id) &&
      ['live', 'test'].includes(p.mode) &&
      Number.isSafeInteger(p.expected_cents) &&
      p.expected_cents >= 50 &&
      p.expected_cents <= 99999999 &&
      Array.isArray(p.items) &&
      p.items.length >= 2 &&
      p.items.length <= 10 &&
      p.items.every(
        (i) =>
          i &&
          uuid.test(i.id) &&
          typeof i.label === 'string' &&
          /^[^\x00-\x1f]{1,180}$/u.test(i.label) &&
          i.label.trim(),
      ) &&
      new Set(p.items.map((i) => i.id)).size === p.items.length,
    'Supply a job, mode, expected_cents and 2–10 distinct bill IDs with labels',
  )
  return p
}

export async function ledgerPlan(io: BillingIO, p: Input): Promise<Plan> {
  const filter = '&job_id=eq.' + p.job_id
  const [[j], bills, payments] = await Promise.all([
    io.rows(
      'jobs_ledger',
      'select=id,status,hcp_number,job_name,bill_to_party,gc_customer_id,customer_id,revenue,payments_made&id=eq.' +
        p.job_id,
    ),
    io.rows(
      'jobs_ledger_invoices',
      'select=id,amount,stripe_mode,stripe_invoice_id,bill_to_stripe_customer_id,lien_offer_pct,lien_offer_credit_note_id,status' +
        filter +
        '&status=neq.paid&limit=11',
    ),
    io.rows(
      'jobs_ledger_payments',
      'select=id,amount,paid_on,invoice_id,payment_type,mercury_transaction_id,stripe_credit_note_id' +
        filter +
        '&order=id&limit=201',
    ),
  ])
  check(
    j && j.status === 'billed' && j.id === p.job_id && bills.length === p.items.length && payments.length <= 200,
    'Select every open bill on one billed job',
  )
  const payer = String(j.bill_to_party === 'gc' ? j.gc_customer_id : j.customer_id)
  check(uuid.test(payer), 'Job has no named payer')
  const [customer] = await io.rows('customers', 'select=name,stripe_customer_id,stripe_customer_id_test&id=eq.' + payer)
  const id = String(customer?.[p.mode === 'live' ? 'stripe_customer_id' : 'stripe_customer_id_test'])
  check(customer && customer.name && /^cus_[A-Za-z0-9]+$/.test(id), 'Missing Stripe customer')
  check(
    payments.every((x) => x.invoice_id && cents(x.amount) > 0) &&
      payments.reduce((s, x) => s + cents(x.amount), 0) === cents(j.payments_made),
    'Unallocated or conflicting payments',
  )
  const lines = p.items.map((item) => {
    const b = bills.find((x) => x.id === item.id)
    check(
      b &&
        b.status === 'billed' &&
        b.stripe_mode === p.mode &&
        invoice.test(String(b.stripe_invoice_id)) &&
        (!b.bill_to_stripe_customer_id || b.bill_to_stripe_customer_id === id) &&
        !Number(b.lien_offer_pct) &&
        !b.lien_offer_credit_note_id,
      'Wrong job, inactive bill, mode, payer or offer',
    )
    const paid = payments.filter((x) => x.invoice_id === b.id)
    check(
      paid.every((x) => x.mercury_transaction_id && !x.stripe_credit_note_id),
      'Check payment evidence and Stripe credits first',
    )
    const gross = cents(b.amount)
    const due = gross - paid.reduce((s, x) => s + cents(x.amount), 0)
    check(due > 0, 'Bill already covered')
    return { id: item.id, stripe: String(b.stripe_invoice_id), number: '', gross, due, description: item.label }
  })
  check(
    new Set(lines.map((l) => l.stripe)).size === lines.length &&
      lines.reduce((s, l) => s + l.due, 0) === p.expected_cents &&
      cents(j.revenue) - cents(j.payments_made) === p.expected_cents,
    'Job and open balances must equal expected_cents',
  )
  return {
    job: p.job_id,
    mode: p.mode,
    title: [j.hcp_number, j.job_name].filter(Boolean).join(' · '),
    customer: id,
    payer: String(customer.name),
    total: p.expected_cents,
    lines,
    payments: payments.map(({ id, amount, paid_on, invoice_id, payment_type }) => ({
      id,
      amount,
      paid_on,
      invoice_id,
      payment_type,
    })),
  }
}

const pathOf = (id: string) => {
  check(invoice.test(id), 'Invalid invoice')
  return 'invoices/' + id
}

async function sources(io: BillingIO, plan: Plan, resume: boolean) {
  return Promise.all(
    plan.lines.map(async (line) => {
      const b = await io.stripe(pathOf(line.stripe) + '?expand[]=payment_intent')
      const pi = b.payment_intent as Row | null
      const closed = resume && b.status === 'void'
      check(
        b.id === line.stripe &&
          b.livemode === (plan.mode === 'live') &&
          b.customer === plan.customer &&
          b.currency === 'usd' &&
          typeof b.number === 'string' &&
          !!b.number &&
          (!line.number || line.number === b.number) &&
          b.total === line.gross &&
          b.amount_paid === 0 &&
          !b.pre_payment_credit_notes_amount &&
          !b.post_payment_credit_notes_amount &&
          (closed ||
            (b.status === 'open' &&
              b.amount_remaining === line.gross &&
              b.collection_method === 'send_invoice' &&
              (!pi || (pi.status === 'requires_payment_method' && !pi.amount_received)))),
        'Source bill changed, has a credit, or payment may be underway. Check Stripe before continuing.',
      )
      line.number = b.number
      return closed
    }),
  )
}

function words(l: Line) {
  return (
    l.description +
    ' — ' +
    l.number +
    (l.gross === l.due
      ? ''
      : ' (original $' + (l.gross / 100).toFixed(2) + ', received $' + ((l.gross - l.due) / 100).toFixed(2) + ')')
  )
}

function verifyBill(b: Row, saved: Saved, final: boolean) {
  const p = saved.plan
  const lines = b.lines as { data: Row[]; has_more: boolean }
  const methods = (b.payment_settings as Row)?.payment_method_types as string[]
  check(
    b.id === saved.replacement &&
      b.status === (final ? 'open' : 'draft') &&
      b.auto_advance === false &&
      b.currency === 'usd' &&
      b.customer === p.customer &&
      b.livemode === (p.mode === 'live') &&
      b.collection_method === 'send_invoice' &&
      (b.metadata as Row)?.pt_consolidation === saved.plan_hash &&
      methods?.length === 1 &&
      methods[0] === 'card' &&
      b.total === p.total &&
      b.amount_due === p.total &&
      b.amount_remaining === p.total &&
      b.amount_paid === 0 &&
      !lines.has_more &&
      lines.data.length === p.lines.length &&
      p.lines.every((l) => lines.data.some((i) => i.description === words(l) && i.amount === l.due)),
    'Replacement did not pass line, total, customer, payment method or status checks. No link released.',
  )
}

export async function consolidate(io: BillingIO, actor: string, raw: unknown, apply: boolean, hash?: unknown) {
  const p = inputOf(raw)
  let saved = await io.existing(p.job_id)
  if (saved?.state === 'paid') throw new Error('Already paid')
  const plan = await ledgerPlan(io, p)
  const closed = await sources(io, plan, !!saved)
  const fresh = await planHash('plan_bill_consolidation', { actor, p }, plan)
  check(
    !saved || (saved.plan_hash === fresh && saved.created_by === actor),
    'A different replacement already exists. Review it in Stripe.',
  )
  if (!apply)
    return planReply(
      'plan_bill_consolidation',
      {
        ...plan,
        already_void: closed,
        warning:
          'Permanently void the listed originals after verifying the draft. Card only. Due on receipt. No send. Preserve all ledger rows.',
      },
      fresh,
    )
  check(fresh === hash, 'Plan changed. Preview again.')
  const key = 'pt-consolidate-' + fresh
  if (!saved) {
    const draft = await io.stripe(
      'invoices',
      {
        customer: plan.customer,
        collection_method: 'send_invoice',
        days_until_due: '0',
        auto_advance: 'false',
        'metadata[pt_consolidation]': fresh,
        'payment_settings[payment_method_types][]': 'card',
        pending_invoice_items_behavior: 'exclude',
        'automatic_tax[enabled]': 'false',
        currency: 'usd',
        description:
          plan.title + ' — Combined balance. Replaces the unpaid balances shown below. Please pay only this invoice.',
      },
      key,
    )
    check(
      draft.status === 'draft' &&
        draft.auto_advance === false &&
        draft.customer === plan.customer &&
        invoice.test(String(draft.id)),
      'Draft creation failed',
    )
    for (const l of plan.lines) {
      await io.stripe(
        'invoiceitems',
        {
          customer: plan.customer,
          invoice: String(draft.id),
          amount: String(l.due),
          currency: 'usd',
          discountable: 'false',
          description: words(l),
        },
        key + '-' + l.id,
      )
    }
    saved = { plan, plan_hash: fresh, replacement: String(draft.id), created_by: actor, state: 'prepared' }
    verifyBill(await io.stripe(pathOf(saved.replacement)), saved, false)
    await io.reserve(saved)
  }
  const path = pathOf(saved.replacement)
  let bill = await io.stripe(path)
  verifyBill(bill, saved, bill.status === 'open')
  if (bill.status === 'draft') {
    const recheck = async () => {
      const latest = await ledgerPlan(io, p)
      const flags = await sources(io, latest, true)
      check(
        (await planHash('plan_bill_consolidation', { actor, p }, latest)) === fresh,
        'Ledger changed during replacement',
      )
      return flags
    }
    const voided = await recheck()
    for (const [index, l] of plan.lines.entries()) {
      if (voided[index]) continue
      const v = await io.stripe(pathOf(l.stripe) + '/void', {}, key + '-void-' + l.id)
      check(v.status === 'void' && v.id === l.stripe, 'Void failed. Draft held. Review originals.')
    }
    check((await recheck()).every(Boolean), 'An original is payable. Draft held.')
    verifyBill(await io.stripe(path), saved, false)
    await io.activate(saved)
    await io.stripe(path + '/finalize', { auto_advance: 'false' }, key + '-finalize')
    bill = await io.stripe(path)
  }
  verifyBill(bill, saved, true)
  check(
    (await sources(io, plan, true)).every(Boolean) &&
      /^https:\/\/invoice\.stripe\.com\//.test(String(bill.hosted_invoice_url)),
    'Cannot verify one payable link',
  )
  return {
    number: bill.number,
    amount_cents: plan.total,
    link: bill.hosted_invoice_url,
    replaced: plan.lines.map((l) => l.number),
    sent: false,
  }
}

export function stripeBillingRequest(secret: string): BillingIO['stripe'] {
  return async (path, body, key) => {
    const res = await fetch('https://api.stripe.com/v1/' + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      headers: {
        Authorization: 'Bearer ' + secret,
        'Stripe-Version': '2024-06-20',
        ...(key ? { 'Idempotency-Key': key } : {}),
      },
      body: body ? new URLSearchParams(body) : undefined,
      signal: AbortSignal.timeout(12000),
    })
    const data = await res.json()
    if (!res.ok)
      throw new Error(
        'Stripe ' +
          res.status +
          ' ' +
          String(data.error?.code ?? 'request failed') +
          ' ' +
          String(data.error?.param ?? '') +
          ' ' +
          String(res.headers.get('request-id') ?? ''),
      )
    return data
  }
}
