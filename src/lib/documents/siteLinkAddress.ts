/**
 * A site's link, read off an address alone (punch list #439). This file imports nothing, so the sign-in page and the
 * Documents page read it without loading the Agreements tab. The link's answers and its other words are `siteLink.ts`.
 */

/** The id's place in the page's address: `/documents?tab=agreements&site=k7q2m9x4t3hd`. */
export const SITE_LINK_PARAM = 'site'

/** On the sign-in page, for a reader who is not signed in. It says nothing of where the link goes. */
export const SITE_LINK_SIGN_IN_WORDS = 'Sign in to open this link.'

/** True when a search string asks the Agreements tab for a site by its id. */
export function searchAsksASiteLink(search: string | null | undefined): boolean {
  const params = new URLSearchParams(search ?? '')
  return params.get('tab') === 'agreements' && (params.get(SITE_LINK_PARAM) ?? '').trim() !== ''
}

/** True for an address inside the app that is a site's link: the Documents page, the Agreements tab and an id. */
export function addressIsASiteLink(address: string | null | undefined): boolean {
  if (!address || !address.startsWith('/') || address.startsWith('//')) return false
  let url: URL
  try {
    url = new URL(address, 'https://site-link.invalid')
  } catch {
    return false
  }
  return url.pathname.replace(/\/+$/, '') === '/documents' && searchAsksASiteLink(url.search)
}

/**
 * True when the Documents page draws the refusal in place of its tabs: the address is a site's link and the login
 * has no Agreements tab. The database is not asked, so the words are the same for every id, real or not.
 */
export function siteLinkRefusedHere(search: string | null | undefined, hasTab: boolean): boolean {
  return !hasTab && searchAsksASiteLink(search)
}
