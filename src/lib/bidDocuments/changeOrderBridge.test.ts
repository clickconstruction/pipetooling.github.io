import { describe, expect, it } from 'vitest'
import { summarizeChangeOrderContract } from './changeOrderContract'
import {
  BRIDGED_NET_CHANGE_LINE_LABEL,
  bridgedChangeOrderTitle,
  bridgedCostImpactText,
  buildBridgedChangeOrderDraft,
  describeCostImpactReadout,
  contractSummaryNote,
  describeCostLinesReadout,
  formNetChangeCents,
  formatSignedDollars,
  parseCostImpact,
  sanitizeSignedMoneyTyping,
  signedMoneyToCents,
} from './changeOrderBridge'

describe('parseCostImpact — prefill for the confirm sheet, never a guess', () => {
  it('one dollar amount is the answer', () => {
    expect(parseCostImpact('Add $2,840.00 for the condensate reroute')).toBe(284000)
    expect(parseCostImpact('$450')).toBe(45000)
    expect(parseCostImpact('2,450.00')).toBe(245000)
  })

  it('a "net"/"total" line wins over the breakdown lines', () => {
    const text = ['Labor $1,200.00', 'Materials $1,640.00', 'Credit — delete stub-out −$390.00', 'Net change to contract: $2,450.00'].join('\n')
    expect(parseCostImpact(text)).toBe(245000)
  })

  it('credits and minus signs go negative; parentheses too', () => {
    expect(parseCostImpact('Credit for deleted fixtures $390.00')).toBe(-39000)
    expect(parseCostImpact('-$390.00')).toBe(-39000)
    expect(parseCostImpact('−$390.00')).toBe(-39000)
    expect(parseCostImpact('($390.00)')).toBe(-39000)
    expect(parseCostImpact('Net decrease: $1,000.00')).toBe(-100000)
  })

  it('several amounts with no net line is ambiguous → null (the sheet asks)', () => {
    expect(parseCostImpact('Labor $1,200\nMaterials $1,640')).toBeNull()
  })

  it('no money at all → null; bare counts are not money', () => {
    expect(parseCostImpact('')).toBeNull()
    expect(parseCostImpact('No change to contract sum')).toBeNull()
    expect(parseCostImpact('Adds 2 days and 3 fixtures')).toBeNull()
  })
})

describe('describeCostImpactReadout — the live line under Impact on Cost (v2.2911)', () => {
  it('is silent on empty text and names the figure when there is one', () => {
    expect(describeCostImpactReadout('')).toBeNull()
    expect(describeCostImpactReadout('   ')).toBeNull()
    const one = describeCostImpactReadout('Reroute condensate — $2,450.00')
    expect(one?.cents).toBe(245000)
    expect(one?.sentence).toMatch(/\$2,450\.00/)
    const credit = describeCostImpactReadout('Credit for deleted stub-out $390.00')
    expect(credit?.cents).toBe(-39000)
    expect(credit?.sentence).toMatch(/−\$390\.00/)
  })
  it('says the sheet will ask when the text has no single figure, and names $0 as schedule-only', () => {
    const many = describeCostImpactReadout('Labor $1,200.00\nMaterials $800.00')
    expect(many?.cents).toBeNull()
    expect(many?.sentence).toMatch(/confirm sheet/)
    expect(describeCostImpactReadout('$0.00 — no cost change')?.sentence).toMatch(/schedule-only/)
  })
})

describe('bridgedCostImpactText — the CO editor reads the typed cost, not the note (v2.2911)', () => {
  it('prefers the bridged line description, falls back to the note for $0 drafts, and is null otherwise', () => {
    const draft = buildBridgedChangeOrderDraft({
      form: { detailedDescriptionOfChange: 'x', reasonForChange: 'y', impactOnSchedule: '', impactOnCost: 'Labor $1,200 + materials $1,250 = net $2,450', responseRequestDate: '', submittedTo: '' },
      netChangeCents: 245000,
    })
    expect(bridgedCostImpactText({ lines: draft.line_items_snapshot, internalNotes: draft.internal_notes })).toBe('Labor $1,200 + materials $1,250 = net $2,450')
    const zero = buildBridgedChangeOrderDraft({
      form: { detailedDescriptionOfChange: 'x', reasonForChange: 'y', impactOnSchedule: '+2 days', impactOnCost: 'No cost change', responseRequestDate: '', submittedTo: '' },
      netChangeCents: 0,
    })
    expect(zero.line_items_snapshot).toEqual([])
    expect(bridgedCostImpactText({ lines: zero.line_items_snapshot, internalNotes: zero.internal_notes })).toBe('No cost change')
    expect(bridgedCostImpactText({ lines: [{ line_item: 'Water heater', description: 'swap' }], internalNotes: 'hand-written note' })).toBeNull()
  })
})

describe('signed money typing', () => {
  it('keeps digits, one dot, and a leading minus only', () => {
    expect(sanitizeSignedMoneyTyping('-$2,450.00')).toBe('-2450.00')
    expect(sanitizeSignedMoneyTyping('12.3.4')).toBe('12.34')
    expect(sanitizeSignedMoneyTyping('12-3')).toBe('123')
    expect(sanitizeSignedMoneyTyping('−390')).toBe('-390')
  })

  it('blank is $0 (schedule-only change orders), text is null', () => {
    expect(signedMoneyToCents('')).toBe(0)
    expect(signedMoneyToCents('-')).toBe(0)
    expect(signedMoneyToCents('2450')).toBe(245000)
    expect(signedMoneyToCents('-390.5')).toBe(-39050)
  })

  it('formats with a sign and cents', () => {
    expect(formatSignedDollars(245000)).toBe('$2,450.00')
    expect(formatSignedDollars(-39000)).toBe('−$390.00')
    expect(formatSignedDollars(0)).toBe('$0.00')
  })
})

describe('buildBridgedChangeOrderDraft — the money lands where the CO editor reads it', () => {
  const form = {
    detailedDescriptionOfChange: ' Reroute condensate ',
    reasonForChange: 'Field condition',
    impactOnSchedule: '+2 days',
    impactOnCost: 'Labor $1,200\nMaterials $1,250\nNet $2,450.00',
    responseRequestDate: '2026-09-12',
    submittedTo: 'Kestrin Contracting',
  }

  it('a non-zero net change becomes total_cents plus one real line', () => {
    const d = buildBridgedChangeOrderDraft({ form, netChangeCents: 245000 })
    expect(d.total_cents).toBe(245000)
    expect(d.line_items_snapshot).toEqual([
      { line_item: BRIDGED_NET_CHANGE_LINE_LABEL, description: form.impactOnCost, quantity: 1, unit_price_cents: 245000, amount_cents: 245000 },
    ])
    expect(d.internal_notes).toBe(`Created from Bids → Change Order.\nCost impact (from the Bids form): ${form.impactOnCost}\nBid submitted to: Kestrin Contracting`)
    expect(d.change_order_fields).toEqual({
      description_of_change: 'Reroute condensate',
      reason_for_change: 'Field condition',
      impact_on_schedule: '+2 days',
      response_requested_by: '2026-09-12',
    })
  })

  it('a credit is a negative line', () => {
    const d = buildBridgedChangeOrderDraft({ form: { ...form, impactOnCost: 'Credit $390' }, netChangeCents: -39000 })
    expect(d.total_cents).toBe(-39000)
    expect(d.line_items_snapshot[0]?.amount_cents).toBe(-39000)
  })

  it('$0 keeps the lines empty (schedule-only) and still carries the note', () => {
    const d = buildBridgedChangeOrderDraft({ form: { ...form, impactOnCost: '', submittedTo: '' }, netChangeCents: 0 })
    expect(d.total_cents).toBe(0)
    expect(d.line_items_snapshot).toEqual([])
    expect(d.internal_notes).toBe('Created from Bids → Change Order.')
  })
})

describe('cost lines on the form — the lines are the draft', () => {
  const form = {
    detailedDescriptionOfChange: 'Bury the tanks.',
    reasonForChange: 'Owner asked for them below grade.',
    impactOnSchedule: '',
    impactOnCost: 'Supplier pricing holds for 14 days.',
    responseRequestDate: '2026-01-08',
    submittedTo: '',
    costLines: [
      { id: '1', item: 'Underground cistern tank', quantity: '2', unitPrice: '15617' },
      { id: '2', item: 'Credit: vertical tank, deleted', quantity: '', unitPrice: '-10999.99' },
      { id: '3', item: 'Larger excavator', quantity: '', unitPrice: '' },
    ],
  }

  it('each priced line is its own draft line and the total is their sum, whatever net was typed', () => {
    const draft = buildBridgedChangeOrderDraft({ form, netChangeCents: 1 })
    expect(draft.line_items_snapshot.map((l) => l.line_item)).toEqual(['Underground cistern tank', 'Credit: vertical tank, deleted'])
    expect(draft.total_cents).toBe(3123400 - 1099999)
    expect(draft.internal_notes).toContain('Supplier pricing holds for 14 days.')
  })

  it('an item with no price rides in the description the customer reads, and in the note', () => {
    const draft = buildBridgedChangeOrderDraft({ form, netChangeCents: 1 })
    expect(draft.change_order_fields.description_of_change).toBe(
      'Bury the tanks.\n\nNot yet priced\n- Larger excavator\nThese items are not in the amount above. Each is priced in writing before that work starts.',
    )
    expect(draft.internal_notes).toContain('Still to be priced when drafted: Larger excavator')
  })

  it('with no priced line the typed net still makes the one line', () => {
    const draft = buildBridgedChangeOrderDraft({ form: { ...form, costLines: [] }, netChangeCents: 245000 })
    expect(draft.line_items_snapshot).toHaveLength(1)
    expect(draft.line_items_snapshot[0]?.line_item).toBe(BRIDGED_NET_CHANGE_LINE_LABEL)
    expect(draft.total_cents).toBe(245000)
  })

  it('the readout counts the lines and names the ones left out', () => {
    const readout = describeCostLinesReadout(form.costLines)
    expect(readout?.cents).toBe(3123400 - 1099999)
    expect(readout?.sentence).toContain('2 lines')
    expect(readout?.sentence).toContain('1 line is still to be priced and stays out of the net.')
    expect(describeCostLinesReadout([])).toBeNull()
  })
})

describe('the contract summary rides to the draft', () => {
  const form = {
    detailedDescriptionOfChange: 'Add a hose bib.',
    reasonForChange: 'Owner asked.',
    impactOnSchedule: '',
    impactOnCost: 'Net $1,200.00',
    responseRequestDate: '2026-01-08',
    submittedTo: '',
  }
  const contract = summarizeChangeOrderContract({ bid: { agreed_value: 50000 }, prior: [], thisCents: null })

  it('the note carries the summary with the net the draft was made with', () => {
    const draft = buildBridgedChangeOrderDraft({ form, netChangeCents: 120000, contract })
    expect(draft.internal_notes).toContain(
      'Contract when drafted: original contract price $50,000.00; earlier signed change orders (0) $0.00; this change order $1,200.00; revised contract price $51,200.00.',
    )
  })

  it('the days and the revised date lead the schedule text the customer reads', () => {
    const draft = buildBridgedChangeOrderDraft({ form: { ...form, scheduleDays: '-3', revisedCompletionDate: '2027-01-15', impactOnSchedule: 'Crew freed up early.' }, netChangeCents: 0 })
    expect(draft.change_order_fields.impact_on_schedule).toBe('Change in contract time: 3 days removed\nRevised completion date: January 15, 2027\n\nCrew freed up early.')
  })

  it('no summary, or a bid with no price, adds nothing to the note', () => {
    expect(buildBridgedChangeOrderDraft({ form, netChangeCents: 120000 }).internal_notes).not.toContain('Contract when drafted')
    expect(contractSummaryNote(summarizeChangeOrderContract({ bid: {}, prior: [], thisCents: 1 }))).toBe('')
  })

  it('the form net is the lines when any is priced, else the one typed figure, else nothing', () => {
    expect(formNetChangeCents({ impactOnCost: 'Net $1,200.00', costLines: [{ id: '1', item: 'Valve', quantity: '2', unitPrice: '50' }] })).toBe(10000)
    expect(formNetChangeCents({ impactOnCost: 'Net $1,200.00' })).toBe(120000)
    expect(formNetChangeCents({ impactOnCost: '' })).toBeNull()
  })
})

describe('the draft carries its terms and its number', () => {
  const form = { detailedDescriptionOfChange: 'x', reasonForChange: '', impactOnSchedule: '', impactOnCost: '', responseRequestDate: '', submittedTo: '' }

  it('the terms are the standard ones, numbered', () => {
    const draft = buildBridgedChangeOrderDraft({ form, netChangeCents: 0 })
    expect(draft.terms_snapshot).toMatch(/^1\. This change order amends the contract/)
    expect(draft.terms_snapshot.split('\n')).toHaveLength(5)
  })

  it('the title names the number on the bid when the earlier ones were read', () => {
    const contract = summarizeChangeOrderContract({ bid: { bid_value: 100 }, prior: [{ status: 'draft', total_cents: 0 }], thisCents: 0 })
    expect(buildBridgedChangeOrderDraft({ form, netChangeCents: 0, contract, projectName: ' Acme Tower ' }).title).toBe('Change order No. 2 — Acme Tower')
    expect(buildBridgedChangeOrderDraft({ form, netChangeCents: 0, projectName: 'Acme Tower' }).title).toBe('Change order — Acme Tower')
    expect(bridgedChangeOrderTitle(null, '')).toBe('Change order')
  })
})
