/**
 * What the sign-in page says of the place a signed-out person asked for (finding 555).
 *
 * A guide's share link opened signed out shows the guide's question for a moment, then lands on the sign-in page,
 * which said nothing: not that a guide waits, nor that signing in opens it. On a phone the way back to the share page
 * is gone too. The page now says one line when the kept address is a guide.
 *
 * It names no guide. The titles live in the guides' own bundle, which the sign-in page does not load, and a title
 * carried in the address would let any link write words onto the sign-in page. No other address gets a line.
 *
 * Pure: the address is the one `waitingReturnAddress` answers, already held to this site.
 */

import { SITE_LINK_SIGN_IN_WORDS, addressIsASiteLink } from './documents/siteLinkAddress'

export const GUIDE_WAITS_WORDS = 'A guide is waiting for you. Sign in and it opens.'

/** True for a kept address that opens one help guide: `/help?g=<slug>` or `/help/<slug>`. The Help page alone is not one. */
export function addressIsAGuide(address: string | null | undefined): boolean {
  if (!address || !address.startsWith('/') || address.startsWith('//')) return false
  let url: URL
  try {
    url = new URL(address, 'https://sign-in-line.invalid')
  } catch {
    return false
  }
  const path = url.pathname.replace(/\/+$/, '')
  if (path === '/help') return (url.searchParams.get('g') ?? '').trim() !== ''
  return /^\/help\/[^/]+$/.test(path)
}

/**
 * The line above the sign-in boxes, or null when the page says nothing of where the person was going. A site's link
 * (punch list #439) gets one plain line that names no site and no page.
 */
export function signInWaitingLine(address: string | null | undefined): string | null {
  if (addressIsAGuide(address)) return GUIDE_WAITS_WORDS
  return addressIsASiteLink(address) ? SITE_LINK_SIGN_IN_WORDS : null
}
