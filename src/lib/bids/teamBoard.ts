import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { BidFlow } from './bidFlow'
import type { GcPacket } from './gcPackets'
import type { SubmissionSectionKey } from './submissionSections'
import { followupNeedsCall, resolveBidFollowup } from './bidNextFollowup'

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
  calls: 'Calls due',
  upcoming: 'Upcoming',
  missing: 'No deadline',
  handoff: 'Won · handoff',
  later: 'Later follow-up',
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
  now: string,
  builderNextYmd?: string | null,
) {
  const trial = saved.stage === stage ? saved : { stage }
  const separate = packets.filter((p) => !p.sharedLetter)
  const remaining = separate.filter((p) => !p.sentOn && !p.outcome)
  const sent = separate.filter((p) => p.sentOn).length
  const partial = (stage === 'pending' || stage === 'unsent') && sent > 0 && remaining.length > 0
  const outgoing = stage === 'unsent' || partial
  const followup =
    stage === 'pending'
      ? resolveBidFollowup(
          {
            sentIso: b.bid_date_sent,
            lastContactIso: b.last_contact,
            bidNextYmd: b.next_followup_on,
            builderNextYmd,
          },
          today,
          now,
        )
      : null
  const call = !!followup && followupNeedsCall(followup)
  const passed = stage === 'unsent' && !partial && trial.decision === 'pass'
  const decide =
    stage === 'unsent' &&
    !partial &&
    !trial.decision &&
    !flow.loading &&
    !flow.steps.some((s) => s.state === 'done' && s.key !== 'drive')
  const handoff =
    (stage === 'won' || stage === 'startedOrComplete') && (flow.next?.key === 'job' || flow.next?.key === 'accounts')
  const wait = !passed && (outgoing || followup || handoff) ? trial.wait : undefined
  const check = !!wait?.until && wait.until <= today
  const date = outgoing ? b.bid_due_date : followup?.dueYmd
  // A personal wait must never move a hard deadline or promised call out of view.
  const group: keyof typeof groups = passed
    ? 'pass'
    : outgoing && date && date <= today
      ? date === today
        ? 'today'
        : 'late'
      : call
        ? 'calls'
        : check
          ? 'check'
          : outgoing
            ? date
              ? 'upcoming'
              : 'missing'
            : followup
              ? 'later'
              : handoff
                ? 'handoff'
                : stage === 'startedOrComplete'
                  ? 'startedOrComplete'
                  : stage === 'lost'
                    ? 'lost'
                    : 'won'
  const action = passed
    ? 'Reconsider'
    : partial
      ? 'Submit letter'
      : decide
        ? 'Go/no-go'
        : followup
          ? 'Log call'
          : handoff
            ? flow.next?.key === 'job'
              ? 'Open job'
              : 'Job accounts'
            : !outgoing
              ? 'Details'
              : !b.estimator_id && !b.estimator
                ? 'Assign estimator'
                : flow.loading
                  ? 'Inspect bid'
                  : flow.next?.key === 'sent'
                    ? 'Send bid'
                    : (flow.next?.label ?? 'Details')
  return {
    group,
    outgoing,
    action,
    decide,
    partial,
    remaining,
    sent,
    total: separate.length,
    followup,
    call,
    date,
    wait,
    check,
    active: !passed && (outgoing || call || check || handoff),
    canWait: !passed && !!(outgoing || followup || handoff),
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
