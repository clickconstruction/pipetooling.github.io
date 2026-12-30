import type { AstraBid } from './astraBid'
import type { EvidenceLine } from './astraSource'
import { robotRfiFields } from './robotRfi'
import type { BidWithBuilder } from '../../types/bidWithBuilder'

type Result = NonNullable<AstraBid['result']>
export type ReviewLine = EvidenceLine & { flag: string; count: number; unit: string }
export type ReviewNote = { label: string; text: string }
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
        page: item.page,
        source: item.source,
        count: item.qty,
        unit: item.unit,
        flag,
      })
    }
  } else
    for (const line of draft?.lines ?? []) {
      lines.push({
        name: line.name,
        page: line.page,
        source: line.source,
        count: line.count,
        unit: 'ea',
        flag: '',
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
  const conflicts = evidence.filter((n) =>
    /\b(conflict\w*|disagree\w*|inconsisten\w*|discrepanc\w*|mismatch\w*|contradict\w*|does not match|differs? from|vs\.?)\b/i.test(
      n.text,
    ),
  )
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

export function quoteLine(line: ReviewLine) {
  return (
    line.name +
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
  if (bid.robot_opt_out) steps.push('This bid was left to a person. Review the opt out in Robot status.')
  if (!String(bid.distance_from_office ?? '').trim())
    steps.push('Check office mileage before pricing travel.')
  return steps
}
