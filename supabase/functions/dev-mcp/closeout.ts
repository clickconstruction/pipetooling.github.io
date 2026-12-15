import { canonicalJson } from '../_shared/devMcpWrites.ts'
import type { McpTool } from '../_shared/mcpJsonRpc.ts'
import type { BillingIO } from './consolidation.ts'

type Row = Record<string, unknown>
type Mode = 'test' | 'live'
type Bill = Row & {
  id: string
  stripe_invoice_id: string | null
  stripe_mode: Mode
  status: string
  amount: number
}
type Payment = Row & {
  invoice_id: string
  mercury_transaction_id: string
  amount: number
}
type Bank = Row & { id: string; splits: Payment[] }
type Paper = Row & { id: string; months: string[] }
export type Facts = {
  job: Row
  property: Row
  bills: Bill[]
  bank: Bank[]
  payments: Payment[]
  papers: Paper[]
  filings: (Row & { sends: Row[] | null; months_covered: string[] })[]
  waivers: Row[]
  lines: Row[]
  evidence: Row[]
  mail: (Row & { source_ids: string[] })[]
  claim_correction: Row | null
}
type Request = {
  job_id: string
  reason: string
  item_id?: string
  invoice_id?: string
  line_id?: string
  evidence_id?: string
  agreed_cents?: number
  reduce_cents?: number
  approve_ledger?: boolean
  credit_cents?: number
  outside_cents?: number
  mode?: Mode
}
type Plan = {
  request: Request
  actor: string
  action: string
  revision: string
  steps: Row[]
  claim: number | null
  stripe: Row[]
  warnings: string[]
  before: Row
}
type Run = {
  plan: Plan
  phase: 'reserved' | 'ledger' | 'done'
  facts_hash: string
  credit_id: string | null
  created_at: string
}
type State = {
  facts: Facts
  revision: string
  run: Run | null
  pending?: Row
}
export type CloseoutIO = {
  read: (job: string, hash?: string) => Promise<State>
  advance: (step: 'reserve' | 'ledger' | 'finish', hash: string, plan: Plan, credit?: string) => Promise<Run>
  stripe: (mode: Mode) => BillingIO['stripe']
}

const actions = {
  billing_correction:
    'Reduce one work line, job total and final bill to match signed evidence and existing deposits. A Stripe bill also requires exact credit and outside amounts.',
  stripe_reconciliation:
    'Reconcile one Stripe invoice with a covered ledger bill. Supply exact credit (zero allowed) and outside amounts.',
  lien_close_paid:
    'Close one identified unmailed notice or unfiled affidavit on a fully reconciled paid job. Keep its history.',
  lien_hold: 'Hold one unsent desk item for the stated reason. No money changes.',
  job_closeout:
    'Coordinate one final bill, any evidenced reduction, verified bank receipts, Stripe and one optional unsent item. Stops on conflicts.',
}
const reads = {
  get_job_reconciliation:
    'Compare agreement evidence, job lines, bills, linked deposits, live Stripe state and lien claims.',
  get_bank_payment_trace: 'Trace job deposits across jobs, returned checks and their replacements.',
  get_lien_readiness:
    'Review property and dates, claim conflicts, waivers, tracking, returns, proof and balances. Never permission to send.',
}
const id = { type: 'string', format: 'uuid' }
const amount = { type: 'integer', minimum: 0 }
const common = {
  job_id: id,
  reason: { type: 'string', minLength: 5, maxLength: 400 },
}
const financial = {
  invoice_id: id,
  agreed_cents: amount,
  reduce_cents: amount,
  line_id: id,
  evidence_id: id,
  approve_ledger: { type: 'boolean' },
  mode: { enum: ['live', 'test'], type: 'string' },
  credit_cents: amount,
  outside_cents: amount,
}
export const closeoutTools: McpTool[] = [
  ...Object.entries(reads).map(([name, description]) => ({
    name,
    description,
    inputSchema: {
      type: 'object',
      properties: { job_id: id },
      required: ['job_id'],
      additionalProperties: false,
    },
  })),
  ...Object.entries(actions).flatMap(([action, description]) =>
    ['plan', 'apply'].map((step) => {
      const lien = action.startsWith('lien_')
      return {
        name: step + '_' + action,
        description:
          description +
          (lien
            ? ''
            : ' Amounts in USD cents. Give agreed job total. For a reduction supply reduce_cents, line_id and signed contract or accepted estimate evidence_id. For Stripe supply mode, credit_cents and outside_cents. Set approve_ledger only with explicit authority.') +
          (step === 'plan'
            ? ' Preview only. Read the steps to the user.'
            : ' Only after explicit user approval of each step. Repeat exact input and plan_hash, including on retry. No send, refund, charge, filing or new receipt.'),
        inputSchema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            ...common,
            ...(lien ? {} : financial),
            ...(lien || action === 'job_closeout' ? { item_id: id } : {}),
            ...(step === 'apply' ? { plan_hash: { type: 'string' } } : {}),
          },
          required: [
            'job_id',
            'reason',
            ...(lien ? ['item_id'] : ['invoice_id', 'agreed_cents', 'approve_ledger']),
            ...(step === 'apply' ? ['plan_hash'] : []),
          ],
        },
      }
    }),
  ),
]
export const isCloseout = (name: string) => closeoutTools.some((t) => t.name === name)
function check(ok: unknown, why: string): asserts ok {
  if (!ok) throw new Error(why)
}
const uuid = (v: unknown) => typeof v === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v)
const cents = (v: unknown) => Math.round(Number(v) * 100)
const sum = (rows: { amount: unknown }[]) => rows.reduce((s, r) => s + cents(r.amount), 0)
const paid = (f: Facts, b: Bill) => sum(f.payments.filter((p) => p.invoice_id === b.id))
const lineTotal = (f: Facts) =>
  cents(
    f.lines.reduce(
      (s, l) =>
        s +
        (String(l.name ?? '').trim() ? (Number(l.count) > 0 ? Number(l.count) : 1) * Number(l.line_unit_price) : 0),
      0,
    ),
  )
const active = (p: Paper) =>
  !p.voided_at &&
  !p.sent_at &&
  !p.sent_filing_id &&
  ['drafted', 'approved', 'awaiting_approval', 'held'].includes(String(p.status))
const claim = (p?: Paper) => Number(String(p?.claim ?? '').replace(/[$, ]/g, '')) || null
const key = async (plan: Plan) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonicalJson(plan)))),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('')
function trace(f: Facts) {
  return f.bank.map((d) => {
    const allocated = sum(d.splits)
    const verified =
      d.posted_at &&
      Date.parse(String(d.posted_at)) <= Date.now() &&
      ['sent', 'posted'].includes(String(d.status)) &&
      d.currency === 'USD' &&
      !d.duplicate_of_transaction_id &&
      !d.returned &&
      !d.bank_failure &&
      !d.replaced_by_mercury_transaction_id &&
      d.splits.every((x) => cents(x.amount) > 0) &&
      cents(d.amount) > 0 &&
      allocated <= cents(d.amount)
    return {
      ...d,
      allocated_cents: allocated,
      remaining_cents: cents(d.amount) - allocated,
      verified: !!verified,
    }
  })
}

function balances(f: Facts) {
  return {
    job_cents: cents(f.job.revenue),
    line_cents: lineTotal(f),
    paid_cents: sum(f.payments),
    billed_cents: sum(f.bills),
    open_cents: sum(f.bills) - sum(f.payments),
    unbilled_cents: cents(f.job.revenue) - sum(f.bills),
  }
}

export function conflicts(f: Facts, stripe: Row[]) {
  const out: string[] = []
  const a = balances(f)
  const owner = f.property.owner_review as Row | null
  if (
    owner
      ? !owner.ready || owner.stale_paper
      : !f.property.confirmed_at ||
        [f.property.override_at, f.property.updated_at].some((t) => t && String(t) > String(f.property.confirmed_at))
  )
    out.push('Owner or property confirmation is missing or stale.')
  if (!f.property.county || !f.property.parcel || !f.property.mailing)
    out.push('Check missing property or mailing evidence.')
  if (
    f.waivers.some(
      (w) => !w.voided_at && (w.signed_at || w.status === 'signed') && w.form_type === 'unconditional_final',
    )
  )
    out.push('Signed unconditional final waiver. Do not mail.')
  const numbers = new Map<string, unknown>()
  function record(value: unknown, recipient: unknown) {
    const number = String(value ?? '')
      .replace(/[^a-z0-9]/gi, '')
      .toUpperCase()
    if (!number) return
    if (numbers.has(number) && numbers.get(number) !== recipient)
      out.push('Duplicate tracking across recipients: ' + number)
    numbers.set(number, recipient)
  }
  for (const m of f.mail) {
    record(m.usps_tracking, m.recipient)
    if (m.status === 'returned') out.push('Returned mail: ' + m.id)
    if (m.mailed_at && !m.proof) out.push('Missing mailing proof: ' + m.id)
  }
  for (const r of f.filings)
    for (const s of r.sends ?? []) {
      if (s.method === 'email') continue
      record(s.tracking, s.recipient)
      if (!s.tracking || !s.receipt) out.push('Review filing receipt and tracking: ' + r.id)
    }
  if (a.line_cents !== a.job_cents || a.unbilled_cents || a.paid_cents !== cents(f.job.paid))
    out.push('Job lines, billed total or recorded receipts differ.')
  if (f.evidence.some((e) => e.eligible && e.amount_cents !== a.job_cents))
    out.push('Agreement differs from the job total.')
  if (f.papers.some((p) => active(p) && claim(p) != null && cents(claim(p)) !== a.open_cents))
    out.push('Paper claim differs from open bills.')
  const bank = trace(f)
  if (f.payments.some((p) => !bank.some((d) => d.id === p.mercury_transaction_id && d.verified)))
    out.push('Missing, unposted, returned or conflicting deposit.')
  for (const b of f.bills.filter((b) => b.stripe_invoice_id)) {
    const s = stripe.find((s) => s.id === b.stripe_invoice_id)
    if (
      !s ||
      s.unavailable ||
      s.remaining !== cents(b.amount) - paid(f, b) ||
      s.paid !== paid(f, b) ||
      (s.status === 'paid') !== (b.status === 'paid')
    )
      out.push('Stripe and ledger differ or cannot be verified: ' + b.id)
  }
  return [...new Set(out)]
}

async function invoice(io: CloseoutIO, b: Bill) {
  check(
    /^in_[A-Za-z0-9]+$/.test(String(b.stripe_invoice_id)) && ['live', 'test'].includes(b.stripe_mode),
    'Invalid Stripe reference or mode',
  )
  const s = await io.stripe(b.stripe_mode)('invoices/' + b.stripe_invoice_id + '?expand[]=payment_intent')
  const pi = s.payment_intent as Row | null
  check(
    s.id === b.stripe_invoice_id && s.livemode === (b.stripe_mode === 'live') && s.currency === 'usd',
    'Stripe identity or currency mismatch',
  )
  return {
    id: s.id,
    status: s.status,
    customer: s.customer,
    gross: s.total,
    paid: s.amount_paid,
    remaining: s.amount_remaining,
    credit: s.pre_payment_credit_notes_amount,
    post_credit: s.post_payment_credit_notes_amount,
    outside: s.paid_out_of_band,
    collection: s.collection_method,
    intent: pi?.status ?? null,
    received: pi?.amount_received ?? 0,
    charge: s.charge ?? null,
  }
}

async function inspect(io: CloseoutIO, f: Facts, tolerant: boolean) {
  const list = f.bills.filter((b) => b.stripe_invoice_id)
  check(list.length <= 40, 'Too many Stripe invoices to verify safely.')
  return Promise.all(
    list.map(async (b) => {
      try {
        return await invoice(io, b)
      } catch (e) {
        if (!tolerant) throw e
        return { id: b.stripe_invoice_id, unavailable: true }
      }
    }),
  )
}

function paperFor(f: Facts, item: string) {
  const p = f.papers.find((p) => p.id === item)
  check(p && active(p) && !p.has_copies, 'Choose one active unmailed paper on this job.')
  check(
    !f.mail.some(
      (m) =>
        m.source_ids.includes(item) &&
        (m.submitted || m.mailed_at || !['prepared', 'failed'].includes(String(m.status))),
    ),
    'A mailing exists.',
  )
  check(
    !f.filings.some(
      (r) =>
        !r.voided_at &&
        r.kind === p.kind &&
        (p.kind === 'affidavit' ||
          !p.months.length ||
          !r.months_covered.length ||
          r.months_covered.some((m) => p.months.includes(m))),
    ),
    'A filing exists.',
  )
  return p
}

function build(state: State, actor: string, action: string, x: Request, stripe: Row[]): Plan {
  const f = state.facts
  const p = x.item_id ? paperFor(f, x.item_id) : undefined
  const steps: Row[] = []
  const a = balances(f)
  const plan: Plan = {
    request: x,
    actor,
    action,
    revision: state.revision,
    claim: claim(p),
    steps,
    stripe,
    warnings: conflicts(f, stripe),
    before: a,
  }
  if (action === 'lien_hold') {
    check(p && p.status !== 'held', 'Already held or no paper selected.')
    steps.push({ hold: p.id, kind: p.kind, reason: x.reason })
    return plan
  }
  check(!state.pending, 'A closeout already started. Retry its original approved input.')
  const bank = trace(f)
  check(
    !f.job.uncollectible &&
      !f.job.billing_only &&
      !f.job.consolidated &&
      !Number(f.job.retained) &&
      !f.claim_correction,
    'Check job restrictions, retainage, consolidated bills or a manual claim.',
  )
  check(
    f.payments.length &&
      f.payments.every(
        (p) =>
          cents(p.amount) > 0 &&
          !p.stripe_credit_note_id &&
          f.bills.some((b) => b.id === p.invoice_id) &&
          bank.some(
            (d) =>
              d.id === p.mercury_transaction_id &&
              d.verified &&
              d.splits.some((s) => s.id === p.id && s.job_id === x.job_id && s.amount === p.amount),
          ),
      ),
    'Every receipt must match an existing posted, nonreturned deposit and bill.',
  )
  check(
    a.job_cents > 0 && a.job_cents === a.line_cents && a.unbilled_cents === 0 && a.paid_cents === cents(f.job.paid),
    'Resolve job line, receipt or unbilled differences first.',
  )
  const target = f.bills.find((b) => b.id === x.invoice_id)
  for (const b of f.bills) {
    if (b === target) continue
    check(b.status === 'paid' && paid(f, b) === cents(b.amount), 'Another bill is open or inconsistent.')
    if (b.stripe_invoice_id) {
      const s = stripe.find((r) => r.id === b.stripe_invoice_id)
      check(
        s?.status === 'paid' && s.remaining === 0 && s.paid === cents(b.amount) && !s.post_credit,
        'Resolve other Stripe invoices first.',
      )
    }
  }
  if (action !== 'lien_close_paid') {
    const cut = x.reduce_cents ?? 0
    check(
      target &&
        x.approve_ledger === true &&
        x.agreed_cents === a.paid_cents &&
        a.open_cents === cut &&
        ['paid', 'billed'].includes(String(f.job.status)),
      'Name the final bill and authorize the exact fully deposited job total.',
    )
    check(
      (target.status === 'billed' || (!cut && target.status === 'paid')) &&
        paid(f, target) > 0 &&
        !target.lien_offer_pct &&
        !target.lien_offer_credit_note_id &&
        !target.retainage_release &&
        !(Array.isArray(target.fee_lines) && target.fee_lines.length) &&
        !target.agreed_write_down_at,
      'Check bill status, fees, prior adjustments or offers.',
    )
    if (cut) {
      check(
        action !== 'stripe_reconciliation' &&
          f.evidence.some((e) => e.eligible && e.id === x.evidence_id && e.amount_cents === x.agreed_cents) &&
          !f.evidence.some((e) => e.eligible && e.amount_cents !== x.agreed_cents),
        'Require matching signed contract or accepted estimate with no competing totals.',
      )
      const l = f.lines.find((l) => l.id === x.line_id)
      check(
        l &&
          l.line_kind === 'work' &&
          l.count === 1 &&
          String(l.name ?? '').trim() &&
          (!l.invoice_id || l.invoice_id === target.id) &&
          cents(l.line_unit_price) >= cut &&
          !l.discount_pct &&
          !f.lines.some((l) => l.line_kind === 'discount'),
        'Use a single undiscounted work line outside paid history.',
      )
      steps.push({
        source_line: l.id,
        from: cents(l.line_unit_price),
        to: cents(l.line_unit_price) - cut,
        evidence: x.evidence_id,
        job_total: x.agreed_cents,
      })
    } else check(action !== 'billing_correction' && !x.line_id && !x.evidence_id, 'Specify the evidenced reduction.')
    if (target.stripe_invoice_id) {
      const s = stripe.find((s) => s.id === target.stripe_invoice_id)
      const customer = f.job['customer_' + target.stripe_mode]
      check(
        s &&
          customer &&
          s.customer === customer &&
          (!target.bill_to_stripe_customer_id || target.bill_to_stripe_customer_id === customer) &&
          target.stripe_mode === x.mode &&
          s.status === 'open' &&
          s.collection === 'send_invoice' &&
          !s.paid &&
          !s.credit &&
          !s.post_credit &&
          !s.charge &&
          !s.received &&
          (!s.intent || s.intent === 'requires_payment_method') &&
          s.remaining === s.gross &&
          f.bills.filter((b) => b.stripe_invoice_id === s.id).length === 1,
        'Stripe payer, mode, invoice or payment state conflicts.',
      )
      check(
        x.credit_cents !== undefined &&
          x.outside_cents === paid(f, target) &&
          x.credit_cents + x.outside_cents === s.remaining &&
          (action === 'stripe_reconciliation' || x.credit_cents === cut),
        'Specify exact authorized Stripe credit and outside cents.',
      )
      if (x.credit_cents) steps.push({ credit_invoice: s.id, cents: x.credit_cents })
    } else
      check(
        action !== 'stripe_reconciliation' &&
          x.mode === undefined &&
          x.credit_cents === undefined &&
          x.outside_cents === undefined,
        'No linked Stripe invoice.',
      )
    steps.push({
      bill: target.id,
      from: cents(target.amount),
      to: paid(f, target),
      receipts: f.payments.filter((p) => p.invoice_id === target.id).map((p) => p.id),
      open: 0,
      unbilled: 0,
    })
    if (x.mode)
      steps.push({
        mark_paid_outside: target.stripe_invoice_id,
        cents: x.outside_cents,
        mode: x.mode,
      })
  } else check(p && f.job.status === 'paid' && a.open_cents === 0, 'Verify the job is paid in full.')
  if (p)
    steps.push({
      close_paid: p.id,
      kind: p.kind,
      months: p.months,
      printed: p.printed_at,
      signed: p.signed_at,
    })
  return plan
}

function same(a: unknown, b: unknown) {
  return canonicalJson(a) === canonicalJson(b)
}
async function execute(io: CloseoutIO, plan: Plan, hash: string, state: State) {
  const x = plan.request
  let run = await io.advance('reserve', hash, plan)
  const receipt = () => ({
    plan_hash: hash,
    phase: run.phase,
    credit_id: run.credit_id,
    steps: plan.steps,
    new_payments: 0,
  })
  if (run.phase === 'done') return receipt()
  const target = state.facts.bills.find((b) => b.id === x.invoice_id)
  async function recheck() {
    state = await io.read(x.job_id, hash)
    check(
      state.run && state.run.facts_hash === state.revision && state.run.phase === run.phase,
      'Closeout changed. Stop and verify the saved steps.',
    )
    const others = await inspect(
      io,
      {
        ...state.facts,
        bills: state.facts.bills.filter((b) => b.id !== target?.id),
      },
      false,
    )
    check(
      same(
        others,
        plan.stripe.filter((b) => b.id !== target?.stripe_invoice_id),
      ),
      'Another Stripe invoice changed.',
    )
  }
  if (plan.action === 'lien_hold') {
    run = await io.advance('finish', hash, plan)
    return receipt()
  }
  let credit = run.credit_id ?? undefined
  if (target && x.mode) {
    const stripe = io.stripe(x.mode)
    const original = plan.stripe.find((s) => s.id === target.stripe_invoice_id)
    const path = 'invoices/' + target.stripe_invoice_id
    const expected = x.credit_cents ?? 0
    const suffix = 'closeout-' + hash
    const verify = async () => {
      await recheck()
      const s = await invoice(io, target)
      check(
        original &&
          s.customer === original.customer &&
          s.gross === original.gross &&
          s.collection === original.collection &&
          !s.post_credit &&
          !s.charge &&
          !s.received,
        'Stripe payer, total or payments changed. Stop and review.',
      )
      if (s.status === 'open')
        check(
          (!s.intent || s.intent === 'requires_payment_method') &&
            s.paid === 0 &&
            Number(s.remaining) + Number(s.credit) === s.gross,
          'Stripe payment in progress.',
        )
      else
        check(
          run.phase === 'ledger' &&
            s.status === 'paid' &&
            s.outside === true &&
            s.remaining === 0 &&
            s.paid === x.outside_cents,
          'Unexpected Stripe settlement.',
        )
      return s
    }
    let s = await verify()
    if (expected) {
      if (!s.credit) {
        check(run.phase === 'reserved' && same(s, original), 'Unexpected Stripe credit state.')
        const note = await stripe(
          'credit_notes',
          {
            invoice: String(s.id),
            amount: String(expected),
            reason: 'order_change',
            'metadata[closeout]': hash,
          },
          suffix + '-credit',
        )
        check(
          note.status === 'issued' && note.amount === expected && note.type === 'pre_payment',
          'Verify the credit before retrying.',
        )
        s = await verify()
      }
      check(s.credit === expected, 'Unexpected Stripe credit amount.')
      const notes = await stripe('credit_notes?invoice=' + s.id + '&limit=100')
      const matches = (notes.data as Row[]).filter(
        (n) =>
          n.status === 'issued' &&
          n.invoice === s.id &&
          n.type === 'pre_payment' &&
          n.amount === expected &&
          (n.metadata as Row)?.closeout === hash,
      )
      check(
        matches.length === 1 &&
          !notes.has_more &&
          typeof matches[0]?.id === 'string' &&
          (!credit || matches[0].id === credit),
        'Cannot verify this plan’s credit.',
      )
      credit = String(matches[0].id)
    } else check(s.credit === 0, 'Unexpected credit.')
    if (run.phase === 'reserved') {
      check(s.remaining === x.outside_cents, 'The balance changed.')
      run = await io.advance('ledger', hash, plan, credit)
    }
    if (run.phase === 'done') return receipt()
    s = await verify()
    check(s.credit === expected, 'The credit changed.')
    if (s.status === 'open') {
      check(s.remaining === x.outside_cents, 'Outside amount changed.')
      await stripe(path + '/pay', { paid_out_of_band: 'true' }, suffix + '-outside')
      s = await verify()
    }
    check(s.status === 'paid' && s.credit === expected, 'Verify the outside mark before closing.')
  } else {
    await recheck()
    if (target && run.phase === 'reserved') run = await io.advance('ledger', hash, plan)
  }
  run = await io.advance('finish', hash, plan)
  return receipt()
}

export async function closeout(io: CloseoutIO, actor: string, name: string, args: Row) {
  const tool = closeoutTools.find((t) => t.name === name)
  check(tool && uuid(args.job_id), 'Choose a valid job UUID.')
  const props = tool.inputSchema.properties as Row
  check(
    Object.keys(args).every((k) => Object.prototype.hasOwnProperty.call(props, k)) &&
      (tool.inputSchema.required as string[]).every((k) => Object.prototype.hasOwnProperty.call(args, k)),
    'Missing or unexpected arguments.',
  )
  for (const [k, v] of Object.entries(args)) {
    if (k.endsWith('_id')) check(uuid(v), 'Invalid ' + k)
    if (k.endsWith('_cents'))
      check(typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 99999999, 'Require integer USD cents.')
  }
  const { plan_hash: hash, ...payload } = args
  const apply = name.startsWith('apply_')
  if (apply) check(typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash), 'Supply the entire plan_hash.')
  const state = await io.read(String(args.job_id), apply ? String(hash) : undefined)
  const f = state.facts
  check(f.job.id === args.job_id, 'Job does not match.')
  if (name === 'get_bank_payment_trace') return { job_id: args.job_id, deposits: trace(f), payments: f.payments }
  if (name.startsWith('get_')) {
    const stripe = await inspect(io, f, true)
    return {
      ...f,
      bank: trace(f),
      stripe,
      balances: balances(f),
      warnings: conflicts(f, stripe),
      pending: state.pending,
      coverage_report:
        'Structured records only. Verify original agreement and mail receipts separately. Missing or inaccessible Stripe invoices are flagged.',
    }
  }
  const x = payload as Request
  check(
    typeof x.reason === 'string' && x.reason.trim().length >= 5 && x.reason.length <= 400,
    'Give a specific reason.',
  )
  const action = name.slice(name.indexOf('_') + 1)
  if (state.run) {
    const plan = state.run.plan
    check(
      plan.actor === actor && plan.action === action && same(plan.request, x) && hash === (await key(plan)),
      'Different actor, operation or payload.',
    )
    return execute(io, plan, String(hash), state)
  }
  const plan = build(state, actor, action, x, action === 'lien_hold' ? [] : await inspect(io, f, false))
  const digest = await key(plan)
  if (!apply)
    return {
      plan_hash: digest,
      ...plan,
      next:
        'Read every step to the user. Only after explicit approval call apply_' +
        action +
        ' with identical arguments and this full hash.',
    }
  check(hash === digest, 'Stale or changed plan. Preview again.')
  return execute(io, plan, digest, state)
}
