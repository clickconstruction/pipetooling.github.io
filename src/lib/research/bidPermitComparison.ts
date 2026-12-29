import { ROBOT_BID_RE } from '../bids/bidPursuit'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { BEFORE_BID_DAYS, type NewsBid } from './bidPermitNews'
import { permitAnswerKey, type PermitAnswers } from './bidPermitAnswers'
import { canonOfStreet, looksLikeThisJob, permitsOnSite, readBidAddress } from './bidSite'
import type { SitePermitRow } from './bidSitePanel'
import { daysBetween } from './permitSkim'

export type PermitBasis = { declared: number; city: string; number: string; day: string | null; stage: string; confirmed: boolean; workType?: string | null }
export type PermitComparisons = ReadonlyMap<string, PermitBasis | null>

export function plumbingShare(amount: number | null, declared: number) {
  if (!Number.isFinite(declared) || declared <= 0) return null
  const percent = amount != null && Number.isFinite(amount) && amount > 0 ? amount / declared * 100 : null
  return {
    share: percent == null || !Number.isFinite(percent) ? null : percent < 0.005 ? '<0.01%' : percent.toFixed(2) + '%',
    references: [3, 4, 5].map(rate => ({ rate, dollars: Math.round(declared * rate) / 100 })),
  }
}

// A missing entry is outside the feature. A null entry lets an estimator supply a value
// from a permit they can see, without saving an inferred link to a shared bid.
export function permitComparisons(bids: readonly NewsBid[], trade: string | null, cities: readonly string[],
  permits: ReadonlyMap<string, SitePermitRow[]> | null, answers: PermitAnswers | null): PermitComparisons {
  const out = new Map<string, PermitBasis | null>()
  if (!trade) return out
  const byNumber = new Map<string, SitePermitRow[]>()
  if (permits && answers) {
    for (const [city, rows] of permits) {
      for (const row of rows) {
        const number = canonOfStreet(row.address)?.number
        if (!number) continue
        const key = city + '|' + number
        const bucket = byNumber.get(key) ?? []
        bucket.push(row)
        byNumber.set(key, bucket)
      }
    }
  }
  for (const bid of bids) {
    if (bid.service_type_id !== trade || ROBOT_BID_RE.test(bid.project_name ?? '')) continue
    out.set(bid.id, null)
    const site = readBidAddress(bid.address, cities)
    if (site.kind !== 'site' || !answers || !permits) continue
    const city = site.city
    const rows = permitsOnSite(site, byNumber.get(city + '|' + site.canon.number) ?? [])
    const answer = (p: SitePermitRow) => answers.get(permitAnswerKey(bid.id, { city, permit_number: p.permit_number, permit_type: p.permit_type }))?.answer
    const buildings = rows.filter(p => p.kind === 'building' && answer(p) !== 'not_this_job')
    const confirmed = buildings.filter(p => answer(p) === 'this_job')
    const anchor = bid.bid_date_sent || (bid.created_at && calendarYmdInAppTzFromIso(bid.created_at))
    const candidates = confirmed.length ? confirmed : buildings.filter(p => {
      const age = anchor ? daysBetween(p.issued_on ?? p.submitted_on, anchor) : null
      return age != null && Math.abs(age) <= BEFORE_BID_DAYS && looksLikeThisJob(bid.project_name, p.project_name)
    })
    // Never sum permits or quietly substitute another permit when the chosen one is unvalued.
    const p = candidates[0]
    if (candidates.length !== 1 || !p || !p.permit_number || !['applied', 'issued'].includes(p.stage)) continue
    if (/\b(site[ -]?work|demolition|grading|plumbing|parking lot|roofing)\b/i.test([p.permit_type, p.work_type, p.project_name].join(' '))) continue
    if (p.declared_value == null || !Number.isFinite(p.declared_value) || p.declared_value <= 0) continue
    out.set(bid.id, { declared: p.declared_value, city, number: p.permit_number, day: p.issued_on ?? p.submitted_on, stage: p.stage, workType: p.work_type, confirmed: confirmed.length === 1 })
  }
  return out
}
