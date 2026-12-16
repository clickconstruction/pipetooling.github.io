/**
 * The one follow-through every Won moment shares (Tier-1 #8): "Open the job" → the app-level
 * New Job form prefilled from this bid (`openNewJob({ prefillBidId })` — the same prefill the
 * Import door runs), and, once a job exists, the "J1007 opened from this bid" chip that opens it.
 *
 * Renders in two shapes: the full Job block (Edit Bid Win/Loss row, Waiting-to-hear win strip) and a
 * `compact` inline link beside a GC pill that reads won (board lines, Followup's per-GC panel).
 * Who sees which button is `wonMomentActions` — nothing here reads `bid_versions.outcome`. An estimator gets
 * **Send to Dispatch** in place of New Job (v2.5659): the draft sheet (`JobDraftSheet`), then "Sent to Dispatch Oct 20 ·
 * waiting", then the job's chip, read through `list_bid_jobs_opened` since they read no job row.
 * While the block's own lookup is out, no door that starts a job or hands one off is drawn (v2.7244): the lookup is
 * how the block learns a job exists, and a press before it answers started a second job.
 */
import { useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useToastContext } from '../../contexts/ToastContext'
import { useJobFormModal } from '../../contexts/JobFormModalContext'
import { useJobsOpenedFromBid } from '../../hooks/useJobsOpenedFromBid'
import { useOpenJobFromBidRequest } from '../../hooks/useOpenJobFromBidRequest'
import { askDispatchToOpenJob } from '../../lib/bids/openJobFromBidDispatchRequest'
import { dispatchAskedLabel } from '../../lib/bids/wonDispatchHandoff'
import type { BidBoardJobLink } from '../../lib/bids/bidBoardJobLinks'
import { bidJobLinkLabel, sendsJobDraft, wonMomentActions, type WonMomentAction } from '../../lib/bids/wonMomentActions'
import { bidBoardJobLinkLabel } from '../../lib/bids/bidBoardJobLinks'
import { BidVisitsRehomeRow } from './BidVisitsRehomeRow'
import { BidJobAccountsRow } from './BidJobAccountsRow'
import { BidMoneyLine } from './BidMoneyLine'
import { JobDraftSheet } from './JobDraftSheet'
import { draftSentLabel } from '../../lib/bids/jobDraft'
import { BidSubmittalChip } from './BidSubmittalChip'
import { BidPayTermsToOffice } from './BidPayTermsToOffice'

type Props = {
  bidId: string
  /** The bid reads Won / Started — emphasize the door ("You won it"). */
  won?: boolean
  /**
   * The board already indexes jobs by bid (v2.2741): pass its answer (a link or null) to skip the
   * per-row lookup. Leave undefined to look the link up here.
   */
  knownJob?: BidBoardJobLink | null
  /** Inline beside a won pill: one small link, no chip (the board's Links column carries the J#### chip). */
  compact?: boolean
  /** Fires after a job form was opened — callers close their own popovers / strips. */
  onOpenedForm?: () => void
}

const CHIP_STYLE: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.3rem',
  padding: '0.12rem 0.55rem',
  borderRadius: 9999,
  border: '1px solid var(--border-green)',
  background: 'var(--bg-green-tint)',
  color: 'var(--text-green-700)',
  fontSize: '0.78rem',
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
  lineHeight: 1.35,
}

function buttonStyle(a: WonMomentAction, won: boolean): React.CSSProperties {
  if (a.primary) {
    return {
      padding: '0.45rem 0.85rem',
      fontSize: '0.875rem',
      fontWeight: 600,
      fontFamily: 'inherit',
      background: won ? '#15803d' : '#2563eb',
      color: 'white',
      border: 'none',
      borderRadius: 6,
      cursor: 'pointer',
    }
  }
  return {
    padding: '0.4rem 0.7rem',
    fontSize: '0.8125rem',
    fontFamily: 'inherit',
    background: 'var(--surface)',
    color: 'var(--text-700)',
    border: '1px solid var(--border-strong)',
    borderRadius: 6,
    cursor: 'pointer',
  }
}

export function BidWonJobActions({ bidId, won = false, knownJob, compact = false, onOpenedForm }: Props) {
  const { role, user } = useAuth()
  const { showToast } = useToastContext()
  const jobFormModal = useJobFormModal()
  const lookup = useJobsOpenedFromBid(knownJob === undefined ? bidId : null)
  const jobs: BidBoardJobLink[] = knownJob === undefined ? lookup.jobs : knownJob ? [knownJob] : []
  const newest = jobs[0] ?? null
  // v2.3143: the open "open the job" to-do, if any (full variant only — the board's compact link stays one query per bid).
  const handoff = useOpenJobFromBidRequest(compact ? null : bidId)
  // Until the block's own lookup answers, "no job" is a guess: no door that starts a job or hands one off is drawn on it.
  const jobsLoaded = knownJob !== undefined || lookup.loaded
  const actions = wonMomentActions({ hasJob: newest != null, role, dispatchAsked: !compact && handoff.request != null, jobsLoaded })
  // An estimator's Send to Dispatch (v2.5659): the draft sheet, over the block.
  const [drafting, setDrafting] = useState(false)
  const draftSheet = drafting ? <JobDraftSheet bidId={bidId} onClose={() => setDrafting(false)} onSent={() => handoff.refetch()} /> : null

  // No provider (partial trees, tests) → no door to offer.
  if (!jobFormModal) return null

  const run = (a: WonMomentAction) => {
    if (a.key === 'send_draft') {
      setDrafting(true)
      onOpenedForm?.()
      return
    }
    if (a.key === 'ask_dispatch') {
      void askDispatchToOpenJob(user?.id, showToast, bidId).then(() => handoff.refetch())
      return
    }
    if (a.key === 'open_existing' && newest) jobFormModal.openEditJob(newest.jobId)
    else jobFormModal.openNewJob({ prefillBidId: bidId })
    onOpenedForm?.()
  }

  if (compact) {
    // Beside a won pill: only the create door (the row's Links column already shows the J#### chip).
    const create = actions.find((a) => a.key === 'create' || a.key === 'send_draft')
    if (!create) return null
    return (
      <>
      {draftSheet}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          run(create)
        }}
        title={create.key === 'send_draft' ? "You won it — send Dispatch a draft of the job; they open it and schedule it" : 'You won it — open a job from this bid with the customer, address and links filled in'}
        style={{
          fontFamily: 'inherit',
          fontSize: '0.7rem',
          fontWeight: 600,
          color: 'var(--text-green-700)',
          background: 'none',
          border: 'none',
          padding: 0,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          textDecoration: 'underline dotted',
          textUnderlineOffset: 3,
        }}
      >
        {create.key === 'send_draft' ? 'send to Dispatch →' : 'open the job →'}
      </button>
      </>
    )
  }

  if (actions.length === 0 && !newest && !handoff.request) return null

  return (
    <div data-testid="bid-won-job-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
      {!newest && handoff.request ? (
        <span
          style={{ ...CHIP_STYLE, border: '1px solid var(--border-amber)', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-700)' }}
          title="Dispatch has this in their inbox — one press there opens New Job filled in from this bid"
        >
          {sendsJobDraft(role) ? draftSentLabel(handoff.request.createdAt) : dispatchAskedLabel({ senderName: handoff.request.senderName, createdAtIso: handoff.request.createdAt })}
        </span>
      ) : null}
      {newest ? (
        <span style={CHIP_STYLE} title={jobs.length > 1 ? `${jobs.length} jobs were opened from this bid — newest shown` : undefined}>
          {bidJobLinkLabel(newest)}
          {jobs.length > 1 ? <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}>+{jobs.length - 1}</span> : null}
        </span>
      ) : null}
      {newest && role === 'estimator' && <a href={'/estimator-jobs?bid=' + encodeURIComponent(bidId)} target="_blank" rel="noopener noreferrer">View my jobs</a>}
      {actions.map((a) => (
        <button
          key={a.key}
          type="button"
          onClick={() => run(a)}
          title={a.key === 'ask_dispatch' ? 'Files a to-do in the Dispatch inbox with this bid attached — Dispatch opens the job with one press' : undefined}
          style={buttonStyle(a, won)}
        >
          {a.label}
        </button>
      ))}
      {draftSheet}
      {!newest && won && actions.some((a) => a.key === 'send_draft') ? (
        <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
          You won it. Send Dispatch the job's name, GC and figure. They open it and put it on the schedule.
        </span>
      ) : null}
      {!newest && won && actions.some((a) => a.key === 'create') ? (
        <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
          You won it — the job opens with the customer, address and links filled in, and the bid linked on the job.
        </span>
      ) : null}
      {/* The GC's pay terms, once the job is open (punch list #323): an estimator sends them to the office; before the job they go with the draft. */}
      {newest && sendsJobDraft(role) ? <BidPayTermsToOffice bidId={bidId} /> : null}
      {/* Job accounts from the bid (v2.3451): the linked job's accounts per house, through the bid-gated RPC — visible to the estimator too. */}
      {won || newest ? <BidJobAccountsRow bidId={bidId} /> : null}
      {/* The money line (v2.5647, punch list #129): where the job stands on money, for the job's people, with the customer's door and Send the pay page. */}
      {won || newest ? <BidMoneyLine bidId={bidId} /> : null}
      {/* Submittals (stage 4b, v2.3488): where the won bid's submittal stands, and the door to its tab. */}
      {won || newest ? <BidSubmittalChip bidId={bidId} /> : null}
      {/* T5-04 (J15-F10): visits dispatch scheduled against the bid can follow the job — on request. */}
      {newest ? <BidVisitsRehomeRow bidId={bidId} jobId={newest.jobId} jobLabel={bidBoardJobLinkLabel(newest.hcpNumber)} /> : null}
    </div>
  )
}
