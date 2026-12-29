import { plumbingShare, type PermitBasis } from './bidPermitComparison'
import { peerStats, type BidHistory, type Profile } from './plumbingHistory'

// undefined is outside the caller's comparison map. A null entry may still have
// an issued permit in the caller's reviewed history. Never relabel an estimate.
export function boardPermit(match: PermitBasis | null | undefined, profile: Profile | undefined, amount: number | null) {
  if (match === undefined || amount == null || !Number.isFinite(amount) || amount <= 0) return null
  const permit = profile?.reviewed ?? match
  if (!permit || !('source' in permit ? permit.source === 'Issued' : permit.stage === 'issued' && permit.confirmed)) return null
  const share = plumbingShare(amount, permit.declared)?.share
  return share ? { amount, permit, share } : null
}

export function boardWins(history: BidHistory | null | undefined, id: string) {
  const profile = history?.profiles.get(id)
  if (!history || !profile?.category || !profile.work) return null
  const { wins } = peerStats(history.samples, id, profile.key, profile.category, profile.work, false, false)
  return wins.median == null ? null : { count: wins.count, rate: wins.median < 0.005 ? '<0.01%' : wins.median.toFixed(2) + '%' }
}
