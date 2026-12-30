import type { AstraBid, AstraDecision, AstraDraft } from './astraBid'
import { moneyWords } from '../moneyParts'
import {
  formatCompactNoteDateTime,
  formatWorkDateYmdFriendly,
} from '../../utils/dateUtils'

export const decisionNames = {
  checked: 'Checked',
  answered: 'Already answered',
  reopen: 'Reopened',
  fee: 'Fee check',
  corrected: 'Correction',
  call: 'Call response',
  basis: 'Decision',
  followup: 'Follow up',
}
export type Choice = keyof typeof decisionNames
export type Decision = {
  id: string
  at: string
  revision: string
  subject: string
  choice: Choice
  detail: string
  supersedes?: string | null
}
export type CountRecord = {
  id: string
  item: string | null
  action: 'keep' | 'apply' | 'undo' | 'recheck'
  at: string
  before: string | null
  quantity: string | null
}

export function countDecision(line: CountRecord) {
  const verb = {
    keep: 'Kept my count',
    apply: 'Used Astra’s count',
    undo: 'Undid application',
    recheck: 'Reopened count',
  }
  return verb[line.action] + ' · ' + (line.quantity ?? 'No row')
}

export type Snapshot = {
  counts?: CountRecord[]
  revision: string
  state: AstraBid['state']
  step?: string | null
  question?: string | null
  decisions: AstraDecision[]
  draft?: AstraDraft | null
  due?: string | null
  planDate?: string | null
  miles?: number | string | null
}
export type Visit = {
  seen: string | null
  changed: boolean
  previousAt: string | null
  previous: Snapshot | null
  current: Snapshot
  history: Decision[]
  oldAnswers: AstraDecision[]
}
export type Change = { label: string; before: string; after: string }
const stateNames: Record<AstraBid['state'], string> = {
  ready: 'Ready',
  running: 'In progress',
  waiting: 'Needs your answer',
  review: 'Ready for review',
  queued: 'In line',
  held: 'Paused',
  approved: 'Approved',
  stale: 'Changed',
  cancelled: 'Stopped',
  reassigned: 'Reassigned',
}
const money = (n?: number | null) => (n == null ? 'Unpriced' : moneyWords(n))
const date = (s?: string | null) =>
  s ? formatWorkDateYmdFriendly(s) : 'Unknown'

function linesOf(draft: AstraDraft) {
  const rows = new Map<string, string[]>()
  function add(
    name: string,
    page: number,
    unit: string,
    count: number,
    rate: number | null,
    amount: number | null,
    basis: string,
  ) {
    const key = name + ' · PDF ' + page
    const row =
      count +
      ' ' +
      unit +
      ' · ' +
      (rate == null
        ? 'Unpriced'
        : money(rate) + ' per ' + unit + ' · ' + money(amount))
    rows.set(key, [...(rows.get(key) ?? []), row + ' · ' + basis])
  }
  if (draft.estimate) {
    for (const x of draft.estimate.items) {
      add(
        x.item,
        x.page,
        x.unit,
        x.qty,
        x.rate,
        x.amount,
        [x.source, x.entry, x.match, x.method, x.hours + ' hr'].join(' · '),
      )
    }
  } else {
    for (const x of draft.lines)
      add(x.name, x.page, 'ea', x.count, x.rate, x.amount, x.source)
  }
  // Keep duplicate room references, even if the worker changed their order.
  return new Map(
    [...rows].map(([label, values]) => [label, values.sort().join('\n')]),
  )
}

export function changesSince(before: Snapshot, after: Snapshot): Change[] {
  const changes: Change[] = []
  const add = (label: string, a?: string | null, b?: string | null) => {
    if ((a ?? '') !== (b ?? ''))
      changes.push({
        label,
        before: a || 'None recorded',
        after: b || 'None recorded',
      })
  }
  const old = before.draft,
    now = after.draft
  if (before.revision !== after.revision)
    add(
      'Source or pricing revision',
      'Earlier basis',
      'New basis · check the affected work',
    )
  add('Drawing date', date(before.planDate), date(after.planDate))
  add('Due date', date(before.due), date(after.due))
  add(
    'Office miles',
    String(before.miles ?? 'Unknown'),
    String(after.miles ?? 'Unknown'),
  )
  add('Progress', stateNames[before.state], stateNames[after.state])
  if (before.step !== after.step && before.state === after.state)
    add('Worker step', before.step, after.step)
  add('Open question', before.question, after.question)
  for (const entry of after.counts ?? []) {
    if (!before.counts?.some((prior) => prior.id === entry.id))
      add(
        'Counts · ' +
          (entry.item ?? 'Fixture') +
          ' · ' +
          formatCompactNoteDateTime(entry.at),
        entry.before ?? 'No row',
        countDecision(entry),
      )
  }
  for (const d of after.decisions) {
    if (!before.decisions.some((prior) => prior.event === d.event))
      add('Answer saved', d.question.question, d.answer)
  }
  if (old && !now) {
    add(
      'Saved work',
      'Earlier draft',
      'No current draft available. Quantities have not been compared.',
    )
    return changes
  }
  if (!now) return changes
  const a = old?.estimate,
    b = now.estimate
  if (!old)
    add('Draft coverage', 'No draft', b ? 'Full takeoff' : 'Fixture counts')
  if (a || b) {
    add(
      'Draft total',
      a ? money(a.total) : 'Pending',
      b ? money(b.total) : 'Pending',
    )
    add(
      'Travel',
      a ? money(a.travel) : 'Pending',
      b ? money(b.travel) : 'Pending',
    )
    add('Labor hours', a?.hours?.toString(), b?.hours?.toString())
    add('Labor basis', a?.basis, b?.basis)
    add('Sheets', a?.sheets?.join('\n'), b?.sheets?.join('\n'))
  }
  for (const [key, title] of [
    ['assumptions', 'Assumptions'],
    ['exclusions', 'Exclusions'],
    ['uncertainty', 'Check'],
  ] as const) {
    add('Fixtures · ' + title, old?.[key], now[key])
    add('Takeoff · ' + title, a?.[key], b?.[key])
  }
  const previous = old ? linesOf(old) : new Map<string, string>()
  const current = linesOf(now)
  for (const label of new Set([...previous.keys(), ...current.keys()])) {
    add(
      label,
      previous.get(label) ?? 'Not listed',
      current.get(label) ?? (a && !b ? 'Takeoff pending' : 'Not listed'),
    )
  }
  return changes
}

export function currentDecisions(visit?: Visit) {
  const latest = new Map<string, Decision>()
  for (const d of visit?.history ?? [])
    if (!latest.has(d.subject)) latest.set(d.subject, d)
  return latest
}
