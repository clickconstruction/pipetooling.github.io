/**
 * Agreements, a site's link (punch list #439): the two asks. `site_link_make` answers a site's id, making it at the
 * first press, and `site_link_open` answers what an id opens for the reader. The table behind them is read by nobody
 * directly. Browser io, not pure; the answer's shape and the words are `siteLink.ts`.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import type { AgreementsSitePick } from './agreementsLedger'
import { siteLinkAnswer, type SiteLinkAnswer } from './siteLink'

// The two functions join the generated types with the types PR after their push; until then the client is cast once.
const db = supabase as unknown as SupabaseClient

/**
 * The id of a site's link. The first press on a site makes it and every later press reads the same one. The site is
 * named by the first of the pick's keys, the spelling that was picked. Throws with the reason when the database
 * refuses, as it does for a person in training on a site that has no link yet.
 */
export async function makeSiteLink(pick: AgreementsSitePick): Promise<string> {
  const key = pick.keys[0]
  if (!key) throw new Error('This site has no address to make a link for.')
  const id = await withSupabaseRetry<string | null>(
    async () => db.rpc('site_link_make', { p_address: pick.address, p_address_key: key, p_development_id: pick.development?.id ?? null }),
    'make the link',
  )
  if (typeof id !== 'string' || id === '') throw new Error('The link was not made.')
  return id
}

/** What an id opens for the reader. Throws when the database cannot be reached or does not know the ask. */
export async function openSiteLink(id: string): Promise<SiteLinkAnswer> {
  const raw = await withSupabaseRetry<unknown>(async () => db.rpc('site_link_open', { p_id: id }), 'open the link')
  return siteLinkAnswer(raw)
}
