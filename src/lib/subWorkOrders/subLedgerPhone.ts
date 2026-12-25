/**
 * The Subs Ledger's tick on a phone (punch list #521). At a desk the box's hover says the day a payment was ticked
 * and who ticked it. A phone has no hover, so the card says it in words beside the box.
 */
export type LedgerTickPhoneWords = {
  /** The label beside the box. */
  main: string
  /** A second, smaller line under it. '' when there is nothing more to say. */
  note: string
}

export function ledgerTickPhoneWords(l: { checkedDay: string; checkedBy: string; sending: boolean }): LedgerTickPhoneWords {
  if (l.checkedDay) return { main: `Checked against the bank ${l.checkedDay}${l.checkedBy ? ` by ${l.checkedBy}` : ''}`, note: '' }
  return { main: 'Checked against the bank', note: l.sending ? 'Every line of the same sending is ticked with it.' : '' }
}
