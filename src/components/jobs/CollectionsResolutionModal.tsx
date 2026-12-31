import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Columns3,
  LockKeyhole,
  ReceiptText,
  Scale,
  X,
} from 'lucide-react'
import { JOB_STEPPER_LABELS } from '../../lib/jobs/jobStatusStepper'
import {
  processLabel,
  resolutionBills,
  type Choice,
  type ResolutionAction,
  type ResolutionPreview,
  type Process,
} from '../../lib/jobs/collectionsResolution'
import { applyResolution, previewResolution } from '../../lib/jobs/collectionsResolutionIo'
import { legalDeskHref } from '../../lib/legal/legalDeskRoute'
import { formatErrorMessage } from '../../utils/errorHandling'
import './collectionsResolution.css'

const routes = {
  queue: {
    icon: ReceiptText,
    title: 'Start payment follow-up',
    effect: 'Add unpaid invoices to the office follow-up queue.',
    commit: 'Move & start follow-up',
  },
  lien: {
    icon: CalendarDays,
    title: 'Start lien or bond review',
    effect: 'Track notice and filing deadlines in the Lien Desk.',
    commit: 'Move & start lien review',
  },
  dispute: {
    icon: Scale,
    title: 'Open a dispute',
    effect: 'Open or join a Legal Desk case and pause payment follow-up.',
    commit: 'Move & open dispute',
  },
}

function money(amount: number) {
  return amount.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  })
}

function PipelinePreview({ job, exit }: { job: ResolutionPreview; exit: boolean }) {
  const original = JOB_STEPPER_LABELS[job.status]
  const tile = (
    <div className="job-ticket">
      {job.number && <span>#{job.number}</span>}
      {job.name || job.address || 'Job'}
    </div>
  )
  if (job.process && !exit)
    return (
      <div className="stationary">
        <span className="location">
          <Check size={16} />
          In Collections
        </span>
        {tile}
      </div>
    )
  const lane = (destination: boolean) => {
    const collection = destination !== exit
    return (
      <div className={'lane ' + (destination ? 'destination' : 'origin') + (collection ? ' collection-lane' : '')}>
        <small>{destination ? 'After confirmation' : 'Now'}</small>
        <strong>
          <i />
          {collection ? 'Collections' : original}
        </strong>
        {tile}
      </div>
    )
  }
  return (
    <div className="pipeline-preview animate">
      {lane(false)}
      <ArrowRight className="jump-arrow" size={22} />
      {lane(true)}
    </div>
  )
}

function Bills({ job, exit }: { job: ResolutionPreview; exit: boolean }) {
  const { open, paid, drafts, total } = resolutionBills(job)
  const names = new Map(job.invoices.map((i, index) => [i.id, 'Invoice ' + (i.sequence_order ?? index + 1)]))
  const head = open[0]?.kind === 'shell' ? 'Billed job balance' : open.length + ' open invoice' + (open.length === 1 ? '' : 's')
  return (
    <div className="move-bills">
      {open.length ? (
        <details>
          <summary>
            <ChevronDown size={16} />
            <span>
              {exit ? 'Returning ' : job.process ? '' : 'Moving '}
              {head}
            </span>
            <b>{money(total)} open</b>
          </summary>
          {open.map((row) => (
            <div className="move-line" key={row.invoiceId ?? 'shell'}>
              <div>
                {row.invoiceId ? names.get(row.invoiceId) : 'Job balance'}
                {row.applied > 0 && (
                  <small>
                    {money(row.applied)} paid of {money(row.billed)}
                  </small>
                )}
              </div>
              <b>{money(row.remaining)}</b>
            </div>
          ))}
          {drafts.map((i) => (
            <div className="move-line" key={i.id}>
              <span>{names.get(i.id)}</span>
              <span>Unbilled · {money(i.amount ?? 0)}</span>
            </div>
          ))}
        </details>
      ) : (
        <div className="no-bills">{job.process && !exit ? 'Job only' : 'Only the job moves'} · No open invoices</div>
      )}
      <small className="move-exclusions">
        {[drafts.length ? 'Drafts stay in Ready to bill' : '', paid ? 'Paid invoices stay in history' : '']
          .filter(Boolean)
          .join(' · ')}
      </small>
    </div>
  )
}

type Props = {
  jobId: string
  onClose: () => void
  onSaved: (process: Process | null, job: ResolutionPreview) => void
}

export default function CollectionsResolutionModal({ jobId, onClose, onSaved }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [job, setJob] = useState<ResolutionPreview | null>(null)
  const [retry, refresh] = useState(0)
  const [action, pick] = useState<ResolutionAction | null>(null)
  const [notes, setNotes] = useState<Partial<Record<ResolutionAction, string>>>({})
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const writing = useRef(false)
  useLayoutEffect(() => {
    const d = ref.current!
    d.showModal()
    d.querySelector('h2')?.focus({ preventScroll: true })
    return () => d.close()
  }, [])
  useEffect(() => {
    let active = true
    previewResolution(jobId)
      .then((data) => {
        if (active) setJob(data)
      })
      .catch((err) => {
        if (active) setProblem(formatErrorMessage(err))
      })
    return () => {
      active = false
    }
  }, [jobId, retry])
  const process = job?.process
  const dispute = process?.startsWith('dispute')
  const resume = process === 'dispute_lien' ? 'lien' : process === 'dispute_queue' ? 'queue' : null
  const destination = job ? JOB_STEPPER_LABELS[job.status] : ''
  const exit = action === 'return'
  const title = exit ? 'Return to ' + destination + '?' : process ? 'Manage Collections' : 'Move to Collections?'
  const commit =
    action === 'return'
      ? 'Return to ' + destination
      : action === 'resume'
        ? resume === 'lien'
          ? 'Resume lien review'
          : 'Resume follow-up'
        : action === 'dispute' && process
          ? 'Open dispute'
          : action
            ? routes[action].commit
            : 'Confirm move'
  const close = () => {
    if (!writing.current) onClose()
  }
  async function apply() {
    if (!job || !action || problem || writing.current) return
    writing.current = true
    setBusy(true)
    try {
      const updated = await applyResolution(job, action, notes[action] ?? '')
      onSaved(updated, job)
    } catch (err) {
      setProblem(formatErrorMessage(err))
    } finally {
      writing.current = false
      setBusy(false)
    }
  }
  const bills = job ? resolutionBills(job) : null
  return createPortal(
    <dialog
      className="job-resolution"
      ref={ref}
      aria-label={title}
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === ref.current) close()
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="dialog-inner">
        <header className="modal-top move-head">
          <div>
            <div className="context">
              <Columns3 size={15} />
              Jobs
              <ChevronRight size={12} />
              Pipeline
            </div>
            <h2 tabIndex={-1}>{title}</h2>
          </div>
          <button type="button" className="quiet x" aria-label="Close" onClick={close} disabled={busy}>
            <X size={20} />
          </button>
        </header>
        <div className="scroll choices">
          {problem ? (
            <div role="alert">
              {problem}{' '}
              <button
                type="button"
                className="quiet"
                onClick={() => {
                  pick(null)
                  setJob(null)
                  setProblem('')
                  refresh((n) => n + 1)
                }}
              >
                Refresh job
              </button>
            </div>
          ) : job && bills ? (
            <>
              <div className="placement">
                <PipelinePreview job={job} exit={exit} />
                <Bills job={job} exit={exit} />
              </div>
              {process && (
                <div className="current-process">
                  <strong>{processLabel(process)}</strong>
                  {dispute ? (
                    <>
                      <p>Routine payment follow-up is on hold.</p>
                      <a href={legalDeskHref({ account: job.payer })} target="_blank" rel="noreferrer">
                        View Legal Desk ↗
                      </a>
                    </>
                  ) : process === 'lien' ? (
                    <a href="/lien-desk" target="_blank" rel="noreferrer">
                      View Lien Desk ↗
                    </a>
                  ) : null}
                  {(dispute ? job.reason : job.note) && <p>{dispute ? job.reason : job.note}</p>}
                </div>
              )}
              <fieldset className="process-picker" disabled={busy}>
                <legend>{process ? 'Change how this job is handled' : 'Choose a course of action'}</legend>
                <div className="desk-list">
                  {(['queue', 'lien', 'dispute'] as Choice[]).map((key) => {
                    if ((key === 'queue' && !bills.routine) || (key === 'lien' && process) || (key === 'dispute' && dispute))
                      return null
                    const { icon: Icon, title: label, effect } = routes[key]
                    const blocked = key === 'lien' && job.lien_blocked
                    return (
                      <label key={key} className={'desk-option process ' + key}>
                        <span className="desk-icon">
                          <Icon size={21} />
                        </span>
                        <span>
                          <strong>{label}</strong>
                          <small id={'effect-' + key}>
                            {blocked
                              ? 'Review the off-path or in-kind decision in Lien Desk first.'
                              : key === 'dispute' && !bills.total
                                ? 'Mark the job in dispute and open or join a Legal Desk case.'
                                : effect}
                          </small>
                        </span>
                        <input
                          type="radio"
                          name="process"
                          aria-label={label}
                          aria-describedby={'effect-' + key}
                          disabled={blocked}
                          checked={action === key}
                          onChange={() => pick(key)}
                        />
                      </label>
                    )
                  })}
                  {resume && (
                    <label className="desk-option process queue">
                      <span>
                        Resume {resume === 'lien' ? 'lien review' : 'payment follow-up'}
                        <small>Clear the dispute flag and keep the job in Collections.</small>
                      </span>
                      <input type="radio" name="process" checked={action === 'resume'} onChange={() => pick('resume')} />
                    </label>
                  )}
                  {process && (
                    <label className="desk-option process queue">
                      <span>
                        Return to {destination}
                        <small>Remove this job from Collections. Keep case records and payment history.</small>
                      </span>
                      <input type="radio" name="process" checked={exit} onChange={() => pick('return')} />
                    </label>
                  )}
                </div>
              </fieldset>
              {action === 'lien' ? (
                <details className="process-details">
                  <summary>
                    <ChevronDown size={16} />
                    Review property and dates
                  </summary>
                  <p>{job.address || 'Check the property address.'}</p>
                  <p>Last work · {job.last_work || 'Confirm the work dates in Lien Desk'}</p>
                </details>
              ) : action === 'queue' || action === 'dispute' ? (
                <details key={action} className="process-details">
                  <summary>
                    <ChevronDown size={16} />
                    {action === 'dispute' ? 'Add a reason for the dispute' : 'Add a follow-up note'}
                  </summary>
                  <label className="note">
                    Job activity note (optional)
                    <textarea
                      disabled={busy}
                      rows={2}
                      maxLength={500}
                      value={notes[action] || ''}
                      onChange={(e) => setNotes({ ...notes, [action]: e.target.value })}
                    />
                  </label>
                </details>
              ) : (
                !process && (
                  <small className="availability">
                    {bills.routine
                      ? 'Confirming starts the selected process.'
                      : bills.total
                        ? 'Payment follow-up is available once the job is billed.'
                        : 'Payment follow-up needs an unpaid bill.'}
                  </small>
                )
              )}
            </>
          ) : (
            <p role="status">Checking job and invoice balances…</p>
          )}
        </div>
        <footer className="commit-controls">
          <div className="privacy" id="process-privacy">
            <LockKeyhole size={14} />
            <span>
              <span className="internal-prefix">Internal only. </span>This sends no notices, files nothing and grants no firm access.
            </span>
          </div>
          <button type="button" className="quiet" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            className={'main-action commit ' + (action || '')}
            disabled={busy || !!problem || !action || !job}
            aria-describedby="process-privacy"
            onClick={() => void apply()}
          >
            <span aria-live="polite">{busy ? 'Saving…' : commit}</span>
            {action && !busy && <Check size={16} />}
          </button>
        </footer>
      </div>
    </dialog>,
    document.body,
  )
}
