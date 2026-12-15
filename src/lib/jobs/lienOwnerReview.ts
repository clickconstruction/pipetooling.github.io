import type { LienPropertyOwner, CustomerAddressRow } from './lienProperty'

export type OwnerReview = {
  ready: boolean
  complete: boolean
  stale_paper: boolean
  confirmed_at: string | null
  changed_at: string | null
  snapshot: {
    property: string | null
    site: string | null
    job: string | null
    county: string | null
    parcel: string | null
    source: string | null
    legal: string | null
    override: boolean
    mode: string | null
    name: string | null
    company: string | null
    mailing: string | null
    notice_owners?: Record<string, { kind: string; name: string; address: string }>
    link_revision: string | null
    property_revision: string | null
  }
}

export const OWNER_REVIEW_HOLD = 'Check the owner, parcel and both addresses on the Lien desk before sending.'
export const OWNER_PAPER_HOLD = 'The owner or property changed. Take the old paper back, sign again and print a new copy.'

/** The desk reads several tables separately. A verdict on a newer row cannot clear an older envelope. */
export function ownerReviewHold(job: { ownerReview?: OwnerReview | null; job_address?: string | null } | undefined, address: CustomerAddressRow | null, owner: LienPropertyOwner, notice?: { id: string; owner?: { name: string; address: string } }): string | null {
  const review = job?.ownerReview
  const s = review?.snapshot
  if (!review?.ready || !s || !address || !s.parcel?.trim() || !owner.mailingAddress || !(owner.ownerName || owner.ownerCompany)) return OWNER_REVIEW_HOLD
  const same = (a?: string | null, b?: string | null) => (a ?? '').trim() === (b ?? '').trim()
  if (notice) {
    const reviewed = s.notice_owners?.[notice.id]
    if (!same(reviewed?.name, notice.owner?.name) || !same(reviewed?.address, notice.owner?.address)) return OWNER_REVIEW_HOLD
  }
  if (s.property !== address.id || !same(s.job, job?.job_address) || !same(s.site, address.address) ||
      !same(s.county, address.county) || !same(s.parcel, address.parcel_id) || !same(s.source, address.parcel_source) || !same(s.legal, address.legal_description) ||
      s.override !== (owner.source === 'job_override') || !same(s.mode, owner.ownerMode) || !same(s.name, owner.ownerName) ||
      !same(s.company, owner.ownerCompany) || !same(s.mailing, owner.mailingAddress)) return OWNER_REVIEW_HOLD
  return review.stale_paper ? OWNER_PAPER_HOLD : null
}

export function ownerReviewWords(s: OwnerReview['snapshot']): string {
  return [
    'Check the current record. Confirm only if the parcel belongs to this site and the owner receives mail at this address.',
    'Job · ' + s.job,
    'Property · ' + s.site,
    'Parcel · ' + [s.county, s.parcel, s.source].filter(Boolean).join(' · '),
    'Legal description · ' + (s.legal || 'Missing'),
    (s.override ? 'Job override' : 'Owner') + ' · ' + [s.company, s.name, s.mode].filter(Boolean).join(' · '),
    'Mail · ' + s.mailing,
    ...Object.values(s.notice_owners ?? {}).map(o =>
      (o.kind === 'retainage_53_057' ? 'Retainage notice' : 'Monthly notice') + ' · mail to ' + o.name + ' · ' + o.address),
  ].join('\n')
}
