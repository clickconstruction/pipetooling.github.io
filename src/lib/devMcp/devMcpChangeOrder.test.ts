/** A change order draft from the dev seat (v2.9502): the call's shape, the tab's own draft and row (cost lines, the contract summary, the terms and the number on the bid since v2.9503), what the plan refuses and says, and where the verbs are named. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CHANGE_ORDER_LINES_MAX,
  CHANGE_ORDER_RETURNING,
  CHANGE_ORDER_SHORT_MAX,
  CHANGE_ORDER_TABLE,
  CHANGE_ORDER_TEXT_MAX,
  CHANGE_ORDER_VERBS,
  CREDIT_REFUSED,
  changeOrderAppliedWords,
  changeOrderDryRun,
  changeOrderInput,
  changeOrderOwner,
  isChangeOrderVerb,
  readChangeOrderWorld,
  type ChangeOrderPayload,
  type ChangeOrderWorld,
} from '../../../supabase/functions/_shared/devMcpChangeOrder'
import { WRITE_VERBS, isWriteVerb, planHash, planVerbFor, stateGuarded, writeRpcBody } from '../../../supabase/functions/_shared/devMcpWrites'
import { COMPANY_OWNER_USER_ID_KEY, JOB_OWNER_OVERRIDE_DEFAULT_KEY, chooseCompanyOwnerUserId } from '../companyOwner'
import { BRIDGED_NET_CHANGE_LINE_LABEL, bridgedChangeOrderRow, buildBridgedChangeOrderDraft } from '../bidDocuments/changeOrderBridge'
import { summarizeChangeOrderContract } from '../bidDocuments/changeOrderContract'
import { changeOrderTermsText } from '../bidDocuments/changeOrderTerms'
import { catalogReader } from './catalogReader'

const SERVER = readFileSync('supabase/functions/dev-mcp/index.ts', 'utf8')
const README = readFileSync('docs/dev-mcp/README.md', 'utf8')
const TAB = readFileSync('src/components/bids/BidChangeOrderTab.tsx', 'utf8')
const BASELINE = readFileSync('supabase/migrations/20250101000000_baseline.sql', 'utf8')

const BID = '77777777-1111-4111-8111-111111111111'
const CUSTOMER = '66666666-1111-4111-8111-111111111111'
const OWNER = 'aaaaaaaa-1111-4111-8111-111111111111'
const ME = 'ffffffff-2222-4222-8222-222222222222'
const MASTER = 'bbbbbbbb-1111-4111-8111-111111111111'
const HASH = 'a'.repeat(64)
const TODAY = '2026-12-07'
/** The contract line the tab's kernel writes on the internal note: the bid's agreed price, the signed change orders before this one, this one, and the price after. */
const CONTRACT = (thisDollars: string, revised: string, earlier = '(0) $0.00') => `Contract when drafted: original contract price $48,000.00; earlier signed change orders ${earlier}; this change order ${thisDollars}; revised contract price ${revised}.`
const COST = ['Labor $1,200.00', 'Materials $1,640.00', 'Credit, delete stub-out −$390.00', 'Net change to contract: $2,450.00'].join('\n')

const P = (over: Partial<ChangeOrderPayload> = {}): ChangeOrderPayload => ({
  bid_id: BID,
  description: 'Reroute the condensate line to the east wall.',
  reason: 'The owner moved the air handler.',
  impact_on_cost: COST,
  impact_on_schedule: 'Two more working days.',
  response_by: '2026-12-14',
  net_change_cents: null,
  cost_lines: [],
  schedule_days: '',
  revised_completion_date: '',
  submitted_to: '',
  company: '',
  contact: '',
  phone_email: '',
  ...over,
})
const worldOf = (over: Partial<ChangeOrderWorld> = {}): ChangeOrderWorld => ({
  me: { userId: ME },
  bid: { id: BID, bid_number: '482', project_name: ' ZZ Test Maple Court ', address: ' 100 Example Way ', customer_id: CUSTOMER, outcome: 'won', submitted_to: 'ZZ Test Builders', agreed_value: 48000, bid_value: 52000 },
  customer: { id: CUSTOMER, name: 'ZZ Test Builders', master_user_id: OWNER },
  onBid: [],
  settings: [],
  masters: [],
  ...over,
})
const refusal = (p: ChangeOrderPayload, world: ChangeOrderWorld): string => {
  const dry = changeOrderDryRun(p, world, TODAY)
  if (dry.ok) throw new Error('expected a refusal')
  return dry.refused
}
const plan = (p: ChangeOrderPayload, world: ChangeOrderWorld = worldOf()) => {
  const dry = changeOrderDryRun(p, world, TODAY)
  if (!dry.ok) throw new Error(dry.refused)
  return dry
}
const inputRefusal = (change_order: unknown, verb: 'plan_change_order' | 'apply_change_order' = 'plan_change_order'): string => {
  const built = changeOrderInput(verb, { change_order }, TODAY)
  if (built.ok) throw new Error('expected a refusal')
  return built.error
}
const shaped = (change_order: Record<string, unknown>): ChangeOrderPayload => {
  const built = changeOrderInput('plan_change_order', { change_order }, TODAY)
  if (!built.ok) throw new Error(built.error)
  return built.p
}

describe("the change order verbs are on the allowlist, and the write is the tab's own", () => {
  it('are two write verbs, plan before apply, named by the server and the README', () => {
    expect(CHANGE_ORDER_VERBS).toEqual(['plan_change_order', 'apply_change_order'])
    for (const v of CHANGE_ORDER_VERBS) {
      expect(isChangeOrderVerb(v)).toBe(true)
      expect(isWriteVerb(v)).toBe(true)
      expect(WRITE_VERBS[v].rpc).toBeNull()
      expect(SERVER).toContain(`name: '${v}'`)
      expect(SERVER).toContain(`case '${v}':`)
      expect(README).toContain(v)
    }
    expect(planVerbFor('apply_change_order')).toBe('plan_change_order')
    expect(stateGuarded('apply_change_order')).toBe(true)
    expect(SERVER).toContain('plan_change_order → apply_change_order')
    expect(SERVER).toContain("const SERVER_VERSION = '0.147.0'")
    expect(SERVER).toContain('Writes are one hundred and sixty-two verbs and nothing else:')
    expect(Object.keys(WRITE_VERBS)).toHaveLength(162)
  })

  it('inserts the row the tab inserts, once, as the dev and never the service role, and sends nothing', () => {
    expect(CHANGE_ORDER_TABLE).toBe('estimates')
    // The tab and the seat build the row with one function, so neither can drift from the other.
    expect(TAB).toContain(".from('estimates')")
    expect(TAB).toContain('.insert(bridgedChangeOrderRow({ bid: { id: bid.id, address: bid.address, customer_id: bid.customers?.id ?? null }, masterUserId, createdBy: authUser.id, draft }))')
    // And the tab hands the kernel the contract summary and the project, as the seat does.
    expect(TAB).toContain('contract: prior && prior.failure === null ? summarizeChangeOrderContract({ bid, prior: prior.rows, thisCents: netChangeCents }) : null,')
    expect(TAB).toContain('projectName: bid.project_name,')
    expect(TAB).toContain('bid.customers?.master_user_id ?? (await resolveEstimateMasterUserId(authUser.id, role))')
    const branch = SERVER.slice(SERVER.indexOf("case 'apply_change_order': {"), SERVER.indexOf("case 'plan_bid_update':"))
    expect(branch).toContain("restRows(session, 'POST', CHANGE_ORDER_TABLE, CHANGE_ORDER_RETURNING, dry.row)")
    expect(branch.match(/restRows\(/g)).toHaveLength(1)
    expect(branch).not.toContain('admin.')
    expect(branch).not.toContain('SERVICE_ROLE')
    // A draft alone: the branch calls no function, so nothing can send it for signature.
    expect(branch).not.toContain('invokeAsDev')
    expect(branch).not.toContain('restPost')
    // State guarded: the branch never asks the call log.
    expect(branch).not.toContain('hooks.priorApply')
    expect(CHANGE_ORDER_RETURNING).toBe('select=id,estimate_number,status,total_cents')
  })

  it('holds its words to the baseline it read them in', () => {
    // The day a migration lets a change order's total go below zero, CREDIT_REFUSED and its refusal go with it.
    expect(BASELINE).toContain('CONSTRAINT "estimates_total_cents_check" CHECK (("total_cents" >= 0))')
    expect(CREDIT_REFUSED).toContain('estimates_total_cents_check')
    expect(BASELINE).toContain('CREATE OR REPLACE TRIGGER "estimates_assign_estimate_number_trigger" BEFORE INSERT ON "public"."estimates"')
    expect(BASELINE).toContain('"total_cents" integer DEFAULT 0 NOT NULL')
  })
})

describe("the call's shape", () => {
  it("takes the form's fields, trims the id and the short answers, and starts the response date a week out", () => {
    const p = shaped({ bid_id: ` ${BID.toUpperCase()} `, description: 'Add a floor drain.', contact: ' ZZ Test Lead ', net_change: 2450.5 })
    expect(p).toEqual(P({ description: 'Add a floor drain.', reason: '', impact_on_cost: '', impact_on_schedule: '', response_by: '2026-12-14', net_change_cents: 245050, contact: 'ZZ Test Lead' }))
    expect(shaped({ bid_id: BID, description: 'x', response_by: '2027-01-05' }).response_by).toBe('2027-01-05')
    expect(shaped({ bid_id: BID, description: 'x' }).net_change_cents).toBeNull()
  })

  it('reads net_change as dollars: a number or digits as a word, to the cent, zero for schedule only', () => {
    const cents = (net_change: unknown) => shaped({ bid_id: BID, description: 'x', net_change }).net_change_cents
    expect(cents(2450)).toBe(245000)
    expect(cents('2,450.00')).toBe(245000)
    expect(cents('$390')).toBe(39000)
    expect(cents(-390)).toBe(-39000)
    expect(cents(0)).toBe(0)
    expect(Object.is(cents(-0), 0)).toBe(true)
    expect(inputRefusal({ bid_id: BID, description: 'x', net_change: 12.345 })).toContain('at most two decimals')
    expect(inputRefusal({ bid_id: BID, description: 'x', net_change: 'about 400' })).toContain('net_change is dollars')
    expect(inputRefusal({ bid_id: BID, description: 'x', net_change: 99_000_000 })).toContain("more than an estimate's total can hold")
  })

  it('refuses in words: no change_order, no bid id, no description, a field the form lacks, a bad day, long words, no hash on the apply', () => {
    expect(inputRefusal(undefined)).toContain('plan_change_order needs change_order')
    expect(inputRefusal({ bid_id: 'b482', description: 'x' })).toContain("bid_id is the bid's id, which find_bid gives")
    expect(inputRefusal({ bid_id: BID })).toContain('description says what changes')
    expect(inputRefusal({ bid_id: BID, description: '   ' })).toContain('description says what changes')
    expect(inputRefusal({ bid_id: BID, description: 'x', send: true })).toContain('change_order has no field "send"')
    expect(inputRefusal({ bid_id: BID, description: 'x', response_by: '2026-02-30' })).toContain('response_by is a day written YYYY-MM-DD')
    expect(inputRefusal({ bid_id: BID, description: 'x', reason: 7 })).toContain('reason is words, or left out')
    expect(inputRefusal({ bid_id: BID, description: 'x'.repeat(CHANGE_ORDER_TEXT_MAX + 1) })).toContain(`the most it takes is ${CHANGE_ORDER_TEXT_MAX}`)
    expect(inputRefusal({ bid_id: BID, description: 'x', contact: 'x'.repeat(CHANGE_ORDER_SHORT_MAX + 1) })).toContain(`the most it takes is ${CHANGE_ORDER_SHORT_MAX}`)
    expect(inputRefusal({ bid_id: BID, description: 'x' }, 'apply_change_order')).toContain('needs plan_hash')
  })

  it("takes the form's cost lines as the form holds them, the days and the revised date", () => {
    const p = shaped({ bid_id: BID, description: 'x', cost_lines: [{ item: ' Floor drain ', quantity: 2, unit_price: 612.5 }, { item: 'Credit, deleted stub-out', unit_price: '-390' }, { item: 'Core drilling' }], schedule_days: 14, revised_completion_date: '2027-03-01' })
    expect(p.cost_lines).toEqual([
      { id: '1', item: 'Floor drain', quantity: '2', unitPrice: '612.50' },
      { id: '2', item: 'Credit, deleted stub-out', quantity: '', unitPrice: '-390.00' },
      { id: '3', item: 'Core drilling', quantity: '', unitPrice: '' },
    ])
    expect([p.schedule_days, p.revised_completion_date]).toEqual(['14', '2027-03-01'])
    expect(shaped({ bid_id: BID, description: 'x', schedule_days: '-3' }).schedule_days).toBe('-3')
    expect(shaped({ bid_id: BID, description: 'x', schedule_days: 0 }).schedule_days).toBe('0')
    const lineRefusal = (line: unknown) => inputRefusal({ bid_id: BID, description: 'x', cost_lines: [line] })
    expect(inputRefusal({ bid_id: BID, description: 'x', cost_lines: 'Labor $1,200' })).toContain('cost_lines is a list of { item, quantity?, unit_price? }')
    expect(lineRefusal({ unit_price: 100 })).toContain('cost_lines[0] names no item')
    expect(lineRefusal({ item: 'Drain', price: 100 })).toContain('cost_lines[0] has no field "price"')
    expect(lineRefusal({ item: 'Drain', quantity: 0 })).toContain('cost_lines[0].quantity is a number above zero')
    expect(lineRefusal({ item: 'Drain', unit_price: 'call for price' })).toContain('cost_lines[0].unit_price is dollars as a number')
    expect(inputRefusal({ bid_id: BID, description: 'x', cost_lines: Array.from({ length: CHANGE_ORDER_LINES_MAX + 1 }, () => ({ item: 'Drain' })) })).toContain(`the most one change order takes is ${CHANGE_ORDER_LINES_MAX}`)
    expect(inputRefusal({ bid_id: BID, description: 'x', schedule_days: 1.5 })).toContain('schedule_days is whole days')
    expect(inputRefusal({ bid_id: BID, description: 'x', revised_completion_date: 'March 1' })).toContain('revised_completion_date is a day written YYYY-MM-DD')
  })

  it('goes through the write door with no RPC, the bid as its target', () => {
    const built = writeRpcBody('apply_change_order', { change_order: { bid_id: BID, description: 'x', net_change: 0 }, plan_hash: HASH })
    expect(built).toMatchObject({ ok: true, rpc: null, step: 'apply', target: BID, planHash: HASH, dryRunBody: null })
  })
})

describe("the dry run makes the tab's own draft", () => {
  it('builds the row Create draft inserts: linked to the bid, the net change as one real cost line, the cost text kept', () => {
    const dry = plan(P())
    // The same two calls the tab makes on Create draft, with the tab's own arguments.
    const draft = buildBridgedChangeOrderDraft({
      form: { detailedDescriptionOfChange: P().description, reasonForChange: P().reason, impactOnSchedule: P().impact_on_schedule, impactOnCost: COST, responseRequestDate: '2026-12-14', submittedTo: '' },
      netChangeCents: 245000,
      contract: summarizeChangeOrderContract({ bid: { agreed_value: 48000, bid_value: 52000 }, prior: [], thisCents: 245000 }),
      projectName: ' ZZ Test Maple Court ',
    })
    expect(dry.row).toEqual(bridgedChangeOrderRow({ bid: { id: BID, address: ' 100 Example Way ', customer_id: CUSTOMER }, masterUserId: OWNER, createdBy: ME, draft }))
    expect(dry.row).toMatchObject({ doc_kind: 'change_order', bid_id: BID, customer_id: CUSTOMER, master_user_id: OWNER, created_by: ME, title: 'Change order No. 1 — ZZ Test Maple Court', for_address: '100 Example Way', terms_snapshot: changeOrderTermsText(), total_cents: 245000 })
    expect(dry.row.terms_snapshot).toMatch(/^1\. /)
    expect(dry.row.line_items_snapshot).toEqual([{ line_item: BRIDGED_NET_CHANGE_LINE_LABEL, description: COST, quantity: 1, unit_price_cents: 245000, amount_cents: 245000 }])
    expect(dry.row.internal_notes).toBe(`Created from Bids → Change Order.\nCost impact (from the Bids form): ${COST}\n${CONTRACT('$2,450.00', '$50,450.00')}`)
    expect(dry.row.change_order_fields).toEqual({ description_of_change: P().description, reason_for_change: P().reason, impact_on_schedule: 'Two more working days.', response_requested_by: '2026-12-14' })
    // No column the tab leaves alone: the draft is a draft by the table's own default, with no token and no send stamp.
    expect(Object.keys(dry.row).sort()).toEqual(['bid_id', 'change_order_fields', 'created_by', 'customer_id', 'doc_kind', 'for_address', 'internal_notes', 'line_items_snapshot', 'master_user_id', 'terms_snapshot', 'title', 'total_cents'])
  })

  it('reads the net change off the cost text by the sheet\'s own rule when none is given, and says where it came from', () => {
    const dry = plan(P())
    expect(dry.reply.net_change).toEqual({ amount: '$2,450.00', cents: 245000, from: "impact_on_cost, read by the confirm sheet's own rule" })
    expect(dry.reply.reads).toBe('A change order draft for b482 ZZ Test Maple Court: net change $2,450.00.')
    expect(dry.reply.look_twice).toBeUndefined()
    const stated = plan(P({ net_change_cents: 300000 }))
    expect(stated.reply.net_change).toMatchObject({ amount: '$3,000.00', from: 'net_change, as you gave it' })
    expect((stated.reply.look_twice as string[])[0]).toBe("impact_on_cost reads as $2,450.00 by the form's own rule and net_change says $3,000.00. The draft takes net_change; the cost text rides along as typed.")
    expect(stated.row.total_cents).toBe(300000)
  })

  it('makes a $0 draft with no lines for a schedule-only change, as the sheet does', () => {
    const dry = plan(P({ impact_on_cost: '', net_change_cents: 0 }))
    expect(dry.row.total_cents).toBe(0)
    expect(dry.row.line_items_snapshot).toEqual([])
    expect(dry.row.internal_notes).toBe(`Created from Bids → Change Order.\n${CONTRACT('$0.00', '$48,000.00')}`)
    expect(String((dry.reply.draft as Record<string, unknown>).lines)).toMatch(/^None: a \$0 draft has no cost lines/)
    expect(dry.reply.follows).toHaveLength(1)
  })

  it("makes each priced cost line a line of the draft, their sum the net, and lists a line with no price under Not yet priced", () => {
    const cost_lines = [
      { id: '1', item: 'Floor drain', quantity: '2', unitPrice: '612.50' },
      { id: '2', item: 'Credit, deleted stub-out', quantity: '', unitPrice: '-390.00' },
      { id: '3', item: 'Core drilling', quantity: '3', unitPrice: '' },
    ]
    const dry = plan(P({ impact_on_cost: '', cost_lines, schedule_days: '14', revised_completion_date: '2027-03-01' }))
    expect(dry.row.total_cents).toBe(83500)
    expect(dry.row.line_items_snapshot).toEqual([
      { line_item: 'Floor drain', description: '', quantity: 2, unit_price_cents: 61250, amount_cents: 122500 },
      { line_item: 'Credit, deleted stub-out', description: '', quantity: 1, unit_price_cents: -39000, amount_cents: -39000 },
    ])
    expect(dry.row.change_order_fields.description_of_change).toBe(`${P().description}\n\nNot yet priced\n- 3 × Core drilling\nThese items are not in the amount above. Each is priced in writing before that work starts.`)
    expect(dry.row.change_order_fields.impact_on_schedule).toBe('Change in contract time: 14 days added\nRevised completion date: March 1, 2027\n\nTwo more working days.')
    expect(dry.row.internal_notes).toBe(`Created from Bids → Change Order.\nStill to be priced when drafted: Core drilling\n${CONTRACT('$835.00', '$48,835.00')}`)
    expect(dry.reply.net_change).toEqual({ amount: '$835.00', cents: 83500, from: 'the priced cost_lines, added up' })
    const shown = dry.reply.draft as Record<string, unknown>
    expect(shown.lines).toEqual([
      { line_item: 'Floor drain', description: '', quantity: 2, unit_price: '$612.50', amount: '$1,225.00' },
      { line_item: 'Credit, deleted stub-out', description: '', quantity: 1, unit_price: '−$390.00', amount: '−$390.00' },
    ])
    expect(shown.not_yet_priced).toEqual(['3 × Core drilling'])
    expect(shown.number_on_bid).toBe(1)
    expect(shown.terms).toBe(changeOrderTermsText())
    expect(shown.contract).toEqual([
      { label: 'Original contract price', amount: '$48,000.00' },
      { label: 'Earlier signed change orders (0)', amount: '$0.00' },
      { label: 'This change order', amount: '$835.00' },
      { label: 'Revised contract price', amount: '$48,835.00' },
    ])
    expect(dry.reply.look_twice).toEqual(['One line has no price. It stays out of the net and is listed under "Not yet priced" in the description the customer reads.'])
    // The same draft the tab's two calls make from the same form.
    const draft = buildBridgedChangeOrderDraft({
      form: { detailedDescriptionOfChange: P().description, reasonForChange: P().reason, impactOnSchedule: P().impact_on_schedule, impactOnCost: '', responseRequestDate: '2026-12-14', submittedTo: '', costLines: cost_lines, scheduleDays: '14', revisedCompletionDate: '2027-03-01' },
      netChangeCents: 83500,
      contract: summarizeChangeOrderContract({ bid: { agreed_value: 48000, bid_value: 52000 }, prior: [], thisCents: 83500 }),
      projectName: ' ZZ Test Maple Court ',
    })
    expect(dry.row).toEqual(bridgedChangeOrderRow({ bid: { id: BID, address: ' 100 Example Way ', customer_id: CUSTOMER }, masterUserId: OWNER, createdBy: ME, draft }))
  })

  it('holds a typed net to the lines, refuses lines that add up to a credit, and says when the cost text reads otherwise', () => {
    const cost_lines = [{ id: '1', item: 'Floor drain', quantity: '', unitPrice: '500.00' }]
    expect(refusal(P({ cost_lines, net_change_cents: 60000 }), worldOf())).toBe('b482 ZZ Test Maple Court: the priced cost_lines add up to $500.00 and net_change says $600.00. With priced lines the net is their sum, worked out and never typed, so leave net_change out or make the two agree. Nothing was written.')
    expect(plan(P({ cost_lines, net_change_cents: 50000, impact_on_cost: '' })).row.total_cents).toBe(50000)
    expect(refusal(P({ cost_lines: [{ id: '1', item: 'Credit', quantity: '', unitPrice: '-390.00' }] }), worldOf())).toContain('−$390.00 is a credit')
    expect(plan(P({ cost_lines })).reply.look_twice).toEqual(["impact_on_cost reads as $2,450.00 by the form's own rule and the cost_lines add up to $500.00. The draft takes the lines; the cost text rides on the internal note as typed."])
    // A line with no price is no cost: with none priced the sheet still asks, and so does the plan.
    expect(refusal(P({ impact_on_cost: '', cost_lines: [{ id: '1', item: 'Core drilling', quantity: '', unitPrice: '' }] }), worldOf())).toMatch(/^Neither cost_lines, net_change nor impact_on_cost says/)
  })

  it("numbers the change order on its bid and adds only the signed ones into the contract, as the tab's summary does", () => {
    const onBid = [
      { id: 'e-1', estimate_number: 1201, status: 'customer_accepted', title: 'Change order No. 1 — ZZ Test Maple Court', total_cents: 120000 },
      { id: 'e-2', estimate_number: 1202, status: 'draft', title: 'Change order No. 2 — ZZ Test Maple Court', total_cents: 99900 },
    ]
    const dry = plan(P(), worldOf({ onBid }))
    expect(dry.row.title).toBe('Change order No. 3 — ZZ Test Maple Court')
    expect(dry.row.internal_notes).toContain(CONTRACT('$2,450.00', '$51,650.00', '(1) $1,200.00'))
    const noPrice = plan(P(), worldOf({ bid: { ...worldOf().bid!, agreed_value: null, bid_value: null } }))
    expect(noPrice.row.internal_notes).toBe(`Created from Bids → Change Order.\nCost impact (from the Bids form): ${COST}`)
    expect((noPrice.reply.draft as Record<string, unknown>).contract).toBe('The bid holds no price, so no contract summary is noted.')
    expect(noPrice.reply.look_twice).toEqual(["b482 ZZ Test Maple Court holds no agreed price and no bid value, so the draft's note carries no contract price before and after."])
  })

  it('asks for the number where the sheet would ask a person, and never guesses $0', () => {
    expect(refusal(P({ impact_on_cost: 'Labor $1,200.00\nMaterials $1,640.00' }), worldOf())).toMatch(/^impact_on_cost holds no single dollar figure the form can read/)
    expect(refusal(P({ impact_on_cost: '' }), worldOf())).toMatch(/^Neither cost_lines, net_change nor impact_on_cost says/)
    expect(refusal(P({ impact_on_cost: '2 days and 3 fixtures' }), worldOf())).toContain('pass net_change in dollars')
  })

  it("refuses a credit in the database's own terms, given or read off the cost text", () => {
    expect(refusal(P({ net_change_cents: -39000 }), worldOf())).toBe(`b482 ZZ Test Maple Court: a net change of −$390.00 is a credit. ${CREDIT_REFUSED} Nothing was written.`)
    expect(refusal(P({ impact_on_cost: 'Credit for deleted fixtures $390.00' }), worldOf())).toContain('−$390.00 is a credit')
  })

  it('refuses a bid it cannot read', () => {
    expect(refusal(P(), worldOf({ bid: null }))).toBe(`No bid ${BID} — it does not exist, or RLS hides it from you. find_bid gives a bid's id.`)
  })

  it('says what the draft does not hold, and writes submitted_to only when asked', () => {
    const dry = plan(P({ company: 'ZZ Test Plumbing', contact: 'ZZ Test Lead', phone_email: '512 555 0142' }))
    expect(dry.reply.not_kept).toMatchObject({ company: 'ZZ Test Plumbing', contact: 'ZZ Test Lead', phone_email: '512 555 0142' })
    expect(String((dry.reply.not_kept as Record<string, unknown>).why)).toContain('paper copy alone')
    expect(JSON.stringify(dry.row)).not.toContain('ZZ Test Lead')
    expect(JSON.stringify(dry.row)).not.toContain('512 555 0142')
    expect(String(dry.reply.submitted_to)).toContain('the bid\'s own reads "ZZ Test Builders"')
    expect(plan(P()).reply.not_kept).toBeUndefined()
    const sent = plan(P({ submitted_to: 'ZZ Test Builders' }))
    expect(sent.reply.submitted_to).toBeUndefined()
    expect(sent.row.internal_notes).toBe(`Created from Bids → Change Order.\nCost impact (from the Bids form): ${COST}\nBid submitted to: ZZ Test Builders\n${CONTRACT('$2,450.00', '$50,450.00')}`)
  })

  it('names what to look at twice: change orders already on the bid, a bid not won, a past date, a customer it cannot read, a number with no breakdown', () => {
    const onBid = [{ id: 'e-1', estimate_number: 1201, status: 'draft', title: 'Change order — ZZ Test Maple Court', total_cents: 50000 }]
    const dry = plan(P({ response_by: '2026-12-01', impact_on_cost: '', net_change_cents: 10000 }), worldOf({ onBid, customer: null, bid: { ...worldOf().bid!, outcome: null } }))
    expect(dry.reply.look_twice).toEqual([
      'impact_on_cost is empty, so the one cost line has no description. The breakdown is what a GC reads beside the number: cost_lines gives each item its own line.',
      'b482 ZZ Test Maple Court already holds a change order, listed under on_this_bid. This makes one more, No. 2.',
      'b482 ZZ Test Maple Court is not marked won (its outcome reads open). The tab makes a change order on any bid; a change order changes a contract.',
      'response_by 2026-12-01 is before today, 2026-12-07.',
      "b482 ZZ Test Maple Court names a customer you cannot read, so the draft carries no customer, as the tab's own read would leave it.",
    ])
    expect(dry.reply.on_this_bid).toEqual([{ estimate_number: 1201, status: 'draft', title: 'Change order — ZZ Test Maple Court', total: '$500.00' }])
    expect(dry.row.customer_id).toBeNull()
    expect(dry.row.title).toBe('Change order No. 2 — ZZ Test Maple Court')
  })

  it('says it sends nothing and is never sent for signature', () => {
    const reply = plan(P()).reply
    expect(String(reply.sends)).toMatch(/^Nothing is sent\. It is a draft with no customer link/)
    expect((reply.not_done as string[])[0]).toBe("Sending it for signature: that is a person's press on the draft in Estimates, and no verb does it.")
    expect(String(reply.through)).toContain('Bids → Change order → Send for signature → Create draft')
    expect(reply.writes).toEqual(['one estimates row, a change order linked to b482 ZZ Test Maple Court, inserted as you'])
  })

  it('commits to the change orders the bid holds: one that landed moves the hash, and the same world hashes the same', async () => {
    const p = P()
    const before = await planHash('plan_change_order', p, plan(p).reply)
    expect(await planHash('apply_change_order', p, plan(p).reply)).toBe(before)
    const landed = worldOf({ onBid: [{ id: 'e-2', estimate_number: 1202, status: 'draft', title: 'Change order — ZZ Test Maple Court', total_cents: 245000 }] })
    expect(await planHash('apply_change_order', p, plan(p, landed).reply)).not.toBe(before)
    // And to whose account the draft is stamped with.
    expect(await planHash('apply_change_order', p, plan(p, worldOf({ customer: { id: CUSTOMER, name: 'ZZ Test Builders', master_user_id: MASTER } })).reply)).not.toBe(before)
  })
})

describe("whose account the draft is stamped with is the tab's rule", () => {
  it("takes the bid's customer's owner first", () => {
    expect(changeOrderOwner(worldOf())).toEqual({ id: OWNER, how: "the account the bid's customer is stamped with" })
  })

  it('answers as chooseCompanyOwnerUserId answers when the customer names none', () => {
    const cases: Array<{ settings: Array<{ key: string; value_text: string | null }>; masters: Array<{ id: string; role: string; archived_at: string | null }> }> = [
      { settings: [{ key: COMPANY_OWNER_USER_ID_KEY, value_text: ` ${OWNER} ` }, { key: JOB_OWNER_OVERRIDE_DEFAULT_KEY, value_text: MASTER }], masters: [] },
      { settings: [{ key: COMPANY_OWNER_USER_ID_KEY, value_text: null }, { key: JOB_OWNER_OVERRIDE_DEFAULT_KEY, value_text: MASTER }], masters: [] },
      { settings: [], masters: [{ id: MASTER, role: 'master_technician', archived_at: null }, { id: OWNER, role: 'master_technician', archived_at: '2026-01-01T00:00:00Z' }] },
      { settings: [], masters: [{ id: MASTER, role: 'master_technician', archived_at: null }, { id: OWNER, role: 'master_technician', archived_at: null }] },
      { settings: [], masters: [] },
    ]
    for (const c of cases) {
      expect(changeOrderOwner(worldOf({ customer: null, ...c })).id).toBe(chooseCompanyOwnerUserId(c.settings, c.masters, ME))
    }
    expect(changeOrderOwner(worldOf({ customer: null })).how).toBe('you (no company owner account is set)')
  })
})

describe('the reads name only what the catalog has', () => {
  const bidRow = { id: BID, bid_number: '482', project_name: 'ZZ Test Maple Court', address: '100 Example Way', customer_id: CUSTOMER, outcome: 'won', submitted_to: null, agreed_value: '48000.00', bid_value: null }

  it("reads the bid, its customer and the bid's change orders, and stops there when the customer names an owner", async () => {
    const reader = catalogReader({
      rows: {
        bids: [bidRow],
        customers: [{ id: CUSTOMER, name: 'ZZ Test Builders', master_user_id: OWNER }],
        estimates: [{ id: 'e-1', estimate_number: 1201, status: 'sent', title: 'Change order — ZZ Test Maple Court', total_cents: 50000 }],
      },
    })
    const world = await readChangeOrderWorld(reader, P(), { userId: ME })
    expect(reader.asked).toEqual(['rows:bids', 'rows:customers', 'rows:estimates'])
    expect(world.customer).toEqual({ id: CUSTOMER, name: 'ZZ Test Builders', master_user_id: OWNER })
    expect([world.bid?.agreed_value, world.bid?.bid_value]).toEqual(['48000.00', null])
    expect(world.onBid).toEqual([{ id: 'e-1', estimate_number: 1201, status: 'sent', title: 'Change order — ZZ Test Maple Court', total_cents: 50000 }])
  })

  it('reads the owner rule only as far as it needs: the settings, then the masters', async () => {
    const withSetting = catalogReader({ rows: { bids: [{ ...bidRow, customer_id: null }], estimates: [], app_settings: [{ key: COMPANY_OWNER_USER_ID_KEY, value_text: OWNER }] } })
    const a = await readChangeOrderWorld(withSetting, P(), { userId: ME })
    expect(withSetting.asked).toEqual(['rows:bids', 'rows:estimates', 'rows:app_settings'])
    expect(changeOrderOwner(a)).toMatchObject({ id: OWNER })
    const noSetting = catalogReader({ rows: { bids: [{ ...bidRow, customer_id: null }], estimates: [], app_settings: [], users: [{ id: MASTER, role: 'master_technician', archived_at: null }] } })
    const b = await readChangeOrderWorld(noSetting, P(), { userId: ME })
    expect(noSetting.asked).toEqual(['rows:bids', 'rows:estimates', 'rows:app_settings', 'rows:users'])
    expect(changeOrderOwner(b)).toEqual({ id: MASTER, how: 'the one live master account' })
  })

  it('stops at a bid it cannot read', async () => {
    const none = catalogReader({ rows: {} })
    expect((await readChangeOrderWorld(none, P(), { userId: ME })).bid).toBeNull()
    expect(none.asked).toEqual(['rows:bids'])
  })
})

describe('what the apply answers with', () => {
  it("names the draft's number and where it opens, and says it was not sent", () => {
    const now = [{ id: 'e-9', estimate_number: 1209, status: 'draft', title: 'Change order — ZZ Test Maple Court', total_cents: 245000 }]
    expect(changeOrderAppliedWords(worldOf(), { id: 'e-9', estimate_number: 1209, status: 'draft', total_cents: 245000 }, now)).toEqual({
      estimate_id: 'e-9',
      estimate_number: 1209,
      done: 'Change order draft #1209 made for b482 ZZ Test Maple Court: net change $2,450.00.',
      status: 'draft',
      opens: '/estimates/1209',
      not_sent: 'It is a draft. Nothing was sent to anyone, and it is not out for signature.',
      on_this_bid: [{ estimate_number: 1209, status: 'draft', title: 'Change order — ZZ Test Maple Court', total: '$2,450.00' }],
      next: "Read it in Estimates at /estimates/1209, adjust the lines and the terms there if they need it, and send it for signature from the draft. That send is a person's press.",
    })
  })

  it("says so when the bid's change orders could not be read back", () => {
    const words = changeOrderAppliedWords(worldOf(), { id: 'e-9', estimate_number: null, status: null, total_cents: 0 }, null)
    expect(words.opens).toBe('/estimates')
    expect(words.done).toBe('Change order draft made for b482 ZZ Test Maple Court: net change $0.00.')
    expect(String(words.on_this_bid)).toContain('could not be read back')
  })
})
