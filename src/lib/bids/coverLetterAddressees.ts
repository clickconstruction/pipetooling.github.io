/**
 * The Cover Letter's "Addressed to" row (to-do #133): every GC the bid goes to can be the
 * letter's addressee. The bid's GC leads; a recorded recipient (`bid_gc_recipients`) with no
 * packet of its own follows as a same-letter addressee — their copy is the same letter with only
 * the name-and-address block swapped. A GC with a packet is not listed here, because their
 * letter already follows their tab. The row draws on a single-GC bid too (`addresseeRowVisible`),
 * so + GC is reachable before any second GC exists. Pure — no React, no DB.
 */
import type { GcPacketCustomer } from './coverLetterGcPackets'

export type CoverLetterAddressee = {
  /** The customer id; null only for a bid GC with no customer row. */
  gcId: string | null
  name: string
  address: string
  kind: 'bid' | 'shared'
}

/** A `bid_gc_recipients` row with its customer join, as the tab fetches it. */
export type AddresseeRecipientRow = { customerId: string; name: string | null; address: string | null }

export function coverLetterAddressees(input: {
  bidGc: GcPacketCustomer
  recipients: ReadonlyArray<AddresseeRecipientRow>
  /** GC ids the bid's versions point at — those GCs' letters follow their packet tabs. */
  packetGcIds: ReadonlyArray<string | null | undefined>
}): CoverLetterAddressee[] {
  const packetIds = new Set(input.packetGcIds.filter((id): id is string => !!id))
  const out: CoverLetterAddressee[] = [{ gcId: input.bidGc.id, name: input.bidGc.name, address: input.bidGc.address, kind: 'bid' }]
  const seen = new Set<string>(input.bidGc.id ? [input.bidGc.id] : [])
  for (const r of input.recipients) {
    if (!r.customerId || seen.has(r.customerId) || packetIds.has(r.customerId)) continue
    seen.add(r.customerId)
    out.push({ gcId: r.customerId, name: r.name?.trim() || '—', address: r.address ?? '—', kind: 'shared' })
  }
  return out
}

/**
 * The row renders when there is a choice to make, or a bid GC to make one from: a single-GC bid
 * shows its GC's chip and + GC, so a second builder is added right on the letter (an estimator's
 * ask of 2026-12-22 — until then the row hid on a single-GC bid, and the only ways in were Edit
 * Bid or a whole packet). A bid with no GC of its own shows the row only once a recipient is
 * recorded, because a same-letter copy needs a letter to be the same as.
 */
export function addresseeRowVisible(addressees: ReadonlyArray<CoverLetterAddressee>): boolean {
  return addressees.length > 1 || addressees.some((a) => a.kind === 'bid' && !!a.gcId)
}

/**
 * The line under a row that offers nobody but the bid's GC: it says what + GC is for, since the
 * chip alone reads as a label. Gone once a same-letter GC is on the row (their chip says it), and
 * never on a split bid, whose row is the packet tabs.
 */
export function addresseeRowHint(input: { addressees: ReadonlyArray<CoverLetterAddressee>; splitBid: boolean }): string | null {
  if (input.splitBid || input.addressees.some((a) => a.kind === 'shared')) return null
  return 'Same letter to another GC? Press + GC, then pick their chip. Only the name and address change.'
}

/**
 * The letter's address override: the selected same-letter addressee, else null — the packet
 * rules stand (the bid GC, or the selected packet's GC). A selection that no longer exists
 * (recipient removed, or given a packet of their own) resolves to null the same way.
 */
export function resolveAddressedCustomer(
  addressees: ReadonlyArray<CoverLetterAddressee>,
  addressedGcId: string | null,
): GcPacketCustomer | null {
  if (!addressedGcId) return null
  const hit = addressees.find((a) => a.kind === 'shared' && a.gcId === addressedGcId)
  return hit ? { id: hit.gcId, name: hit.name, address: hit.address } : null
}

/**
 * The packet key `groupSectionsByEffectiveGc` files bid-default sections under: the bid GC's
 * customer id when it has one, else its literal 'bid-default'. The studio's GC tabs key the
 * bid-default tab as 'bid-default' always, so picking that tab must translate through this
 * before it reaches `letterDocument` — untranslated it misses the packet and the letter silently
 * stays on the active version's.
 */
export function bidDefaultPacketKey(bidGc: GcPacketCustomer): string {
  return bidGc.id ?? 'bid-default'
}
