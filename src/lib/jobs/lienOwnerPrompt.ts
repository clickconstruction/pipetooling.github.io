import type { OwnerReview } from './lienOwnerReview'
import { customerAddressLienGaps } from './lienProperty'

/** Counts fields only. An explicit owner review is a separate step. */
export function lienRecordFieldGaps(row: Parameters<typeof customerAddressLienGaps>[0] & { parcel_id: string | null }): string[] {
  const gaps = customerAddressLienGaps(row)
  if (!row.parcel_id?.trim()) gaps.push('parcel ID')
  return gaps
}

// Guidance only. The server decides readiness and rechecks the snapshot on confirmation.
export function ownerGatePrompt(review?: OwnerReview | null) {
  const s = review?.snapshot
  if (!s?.property || review?.ready || !(s.name?.trim() || s.company?.trim())) return null
  if (!s.mailing?.trim()) return { action: 'Add the owner mailing address', gap: 'owner mailing address', review: false }
  if (!s.parcel?.trim()) return { action: 'Add the parcel ID', gap: 'parcel ID', review: false }
  if (review?.complete) return { action: 'Review the owner and parcel', gap: 'owner confirmation', review: true }
  return { action: 'Check the site address', gap: 'site address', review: false }
}
