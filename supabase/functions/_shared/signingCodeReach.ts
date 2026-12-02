/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Where a signed copy goes, taken at the signing (punch list #471, step 3). A signing code's page asks a name and
 * nothing else, so the paper it makes holds no email and no mobile. The signing page asks *Where should your signed
 * copy go?* after the paper is read, and `accept-contract` takes the answer with the signature.
 *
 *   - `paperAsksReach` and `signerReach` are the rules, in `signingCode.ts`: which paper asks, and what reads right.
 *   - `placeSignerReach` files the paper where a code's page kept from before v2.9176 would have filed it. The paper
 *     was started under a contact made by name alone. Once the address or the number is known, the contact that holds
 *     it is found, else one is started with it, exactly as mail and texts place one, and the name-alone contact is
 *     folded into it by the database's own fold. So someone on file is one record, not two.
 *
 * The admin client is handed in, so it runs under vitest. Used by `accept-contract`.
 */
import { placeChannel } from './signingCodeOpen.ts'
import type { SignerReach } from './signingCode.ts'

// deno-lint-ignore no-explicit-any
type Admin = { from(table: string): any; rpc(fn: string, args: Record<string, unknown>): any }

/** What became of the paper's contact: left alone, or folded into the one that holds the address or the number. */
export type ReachPlaced = 'kept' | 'folded'

/**
 * File a code's paper under the contact its signer's email or mobile belongs to. Only a contact this flow started is
 * ever moved: someone on no list, with no channel, holding this one paper. A company's own contact, a contact with a
 * channel and a contact that holds another paper are left as they are. It may throw: the caller treats a failure as
 * *kept*, since the signature and the copy do not wait on it.
 */
export async function placeSignerReach(admin: Admin, args: { contactId: string | null | undefined; name: string; reach: SignerReach }): Promise<ReachPlaced> {
  const own = args.contactId
  if (!own) return 'kept'
  const { data: contact, error: contactErr } = await admin.from('contacts').select('id, kind').eq('id', own).maybeSingle()
  if (contactErr) throw contactErr
  if ((contact as { kind?: string | null } | null)?.kind !== 'unknown') return 'kept'
  const { data: channels, error: channelsErr } = await admin.from('contact_channels').select('id').eq('contact_id', own).limit(1)
  if (channelsErr) throw channelsErr
  if (((channels ?? []) as unknown[]).length > 0) return 'kept'
  const { data: papers, error: papersErr } = await admin.from('person_contract_documents').select('id').eq('party_contact_id', own).limit(2)
  if (papersErr) throw papersErr
  if (((papers ?? []) as unknown[]).length !== 1) return 'kept'
  const placed = await placeChannel(admin, args.reach.channel, args.name)
  if (placed === own) return 'kept'
  const { error: foldErr } = await admin.rpc('contacts_fold', { p_from: own, p_into: placed })
  if (foldErr) throw foldErr
  return 'folded'
}
