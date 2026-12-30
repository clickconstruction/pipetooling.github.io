import type { LabelMap } from './bidLabels'
import type { NewsBid } from './bidPermitNews'
import type { PermitAnswers } from './bidPermitAnswers'
import type { PermitBasis, PermitComparisons } from './bidPermitComparison'

// Suggestions are editable in the viewer. A name alone never supplies a project value.
const kinds: [string, RegExp][] = [
  ['Oil change', /\b(oil change|quick lube|take (?:5|five)|valvoline)\b/i],
  ['Veterinary', /\b(vet|veterinary|animal hospital|pet health)\b/i],
  ['Healthcare', /\b(medical|dental|hospital|therapy|clinic|healthcare|urgent care|surgery)\b/i],
  ['Fitness & personal care', /\b(gym|fitness|pilates|yoga|salon|spa|sauna|barber)\b/i],
  ['School & college', /\b(school|elementary|university|isd|college|academy)\b/i],
  ['Residential', /\b(home|residence|casita|residential|house)\b/i],
  ['Commercial shell', /\bshell\b/i],
  ['Food & beverage', /\b(cafe|coffee|restaurant|grill|pizza|chicken|burgers?|tacos?|brewery|donuts?|kitchen)\b/i],
  ['Retail & fuel', /\b(retail|store|gas station|market|auto ?zone|dollar tree|fuel|pharmacy)\b/i],
  ['Auto & equipment', /\b(car ?wash|dealership|collision|auto repair|automotive)\b/i],
  ['Office & banking', /\b(bank|office|credit union)\b/i],
  ['Industrial & storage', /\b(industrial|storage|warehouse|logistics|plant|hangars?)\b/i],
  ['Parks & community', /\b(park|library|church|fire station|community)\b/i],
  ['Hospitality & leisure', /\b(hotel|motel|suites|event center|resort)\b/i],
]
export const projectTypes = kinds.map(([name]) => name).sort()
export const workTypes = ['New', 'Remodel', 'Mixed / other']
export const sources = ['Issued', 'Application', 'State estimate']
export type ProjectReference = { bid_id:string; declared:number; source:string; reference:string; verified:boolean; revision:string; saved_at:string }
export type ReviewedValue = { id: string; category: string; work: string; source: string; declared: number; number: string }
type HistoryBid = NewsBid & { bid_value?: number | null; loss_category?: string | null }
export type Sample = { id: string; category: string; work: string; source: string; share: number; won: boolean; gcLost: boolean; key: string }
export type Profile = { category: string; work: string; key: string; reviewed?: ReviewedValue; suggestion?: { category: string; work: string } }
export type BidHistory = { samples: Sample[]; profiles: Map<string, Profile> }

export function readReferences(data: unknown): ReviewedValue[] {
  if (!Array.isArray(data)) throw new Error('Expected reviewed projects')
  const seen = new Set<string>()
  return data.map(row => {
    if (!row || typeof row.id !== 'string' || !row.id || seen.has(row.id) || !projectTypes.includes(row.category)
      || !workTypes.includes(row.work) || !sources.includes(row.source) || !Number.isFinite(row.declared)
      || row.declared <= 0 || typeof row.number !== 'string' || !row.number.trim()) throw new Error('Invalid project reference')
    seen.add(row.id)
    return row as ReviewedValue
  })
}

function workOf(basis: PermitBasis | null, title: string) {
  const words = basis?.workType || ''
  for (const s of [words, title]) {
    if (/\b(addition|expansion|mixed)\b/i.test(s)) return 'Mixed / other'
    if (/\b(remodel|alteration|renovation|reno|tenant improvement|finish[ -]?out|ti)\b/i.test(s)) return 'Remodel'
    if (/\b(new (construction|build|building|commercial|residential)|ground[ -]?up)\b/i.test(s)) return 'New'
  }
  return ''
}

export function buildHistory(bids: readonly HistoryBid[], comparisons: PermitComparisons, answers: PermitAnswers, records: ReviewedValue[], labels?: LabelMap, references?: ReadonlyMap<string,ProjectReference>): BidHistory {
  const lookup = new Map(records.map(row => [row.id, row]))
  const profiles = new Map<string, Profile>()
  const grouped = new Map<string, Sample[]>()
  const answered = new Set([...answers.keys()].map(key => key.split('|')[0]))
  for (const bid of bids) {
    const id = bid.id
    const permit = comparisons.get(id)
    if (permit === undefined || profiles.has(id)) continue
    // A live answer takes precedence, including a rejected or ambiguous match.
    const manual = references?.get(id)
    const reviewed = permit?.confirmed ? undefined : manual ? (manual.verified ? {
      id, category:'', work:'', declared:manual.declared, number:manual.reference, source:manual.source
    } : undefined) : answered.has(id) ? undefined : lookup.get(id)
    const title = bid.project_name ?? ''
    const category = reviewed?.category ?? kinds.find(([, re]) => re.test(title))?.[0] ?? ''
    const work = reviewed?.work ?? workOf(permit, title)
    const key = (reviewed?.number ?? permit?.number ?? '').trim()
    const saved = labels?.get(id)
    // A missing or disputed field can be suggested in the editor but must never
    // narrow the comparison or qualify a row for the inline won median.
    const picked = labels ? { category: saved?.category ?? '', work: saved?.work ?? '' } : { category, work }
    profiles.set(id, { ...picked, key, reviewed, suggestion: { category, work } })
    const value = reviewed?.declared ?? (permit?.confirmed ? permit.declared : null)
    const price = bid.bid_value
    const won = bid.outcome === 'won' || bid.outcome === 'started_or_complete'
    if (!key || !bid.bid_date_sent || (!won && bid.outcome !== 'lost') || bid.loss_category === 'no_bid'
      || !price || !value || !Number.isFinite(price) || !Number.isFinite(value) || price <= 0 || price > value
      || /\b(zz[ -]?test|alternate|med(?:ical)? gas only)\b/i.test(title)) continue
    const sample = { id, ...picked, key, share: price / value * 100, won, gcLost: !won && bid.loss_category === 'gc_lost',
      source: reviewed?.source ?? (permit?.stage === 'issued' ? 'Issued' : 'Application') }
    grouped.set(key.toUpperCase(), [...(grouped.get(key.toUpperCase()) ?? []), sample])
  }
  // Revisions and split quotes for one filing need review before they can count as peers.
  return { profiles, samples: [...grouped.values()].flatMap(group => group.length === 1 ? group : []) }
}

export function peerStats(samples: Sample[], id: string, key: string, category: string, work: string, issuedOnly: boolean, skipGC: boolean) {
  const peers = samples.filter(s => s.id !== id && (!key || s.key !== key) && (!category || category === s.category)
    && (!work || s.work === work) && (!issuedOnly || s.source === 'Issued') && !(skipGC && s.gcLost))
  function stats(won: boolean) {
    const rates = peers.filter(s => s.won === won).map(s => s.share).sort((a, b) => a - b)
    const n = rates.length
    const middle = Math.floor(n / 2)
    return { count: n, median: n ? (rates[middle]! + rates[Math.floor((n - 1) / 2)]!) / 2 : null,
      upper: n >= 5 ? rates[Math.ceil(n * 0.75) - 1]! : null }
  }
  return { wins: stats(true), losses: stats(false), counts: sources.map(source => peers.filter(s => s.source === source).length) }
}
