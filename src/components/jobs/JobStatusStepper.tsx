import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { withSupabaseRetry, formatErrorMessage } from '../../utils/errorHandling'
import { useToastContext } from '../../contexts/ToastContext'
import { useAuth } from '../../hooks/useAuth'
import { sendBackReasonError } from '../../lib/jobs/jobSendBackNote'
import { postSendBackReasonNote } from '../../lib/jobs/postSendBackReasonNote'
import { ChevronDown, Check } from 'lucide-react'
import CollectionsResolutionModal from './CollectionsResolutionModal'
import { activeProcess, canChooseResolution, processLabel } from '../../lib/jobs/collectionsResolution'
import { stripeModeForBillingFromRole } from '../../lib/voidStripeInvoiceForRevert'
import BilledPaymentConfirmationModal from './BilledPaymentConfirmationModal'
import {
  JOB_STEPPER_LABELS,
  JOB_STEPPER_ORDER,
  billedMoveNeedsShellGuard,
  jobStepperMoveDisabledReason,
  type JobStepperStatus,
} from '../../lib/jobs/jobStatusStepper'
import { formatUsdNoCents } from '../../lib/jobs/jobFormatting'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'

/**
 * Tappable status strip for the Edit tab (v2.1773, mockup-approved): the Job
 * pane's read-only Waiting → … → Paid line, but every pill moves the job.
 * Moves go through the same update_job_status RPC as the Pipeline board's
 * buttons (server rules + activity-thread status entries), Paid routes
 * through the Record payment window (mark_job_paid rules, v2.1758), and
 * Collections starts a separate resolution process without rewriting billing.
 */

export type JobStatusStepperJob = {
  id: string
  status: string | null
  collections_at?: string | null
  collections_process?: string | null
  hcp_number: string | null
  click_number?: string | null
  job_name: string | null
  revenue: number | null
  payments_made: number | null
}

export default function JobStatusStepper({ job, authRole, onChanged }: {
  job: JobStatusStepperJob
  authRole: string | null
  /** Fires after any successful move/flag change — parents refresh their job data. */
  onChanged: () => void
}) {
  const { showToast } = useToastContext()
  const { user: authUser, readOnly } = useAuth()
  const initialStatus = (job.status ?? 'working') as JobStepperStatus
  const [status, setStatus] = useState<JobStepperStatus>(
    JOB_STEPPER_ORDER.includes(initialStatus) ? initialStatus : 'working',
  )
  const persistedProcess = activeProcess(job)
  const [process, setProcess] = useState(persistedProcess)
  const allowed = canChooseResolution(authRole,readOnly)
  const [busy, setBusy] = useState(false)
  const [paidModalOpen, setPaidModalOpen] = useState(false)
  const [choosing, setChoosing] = useState(false)
  /** RTB → Working needs a reason (v2.2065): null = closed, string = the reason being typed. */
  const [sendBackReason, setSendBackReason] = useState<string | null>(null)
  /** v2.3240: why a dashed stage cannot be reached from here — shown under the rail for a few seconds on tap. */
  const [lockedNote, setLockedNote] = useState<string | null>(null)
  const lockedNoteTimer = useRef<number | null>(null)
  const showLockedNote = (text: string) => {
    setLockedNote(text)
    if (lockedNoteTimer.current != null) window.clearTimeout(lockedNoteTimer.current)
    lockedNoteTimer.current = window.setTimeout(() => setLockedNote(null), 5000)
  }
  useEffect(() => () => { if (lockedNoteTimer.current != null) window.clearTimeout(lockedNoteTimer.current) }, [])
  /** Shell guard (v2.1935): open dollars that would land on no bill line if the to-Billed flip proceeds. */
  const [shellGuardOpen, setShellGuardOpen] = useState<number | null>(null)

  // Re-sync when the parent hands us a fresh job (window refresh after saves).
  useEffect(() => {
    const s = (job.status ?? 'working') as JobStepperStatus
    if (JOB_STEPPER_ORDER.includes(s)) setStatus(s)
    setProcess(persistedProcess)
    setChoosing(false)
  }, [job.id, job.status, job.collections_at, persistedProcess])

  async function moveTo(to: JobStepperStatus) {
    if (busy) return
    if (
      to === 'working' &&
      status === 'ready_to_bill' &&
      (sendBackReason == null || sendBackReasonError(sendBackReason) != null)
    ) {
      // Sending a finished job back to the crew needs a reason (v2.2065) —
      // it lands on their My Schedule card so the send-back isn't a mystery.
      if (sendBackReason == null) setSendBackReason('')
      return
    }
    if (to === 'paid') {
      // Never a raw flip — the Record payment window enforces mark_job_paid's
      // rules (one-click Move to Paid when the balance is already $0).
      setPaidModalOpen(true)
      return
    }
    if (to === 'billed' && shellGuardOpen == null) {
      // Shell guard (v2.1935): a raw flip to Billed with open money and no
      // billed line mints a row that can't age, be chased, or be forecast.
      // Cheap existence probe; a probe failure falls through to the plain flip.
      const open = Math.max(0, Number(job.revenue ?? 0) - Number(job.payments_made ?? 0))
      setBusy(true)
      let guard = false
      try {
        const { count, error } = await supabase
          .from('jobs_ledger_invoices')
          .select('id', { count: 'exact', head: true })
          .eq('job_id', job.id)
          .eq('status', 'billed')
        if (!error) guard = billedMoveNeedsShellGuard({ to, openAmount: open, hasBilledLine: (count ?? 0) > 0 })
      } catch {
        // fail open — server rules still apply to the flip itself
      } finally {
        setBusy(false)
      }
      if (guard) {
        setShellGuardOpen(open)
        return
      }
    }
    setShellGuardOpen(null)
    setBusy(true)
    try {
      const data = await withSupabaseRetry(
        async () => supabase.rpc('update_job_status', { p_job_id: job.id, p_to_status: to }),
        'stepper update_job_status',
      )
      const result = data as { error?: string } | null
      if (result?.error) {
        showToast(result.error, 'error')
        return
      }
      setStatus(to)
      if (to !== 'billed') setProcess(null)
      if (to === 'working' && status === 'ready_to_bill' && sendBackReason != null) {
        const noted = await postSendBackReasonNote(job.id, authUser?.id, sendBackReason)
        if (!noted) showToast('Sent back, but the reason note could not be posted — add it in Job activity.', 'warning')
      }
      setSendBackReason(null)
      showToast(`Moved to ${JOB_STEPPER_LABELS[to]}.`, 'success')
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not move the job'), 'error')
    } finally {
      setBusy(false)
    }
  }

  /** Guard's primary path: flip to Billed, then materialize the bill line dated today. */
  async function billWithLine() {
    if (busy) return
    setBusy(true)
    try {
      const data = await withSupabaseRetry(
        async () => supabase.rpc('update_job_status', { p_job_id: job.id, p_to_status: 'billed' }),
        'stepper update_job_status',
      )
      const result = data as { error?: string } | null
      if (result?.error) {
        showToast(result.error, 'error')
        return
      }
      setStatus('billed')
      setShellGuardOpen(null)
      try {
        const { error } = await supabase.rpc('create_billed_shell_invoice' as never, {
          p_job_id: job.id,
          p_billed_on: calendarYmdInAppTzFromIso(new Date().toISOString()),
        } as never)
        if (error) throw error
        showToast('Marked Billed — bill line created, dated today.', 'success')
      } catch (e) {
        showToast(
          e instanceof Error
            ? `Marked Billed, but the bill line failed: ${e.message}`
            : 'Marked Billed, but the bill line could not be created',
          'error',
        )
      }
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not move the job'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const currentIdx = JOB_STEPPER_ORDER.indexOf(status)
  const last = JOB_STEPPER_ORDER.length - 1
  const stepBase: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.45rem',
    padding: '0.35rem 0.8rem 0.35rem 0.5rem',
    borderRadius: 999,
    fontSize: '0.875rem',
    fontFamily: 'inherit',
    whiteSpace: 'nowrap',
    lineHeight: 1.2,
  }
  const bubbleBase: React.CSSProperties = {
    width: 20,
    height: 20,
    borderRadius: '50%',
    display: 'grid',
    placeItems: 'center',
    fontSize: '0.7rem',
    fontWeight: 700,
    lineHeight: 1,
    fontVariantNumeric: 'tabular-nums',
    flexShrink: 0,
  }

  return (
    <div>
      <div style={{ display: 'block', marginBottom: 4, fontWeight: 500, fontSize: '0.875rem' }}>Status</div>
      <div role="group" aria-label="Job status" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', rowGap: '0.5rem' }}>
        {JOB_STEPPER_ORDER.map((s, i) => {
          const active = s === status && !process
          const reason = process && !(status==='billed' && s==='paid')
            ? 'Open Collections to review the active process or return this job.'
            : jobStepperMoveDisabledReason(status, s)
          const reachable = !active && reason == null
          const state: 'current' | 'reachable' | 'locked' = active ? 'current' : reachable ? 'reachable' : 'locked'
          const label = JOB_STEPPER_LABELS[s]
          const bubble = reachable ? (i < currentIdx ? '←' : '→') : String(i + 1)
          const stepStyle: React.CSSProperties =
            state === 'current'
              ? { ...stepBase, background: 'var(--text-strong)', color: 'var(--surface)', border: '1px solid var(--text-strong)', fontWeight: 700, cursor: 'default' }
              : state === 'reachable'
                ? { ...stepBase, background: 'var(--surface)', color: 'var(--text-link)', border: '1px solid #2563eb', fontWeight: 600, cursor: busy ? 'progress' : 'pointer' }
                : { ...stepBase, background: 'transparent', color: 'var(--text-faint)', border: '1px dashed var(--border)', fontWeight: 500, cursor: 'help' }
          const bubbleStyle: React.CSSProperties =
            state === 'current'
              ? { ...bubbleBase, background: 'var(--surface)', color: 'var(--text-strong)' }
              : state === 'reachable'
                ? { ...bubbleBase, background: '#2563eb', color: '#fff' }
                : { ...bubbleBase, border: '1px dashed var(--border)', color: 'var(--text-faint)' }
          return (
            <span key={s} style={{ display: 'inline-flex', alignItems: 'center' }}>
              <button
                type="button"
                data-state={state}
                aria-pressed={active}
                aria-disabled={state === 'locked' ? true : undefined}
                onClick={() => {
                  if (busy) return
                  if (reachable) void moveTo(s)
                  else if (!active && reason) showLockedNote(reason)
                }}
                title={active ? 'Current stage' : reason ?? `Move to ${label}`}
                style={stepStyle}
              >
                <span aria-hidden style={bubbleStyle}>{bubble}</span>
                {label}
              </button>
              {i < last ? <span aria-hidden style={{ width: 14, height: 2, background: i < currentIdx ? 'var(--text-muted)' : 'var(--border)', flexShrink: 0 }} /> : null}
            </span>
          )
        })}
        {allowed && <button type="button" className="job-resolution-step" style={stepBase} disabled={busy}
          aria-haspopup="dialog" aria-pressed={!!process} onClick={()=>{setLockedNote(null);setChoosing(true)}}>
          <ChevronDown size={20} aria-hidden/>Collections
        </button>}
      </div>
      {allowed && process && <div role="status" className="job-resolution-active">
        <Check size={15}/><b>In Collections</b> · {processLabel(process)}
      </div>}
      {lockedNote ? (
        <div role="status" style={{ marginTop: '0.4rem', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
          {lockedNote}
        </div>
      ) : null}

      {shellGuardOpen != null ? (
        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.5rem' }}>
          <span style={{ fontSize: '0.8125rem', color: 'var(--text-700)' }}>
            No bill line — {formatUsdNoCents(shellGuardOpen)} open would not age, be chased, or show in the payment
            forecast.
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void billWithLine()}
            style={{ padding: '0.35rem 0.75rem', fontSize: '0.8125rem', fontWeight: 600, background: '#2563eb', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer' }}
          >
            {busy ? '…' : 'Create line & mark Billed'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void moveTo('billed')}
            style={{ padding: '0.35rem 0.75rem', fontSize: '0.8125rem', background: 'var(--surface)', color: 'var(--text-700)', border: '1px solid var(--border)', borderRadius: 6, cursor: 'pointer' }}
          >
            Mark Billed only
          </button>
          <button
            type="button"
            onClick={() => setShellGuardOpen(null)}
            style={{ padding: '0.35rem 0.75rem', fontSize: '0.8125rem', background: 'var(--surface)', color: 'var(--text-muted)', border: '1px solid var(--border)', borderRadius: 6, cursor: 'pointer' }}
          >
            Cancel
          </button>
        </div>
      ) : null}

      {sendBackReason != null ? (
        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.5rem' }}>
          <input
            type="text"
            value={sendBackReason}
            onChange={(e) => setSendBackReason(e.target.value)}
            placeholder="Why is it going back? (required — the crew sees this)"
            maxLength={500}
            style={{ flex: '1 1 16rem', minWidth: 0, padding: '0.35rem 0.5rem', fontSize: '0.8125rem', border: '1px solid var(--border-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--text-strong)' }}
          />
          <button
            type="button"
            disabled={busy || sendBackReasonError(sendBackReason) != null}
            title={sendBackReasonError(sendBackReason) ?? undefined}
            onClick={() => void moveTo('working')}
            style={{
              padding: '0.35rem 0.75rem',
              fontSize: '0.8125rem',
              fontWeight: 600,
              background: sendBackReasonError(sendBackReason) == null && !busy ? '#2563eb' : 'var(--bg-muted)',
              color: sendBackReasonError(sendBackReason) == null && !busy ? '#fff' : 'var(--text-muted)',
              border: 'none',
              borderRadius: 6,
              cursor: sendBackReasonError(sendBackReason) == null && !busy ? 'pointer' : 'not-allowed',
            }}
          >
            {busy ? '…' : 'Send back to Working'}
          </button>
          <button
            type="button"
            onClick={() => setSendBackReason(null)}
            style={{ padding: '0.35rem 0.75rem', fontSize: '0.8125rem', background: 'var(--surface)', color: 'var(--text-muted)', border: '1px solid var(--border)', borderRadius: 6, cursor: 'pointer' }}
          >
            Cancel
          </button>
        </div>
      ) : null}

      {allowed && choosing && <CollectionsResolutionModal key={job.id} jobId={job.id} onClose={()=>setChoosing(false)}
        onSaved={(next,preview)=>{
          setProcess(next)
          setStatus(preview.status)
          setChoosing(false)
          showToast(next?'In Collections · '+processLabel(next):'Returned to '+JOB_STEPPER_LABELS[preview.status]+'.','success')
          onChanged()
        }}/>}
      {paidModalOpen ? (
        <BilledPaymentConfirmationModal
          mode="job"
          invoice={null}
          payments={undefined}
          job={{
            id: job.id,
            hcp_number: job.hcp_number,
            click_number: job.click_number,
            job_name: job.job_name,
            revenue: job.revenue,
            payments_made: job.payments_made,
          }}
          stripeModeForBilling={stripeModeForBillingFromRole(authRole)}
          onClose={() => setPaidModalOpen(false)}
          onSuccess={() => {
            setStatus('paid')
            setProcess(null)
            onChanged()
          }}
        />
      ) : null}
    </div>
  )
}
