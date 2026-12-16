import { createContext, Suspense, useCallback, useContext, useState } from 'react'
import type { NewJobCustomerPrefill } from '../lib/messages/leadDoors'
import type { JobDraft } from '../lib/bids/jobDraft'
import type { JobFormFocusRow } from '../lib/jobs/jobFormFocusRow'
import { WindowLoadBoundary } from '../components/WindowLoadBoundary'
import { WindowOpening } from '../components/WindowOpening'
import { lazyWindow } from '../lib/lazyWindow'
import { CONTRACT_QUESTION_INSTEAD, WINDOW_NAMES } from '../lib/windowLoad'
import JobAccountsAfterCreatePrompt from '../components/jobs/JobAccountsAfterCreatePrompt'
import JobSubmittalsAfterCreatePrompt from '../components/jobs/JobSubmittalsAfterCreatePrompt'
import type { JobWithDetails } from '../types/jobWithDetails'
import { useJobDetailOpenerBridge } from './JobDetailOpenerBridgeContext'

export type OpenEditJobOptions = {
  initialJob?: JobWithDetails
  onSaved?: () => void
  billingCustomerHighlight?: boolean
  /** Scroll to Specific Work and flash highlight briefly (e.g. Field queue “Add Line Items”). */
  fixturesSectionHighlight?: boolean
  /** Scroll to Customer Pictures and flash highlight briefly (Dispatch "Add Customer Pictures URL"). */
  jobPicturesLinkHighlight?: boolean
  /** Land on ③ Payments received, flashed — the Dashboard's bank-returned deposits card (v2.3795). */
  paymentsReceivedHighlight?: boolean
  /** After opening edit, open "Create customer from job" when customer name is present (billing flow). */
  alsoOpenCreateCustomerModal?: boolean
  /** Which Job-window tab to land on (v2.1675). Default 'edit'. */
  initialTab?: 'edit' | 'bill' | 'costs' | 'documents'
  /** Open on the Property record row, expanded and flashed (the lien screens' property-kind door, v2.3667). */
  propertyRecordFocus?: boolean
  /** Open on this fact row, expanded and ringed for a moment (v2.3697: the Lien desk's plain-value doors — 'gc'). */
  focusRow?: JobFormFocusRow | null
  /**
   * Lines to tick for Bill the N picked once the job has loaded (punch list #391: a trip put on a bill opens
   * its job on Bill with the trip's line picked). A line that cannot be ticked is skipped without a word.
   */
  pickLineIds?: ReadonlyArray<string>
}

export type OpenNewJobOptions = {
  onSaved?: () => void
  /** Fires after insert succeeds, before the form closes (use for routing / follow-up by job id). */
  onCreatedJobId?: (jobId: string) => void
  projectId?: string | null
  /** After New Job init, run the same prefill as Import → bid (links bid, customer, name, address, links). */
  prefillBidId?: string | null
  /** An estimator's draft from the Dispatch inbox (v2.5659): laid over the bid's import. Needs `prefillBidId`. */
  prefillDraft?: JobDraft | null
  /** Who sent the draft, for the words New Job shows. */
  prefillDraftFrom?: string | null
  /** A lead's doors (punch list #140 PR 8): the customer's name, number, address and their words as the job's name. */
  prefillCustomer?: NewJobCustomerPrefill | null
}

type JobFormModalContextValue = {
  isOpen: boolean
  openEditJob: (jobId: string, options?: OpenEditJobOptions) => void
  openNewJob: (options?: OpenNewJobOptions) => void
  closeJobForm: () => void
  /** Job accounts from the bid (v2.3451): reopen the Job accounts question for a job — the bid's Job block door. */
  openJobAccountsPrompt: (jobId: string) => void
}

type InternalOpenState =
  | { kind: 'closed' }
  | {
      kind: 'edit'
      job_id: string
      initialJob: JobWithDetails | null
      billingCustomerHighlight: boolean
      fixturesSectionHighlight: boolean
      paymentsReceivedHighlight: boolean
      jobPicturesLinkHighlight: boolean
      propertyRecordFocus: boolean
      focusRow: JobFormFocusRow | null
      pickLineIds: ReadonlyArray<string> | null
      alsoOpenCreateCustomerModal: boolean
      onSaved: (() => void) | null
    }
  | {
      kind: 'new'
      projectId: string | null
      prefillBidId: string | null
      prefillDraft: JobDraft | null
      prefillDraftFrom: string | null
      prefillCustomer: NewJobCustomerPrefill | null
      onSaved: (() => void) | null
      onCreatedJobId: ((jobId: string) => void) | null
    }

const JobFormModalContext = createContext<JobFormModalContextValue | null>(null)

// The form is a chunk of its own (`lazyWindow`): this provider is mounted for everyone signed in, and importing
// the form here put it and all it reads in the entry's chunk. The Job window imports the same form, so the
// warm-up `JobDetailModalProvider` runs for the window brings the form with it.
const JobFormModal = lazyWindow(() => import('../components/jobs/JobFormModal'))
const JOB_FORM_OPENING = <WindowOpening words="Opening the job form…" />
// The contract question is a chunk of its own too (v2.9303). It opens once, after a job is saved, and importing it
// here kept the contract window and all it reads in the entry's chunk.
const JobContractAfterCreatePrompt = lazyWindow(() => import('../components/jobs/JobContractAfterCreatePrompt'))
const CONTRACT_QUESTION_OPENING = <WindowOpening />

/** Incremented so JobFormModal remounts on each open with clean internal state. */
let jobFormModalInstanceSeed = 0

export function JobFormModalProvider({ children }: { children: React.ReactNode }) {
  const [openState, setOpenState] = useState<InternalOpenState>({ kind: 'closed' })
  const [instanceKey, setInstanceKey] = useState(0)
  const openerBridge = useJobDetailOpenerBridge()
  /** Contract sweep PR 0c: the job a hand-made New Job just saved — the contract question opens for it once. */
  const [contractPromptJobId, setContractPromptJobId] = useState<string | null>(null)
  /** Job accounts at the counter, PR 5 (v2.3440): the job-accounts question follows the contract question for the same job. */
  const [jobAccountsPromptJobId, setJobAccountsPromptJobId] = useState<string | null>(null)
  // The won question (Submittals stage 4c): chained third, after the job-accounts question.
  const [submittalsPromptJobId, setSubmittalsPromptJobId] = useState<string | null>(null)

  const openEditJob = useCallback(
    (jobId: string, options?: OpenEditJobOptions) => {
      // v2.1675: edit opens land on the tabbed Job window (owned by
      // JobDetailModalProvider, below — reached through the bridge). The
      // standalone form remains as the fallback when no window is registered
      // (providers mounted alone in tests, or a partial tree).
      const delegated = openerBridge?.requestOpenJobWindowEdit(jobId, {
        ...(options?.initialJob ? { initialJob: options.initialJob } : {}),
        ...(options?.onSaved ? { onSaved: options.onSaved } : {}),
        ...(options?.billingCustomerHighlight ? { billingCustomerHighlight: true } : {}),
        ...(options?.fixturesSectionHighlight ? { fixturesSectionHighlight: true } : {}),
        ...(options?.paymentsReceivedHighlight ? { paymentsReceivedHighlight: true } : {}),
        ...(options?.jobPicturesLinkHighlight ? { jobPicturesLinkHighlight: true } : {}),
        ...(options?.alsoOpenCreateCustomerModal ? { alsoOpenCreateCustomerModal: true } : {}),
        ...(options?.initialTab ? { initialTab: options.initialTab } : {}),
        ...(options?.propertyRecordFocus ? { propertyRecordFocus: true } : {}),
        ...(options?.focusRow ? { focusRow: options.focusRow } : {}),
        ...(options?.pickLineIds?.length ? { pickLineIds: options.pickLineIds } : {}),
      })
      if (delegated) return
      jobFormModalInstanceSeed += 1
      setInstanceKey(jobFormModalInstanceSeed)
      setOpenState({
        kind: 'edit',
        job_id: jobId,
        initialJob: options?.initialJob ?? null,
        billingCustomerHighlight: options?.billingCustomerHighlight ?? false,
        fixturesSectionHighlight: options?.fixturesSectionHighlight ?? false,
        paymentsReceivedHighlight: options?.paymentsReceivedHighlight ?? false,
        jobPicturesLinkHighlight: options?.jobPicturesLinkHighlight ?? false,
        propertyRecordFocus: options?.propertyRecordFocus ?? false,
        focusRow: options?.focusRow ?? null,
        pickLineIds: options?.pickLineIds?.length ? options.pickLineIds : null,
        alsoOpenCreateCustomerModal: options?.alsoOpenCreateCustomerModal ?? false,
        onSaved: options?.onSaved ?? null,
      })
    },
    [openerBridge],
  )

  const openNewJob = useCallback((options?: OpenNewJobOptions) => {
    jobFormModalInstanceSeed += 1
    setInstanceKey(jobFormModalInstanceSeed)
    setOpenState({
      kind: 'new',
      projectId: options?.projectId ?? null,
      prefillBidId: options?.prefillBidId?.trim() ? options.prefillBidId.trim() : null,
      prefillDraft: options?.prefillDraft ?? null,
      prefillDraftFrom: options?.prefillDraftFrom ?? null,
      prefillCustomer: options?.prefillCustomer ?? null,
      onSaved: options?.onSaved ?? null,
      onCreatedJobId: options?.onCreatedJobId ?? null,
    })
  }, [])

  const closeJobForm = useCallback(() => {
    setOpenState({ kind: 'closed' })
  }, [])

  const value: JobFormModalContextValue = {
    isOpen: openState.kind !== 'closed',
    openEditJob,
    openNewJob,
    closeJobForm,
    openJobAccountsPrompt: setJobAccountsPromptJobId,
  }

  const passContractQuestion = () => {
    const next = contractPromptJobId
    setContractPromptJobId(null)
    if (next) setJobAccountsPromptJobId(next)
  }

  return (
    <JobFormModalContext.Provider value={value}>
      {children}
      <WindowLoadBoundary what={WINDOW_NAMES.jobForm} onGaveUp={closeJobForm} resetKey={instanceKey}>
      <Suspense fallback={JOB_FORM_OPENING}>
      {openState.kind === 'edit' ? (
        <JobFormModal
          key={instanceKey}
          mode="edit"
          editJobId={openState.job_id}
          initialJob={openState.initialJob}
          billingCustomerHighlightInitial={openState.billingCustomerHighlight}
          fixturesSectionHighlightInitial={openState.fixturesSectionHighlight}
          paymentsReceivedHighlightInitial={openState.paymentsReceivedHighlight}
          jobPicturesLinkHighlightInitial={openState.jobPicturesLinkHighlight}
          propertyRecordFocusInitial={openState.propertyRecordFocus}
          focusRowInitial={openState.focusRow}
          pickLineIdsInitial={openState.pickLineIds}
          alsoOpenCreateCustomerModal={openState.alsoOpenCreateCustomerModal}
          onClose={closeJobForm}
          onSaved={openState.onSaved}
        />
      ) : openState.kind === 'new' ? (
        <JobFormModal
          key={instanceKey}
          mode="new"
          editJobId={null}
          initialJob={null}
          newJobProjectId={openState.projectId}
          newJobPrefillBidId={openState.prefillBidId}
          newJobPrefillDraft={openState.prefillDraft}
          newJobPrefillDraftFrom={openState.prefillDraftFrom}
          newJobPrefillCustomer={openState.prefillCustomer}
          billingCustomerHighlightInitial={false}
          fixturesSectionHighlightInitial={false}
          jobPicturesLinkHighlightInitial={false}
          alsoOpenCreateCustomerModal={false}
          onClose={closeJobForm}
          onSaved={openState.onSaved}
          onCreatedJobId={(jobId) => {
            openState.onCreatedJobId?.(jobId)
            setContractPromptJobId(jobId)
          }}
        />
      ) : null}
      </Suspense>
      </WindowLoadBoundary>
      {contractPromptJobId ? (
        // Drawn only while it has a job to ask about, so its code is fetched at the first job saved. A chunk that
        // does not come passes on to the next question, as closing it does.
        <WindowLoadBoundary
          what={WINDOW_NAMES.contractQuestion}
          instead={CONTRACT_QUESTION_INSTEAD}
          onGaveUp={passContractQuestion}
          resetKey={contractPromptJobId}
        >
          <Suspense fallback={CONTRACT_QUESTION_OPENING}>
            <JobContractAfterCreatePrompt jobId={contractPromptJobId} onClose={passContractQuestion} />
          </Suspense>
        </WindowLoadBoundary>
      ) : null}
      <JobAccountsAfterCreatePrompt
        jobId={jobAccountsPromptJobId}
        onClose={() => {
          const next = jobAccountsPromptJobId
          setJobAccountsPromptJobId(null)
          if (next) setSubmittalsPromptJobId(next)
        }}
      />
      <JobSubmittalsAfterCreatePrompt jobId={submittalsPromptJobId} onClose={() => setSubmittalsPromptJobId(null)} />
    </JobFormModalContext.Provider>
  )
}

export function useJobFormModal(): JobFormModalContextValue | null {
  return useContext(JobFormModalContext)
}
