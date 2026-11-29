/**
 * The reads behind *Ask every outside company on this site* (punch list #439): the five places that say an outside
 * company is on a site. Each is a plain read under the caller's own row policies, which the office's four roles pass
 * (read in the migrations: `job_supply_house_accounts` by `can_read_job_activity`, `bid_rfqs` by the pricing sharers,
 * `people_labor_jobs` by `is_office_staff()`, the trade tables by `gc_office_team()`). Nothing here writes.
 *
 * The shaping is `siteCompanies.ts`. A read that fails throws, so the window draws its retry and never a short list
 * that looks whole.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { SITE_WHY, supplyHouseSigner, whyAwarded, whyGc, whyWorkOrder, type SiteCompanySeen, type SiteContact } from './siteCompanies'

/** The site's jobs and bids, as the development's page already holds them. */
export type SiteReach = { jobs: ReadonlyArray<{ id: string; number: string | null; gcCustomerId: string | null }>; bidIds: ReadonlyArray<string> }

const uniq = (ids: ReadonlyArray<string | null | undefined>): string[] => [...new Set(ids.filter((x): x is string => typeof x === 'string' && x !== ''))]
/** No ids, no read: PostgREST answers an empty `in ()` with an error. */
async function rows<T>(ids: ReadonlyArray<string>, what: string, read: (ids: string[]) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  if (ids.length === 0) return []
  return ((await withSupabaseRetry(async () => read([...ids]) as never, what)) as unknown as T[] | null) ?? []
}

export async function readSiteCompanies(reach: SiteReach): Promise<SiteCompanySeen[]> {
  const jobIds = uniq(reach.jobs.map((j) => j.id))
  const bidIds = uniq(reach.bidIds)
  const numberOf = new Map(reach.jobs.map((j) => [j.id, j.number]))

  const [accounts, rfqs, workOrders, packages, gcs, gcPeople] = await Promise.all([
    rows<{ job_id: string; supply_house_id: string; rep_contact_id: string | null; not_needed_at: string | null }>(jobIds, 'read the site’s job accounts', (ids) =>
      supabase.from('job_supply_house_accounts').select('job_id, supply_house_id, rep_contact_id, not_needed_at').in('job_id', ids),
    ),
    rows<{ bid_id: string; supply_house_id: string | null; sent_name: string | null; sent_email: string | null }>(bidIds, 'read the site’s price requests', (ids) =>
      supabase.from('bid_rfqs').select('bid_id, supply_house_id, sent_name, sent_email').in('bid_id', ids),
    ),
    rows<{ id: string; job_ledger_id: string | null }>(jobIds, 'read the site’s work orders', (ids) => supabase.from('people_labor_jobs').select('id, job_ledger_id').in('job_ledger_id', ids)),
    rows<{ id: string; trade: string | null; job_ledger_id: string | null; awarded_invite_id: string | null }>(jobIds, 'read the site’s trades', (ids) =>
      supabase.from('gc_trade_packages').select('id, trade, job_ledger_id, awarded_invite_id').in('job_ledger_id', ids),
    ),
    rows<{ id: string; name: string | null; billing_email: string | null }>(uniq(reach.jobs.map((j) => j.gcCustomerId)), 'read the site’s GCs', (ids) => supabase.from('customers').select('id, name, billing_email').in('id', ids)),
    rows<{ customer_id: string; name: string | null; email: string | null }>(uniq(reach.jobs.map((j) => j.gcCustomerId)), 'read the GCs’ people', (ids) =>
      supabase.from('customer_contact_persons').select('customer_id, name, email').in('customer_id', ids).order('name'),
    ),
  ])

  const liveAccounts = accounts.filter((a) => a.not_needed_at == null)
  const houseIds = uniq([...liveAccounts.map((a) => a.supply_house_id), ...rfqs.map((r) => r.supply_house_id)])
  const inviteIds = uniq(packages.map((p) => p.awarded_invite_id))
  const [houses, reps, assignees, invites] = await Promise.all([
    rows<{ id: string; name: string | null }>(houseIds, 'read the supply houses', (ids) => supabase.from('supply_houses').select('id, name').in('id', ids)),
    rows<{ id: string; supply_house_id: string; name: string | null; email: string | null; role: string | null; is_default: boolean | null }>(houseIds, 'read the supply houses’ reps', (ids) =>
      supabase.from('supply_house_contacts').select('id, supply_house_id, name, email, role, is_default').in('supply_house_id', ids).is('archived_at', null),
    ),
    rows<{ labor_job_id: string; person_id: string }>(uniq(workOrders.map((w) => w.id)), 'read who the work orders are for', (ids) => supabase.from('people_labor_job_assignees').select('labor_job_id, person_id').in('labor_job_id', ids)),
    rows<{ id: string; company_id: string }>(inviteIds, 'read the awarded asks', (ids) => supabase.from('gc_invites').select('id, company_id').in('id', ids)),
  ])
  const personIds = uniq(assignees.map((a) => a.person_id))
  const [people, links] = await Promise.all([
    rows<{ id: string; name: string | null; email: string | null; kind: string | null; archived_at: string | null }>(personIds, 'read the subs', (ids) => supabase.from('people').select('id, name, email, kind, archived_at').in('id', ids)),
    rows<{ person_id: string; company_id: string }>(personIds, 'read the subs’ companies', (ids) => supabase.from('person_trade_companies').select('person_id, company_id').in('person_id', ids)),
  ])
  // The companies awarded a trade, and the companies the subs work for: one read.
  const companyIds = uniq([...invites.map((i) => i.company_id), ...links.map((l) => l.company_id)])
  const tradeCompanies = await rows<{ id: string; name: string | null; contact_name: string | null; email: string | null }>(companyIds, 'read the trade companies', (ids) => supabase.from('gc_companies').select('id, name, contact_name, email').in('id', ids))

  const seen: SiteCompanySeen[] = []
  const houseName = new Map(houses.map((h) => [h.id, (h.name ?? '').trim()]))
  const repsOf = (houseId: string): SiteContact[] => reps.filter((r) => r.supply_house_id === houseId).map((r) => ({ id: r.id, name: r.name, email: r.email, role: r.role, isDefault: r.is_default }))
  for (const a of liveAccounts) seen.push({ kind: 'supply_house', id: a.supply_house_id, name: houseName.get(a.supply_house_id) ?? '', why: SITE_WHY.jobAccount, signer: supplyHouseSigner(repsOf(a.supply_house_id), a.rep_contact_id) })
  for (const r of rfqs) if (r.supply_house_id) seen.push({ kind: 'supply_house', id: r.supply_house_id, name: houseName.get(r.supply_house_id) ?? '', why: SITE_WHY.priceRequest, signer: supplyHouseSigner(repsOf(r.supply_house_id), null, { name: r.sent_name, email: r.sent_email }) })

  const companyOf = new Map(tradeCompanies.map((c) => [c.id, c]))
  const jobOfOrder = new Map(workOrders.map((w) => [w.id, w.job_ledger_id]))
  const companyOfPerson = new Map(links.map((l) => [l.person_id, l.company_id]))
  const personOf = new Map(people.map((p) => [p.id, p]))
  for (const a of assignees) {
    const p = personOf.get(a.person_id)
    // Our own people on a work order sign the site's own paper. Only a sub is an outside company.
    if (!p || p.kind !== 'sub' || p.archived_at != null) continue
    const business = (companyOf.get(companyOfPerson.get(p.id) ?? '')?.name ?? '').trim()
    seen.push({ kind: 'sub', id: p.id, name: business || (p.name ?? '').trim(), why: whyWorkOrder(numberOf.get(jobOfOrder.get(a.labor_job_id) ?? '')), signer: { name: (p.name ?? '').trim(), email: p.email ?? '' } })
  }

  const companyOfInvite = new Map(invites.map((i) => [i.id, i.company_id]))
  for (const pk of packages) {
    const c = companyOf.get(companyOfInvite.get(pk.awarded_invite_id ?? '') ?? '')
    if (c) seen.push({ kind: 'trade', id: c.id, name: (c.name ?? '').trim(), why: whyAwarded(pk.trade), signer: { name: (c.contact_name ?? '').trim(), email: c.email ?? '' } })
  }

  const gcOf = new Map(gcs.map((g) => [g.id, g]))
  for (const j of reach.jobs) {
    const g = j.gcCustomerId ? gcOf.get(j.gcCustomerId) : null
    if (!g) continue
    const person = gcPeople.find((p) => p.customer_id === g.id && (p.email ?? '').trim() !== '')
    const signer = person ? { name: (person.name ?? '').trim(), email: person.email ?? '' } : { name: (g.name ?? '').trim(), email: g.billing_email ?? '' }
    seen.push({ kind: 'gc', id: g.id, name: (g.name ?? '').trim(), why: whyGc(j.number), signer })
  }
  return seen
}
