import { lienPropertyOwnerDisplayName, type LienPropertyOwner } from './lienProperty'

type Destination = { name: string; address: string; email?: string }
export type NoticeRecipients = Partial<Record<'owner' | 'original_contractor', Destination>>

/** Notice changes belong to the signed draft. Neither role can be deleted.
 * A replacement never inherits a different addressee's electronic contact. */
export function lienDestinations(
  owner: LienPropertyOwner,
  gc: Destination | undefined,
  draft: { noticeRecipients?: NoticeRecipients; gcEmail?: string; notice: { originalContractorName: string } } | null,
  contractorName = '',
) {
  const overrides = draft?.noticeRecipients
  const o = overrides?.owner
  const c = overrides?.original_contractor
  const gcEmail = c ? (c.email ?? '') : draft?.gcEmail || gc?.email || ''
  return [
    {
      key: 'owner',
      label: 'Owner of record',
      name: o ? o.name : lienPropertyOwnerDisplayName(owner),
      address: o ? o.address : owner.mailingAddress,
      email: o ? (o.email ?? '') : owner.email,
      source: o ? 'notice' : owner.source,
      method: 'certified_mail',
      tracking: '',
    },
    {
      key: 'original_contractor',
      label: 'Original contractor',
      name: c ? c.name : (gc?.name ?? draft?.notice.originalContractorName ?? contractorName),
      address: c ? c.address : (gc?.address ?? ''),
      email: gcEmail,
      courtesy: gcEmail.trim() !== '',
      source: c ? 'notice' : gc ? 'gc_customer' : 'form',
      method: 'certified_mail',
      tracking: '',
    },
  ] as const
}
