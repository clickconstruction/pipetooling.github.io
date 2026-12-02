/**
 * How a signing link's code is drawn (punch list #471, step 2). Pure: the address decides.
 *
 * A signing code's short address, `HTTPS://PRTS.CO/G/S/<15 letters>`, is 35 characters a code packs as letters. At the
 * highest level, H, that is 29 squares a side, and H reads with close to a third of its squares lost. So the company's
 * mark sits in the middle, a fifth of the code's width, about one square in twenty-five. The three corner squares and
 * the small one beside them are far from the middle and are never touched.
 *
 * Every other address the drawer is handed is long, about 106 characters: one person's signing link, or a signing
 * code made before v2.9162. Those stay at level M, 45 and 41 squares, with no mark, because H would make them 57.
 */
import { SIGNING_CODE_TOKEN_LENGTH, signingCodeTokenOf } from '../../../supabase/functions/_shared/signingCode'

/** The mark's side as a share of the code's: a fifth (the owner's yes to pick 6, 2026-12-02). */
export const SIGNING_CODE_MARK_RATIO = 0.2

export type SigningLinkCodeDraw = {
  /** The code's level: H carries a mark, M is the plain code. */
  level: 'H' | 'M'
  /** The mark's side in the code's own pixels, or 0 for no mark. */
  markPx: number
}

/** True when the address is a signing code's short one. */
export function isShortSigningCode(url: string): boolean {
  return /\/g\/s\//i.test(url ?? '') && signingCodeTokenOf(url).length === SIGNING_CODE_TOKEN_LENGTH
}

export function signingLinkCodeDraw(url: string, size: number): SigningLinkCodeDraw {
  if (!isShortSigningCode(url)) return { level: 'M', markPx: 0 }
  return { level: 'H', markPx: Math.max(8, Math.round(size * SIGNING_CODE_MARK_RATIO)) }
}
