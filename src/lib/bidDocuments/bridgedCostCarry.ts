import { BRIDGED_NET_CHANGE_LINE_LABEL } from './changeOrderBridge'

/**
 * How a draft bridged from Bids carries its money, for the hint the CO editor
 * shows under "From the Bids form — Impact on Cost as typed".
 *
 * - `itemized`: the Bids form had cost lines, so each one is its own line here.
 * - `net-line`: the form had only cost text, so the bridge wrote one net-change line.
 * - `zero`: the draft was created at $0 with no lines.
 *
 * Before this kernel the editor chose between the last two on the total alone,
 * so an itemized draft was told it held "one net-change line".
 */
export type BridgedCostCarry =
  | { kind: 'itemized'; lineCount: number }
  | { kind: 'net-line' }
  | { kind: 'zero' }

export function bridgedCostCarry(input: {
  lines: ReadonlyArray<{ line_item: string }>
  totalCents: number
}): BridgedCostCarry {
  const named = input.lines.filter((l) => l.line_item.trim() !== '')
  const hasNetLine = named.some((l) => l.line_item.trim() === BRIDGED_NET_CHANGE_LINE_LABEL)
  if (hasNetLine) return { kind: 'net-line' }
  if (named.length > 0) return { kind: 'itemized', lineCount: named.length }
  return input.totalCents === 0 ? { kind: 'zero' } : { kind: 'net-line' }
}

/** The hint sentence itself. `netText` is the signed net change, already formatted. */
export function bridgedCostCarryHint(carry: BridgedCostCarry, netText: string): string {
  if (carry.kind === 'zero') return 'The draft was created at $0 — add the cost lines below if the price changes.'
  if (carry.kind === 'itemized') {
    const count = carry.lineCount === 1 ? '1 cost line' : `${carry.lineCount} cost lines`
    return `Carried below as ${count} (net ${netText}). Each line from the Bids form is its own line here.`
  }
  return `Carried below as one net-change line (${netText}). Split it into itemized lines if the customer wants the breakdown.`
}
