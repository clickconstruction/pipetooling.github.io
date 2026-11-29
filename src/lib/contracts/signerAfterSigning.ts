/**
 * The signer's page after signing: whether it offers a way into the app (finding 516, the NDA road's walk).
 *
 * The page said *Thank you* and offered **Sign in**, or a press to `/dashboard` on a device that was signed in. An
 * outside signer has no login and no dashboard: a vendor or a customer who signs a paper is done, and a press that
 * leads into the app sends them to a page that turns them away. The audience is the signing function's own
 * (`paperAudience`): `outside` and `customer` are people on no roster, and `sub` is a person or a company's person who
 * may have a login.
 *
 * A paper signed on the office's device, handed over in person, keeps the way back: that press is for the office,
 * who is signed in there. A page that does not know its audience (a link opened again after signing) is as it was.
 */
import type { EsignAudience } from '../esignConsent'

/** True when the thank-you page offers no press into the app, and says the signer is done. */
export function signerHasNoAppDoor(audience: EsignAudience | null | undefined, inPerson: boolean): boolean {
  if (inPerson) return false
  return audience === 'customer' || audience === 'outside'
}

/** What the page says in place of the press. */
export const SIGNER_DONE_WORDS = 'Nothing more is needed from you. You can close this page.'
