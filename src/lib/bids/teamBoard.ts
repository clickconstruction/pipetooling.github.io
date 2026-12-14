import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { BidFlow } from './bidFlow'
import type { GcPacket } from './gcPackets'
import type { SubmissionSectionKey } from './submissionSections'

export function canTryTeamBoard(role?: string | null) {
  return !!role && ['dev', 'master_technician', 'assistant', 'controller', 'estimator'].includes(role)
}

export type Trial = {
  stage: SubmissionSectionKey
  decision?: 'go' | 'pass'
  wait?: { on: string; until: string }
}

export function readTrial(raw: string | null, stage: SubmissionSectionKey): Trial {
  try {
    const t = JSON.parse(raw || '{}')
    if (t?.stage === stage)
      return {
        stage,
        decision: stage === 'unsent' && ['go', 'pass'].includes(t.decision) ? t.decision : undefined,
        wait: typeof t.wait?.on === 'string' && t.wait.on.trim() && typeof t.wait.until === 'string' ? t.wait : undefined,
      }
  } catch {
    /* Ignore broken local drafts. */
  }
  return { stage }
}

export const groups = {
  late: 'Past due',
  today: 'Due today',
  check: 'Check back',
  upcoming: 'Upcoming',
  missing: 'No deadline',
  pending: 'Sent · awaiting decision',
  pass: 'Passed here',
  won: 'Won',
  startedOrComplete: 'Started or complete',
  lost: 'Lost',
}

export function teamTask(
  b: BidWithBuilder,
  stage: SubmissionSectionKey,
  flow: BidFlow,
  packets: GcPacket[],
  saved: Trial,
  today: string,
) {
  const trial = saved.stage === stage ? saved : { stage }
  const separate = packets.filter((p) => !p.sharedLetter)
  const remaining = separate.filter((p) => !p.sentOn && !p.outcome)
  const sent = separate.filter((p) => p.sentOn).length
  const partial = (stage === 'pending' || stage === 'unsent') && sent > 0 && remaining.length > 0
  const outgoing = stage === 'unsent' || partial
  const passed = stage === 'unsent' && !partial && trial.decision === 'pass'
  const decide =
    stage === 'unsent' &&
    !partial &&
    !trial.decision &&
    !flow.loading &&
    !flow.steps.some((s) => s.state === 'done' && s.key !== 'drive')
  // Followup owns calls. A submitted project only belongs here while a separate GC still needs a letter.
  const active = outgoing && !passed
  const wait = active ? trial.wait : undefined
  const check = !!wait?.until && wait.until <= today
  const date = b.bid_due_date
  function groupForBid(): keyof typeof groups {
    if (passed) return 'pass'
    if (!outgoing) return stage
    if (date && date <= today) return date === today ? 'today' : 'late'
    if (check) return 'check'
    return date ? 'upcoming' : 'missing'
  }
  // A filed PDF can advance the legacy strip all the way to Send even when no amount is recorded.
  const needsPrice = !(Number(b.bid_value) > 0) && ['review', 'letter', 'filed', 'sent'].includes(flow.next?.key ?? '')
  const assign = !b.estimator_id && !(Array.isArray(b.estimator) ? b.estimator[0] : b.estimator)
  function nextAction() {
    if (passed) return 'Reconsider'
    if (partial) return 'Submit letter'
    if (decide) return 'Go/no-go'
    if (stage === 'pending') return 'Log call'
    if (!outgoing) return flow.next?.key === 'accounts' ? 'Job accounts' : 'Details'
    if (assign) return 'Assign estimator'
    if (flow.loading) return 'Inspect bid'
    if (needsPrice) return 'Check price'
    return flow.next?.key === 'sent' ? 'Send bid' : (flow.next?.label ?? 'Details')
  }
  return {
    group: groupForBid(),
    outgoing,
    action: nextAction(),
    decide,
    partial,
    remaining,
    sent,
    total: separate.length,
    date,
    wait,
    check,
    active,
    assign,
    needsPrice,
  }
}

export function plumbingFloorPage(pages: { page: number; sheet_no: string | null; title: string | null }[]) {
  const candidates = pages.filter((p) => {
    const title = p.title ?? ''
    return (
      (/^P[\s.-]*\d/i.test(p.sheet_no ?? '') || /\bplumbing\b/i.test(title)) &&
      /\b(plans?|floor|level)\b/i.test(title) &&
      !/\b(site|roof|schedules?|details?|riser|demolition|demo|legend|enlarged|underground)\b/i.test(title)
    )
  })
  return (
    candidates.find((p) => /\b(first|ground|level 0?1|floor 0?1|1st)\b/i.test(p.title!)) ??
    candidates.find((p) => /\bfloor\b/i.test(p.title!)) ??
    candidates[0]
  )?.page
}
