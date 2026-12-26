/**
 * People → Subs on a phone (punch list #521): the words of a card's foot press and of the sheet it opens.
 *
 * A desk's roster holds the bench, the portal, the documents, the work orders and the track record in its columns.
 * A phone's card has no room for them, so one press at its foot opens a sheet with all five. The press says what is
 * behind it, with the two counts a desk row shows at a glance. Pure.
 */

const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/**
 * The foot press of a sub's card: the act the sheet offers first, then what else is in it.
 * `portal` is false for a viewer who manages no portal, whose sheet draws none.
 */
export function subRosterMoreWords(input: { benched: boolean; portal: boolean; documents: number; workOrders: number }): string {
  return [
    input.benched ? 'Reactivate' : 'Bench',
    input.portal ? 'Portal' : '',
    counted(input.documents, 'document', 'documents'),
    counted(input.workOrders, 'work order', 'work orders'),
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * A sub's track record as one line, the desk's Track record cell: sheets, settled, back-charged.
 * `figuresKnown` is false while the payment read is out. The settled count and the back-charges come from payments,
 * so they are withheld, as the desk withholds them.
 */
export function subTrackRecordWords(input: { sheetCount: number; settledCount: number; backchargeTotal: number; figuresKnown: boolean }): string {
  const parts = [counted(input.sheetCount, 'sheet', 'sheets')]
  if (input.figuresKnown) {
    parts.push(`${input.settledCount} settled`)
    if (input.backchargeTotal > 0) parts.push(`${usd(input.backchargeTotal)} backcharged`)
  }
  return parts.join(' · ')
}

/** The line under a sub's name: who they sign in as, their login's email, or that they have none. */
export function subLoginLineWords(input: { teammateRole: string | null; hasAccount: boolean; email: string | null }): string {
  if (input.teammateRole != null) return `signs in as ${input.teammateRole || 'a teammate'}`
  if (input.hasAccount) return input.email ?? 'account linked'
  return 'roster only — no login'
}
