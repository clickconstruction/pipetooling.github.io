/**
 * The reads behind the hold's first cut (punch list #439): is the site a send is about secret, and which of the supply
 * houses it reaches have not signed for the site. One interface, so the notice is handed a fake in its smoke. Each
 * read runs under the caller's own row policies. Nothing here writes or sends.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { findPartyContacts } from '../documents/paperPartyIo'
import { signedContactsForSite, unsignedForSite, type HoldPaperRow, type HoldSite } from './siteHold'
import { supabaseSiteSecrecyIo } from './siteSecrecyIo'

/** A supply house a send reaches, with who signs for it when the send knows. */
export type HoldHouse = { id: string; name: string; signer: { name: string; email: string } | null }

/** What the send knows: a price request's bid and its ticked houses, or a job account email's job and its ticked recipients. */
export type SiteHoldAsk = { kind: 'bid'; bidId: string; houses: ReadonlyArray<HoldHouse> } | { kind: 'job'; site: HoldSite; contactIds: ReadonlyArray<string> }

export type SiteHoldRead = { secret: boolean; site: HoldSite; siteName: string | null; total: number; unsigned: HoldHouse[] }

export interface SiteHoldIo {
  read(ask: SiteHoldAsk): Promise<SiteHoldRead>
}

const NOTHING = (site: HoldSite): SiteHoldRead => ({ secret: false, site, siteName: null, total: 0, unsigned: [] })

export const supabaseSiteHoldIo: SiteHoldIo = {
  async read(ask) {
    let site: HoldSite
    let houses: HoldHouse[]
    if (ask.kind === 'bid') {
      const bid = (await withSupabaseRetry(async () => supabase.from('bids').select('address, development_id').eq('id', ask.bidId).maybeSingle(), 'read the bid’s site')) as { address: string | null; development_id: string | null } | null
      site = { address: bid?.address ?? null, developmentId: bid?.development_id ?? null }
      houses = [...ask.houses]
    } else {
      site = ask.site
      const ids = [...new Set(ask.contactIds)]
      const rows =
        ids.length === 0
          ? []
          : (((await withSupabaseRetry(async () => supabase.from('supply_house_contacts').select('id, supply_house_id, name, email, supply_houses(name)').in('id', ids), 'read who the email goes to')) as unknown as Array<{
              supply_house_id: string | null
              name: string | null
              email: string | null
              supply_houses: { name: string | null } | null
            }> | null) ?? [])
      // One row a house: a house reached through two people is one company.
      const byHouse = new Map<string, HoldHouse>()
      for (const r of rows) {
        if (!r.supply_house_id || byHouse.has(r.supply_house_id)) continue
        const email = (r.email ?? '').trim()
        byHouse.set(r.supply_house_id, { id: r.supply_house_id, name: (r.supply_houses?.name ?? '').trim() || 'A supply house', signer: email ? { name: (r.name ?? '').trim(), email } : null })
      }
      houses = [...byHouse.values()]
    }
    if (houses.length === 0 || (!site.developmentId && !(site.address ?? '').trim())) return NOTHING(site)
    const live = await supabaseSiteSecrecyIo.readLive(site.developmentId ? { developmentId: site.developmentId } : { address: site.address ?? '' })
    if (live == null || live === 'not-there') return NOTHING(site)
    const contactsByHouse = new Map<string, string[]>(await Promise.all(houses.map(async (h) => [h.id, await findPartyContacts({ table: 'supply_houses', id: h.id })] as [string, string[]])))
    const contactIds = [...new Set([...contactsByHouse.values()].flat())]
    const papers =
      contactIds.length === 0
        ? []
        : (((await withSupabaseRetry(
            async () => supabase.from('person_contract_documents').select('party_contact_id, status, site_development_id, site_address_key').in('party_contact_id', contactIds).in('status', ['signed', 'received']),
            'read who signed for the site',
          )) as unknown as HoldPaperRow[] | null) ?? [])
    let siteName: string | null = null
    if (site.developmentId) {
      const dev = (await withSupabaseRetry(async () => supabase.from('developments').select('name').eq('id', site.developmentId!).maybeSingle(), 'read the development’s name')) as { name: string | null } | null
      siteName = (dev?.name ?? '').trim() || null
    }
    return { secret: true, site, siteName, total: houses.length, unsigned: unsignedForSite(houses, contactsByHouse, signedContactsForSite(papers, site)) }
  },
}
