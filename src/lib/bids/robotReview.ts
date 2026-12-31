import { countForItem, planFindings, planRank, type PlanPriority, type AstraLine, type AstraBid } from './astraBid'
import type { EvidenceLine } from './astraSource'
import { robotRfiFields } from './robotRfi'
import type { BidWithBuilder } from '../../types/bidWithBuilder'

type Result = NonNullable<AstraBid['result']>
export type ReviewLine = EvidenceLine & {
  flag: string
  count: number
  unit: string
  quantityBasis?: string
  priceBasis?: string
  exposure?: number
  fixture?: boolean
  census?: AstraLine
  hours?: number
  rate?: number
}
export type ReviewNote = { label: string; text: string; priority?: PlanPriority }
export type Review = ReturnType<typeof robotReview>

export function privateReview(view: AstraBid) {
  return !view.closed && (view.training || (view.visibility && view.visibility !== 'beside'))
}

// A worker state, an empty status response and a visible result are different things.
export function releasedResult(view: AstraBid | null): Result | null {
  if (!view || privateReview(view)) return null
  if (view.result?.kind === 'question' && (view.state === 'waiting' || view.closed)) return view.result
  if (view.result?.kind === 'draft' && ['review', 'approved'].includes(view.state)) return view.result
  return null
}

export function robotReview(result: Result | null, questions: string[] = []) {
  const notes: ReviewNote[] = []
  const lines: ReviewLine[] = []
  const add = (label: string, text?: string) => {
    if (text?.trim() && !notes.some((n) => n.text === text.trim())) notes.push({ label, text: text.trim() })
  }
  if (result?.kind === 'question') add('Astra question', result.question)
  for (const q of questions) add('Robot question', q)
  const draft = result?.kind === 'draft' ? result : null
  const estimate = draft?.estimate
  for (const key of ['uncertainty', 'exclusions', 'assumptions'] as const) {
    const label = { uncertainty: 'Verify', exclusions: 'Excluded', assumptions: 'Assumed' }[key]
    add(label + ' · Takeoff', estimate?.[key])
    add(label + ' · Fixtures', draft?.[key])
  }
  add('Fixtures only', estimate?.noExtras)
  add('Labor basis', estimate?.basis)
  if (estimate) {
    for (const item of estimate.items) {
      const flag = [
        item.method === 'modeled' ? 'Modeled' : item.method === 'allowance' ? 'Allowance' : '',
        item.match === 'proxy' ? 'Substitute rate' : '',
      ]
        .filter(Boolean)
        .join(' · ')
      lines.push({
        name: item.item,
        census: countForItem(item, draft?.lines),
        page: item.page,
        source: item.source,
        count: item.qty,
        unit: item.unit,
        quantityBasis: { counted: 'Counted on the plan', measured: 'Measured from the drawing', modeled: 'Modeled · check the inputs', allowance: 'Allowance · check the basis' }[item.method],
        priceBasis: item.match === 'proxy' ? 'Substitute rate · verify the match' : item.match === 'direct' ? 'Direct book match · check the unit' : 'Match unknown',
        exposure: item.amount,
        fixture: item.section==='fixture',
        hours:item.hours,
        rate:item.rate,
        flag,
      })
    }
  } else
    for (const line of draft?.lines ?? []) {
      lines.push({
        name: line.name,
        census: line,
        page: line.page,
        source: line.source,
        count: line.count,
        unit: 'ea',
        quantityBasis: 'Fixture count · check the cited location',
        priceBasis: line.rate == null || line.amount == null ? 'Unpriced' : 'Fixture book rate · check the unit',
        exposure: line.amount ?? undefined,
        fixture:true,
        rate:line.rate ?? undefined,
        flag: line.rate == null || line.amount == null ? 'Unpriced' : '',
      })
    }
  const sheets = (estimate?.sheets ?? []).map((source, i) => ({ name: source, source, page: i + 1 }))
  // Index what was recorded, including negative statements. Never infer a conflict or payer.
  const evidence = [
    ...notes,
    ...[...lines, ...sheets].map((l) => ({
      label: 'PDF page ' + l.page,
      text: l.name === l.source ? l.source : l.name + ' · ' + l.source,
    })),
  ]
  const fees = evidence.filter((n) =>
    /\b(?:impact(?:ion)?|tap|capacity|connection|utility|meter|development|sewer|water)[ -]+(?:fees?|charges?)\b/i.test(
      n.text,
    ),
  )
  const utility = lines.filter((l) =>
    /\b(?:water (?:meter|service)|sewer (?:tap|lateral|service)|new tap|service upgrade|meter (?:upgrade|size)|backflow)\b/i.test(
      l.name + ' ' + l.source,
    ),
  )
  const conflicts: ReviewNote[] = evidence.filter((n) =>
    /\b(conflict\w*|disagree\w*|inconsisten\w*|discrepanc\w*|mismatch\w*|contradict\w*|does not match|differs? from|vs\.?)\b/i.test(
      n.text,
    ),
  )
  for (const line of lines) {
    const findings = planFindings(line.census)
    if (!findings.length) continue
    line.flag = [line.flag, 'Check plans'].filter(Boolean).join(' · ')
    const discrepancy = line.census?.planCheck?.discrepancy
    if (discrepancy) {
      const text = line.name + ' · PDF page ' + line.page + ' · ' + discrepancy
      if (!conflicts.some(n => n.text === text)) conflicts.push({ label: 'Count discrepancy', text, priority: findings.find(f => f.key === 'discrepancy')?.priority })
    }
  }
  // Keep sheet order among comparable items. Missing prices need review even without a dollar exposure.
  lines.sort((a, b) => planRank(a.census) - planRank(b.census) || Number(!!b.flag) - Number(!!a.flag) ||
    (a.flag && b.flag ? (b.exposure ?? Infinity) - (a.exposure ?? Infinity) : 0))
  return {
    notes,
    lines,
    sheets,
    fees,
    utility,
    conflicts,
    digest: draft?.planDigest,
    flagged: lines.filter((l) => l.flag).length,
  }
}

export const feeAsk =
  'Do water or sewer impact, tap or capacity fees apply? Please identify the utility, service size, applicable schedule and any existing credits. Which party pays each fee, and which fees belong in our base bid? Please cite the governing clause.'

export function noteAsk(note: ReviewNote) {
  const fields = robotRfiFields(note.text)
  const refs = [...new Set(note.text.match(/\b[A-Z]{1,3}[-.]?\d{1,4}(?:\.\d+)?\b/g) ?? [])].slice(0, 4)
  const ref =
    refs.length > 1
      ? refs.join(' / ')
      : fields.sheet_ref || (note.label.startsWith('PDF page') ? note.label : '')
  const ask =
    (/\b(?:impact|tap|capacity|connection) fees?\b/i.test(note.text) ? feeAsk : fields.question) ||
    (refs.length > 1
      ? 'Please confirm which of these drawings governs the plumbing scope and identify any superseding addendum.'
      : 'Please clarify [scope item]. Which drawing or specification governs, and what should we include in the base bid?')
  return (ref ? ref + ' — ' : '') + ask
}

// Use only explicit room identifiers. Show multi-room references in each
// matching filter without duplicating a takeoff row or splitting a quantity.
export function roomLabels(source: string) {
  return [...new Set(Array.from(
    source.matchAll(/\b(?:room|rm)\.?\s*#?\s*([a-z]?-?\d{1,5}(?:[.-]\d+)?[a-z]?)\b/gi),
    m => m[1]!.toUpperCase(),
  ))]
}

export function quoteLine(line: ReviewLine) {
  const name = /[$@%]|https?:|\b(?:rates?|margin|markup|profit|dollars?|usd|internal|astra)\b/i.test(line.name)
    ? '[confirm item]' : line.name
  return (
    name +
    ' · ' +
    line.count +
    ' ' +
    line.unit +
    ' · PDF page ' +
    line.page +
    (line.flag ? ' · verify quantity and specification' : '')
  )
}

export function setupSteps(
  bid: Pick<
    BidWithBuilder,
    | 'plans_link'
    | 'estimator_id'
    | 'plans_robot_readable'
    | 'robot_opt_out'
    | 'distance_from_office'
    | 'bid_date_sent'
    | 'outcome'
    | 'working_board_archived_at'
    | 'adopted_into_bid_id'
  >,
  trade: string | null,
) {
  if (bid.bid_date_sent || bid.outcome || bid.working_board_archived_at || bid.adopted_into_bid_id)
    return ['Use the active, unsent bid for new work.']
  if (trade && trade.toLowerCase() !== 'plumbing') return ['Astra currently estimates plumbing bids only.']
  const steps: string[] = []
  if (!trade) steps.push('Confirm the plumbing trade on the bid.')
  if (!bid.plans_link?.trim())
    steps.push('Add the current plans link to the bid. Use one PDF up to 16 pages and 12 MB.')
  else if (bid.plans_robot_readable === false)
    steps.push('Check sharing and reopen the plans link. Astra needs access to one readable PDF.')
  if (!bid.estimator_id)
    steps.push('Assign an estimator to review the work. Automatic pickup can start before assignment.')
  if (bid.robot_opt_out) steps.push('This bid was left to a person. Open “Check Astra’s progress” to review the opt-out.')
  const miles = String(bid.distance_from_office ?? '').trim()
  if (!miles) steps.push('Check office mileage before pricing travel.')
  else if (!/^[0-9]+(?:[.][0-9]{1,2})?$/.test(miles) || Number(miles) > 5000)
    steps.push('Check the job site and mileage. Astra needs office miles from 0 to 5,000 with at most two decimal places.')
  return steps
}

// Only consider the draft already released to this viewer. A checkpoint on a
// paused or active turn must never outrank the question or the worker issue.
export function reviewStart(draft: Extract<Result, { kind: 'draft' }>, review: Review) {
  if (review.lines.some(line => planRank(line.census) === 0))
    return { title: 'Resolve the plan findings before pricing', target: 'flags' } as const
  if (!draft.estimate && review.lines.some(line => line.exposure == null || line.rate == null))
    return { title: 'Check the unpriced fixtures', target: 'flags' } as const
  if (review.flagged)
    return { title: 'Check the flagged lines first', target: 'flags' } as const
  if (review.conflicts.length)
    return { title: 'Check the possible plan conflicts', target: 'conflicts' } as const
  if (!review.lines.length)
    return { title: 'Check the plans for missing scope', target: 'plans' } as const
  return draft.estimate
    ? { title: 'Compare Astra’s estimate with yours', target: 'estimate' } as const
    : { title: 'Check the fixture counts', target: 'fixtures' } as const
}
