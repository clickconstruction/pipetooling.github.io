import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { supabase } from '../../lib/supabase'
import { defaultJobFieldsFromEstimate } from '../../lib/jobFromEstimateDefaults'
import { isAppDefaultEstimateTitle } from '../../lib/estimates/estimateTitle'
import {
  computeCreateJobBidDisplayDollars,
  fixturesPayloadForCreateJobFromEstimate,
  submitCreateJobFromEstimate,
  type EstimateForCreateJob,
} from '../../lib/createJobFromEstimateSubmit'
import { normalizeEstimateLineItemsFromJson } from '../../lib/estimateLineItemNormalize'
import {
  changeOrderNetChangeCents,
  formatSignedCentsUsd,
  isChangeOrderDocKind,
} from '../../lib/estimateChangeOrder'
import { filterActiveCustomersForPicker } from '../../lib/customerArchive'
import { EstimateLineItemsTable } from './EstimateCustomerDocument'
import type { Json, Tables } from '../../types/database'
import type { JobPayloadCustomerRow } from '../../lib/jobLedgerCustomer'
import { useAuth } from '../../hooks/useAuth'
import { useToastContext } from '../../contexts/ToastContext'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import type { JobSearchResult } from '../../utils/unifiedJobBidSearch'
import { useLedgerPrefixMap } from '../../contexts/LedgerDisplayPrefixContext'
import { UnifiedSearchResultRow, UnifiedSearchSelectionLabel } from '../search/UnifiedSearchResultRow'
import { useJobBidSearchEvidence } from '../../hooks/useJobBidSearchEvidence'
import { Money, MoneyText } from '../Money'
import { withToldWords } from '../../lib/jobChanges/tellJob'
import { tellJobOfChange } from '../../lib/jobChanges/tellJobIo'

const labelStyle: CSSProperties = {
  display: 'block',
  fontWeight: 500,
  fontSize: '0.875rem',
  marginBottom: 4,
}

function textInputStyle(disabled: boolean): CSSProperties {
  return {
    width: '100%',
    padding: '0.5rem',
    border: '1px solid var(--border-strong)',
    borderRadius: 6,
    fontSize: '0.875rem',
    boxSizing: 'border-box',
    opacity: disabled ? 0.65 : 1,
    cursor: disabled ? 'not-allowed' : 'text',
  }
}

function secondaryButtonStyle(disabled: boolean): CSSProperties {
  return {
    padding: '0.5rem 1rem',
    background: 'var(--bg-muted)',
    border: '1px solid var(--border-strong)',
    borderRadius: 4,
    color: 'var(--text-700)',
    fontWeight: 500,
    fontSize: '0.875rem',
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.65 : 1,
  }
}

function primaryButtonStyle(disabled: boolean): CSSProperties {
  return {
    padding: '0.5rem 1rem',
    background: '#2563eb',
    color: 'white',
    border: 'none',
    borderRadius: 4,
    fontWeight: 500,
    fontSize: '0.875rem',
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.65 : 1,
  }
}

export type LinkedCustomerPrefill = { name: string; address: string }

type Props = {
  open: boolean
  estimate: EstimateForCreateJob | null
  /** Detail page may pass `customerId` state; list uses `estimate.customer_id`. */
  customerIdForPayload: string | null
  /** CRM fields from list embed or detail `customers` lookup; fetch on fill if both empty. */
  linkedCustomerPrefill: LinkedCustomerPrefill | null
  onClose: () => void
  /** Called after successful create (toast already shown). */
  onSuccess: (jobId: string) => void
}

export default function CreateJobFromEstimateModal({
  open,
  estimate,
  customerIdForPayload,
  linkedCustomerPrefill,
  onClose,
  onSuccess,
}: Props) {
  const { user } = useAuth()
  const { showToast } = useToastContext()
  const [hcp, setHcp] = useState('')
  const [jobName, setJobName] = useState('')
  const [jobAddress, setJobAddress] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [linkJobLedgerId, setLinkJobLedgerId] = useState('')
  const [selectedJobPick, setSelectedJobPick] = useState<JobSearchResult | null>(null)
  const [linking, setLinking] = useState(false)
  // CO money train PR 4: apply an accepted CO's lines + net change to an existing job.
  const [applying, setApplying] = useState(false)
  const [selectedJobRevenue, setSelectedJobRevenue] = useState<number | null>(null)
  const [jobLinkSearchQuery, setJobLinkSearchQuery] = useState('')
  const [jobLinkResults, setJobLinkResults] = useState<JobSearchResult[]>([])
  const linkPrefixMap = useLedgerPrefixMap()
  const jobLinkResultsUnified = useMemo(
    () => jobLinkResults.map((j) => ({ source: 'job' as const, ...j })),
    [jobLinkResults],
  )
  const { jobEvidence: linkJobEvidence, evidenceMode: linkEvidenceMode } =
    useJobBidSearchEvidence(jobLinkResultsUnified)
  const [jobLinkSearchLoading, setJobLinkSearchLoading] = useState(false)
  const [customersForPayload, setCustomersForPayload] = useState<JobPayloadCustomerRow[]>([])
  const [customersLoading, setCustomersLoading] = useState(false)
  const [fillFromCustomerLoading, setFillFromCustomerLoading] = useState(false)

  // v2.3748: an untouched "Estimate for <customer>" title names the job for the customer instead.
  const linkedCustomerName = linkedCustomerPrefill?.name ?? null
  const resetFormFromEstimate = useCallback(
    (e: EstimateForCreateJob) => {
      const d = defaultJobFieldsFromEstimate(e, { customerName: linkedCustomerName })
      setJobName(d.jobName)
      setJobAddress(d.jobAddress)
    },
    [linkedCustomerName],
  )

  const isCO = isChangeOrderDocKind(estimate?.doc_kind)

  const normalizedLines = useMemo(() => {
    if (!estimate) return []
    // CO credit lines are negative-price by design (v2.1829) — don't clamp them.
    return normalizeEstimateLineItemsFromJson(estimate.line_items_snapshot, { allowNegative: isCO })
  }, [estimate, isCO])

  const bidDisplayDollars = useMemo(() => {
    if (!estimate) return 0
    return computeCreateJobBidDisplayDollars(normalizedLines, estimate.total_cents)
  }, [estimate, normalizedLines])

  const fixtureRowsForSubmit = useMemo(
    () => fixturesPayloadForCreateJobFromEstimate(normalizedLines),
    [normalizedLines],
  )

  /** Signed net the apply moves the job by — mirrors the RPC (no lines → estimate total). */
  const applyNetCents = useMemo(() => {
    if (!estimate) return 0
    if (fixtureRowsForSubmit.length === 0) return estimate.total_cents ?? 0
    return changeOrderNetChangeCents(normalizedLines)
  }, [estimate, fixtureRowsForSubmit.length, normalizedLines])

  // Before→after preview needs the selected job's current revenue.
  useEffect(() => {
    let cancelled = false
    const jid = linkJobLedgerId.trim()
    if (!open || !isCO || !jid) {
      setSelectedJobRevenue(null)
      return () => {
        cancelled = true
      }
    }
    void (async () => {
      try {
        const row = (await withSupabaseRetry(
          async () => await supabase.from('jobs_ledger').select('revenue').eq('id', jid).maybeSingle(),
          'load job revenue for apply preview',
        )) as Pick<Tables<'jobs_ledger'>, 'revenue'> | null
        if (!cancelled) setSelectedJobRevenue(row?.revenue != null ? Number(row.revenue) : null)
      } catch {
        if (!cancelled) setSelectedJobRevenue(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, isCO, linkJobLedgerId])

  useEffect(() => {
    if (!open || !estimate) return

    setLinkJobLedgerId('')
    setSelectedJobPick(null)
    setJobLinkSearchQuery('')
    setJobLinkResults([])
    setJobLinkSearchLoading(false)
    resetFormFromEstimate(estimate)
    setHcp('')

    let cancelled = false
    if (user?.id) {
      void (async () => {
        try {
          // Same global generator as the New Job form: highest numeric number
          // across BOTH hcp_number and click_number, all jobs. The old
          // per-master hcp-only RPC couldn't see click numbers and re-issued
          // them — 925/926/927 were each minted twice (v2.1759).
          const suggestion = await withSupabaseRetry(
            async () => await supabase.rpc('next_job_number_suggestion'),
            'next job number suggestion',
          )
          if (cancelled) return
          setHcp(typeof suggestion === 'string' && suggestion.length > 0 ? suggestion : '1')
        } catch {
          if (!cancelled) setHcp('')
        }
      })()
    }

    if (estimate.customer_id) {
      setCustomersForPayload([])
      setCustomersLoading(false)
      // The list passes the customer with the row; the detail page passes it once its
      // customers load. When neither has the name yet and the title is still the app's
      // default, read the name so the job is not called "Estimate for …" (v2.3748).
      const wantsCustomerName =
        !(linkedCustomerName ?? '').trim() && isAppDefaultEstimateTitle(estimate.title)
      if (wantsCustomerName) {
        const linkedId = estimate.customer_id
        void (async () => {
          try {
            const row = (await withSupabaseRetry(
              async () => await supabase.from('customers').select('name').eq('id', linkedId).maybeSingle(),
              'load customer name for job from estimate',
            )) as Pick<Tables<'customers'>, 'name'> | null
            if (cancelled) return
            const name = (row?.name ?? '').trim()
            if (name) setJobName(defaultJobFieldsFromEstimate(estimate, { customerName: name }).jobName)
          } catch {
            // The title stays as the seed; the office can still type the name.
          }
        })()
      }
      return () => {
        cancelled = true
      }
    }

    let customersCancelled = false
    setCustomersLoading(true)
    void (async () => {
      try {
        const rows = await withSupabaseRetry(
          async () =>
            await supabase.from('customers').select('id, name, master_user_id, archived_at').order('name'),
          'load customers for create job from estimate',
        )
        if (customersCancelled) return
        // Linking a NEW job — archived customers excluded from this picker.
        setCustomersForPayload(
          filterActiveCustomersForPicker(
            (rows ?? []) as (JobPayloadCustomerRow & { archived_at?: string | null })[],
          ),
        )
      } catch (e) {
        if (!customersCancelled) {
          showToast(formatErrorMessage(e, 'Could not load customers'), 'error')
          setCustomersForPayload([])
        }
      } finally {
        if (!customersCancelled) setCustomersLoading(false)
      }
    })()

    return () => {
      cancelled = true
      customersCancelled = true
    }
  }, [open, estimate, estimate?.id, linkedCustomerName, resetFormFromEstimate, showToast, user?.id])

  useEffect(() => {
    let cancelled = false
    if (!open || !estimate || estimate.job_ledger_id) {
      setJobLinkResults([])
      setJobLinkSearchLoading(false)
      return () => {
        cancelled = true
      }
    }
    const q = jobLinkSearchQuery.trim()
    if (!q) {
      setJobLinkResults([])
      setJobLinkSearchLoading(false)
      return () => {
        cancelled = true
      }
    }
    const t = window.setTimeout(() => {
      void (async () => {
        setJobLinkSearchLoading(true)
        try {
          const rows = await withSupabaseRetry(
            async () => await supabase.rpc('search_jobs_ledger', { search_text: q }),
            'search jobs for estimate link',
          )
          if (cancelled) return
          setJobLinkResults((rows ?? []) as JobSearchResult[])
        } catch (e) {
          if (!cancelled) {
            showToast(formatErrorMessage(e, 'Could not search jobs'), 'error')
            setJobLinkResults([])
          }
        } finally {
          if (!cancelled) setJobLinkSearchLoading(false)
        }
      })()
    }, 300)
    return () => {
      cancelled = true
      window.clearTimeout(t)
    }
  }, [open, estimate, estimate?.id, estimate?.job_ledger_id, jobLinkSearchQuery, showToast])

  async function handleFillFromCustomer() {
    const linkedId = customerIdForPayload ?? estimate?.customer_id
    if (!linkedId || busy) return

    let name = (linkedCustomerPrefill?.name ?? '').trim()
    let address = (linkedCustomerPrefill?.address ?? '').trim()

    if (!name && !address) {
      setFillFromCustomerLoading(true)
      try {
        const row = (await withSupabaseRetry(
          async () =>
            await supabase.from('customers').select('name, address').eq('id', linkedId).maybeSingle(),
          'load customer for fill from customer',
        )) as Pick<Tables<'customers'>, 'name' | 'address'> | null
        if (row) {
          name = (row.name ?? '').trim()
          address = (row.address ?? '').trim()
        }
      } catch (e) {
        showToast(formatErrorMessage(e, 'Could not load customer'), 'error')
        return
      } finally {
        setFillFromCustomerLoading(false)
      }
    }

    if (!name && !address) {
      showToast('No name or address on file for this customer.', 'error')
      return
    }
    setJobName(name)
    setJobAddress(address)
  }

  async function handleSubmit() {
    if (!estimate || !user?.id || submitting || linking) return
    setSubmitting(true)
    try {
      const result = await submitCreateJobFromEstimate(
        supabase,
        user.id,
        estimate,
        customerIdForPayload,
        customersForPayload,
        {
          hcp,
          jobName,
          jobAddress,
        },
      )
      if (!result.ok) {
        showToast(result.error, 'error')
        return
      }
      showToast('Job created and linked.', 'success')
      onClose()
      onSuccess(result.jobId)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleApplyToJob() {
    if (!estimate || applying || linking || submitting || estimate.status !== 'customer_accepted' || estimate.job_ledger_id) return
    const jid = linkJobLedgerId.trim()
    if (!jid) {
      showToast('Search and select a job first.', 'error')
      return
    }
    setApplying(true)
    try {
      const jobId = await withSupabaseRetry(
        async () =>
          await supabase.rpc('apply_estimate_to_job', {
            p_estimate_id: estimate.id,
            p_job_ledger_id: jid,
            p_fixtures: fixtureRowsForSubmit as unknown as Json,
          }),
        'apply estimate to job',
      )
      if (!jobId) {
        showToast('Could not apply to job.', 'error')
        return
      }
      // A signed change order now names its job, so that job's people are told (punch list #494). An estimate tells nobody.
      const told = isCO ? await tellJobOfChange(supabase, { kind: 'change_order_signed', id: estimate.id }) : null
      showToast(isCO ? withToldWords('Change order applied to job.', told) : 'Estimate applied to job.', 'success')
      onClose()
      onSuccess(jid)
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not apply to job'), 'error')
    } finally {
      setApplying(false)
    }
  }

  async function handleSaveLink() {
    if (!estimate || linking || submitting || estimate.status !== 'customer_accepted' || estimate.job_ledger_id) return
    const jid = linkJobLedgerId.trim()
    if (!jid) {
      showToast('Search and select a job to link.', 'error')
      return
    }
    setLinking(true)
    try {
      await withSupabaseRetry(
        async () =>
          await supabase
            .from('estimates')
            .update({ job_ledger_id: jid })
            .eq('id', estimate.id)
            .eq('status', 'customer_accepted'),
        'link job',
      )
      const told = isCO ? await tellJobOfChange(supabase, { kind: 'change_order_signed', id: estimate.id }) : null
      showToast(withToldWords('Job linked', told), 'success')
      onClose()
      onSuccess(jid)
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not link job'), 'error')
    } finally {
      setLinking(false)
    }
  }

  if (!open || !estimate) return null

  const busy = submitting || linking || applying || customersLoading || fillFromCustomerLoading
  const showLinkSection = !estimate.job_ledger_id
  const linkFieldsBusy = submitting || linking || applying
  const hasLinkedCustomer = (customerIdForPayload ?? estimate.customer_id) != null

  const linkSectionNode = showLinkSection ? (
    <>
      {!isCO ? (
        <p
          aria-hidden="true"
          style={{
            margin: '0.75rem 0',
            fontSize: '0.85rem',
            color: 'var(--text-muted)',
            textAlign: 'center',
          }}
        >
          <strong style={{ color: 'var(--text-strong)' }}>or</strong>
        </p>
      ) : null}
      <label htmlFor="create-job-from-estimate-link-search" style={{ ...labelStyle, marginTop: '0.25rem' }}>
        {isCO ? 'Add to an existing job' : 'Link existing job'}
      </label>
      <input
        id="create-job-from-estimate-link-search"
        type="search"
        value={jobLinkSearchQuery}
        onChange={(e) => setJobLinkSearchQuery(e.target.value)}
        placeholder="HCP, name, or address…"
        disabled={linkFieldsBusy}
        style={{ ...textInputStyle(linkFieldsBusy), marginBottom: '0.5rem' }}
        autoComplete="off"
      />
      {(() => {
        const showJobLinkListBox =
          jobLinkSearchLoading ||
          jobLinkResults.length > 0 ||
          (jobLinkSearchQuery.trim() !== '' && !jobLinkSearchLoading)

        if (!showJobLinkListBox) return null

        return (
          <div
            role="list"
            aria-label="Job search results"
            style={{
              maxHeight: 220,
              overflowY: 'auto',
              overflowX: 'hidden',
              borderTop: '1px solid var(--border)',
              borderLeft: '1px solid var(--border)',
              borderRight: '1px solid var(--border)',
              borderRadius: '6px 6px 0 0',
              marginBottom: '0.75rem',
            }}
          >
            {jobLinkSearchLoading ? (
              <p style={{ margin: '0.5rem 0.75rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>Searching…</p>
            ) : jobLinkResults.length === 0 && jobLinkSearchQuery.trim() ? (
              <p style={{ margin: '0.5rem 0.75rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>No jobs found.</p>
            ) : (
              jobLinkResults.map((row, index) => {
                const isSelected = row.id === linkJobLedgerId.trim()
                return (
                  <button
                    key={row.id}
                    type="button"
                    role="listitem"
                    onClick={() => {
                      setLinkJobLedgerId(row.id)
                      setSelectedJobPick(row)
                    }}
                    disabled={linkFieldsBusy}
                    style={{
                      display: 'block',
                      width: '100%',
                      textAlign: 'left',
                      padding: '0.5rem 0.75rem',
                      border: 'none',
                      borderTop: index === 0 ? 'none' : '1px solid var(--border)',
                      background: isSelected ? 'var(--bg-blue-tint)' : 'var(--surface)',
                      cursor: linkFieldsBusy ? 'not-allowed' : 'pointer',
                      opacity: linkFieldsBusy ? 0.65 : 1,
                      font: 'inherit',
                      fontSize: '0.875rem',
                      boxSizing: 'border-box',
                    }}
                  >
                    <UnifiedSearchResultRow
                      result={{ source: 'job', ...row }}
                      prefixMap={linkPrefixMap}
                      jobEvidence={linkJobEvidence.get(row.id)}
                      evidenceMode={linkEvidenceMode}
                    />
                  </button>
                )
              })
            )}
          </div>
        )
      })()}
      {selectedJobPick ? (
        <p style={{ margin: '0 0 0.5rem', fontSize: '0.875rem', color: 'var(--text-green-800)', display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
          Selected:{' '}
          <UnifiedSearchSelectionLabel result={{ source: 'job', ...selectedJobPick }} prefixMap={linkPrefixMap} />
        </p>
      ) : null}
      {isCO && selectedJobPick ? (
        <div
          style={{
            display: 'flex',
            gap: '0.55rem',
            alignItems: 'baseline',
            flexWrap: 'wrap',
            background: 'var(--bg-amber-tint)',
            borderRadius: 6,
            padding: '0.5rem 0.7rem',
            margin: '0 0 0.75rem',
            fontSize: '0.85rem',
          }}
        >
          <span>
            {fixtureRowsForSubmit.length > 0
              ? `${fixtureRowsForSubmit.length} line${fixtureRowsForSubmit.length === 1 ? '' : 's'} append to Specific Work`
              : 'No line items — the job total moves by the accepted total'}
          </span>
          <span style={{ marginLeft: 'auto', fontVariantNumeric: 'tabular-nums' }}>
            {selectedJobRevenue != null ? (
              <>
                <Money amount={selectedJobRevenue} /> →{' '}
                <strong><Money amount={selectedJobRevenue + applyNetCents / 100} /></strong>{' '}
              </>
            ) : null}
            <strong style={{ color: applyNetCents < 0 ? 'var(--text-red-700)' : 'var(--text-green-600)' }}>
              (<MoneyText text={formatSignedCentsUsd(applyNetCents)} />)
            </strong>
          </span>
        </div>
      ) : null}
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        {isCO ? (
          <>
            <button
              type="button"
              onClick={() => void handleSaveLink()}
              disabled={linkFieldsBusy || !linkJobLedgerId.trim()}
              title="Set the link only — the job's Specific Work and total stay unchanged"
              style={{
                marginRight: 'auto',
                padding: 0,
                border: 'none',
                background: 'none',
                color: 'var(--text-muted)',
                cursor: linkFieldsBusy || !linkJobLedgerId.trim() ? 'not-allowed' : 'pointer',
                font: 'inherit',
                fontSize: '0.8rem',
                textDecoration: 'underline',
                textUnderlineOffset: '2px',
              }}
            >
              {linking ? 'Linking…' : 'Link only (no cost change)'}
            </button>
            <button
              type="button"
              onClick={() => void handleApplyToJob()}
              disabled={linkFieldsBusy || !linkJobLedgerId.trim()}
              style={primaryButtonStyle(linkFieldsBusy || !linkJobLedgerId.trim())}
            >
              {applying ? 'Applying…' : 'Apply to job'}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => void handleSaveLink()}
            disabled={linkFieldsBusy || !linkJobLedgerId.trim()}
            style={primaryButtonStyle(linkFieldsBusy || !linkJobLedgerId.trim())}
          >
            {linking ? 'Saving…' : 'Save link'}
          </button>
        )}
      </div>
    </>
  ) : null

  return (
    <div
      role="presentation"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1002,
        background: 'rgba(0,0,0,0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="cjfe-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-job-from-estimate-title"
        style={{
          background: 'var(--surface)',
          borderRadius: 8,
          border: '1px solid var(--border)',
          maxWidth: 600,
          width: '100%',
          padding: '1.25rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.08), 0 16px 48px rgba(0,0,0,0.12)',
        }}
        onMouseDown={(ev) => ev.stopPropagation()}
      >
        <style>{`
          .cjfe-modal input:focus-visible,
          .cjfe-modal button:focus-visible {
            outline: 2px solid #2563eb;
            outline-offset: 2px;
          }
        `}</style>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '0.75rem',
            marginBottom: '0.75rem',
          }}
        >
          <h2
            id="create-job-from-estimate-title"
            style={{
              margin: 0,
              flex: '1 1 auto',
              minWidth: 0,
              fontSize: '1.1rem',
              fontWeight: 600,
              color: 'var(--text-strong)',
              lineHeight: 1.3,
            }}
          >
            {isCO ? `Apply change order #${estimate.estimate_number}` : 'Create job from estimate'}
          </h2>
          {estimate?.bid_id && !isCO ? (
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
              This is a signed bid-room proposal — the job will be linked to its bid automatically, so its contract chip shows the GC’s signature and the Bid Board shows the job.
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => onClose()}
            disabled={busy}
            style={{ ...secondaryButtonStyle(busy), flexShrink: 0 }}
          >
            Cancel
          </button>
        </div>
        <p style={{ margin: '0 0 1rem', fontSize: '0.875rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
          {isCO
            ? "Add this change order to the job it belongs to — its lines join the job's Specific Work and the job total moves by the net change — or create a new job."
            : 'Create a new job (HCP # required), or link an existing Jobs row using the search below.'}
        </p>
        {isCO ? (
          <div style={{ marginBottom: '1rem' }}>
            <div style={{ ...labelStyle, marginBottom: '0.35rem' }}>Impact on cost</div>
            <EstimateLineItemsTable lines={normalizedLines} />
            <p style={{ margin: '0.4rem 0 0', fontWeight: 600, textAlign: 'right', fontSize: '0.9rem' }}>
              Net change to contract: <MoneyText text={formatSignedCentsUsd(applyNetCents)} />
            </p>
          </div>
        ) : null}
        {isCO ? (
          <>
            {linkSectionNode}
            {showLinkSection ? (
              <p
                aria-hidden="true"
                style={{ margin: '0.75rem 0', fontSize: '0.85rem', color: 'var(--text-muted)', textAlign: 'center' }}
              >
                <strong style={{ color: 'var(--text-strong)' }}>or create a new job</strong>
              </p>
            ) : null}
          </>
        ) : null}
        {hasLinkedCustomer ? (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}>
            <button
              type="button"
              onClick={() => void handleFillFromCustomer()}
              disabled={busy}
              style={secondaryButtonStyle(busy)}
            >
              {fillFromCustomerLoading ? 'Loading customer…' : 'Fill from customer'}
            </button>
          </div>
        ) : null}
        {!estimate.customer_id && customersLoading ? (
          <p style={{ margin: '0 0 1rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>Loading customers…</p>
        ) : null}
        <div
          style={{
            display: 'flex',
            gap: '0.75rem',
            alignItems: 'stretch',
            marginBottom: '0.75rem',
          }}
        >
          <div style={{ flex: '0 0 auto', width: '5.75rem' }}>
            <label htmlFor="create-job-from-estimate-hcp" style={labelStyle}>
              HCP #
            </label>
            <input
              id="create-job-from-estimate-hcp"
              value={hcp}
              onChange={(e) => setHcp(e.target.value)}
              disabled={busy}
              inputMode="numeric"
              maxLength={8}
              autoComplete="off"
              style={{ ...textInputStyle(busy), textAlign: 'center' }}
            />
          </div>
          <div style={{ flex: '1 1 0', minWidth: 0 }}>
            <label htmlFor="create-job-from-estimate-job-name" style={labelStyle}>
              Job name
            </label>
            <input
              id="create-job-from-estimate-job-name"
              value={jobName}
              onChange={(e) => setJobName(e.target.value)}
              disabled={busy}
              style={textInputStyle(busy)}
            />
          </div>
        </div>
        <label htmlFor="create-job-from-estimate-job-address" style={labelStyle}>
          Job address
        </label>
        <input
          id="create-job-from-estimate-job-address"
          value={jobAddress}
          onChange={(e) => setJobAddress(e.target.value)}
          disabled={busy}
          style={{ ...textInputStyle(busy), marginBottom: '0.75rem' }}
        />
        {!isCO ? (
        <div style={{ marginBottom: '0.75rem' }}>
          <div style={{ ...labelStyle, marginBottom: '0.35rem' }}>Line items</div>
          <EstimateLineItemsTable lines={normalizedLines} />
        </div>
        ) : null}
        <div style={{ marginBottom: '0.75rem' }}>
          <span style={labelStyle}>Job Total ($)</span>
          <div
            aria-live="polite"
            style={{
              ...textInputStyle(true),
              marginTop: 4,
              background: 'var(--bg-subtle)',
              color: 'var(--text-strong)',
              fontWeight: 600,
            }}
          >
            <Money amount={bidDisplayDollars} symbol="" />
          </div>
          <p style={{ margin: '0.35rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
            {fixtureRowsForSubmit.length > 0
              ? 'Total from line items above; carried into the job as Specific Work.'
              : 'No line items to copy; job total matches the estimate total.'}
          </p>
        </div>
        <div
          style={{
            display: 'flex',
            gap: '0.5rem',
            justifyContent: 'flex-end',
            flexWrap: 'wrap',
            marginBottom: showLinkSection ? '0' : '0.25rem',
          }}
        >
          <button type="button" onClick={() => void handleSubmit()} disabled={busy} style={primaryButtonStyle(busy)}>
            {submitting ? 'Creating…' : 'Create job'}
          </button>
        </div>
        {!isCO ? linkSectionNode : null}
      </div>
    </div>
  )
}
