import { describe, expect, it } from 'vitest'
import { bridgedCostCarry, bridgedCostCarryHint } from './bridgedCostCarry'
import { BRIDGED_NET_CHANGE_LINE_LABEL, buildBridgedChangeOrderDraft } from './changeOrderBridge'

const baseForm = {
  detailedDescriptionOfChange: 'Swap the tank',
  reasonForChange: 'Site condition',
  impactOnSchedule: '',
  responseRequestDate: '',
  submittedTo: '',
}

describe('bridgedCostCarry — the CO editor says how the money came across from Bids', () => {
  it('calls a draft built from cost lines itemized, and counts the lines', () => {
    const draft = buildBridgedChangeOrderDraft({
      form: {
        ...baseForm,
        impactOnCost: 'Tank price from the supplier quote',
        costLines: [
          { id: 'a', item: 'Buried tank', quantity: '2', unitPrice: '1500.00' },
          { id: 'b', item: 'Credit: indoor tank', quantity: '1', unitPrice: '-1000.00' },
        ],
      },
      netChangeCents: 200000,
    })
    const carry = bridgedCostCarry({ lines: draft.line_items_snapshot, totalCents: 200000 })
    expect(carry).toEqual({ kind: 'itemized', lineCount: 2 })
    const hint = bridgedCostCarryHint(carry, '$2,000.00')
    expect(hint).toContain('2 cost lines')
    expect(hint).toContain('$2,000.00')
    expect(hint).not.toContain('one net-change line')
  })

  it('still calls a draft built from cost text alone one net-change line', () => {
    const draft = buildBridgedChangeOrderDraft({
      form: { ...baseForm, impactOnCost: 'Labor $1,200 + materials $1,250 = net $2,450' },
      netChangeCents: 245000,
    })
    expect(draft.line_items_snapshot[0]?.line_item).toBe(BRIDGED_NET_CHANGE_LINE_LABEL)
    const carry = bridgedCostCarry({ lines: draft.line_items_snapshot, totalCents: 245000 })
    expect(carry).toEqual({ kind: 'net-line' })
    expect(bridgedCostCarryHint(carry, '$2,450.00')).toContain('one net-change line ($2,450.00)')
  })

  it('calls a draft with no lines and no money a $0 draft', () => {
    const carry = bridgedCostCarry({ lines: [], totalCents: 0 })
    expect(carry).toEqual({ kind: 'zero' })
    expect(bridgedCostCarryHint(carry, '$0.00')).toContain('created at $0')
  })

  it('keeps itemized lines that net to $0 itemized, and ignores blank rows', () => {
    const lines = [{ line_item: 'Added pipe' }, { line_item: 'Credit: removed pipe' }, { line_item: '  ' }]
    expect(bridgedCostCarry({ lines, totalCents: 0 })).toEqual({ kind: 'itemized', lineCount: 2 })
    expect(bridgedCostCarryHint({ kind: 'itemized', lineCount: 1 }, '$50.00')).toContain('1 cost line (net')
  })
})
