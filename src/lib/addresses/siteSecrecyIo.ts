/**
 * The reads and the presses behind **Secrecy on this site** (punch list #439, piece 4): the table `site_secrecy` and
 * the three functions of `20261127052337_site_secrecy.sql`. One interface, so a block's smoke hands it a fake; one
 * implementation on the app's client.
 *
 * The names are cast because the generated types do not hold them until the migration is pushed and the types are
 * made again. `readLive` answers `'not-there'` while the database has no such table, and the block then draws nothing.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { readAnswers } from './placeAnswersIo'
import { normalizeAddressKey } from '../developments/notInIt'
import type { PlaceAnswer } from './lookAlikes'
import { siteDetailsFromRow, type SiteDetails } from './siteDetails'
import { siteKeysToRead } from './sitePapers'
import type { BookPaperRow } from '../jobs/jobPapers'
import { supabaseJobPapersIo } from '../jobs/jobPapersIo'
import { type SecrecyCounts, type SecrecyPreview, type SecrecySite, type SiteSecrecyRow, SITE_SECRECY_SELECT, liveSecrecy, parseSecrecyPreview, secrecyNotThereYet } from './siteSecrecy'

export interface SiteSecrecyIo {
  /** The site's row that is on, null when it is off, `'not-there'` before the migration is pushed. */
  readLive(site: SecrecySite): Promise<SiteSecrecyRow | null | 'not-there'>
  /** The jobs that carry the site's paper and the people who have signed it. */
  readCounts(siteSecrecyId: string): Promise<SecrecyCounts>
  /** What turning it on would reach. Writes nothing. Office only. */
  preview(site: SecrecySite): Promise<SecrecyPreview>
  /** The Contract Book's entries, for the paper our own people sign. */
  readBook(): Promise<BookPaperRow[]>
  /** Turn it on with this Contract Book paper. Answers how many jobs now carry the paper. */
  turnOn(site: SecrecySite, bookDocumentId: string): Promise<{ id: string; jobs: number }>
  /** Turn it off. The jobs open at once and every signature is kept. */
  turnOff(siteSecrecyId: string): Promise<void>
  /**
   * For an address: the row of a development whose secrecy is on and that has a job or a bid at this address, or null
   * (finding 43). Turning on the address as a site of its own would put a second paper on those jobs. A fake may leave
   * it out: the block then asks nothing more.
   */
  readHolder?(site: SecrecySite): Promise<SiteSecrecyRow | null>
  /**
   * The site's code name and contact (punch list #457, step 2), or null while the database does not keep them yet. A
   * fake may leave both of these out: the panel then draws no such lines and reads nothing for them.
   */
  readDetails?(siteSecrecyId: string): Promise<SiteDetails | null>
  /** Sets all three, and answers them as kept. */
  saveDetails?(siteSecrecyId: string, details: SiteDetails): Promise<SiteDetails>
}

/** A column or a function the database does not have yet: the migration that keeps a site's details is not pushed. */
function detailsNotThereYet(error: unknown): boolean {
  const e = (typeof error === 'object' && error !== null ? error : {}) as { code?: string; message?: string }
  return e.code === '42703' || e.code === 'PGRST204' || e.code === 'PGRST202' || /contact_name|contact_phone|site_secrecy_set_details/.test(e.message ?? '')
}

type Answer<T> = { data: T | null; error: unknown; count?: number | null }

const siteArgs = (site: SecrecySite) => ('developmentId' in site ? { p_development_id: site.developmentId, p_address: null } : { p_development_id: null, p_address: site.address })

export const supabaseSiteSecrecyIo: SiteSecrecyIo = {
  async readDetails(siteSecrecyId) {
    const { data, error } = await supabase.from('site_secrecy' as never).select('code_name, contact_name, contact_phone').eq('id', siteSecrecyId).maybeSingle()
    if (error) {
      if (detailsNotThereYet(error)) return null
      throw error
    }
    return siteDetailsFromRow(data)
  },
  async saveDetails(siteSecrecyId, details) {
    const { data, error } = await supabase.rpc('site_secrecy_set_details' as never, { p_site_secrecy_id: siteSecrecyId, p_code_name: details.codeName, p_contact_name: details.contactName, p_contact_phone: details.contactPhone } as never)
    if (error) throw error
    return siteDetailsFromRow(data)
  },
  async readHolder(site) {
    if ('developmentId' in site) return null
    // Every development whose secrecy is on. Few, and most days none, so the common answer is this one read.
    const live = (await supabase.from('site_secrecy' as never).select(SITE_SECRECY_SELECT).is('turned_off_at', null).not('development_id', 'is', null).limit(50)) as unknown as Answer<SiteSecrecyRow[]>
    if (live.error) {
      if (secrecyNotThereYet(live.error)) return null
      throw live.error
    }
    const rows = (live.data ?? []).filter((r) => r.development_id)
    if (rows.length === 0) return null
    const keys = new Set(siteKeysToRead({ job_address: site.address, development_id: null }, await readAnswers().catch(() => [] as PlaceAnswer[])))
    if (keys.size === 0) return null
    const ids = rows.map((r) => r.development_id as string)
    const [jobs, bids] = await Promise.all([
      supabase.from('jobs_ledger').select('development_id, job_address').in('development_id', ids).limit(2000) as unknown as Promise<Answer<Array<{ development_id: string | null; job_address: string | null }>>>,
      supabase.from('bids').select('development_id, address').in('development_id', ids).limit(2000) as unknown as Promise<Answer<Array<{ development_id: string | null; address: string | null }>>>,
    ])
    if (jobs.error) throw jobs.error
    if (bids.error) throw bids.error
    const at = (address: string | null): boolean => keys.has(normalizeAddressKey(address))
    const holding = new Set<string>()
    for (const j of jobs.data ?? []) if (j.development_id && at(j.job_address)) holding.add(j.development_id)
    for (const b of bids.data ?? []) if (b.development_id && at(b.address)) holding.add(b.development_id)
    return rows.find((r) => r.development_id != null && holding.has(r.development_id)) ?? null
  },
  async readLive(site) {
    const base = supabase.from('site_secrecy' as never).select(SITE_SECRECY_SELECT).is('turned_off_at', null)
    // An address is one site with every spelling kept as the same place, as the database's own rule has it. The
    // answers are a help: without them the address's own spelling still reads.
    const keys = 'developmentId' in site ? [] : siteKeysToRead({ job_address: site.address, development_id: null }, await readAnswers().catch(() => [] as PlaceAnswer[]))
    if (!('developmentId' in site) && keys.length === 0) return null
    const answer = (await ('developmentId' in site ? base.eq('development_id', site.developmentId) : base.in('address_key', keys)).limit(5)) as unknown as Answer<SiteSecrecyRow[]>
    if (answer.error) {
      if (secrecyNotThereYet(answer.error)) return 'not-there'
      throw answer.error
    }
    return liveSecrecy(answer.data ?? [])
  },
  async readCounts(siteSecrecyId) {
    const jobs = (await supabase
      .from('job_required_papers' as never)
      .select('id', { count: 'exact', head: true })
      .eq('site_secrecy_id', siteSecrecyId)
      .is('removed_at', null)) as unknown as Answer<unknown>
    if (jobs.error) throw jobs.error
    // Who signed: the signed copies on any row of the site, a row taken off included, one person counted once. A help,
    // not a must: when it cannot be read the line is left out.
    const signed = (await supabase
      .from('person_contract_documents' as never)
      .select('person_id, job_required_papers!inner(site_secrecy_id)')
      .eq('job_required_papers.site_secrecy_id', siteSecrecyId)
      .eq('status', 'signed')
      .limit(1000)) as unknown as Answer<{ person_id: string | null }[]>
    const people = signed.error ? null : new Set((signed.data ?? []).map((r) => r.person_id).filter(Boolean)).size
    return { jobs: jobs.count ?? 0, signed: people }
  },
  async preview(site) {
    return parseSecrecyPreview(await withSupabaseRetry(() => supabase.rpc('site_secrecy_preview' as never, siteArgs(site) as never) as never, 'count what secrecy would reach'))
  },
  readBook: () => supabaseJobPapersIo.readBook(),
  async turnOn(site, bookDocumentId) {
    const raw = await withSupabaseRetry<unknown>(
      () => supabase.rpc('site_secrecy_turn_on' as never, { ...siteArgs(site), p_book_document_id: bookDocumentId } as never) as never,
      'turn on secrecy for the site',
      { maxRetries: 0 },
    )
    const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
    if (typeof o.id !== 'string' || !o.id) throw new Error('Secrecy could not be turned on.')
    return { id: o.id, jobs: typeof o.jobs === 'number' ? o.jobs : 0 }
  },
  async turnOff(siteSecrecyId) {
    await withSupabaseRetry(() => supabase.rpc('site_secrecy_turn_off' as never, { p_site_secrecy_id: siteSecrecyId } as never) as never, 'turn off secrecy for the site', { maxRetries: 0 })
  },
}
