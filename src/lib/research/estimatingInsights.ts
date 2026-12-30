import type { BidWithBuilder as Bid } from '../../types/bidWithBuilder'
import { eligibleLabelBid, type LabelMap } from './bidLabels'
import type { PermitComparisons } from './bidPermitComparison'
import type { BidHistory, ProjectReference } from './plumbingHistory'
import { normalizeAddressForGeocodeKey } from '../map/normalizeAddressForGeocode'

export const stages = ['Won', 'Lost', 'Awaiting', 'Working', 'No bid']
export const layers = ['Outcome', 'Bid share', 'Project type', 'Bid value']
export const shareBands = ['Under 3%', '3 to <4%', '4 to <5%', '5% or more', 'Needs review']
export const priceBands = ['Under $75k', '$75k to <$125k', '$125k to <$200k', '$200k or more', 'Unpriced']
export const colors = [
  '#089568',
  '#df495f',
  '#dd9217',
  '#3886f7',
  '#8793aa',
  '#ac6ae4',
  '#097888',
  '#ae6536',
  '#e275b0',
  '#6965ec',
  '#80a331',
  '#266399',
  '#c28eaa',
  '#964761',
  '#768592',
]
export function insightRows(
  bids: Bid[],
  comparisons: PermitComparisons,
  labels: LabelMap | undefined,
  history: BidHistory | null,
  references?: ReadonlyMap<string, ProjectReference>,
) {
  const valid = bids.filter((b) => eligibleLabelBid(b, comparisons))
  const eligible = new Set(valid.map((b) => b.id))
  const samples = new Set(history?.samples.filter((s) => eligible.has(s.id)).map((s) => s.id))
  return valid.map((b) => {
    const profile = history?.profiles.get(b.id)
    const match = comparisons.get(b.id)
    const manual = match?.confirmed ? undefined : references?.get(b.id)
    const reviewed = manual ? undefined : profile?.reviewed
    const declared = manual?.declared ?? reviewed?.declared ?? match?.declared ?? null
    const source =
      manual?.source ?? reviewed?.source ?? (match ? (match.stage === 'issued' ? 'Issued' : 'Application') : '')
    const reference = manual?.reference ?? reviewed?.number ?? match?.number ?? ''
    const verified = manual?.verified ?? !!(reviewed || match?.confirmed)
    const price = b.bid_value != null && b.bid_value > 0 ? Number(b.bid_value) : null
    const invalid = !!(price && declared && price > declared)
    const share = price && verified && declared && !invalid ? (100 * price) / declared : null
    const label = labels?.get(b.id)
    const outcome =
      b.loss_category === 'no_bid' && b.outcome === 'lost'
        ? 'No bid'
        : b.outcome === 'won' || b.outcome === 'started_or_complete'
          ? 'Won'
          : b.outcome === 'lost'
            ? 'Lost'
            : b.bid_date_sent
              ? 'Awaiting'
              : 'Working'
    const user = Array.isArray(b.estimator) ? b.estimator[0] : b.estimator
    return {
      id: b.id,
      b,
      name: b.project_name || 'Untitled bid',
      category: label?.category || '',
      work: label?.work || '',
      gc: b.customers?.name || b.bids_gc_builders?.name || 'No GC',
      est: user?.name || 'Unassigned',
      outcome,
      price,
      declared,
      source,
      reference,
      verified,
      invalid,
      share,
      manual,
      confirmed: !!match?.confirmed,
      city: match?.city,
      day: match?.day,
      eligible: samples.has(b.id) && share != null,
      gcLost: outcome === 'Lost' && b.loss_category === 'gc_lost',
      addressKey: normalizeAddressForGeocodeKey(b.address || ''),
    }
  })
}
export type Insight = ReturnType<typeof insightRows>[number]
export const decided = (r: Insight) => !!r.b.bid_date_sent && (r.outcome === 'Won' || r.outcome === 'Lost')
export function summary(rows: Insight[]) {
  const decisions = rows.filter(decided)
  const won = decisions.filter((r) => r.outcome === 'Won'),
    lost = decisions.filter((r) => r.outcome === 'Lost')
  function median(arr: Insight[]) {
    const a = arr.filter((r) => r.eligible).sort((x, y) => x.share! - y.share!)
    const n = a.length
    return { rows: a, value: n ? (a[Math.floor((n - 1) / 2)]!.share! + a[Math.floor(n / 2)]!.share!) / 2 : null }
  }
  const wins = median(won),
    losses = median(lost)
  return {
    decisions,
    won,
    lost,
    wins,
    losses,
    rate: decisions.length ? (100 * won.length) / decisions.length : null,
    excluded: decisions.filter((r) => !r.eligible),
  }
}
export function peers(rows: Insight[], r: Insight, all: boolean, issued: boolean, skip: boolean) {
  return rows.filter(
    (a) =>
      a.eligible &&
      a.id !== r.id &&
      (!r.reference || r.reference.trim().toUpperCase() !== a.reference.trim().toUpperCase()) &&
      (all || (r.category && r.work && a.category === r.category && a.work === r.work)) &&
      (!issued || a.source === 'Issued') &&
      (!skip || !a.gcLost),
  )
}
export function bucket(r: Insight, layer: string) {
  if (layer === 'Bid share')
    return shareBands[r.share == null ? 4 : r.share < 3 ? 0 : r.share < 4 ? 1 : r.share < 5 ? 2 : 3]!
  if (layer === 'Bid value')
    return priceBands[!r.price ? 4 : r.price < 75000 ? 0 : r.price < 125000 ? 1 : r.price < 200000 ? 2 : 3]!
  if (layer === 'Project type') return r.category || 'Unlabeled'
  return r.outcome
}
