import { BidScheduleFields } from './BidScheduleSheet'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import type { ChangeEvent, CSSProperties, Dispatch, FocusEvent, FormEvent, SetStateAction } from 'react'
import { LOSS_UNCATEGORIZED_NUDGE, suggestLossCategoryFromNote } from '../../lib/bidLossCategories'
import { BidLossCategoryChips } from './BidLossCategoryChips'
import { useEffect, useState } from 'react'
import { SearchableSelect } from '../SearchableSelect'
import CustomerTermsBar from '../customers/CustomerTermsBar'
import CustomerTermsModal from '../customers/CustomerTermsModal'
import { useCustomerTermsWarning } from '../../hooks/useCustomerTermsWarning'
import { openInExternalBrowser } from '../../lib/openInExternalBrowser'
import type { Database } from '../../types/database'
import type { BidWithBuilder, EstimatorUser } from '../../types/bidWithBuilder'
import type { BidDateSentAttestationPayload } from '../../types/bidDateSentAttestation'
import type { BidEditForm } from '../../lib/bids/useBidEditForm'
import {
  bidAttestationDisplayName,
  normalizeBidDateInput,
  sentDayLine,
} from '../../lib/bidDateSentDisplay'
import { formatProjectNumberLabel } from '../../lib/projectNumberLabel'
import { itbLinkLabel } from '../../lib/itbLinks'
import { BidCountSourcesField } from './BidCountSourcesField'
import { computeBidDistanceToOffice } from '../../lib/bidDistanceToOffice'
import { RobotReadinessLine } from './RobotReadinessLine'
import { robotWayChoiceShown, robotWayChoices, settledRobotWay, startingRobotWay, type RobotWay } from '../../lib/bids/robotWay'
import { BidPlansFolderSteps } from './BidPlansFolderSteps'
import { BidPlanSetsField } from './BidPlanSetsField'
import { BidPriceRequestsTable } from './BidPriceRequestsTable'
import { getBidServiceTypeTag } from '../../utils/unifiedJobBidSearch'
import { BidWonJobActions } from './BidWonJobActions'
import { agreedValueFromAcceptance, alternateAnswer, offeredAlternates, setAlternateAnswer, type AlternateAnswer } from '../../lib/bids/alternateAcceptance'
import { agreedValueForOption, letterOptionVersions, wonOptionVersionId, type OptionVersion } from '../../lib/bids/wonOption'
import { recordWonOption } from '../../lib/bids/wonOptionWrite'
import { latestSendByVersion } from '../../lib/bids/versionSends'
import { formatCurrency } from '../../lib/format'
import { isAssistantLike } from '../../lib/subcontractorLikeRole'
import { bidAutosaveStatusLine, bidFormFooterLabels, type BidAutosaveStatus } from '../../lib/bids/bidFormAutosave'

type Bid = Database['public']['Tables']['bids']['Row']
import { BidGcRecipientsRow, GcCard, type BidGcRecipientRow } from './BidGcRecipientsRow'
import { BidSitePermits } from './BidSitePermits'
import { BidGcPermits } from './BidGcPermits'
import { canResearchPermits } from '../../lib/research/permitResearch'
import { nameKey } from '../../../supabase/functions/_shared/permitLookup'
import { PromoteBidGcModal } from './PromoteBidGcModal'
import { canTakeOffBidGc, latestSendByGcFromVersions, recommendedSuccessor, type PromoteAlternate } from '../../lib/bids/promoteBidGc'
import { useToastContext } from '../../contexts/ToastContext'
import { BidGcDetailsEditor } from './BidGcDetailsEditor'
import { BidLogContactControl } from './BidLogContactControl'
import { BidGcSentPanel } from './BidGcSentPanel'
import { supabase } from '../../lib/supabase'
import { BidFormDevelopmentPicker } from './BidFormDevelopmentPicker'
import { useDevelopmentPicker } from '../../hooks/useDevelopmentPicker'
import { useDevelopmentAddressSuggestion } from '../../hooks/useDevelopmentAddressSuggestion'
import { DevelopmentAddressSuggestionLine } from '../developments/DevelopmentAddressSuggestionLine'
import { Money, MoneyText } from '../Money'
import { DATE_BOX_FIT, DATE_BOX_FIT_CLASS, PHONE_ONE_COLUMN } from '../../lib/dateBoxFit'

type Customer = Database['public']['Tables']['customers']['Row']

type BidFormUserRole =
  | 'dev'
  | 'master_technician'
  | 'assistant'
  | 'estimator'
  | 'primary'
  | 'superintendent'

export type BidFormOutcomeOption = 'won' | 'lost' | 'started_or_complete' | ''

export type BidServiceTypeSwitchSibling = { id: string; bid_number: string | null }

/** Edit Bid autosave (v2.3130) — what the footer shows and the close guard's three ways out. */
export type BidFormAutosaveProps = {
  status: BidAutosaveStatus
  /** The form differs from the row. */
  dirty: boolean
  /** Re-run a failed autosave now. */
  retry: () => void
  closeFlushState: 'idle' | 'saving' | 'error'
  retryClose: () => void
  keepEditing: () => void
  closeWithoutSaving: () => void
}

export type BidFormModalProps = {
  open: boolean
  editingBid: BidWithBuilder | null
  closeBidForm: () => void
  /** Opens the go/no-go evaluate checklist (owned by Bids.tsx; renders above this modal). */
  onOpenEvaluateChecklist?: () => void
  saveBid: (e: FormEvent<HTMLFormElement>) => void
  /** Owns all editable bid-form data fields (values + setters). */
  form: BidEditForm
  /** Punch list #468, step 2: this person may set this bid Beside me, so the form draws the choice of three. Absent, the tick stays. */
  besideOffered?: boolean
  /** Projects for the linked-project picker (id/name/number; empty until the lazy fetch lands). */
  projects: Array<{ id: string; name: string | null; project_number: string | null }>
  estimatorUsers: EstimatorUser[]
  myRole: BidFormUserRole
  visibleServiceTypes: { id: string; name: string; color: string | null }[]
  bidDateSent: string
  handleBidDateSentInputChange: (e: ChangeEvent<HTMLInputElement>) => void
  handleBidDateSentBlur: (e: FocusEvent<HTMLInputElement>) => void
  /** v2.2407: per-GC panel just rewrote the derived roll-up — parent syncs its date state so Save can't clobber it. */
  onGcRollupDateChanged: (d: string | null, readback?: boolean) => void
  pendingAttestationForDate: string | null
  pendingBidDateSentAttestation: BidDateSentAttestationPayload | null
  gcCustomerDropdownOpen: boolean
  setGcCustomerDropdownOpen: (value: boolean) => void
  customers: Customer[]
  loadCustomers: () => void | Promise<void>
  openNewCustomerModal?: (options?: { onCreated?: (customer: Customer | null) => void }) => void
  getCustomerDisplay: (customer: Customer) => string
  getGcBuilderPhone: () => string
  getGcBuilderEmail: () => string
  saveBidAndOpenCounts: () => void
  savingBid: boolean
  /** Edit tab only (v2.3130): the form autosaves — no Save button; the footer prints the status and the close guard strip. */
  autosave?: BidFormAutosaveProps
  /** v2.3130: the per-GC Sent panel rolled `bids.outcome` up server-side — the parent marks the field persisted so autosave neither re-writes it nor logs a second Win/Loss note. */
  onOutcomeRollupPersisted?: (next: BidFormOutcomeOption) => void
  setDeleteBidModalOpen: (value: boolean) => void
  setDeleteConfirmProjectName: (value: string) => void
  setError: Dispatch<SetStateAction<string | null>>
  /** Hide bid from Unsent/Working surfaces (opens parent confirm). A greyed press calls it too — the parent says why. */
  onRequestArchiveFromUnsentWorking?: () => void
  /** Why the Archive button is greyed for this bid and user (`archiveFromBoardBlockedReason`); null = it may act. */
  archiveFromBoardBlockedReason?: string | null
  /** The bid is archived from the board: the button reads "Put back on board" and calls `onRequestUnarchiveFromBoard`. */
  archivedFromBoard?: boolean
  onRequestUnarchiveFromBoard?: () => void
  archiveFromUnsentWorkingBusy?: boolean
  /** Sibling bids keyed by `service_type_id` (same customer + project name); for “open existing” in service-type switcher. */
  serviceTypeSwitchSiblings?: Record<string, BidServiceTypeSwitchSibling[]>
  onServiceTypeSwitchModalOpen?: () => void | Promise<void>
  onDuplicateBidToServiceType?: (targetServiceTypeId: string) => Promise<void>
  onOpenExistingBidFromServiceTypeSwitch?: (bidId: string) => void
  /** Render as a pane inside BidWindowModal: no overlay/box chrome, no header ✕ (the window owns close). */
  embedded?: boolean
  /** Reports the service-type switcher's open state up (the window blocks Esc while it stacks above). */
  onServiceTypeSwitchOpenChange?: (open: boolean) => void
}

function serviceTypePillStyle(st: { name: string; color: string | null }): CSSProperties {
  const tag = getBidServiceTypeTag(st.name)
  if (tag) return { background: tag.color, color: '#fff' }
  if (st.color) return { background: st.color, color: '#fff' }
  return { background: 'var(--bg-200)', color: 'var(--text-700)' }
}

const FORM_SECTION_LABEL_STYLE: CSSProperties = {
  fontSize: '0.68rem',
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  color: 'var(--text-muted)',
  marginBottom: '0.6rem',
}

const FORM_SECTION_STYLE: CSSProperties = {
  borderTop: '1px solid var(--border)',
  paddingTop: '0.9rem',
  marginBottom: '1rem',
}

function PasteButton({ onPaste, label }: { onPaste: (text: string) => void; label: string }) {
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          const text = await navigator.clipboard.readText()
          onPaste(text)
        } catch (err) {
          console.error('Failed to read clipboard:', err)
        }
      }}
      style={{ padding: '0.5rem 0.75rem', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      title="Paste from clipboard"
      aria-label={label}
    >
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" style={{ width: 20, height: 20 }}><path d="M360 160L280 160C266.7 160 256 149.3 256 136C256 122.7 266.7 112 280 112L360 112C373.3 112 384 122.7 384 136C384 149.3 373.3 160 360 160zM360 208C397.1 208 427.6 180 431.6 144L448 144C456.8 144 464 151.2 464 160L464 512C464 520.8 456.8 528 448 528L192 528C183.2 528 176 520.8 176 512L176 160C176 151.2 183.2 144 192 144L208.4 144C212.4 180 242.9 208 280 208L360 208zM419.9 96C407 76.7 385 64 360 64L280 64C255 64 233 76.7 220.1 96L192 96C156.7 96 128 124.7 128 160L128 512C128 547.3 156.7 576 192 576L448 576C483.3 576 512 547.3 512 512L512 160C512 124.7 483.3 96 448 96L419.9 96z"/></svg>
    </button>
  )
}

const OUTCOME_SEGMENTS: { value: BidFormOutcomeOption; label: string }[] = [
  { value: '', label: 'Open' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
  { value: 'started_or_complete', label: 'Started / Complete' },
]

function outcomeSegmentSelectedStyle(value: BidFormOutcomeOption): CSSProperties {
  if (value === 'won' || value === 'started_or_complete') return { background: 'var(--bg-green-tint)', color: 'var(--text-green-600)', fontWeight: 600 }
  if (value === 'lost') return { background: 'var(--bg-red-tint)', color: 'var(--text-red-800)', fontWeight: 600 }
  return { background: 'var(--bg-blue-tint)', color: 'var(--text-link)', fontWeight: 600 }
}

export function BidFormModal(props: BidFormModalProps) {
  const [serviceTypeSwitchOpen, setServiceTypeSwitchOpen] = useState(false)
  const [duplicatingToServiceTypeId, setDuplicatingToServiceTypeId] = useState<string | null>(null)
  const [dueTimeOpen, setDueTimeOpen] = useState(false)
  // The Schedule row says what is missing only once the person has touched it.
  const [scheduleTouched, setScheduleTouched] = useState(false)
  // While the Log-contact inline editor is open, a form Save would silently discard
  // the half-entered contact — gate both Save buttons on it.
  const [loggingContact, setLoggingContact] = useState(false)
  const [distanceAutoStatus, setDistanceAutoStatus] = useState<
    | null
    | { kind: 'busy' }
    | { kind: 'done'; source: 'routed' | 'estimate'; anchorLabel: string }
    | { kind: 'error'; message: string }
  >(null)

  useEffect(() => {
    if (!props.open) {
      setServiceTypeSwitchOpen(false)
      setDuplicatingToServiceTypeId(null)
      setDueTimeOpen(false)
      setDistanceAutoStatus(null)
    }
  }, [props.open])

  useEffect(() => {
    if (!serviceTypeSwitchOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setServiceTypeSwitchOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [serviceTypeSwitchOpen])

  const onServiceTypeSwitchOpenChange = props.onServiceTypeSwitchOpenChange
  useEffect(() => {
    onServiceTypeSwitchOpenChange?.(serviceTypeSwitchOpen)
  }, [serviceTypeSwitchOpen, onServiceTypeSwitchOpenChange])

  // v2.2383 (owner-approved GC cards): the bid's GC renders as a card; the
  // search input only shows while swapping it (or before one is chosen).
  // Lives above the early return — hooks must run on every render.
  const [changingPrimary, setChangingPrimary] = useState(false)
  // v2.2407: a bid WITH versions gets the per-GC sent panel instead of the hand-typed date
  // (its bid_date_sent is a derived roll-up). Null while the count is loading.
  const [bidHasVersions, setBidHasVersions] = useState<boolean | null>(null)
  // v2.4728: the letter's options (two or more base versions in the letter) and each one's latest
  // sent value — the Won section asks which the GC took.
  const [bidVersionRows, setBidVersionRows] = useState<OptionVersion[]>([])
  const [versionSentValues, setVersionSentValues] = useState<Record<string, number | null>>({})
  // #136 (v2.5682): the promote swap — the alternates mirrored up from BidGcRecipientsRow,
  // the open confirm, and the latest send date per version (feeds the recommended pick).
  const [alternateRows, setAlternateRows] = useState<BidGcRecipientRow[]>([])
  const [gcRowsRefresh, setGcRowsRefresh] = useState(0)
  const [promoteState, setPromoteState] = useState<null | { mode: 'remove' } | { mode: 'promote'; customerId: string }>(null)
  const [promoteBusy, setPromoteBusy] = useState(false)
  const [versionSentDates, setVersionSentDates] = useState<Record<string, string>>({})
  const { showToast } = useToastContext()
  const [wonOptionBusy, setWonOptionBusy] = useState(false)
  const [wonOptionError, setWonOptionError] = useState<string | null>(null)
  useEffect(() => {
    const id = props.editingBid?.id
    if (!id) {
      setBidHasVersions(false)
      setBidVersionRows([])
      setVersionSentValues({})
      setVersionSentDates({})
      setPromoteState(null)
      setAlternateRows([])
      return
    }
    setBidHasVersions(null)
    setWonOptionError(null)
    let cancelled = false
    void (async () => {
      const [{ data: rows, error: versionError }, { data: sends }] = await Promise.all([
        supabase.from('bid_versions').select('id, name, sort_order, include_in_submission, is_alternate, outcome, customer_id').eq('bid_id', id),
        supabase.from('bid_version_sends').select('bid_version_id, sent_on, value, is_alternate, created_at').eq('bid_id', id),
      ])
      if (cancelled) return
      const list = (rows ?? []) as OptionVersion[]
      setBidHasVersions(!!versionError || !rows || list.length > 0)
      setBidVersionRows(list)
      const latest = latestSendByVersion((sends ?? []) as Parameters<typeof latestSendByVersion>[0])
      setVersionSentValues(Object.fromEntries(Object.entries(latest).map(([k, v]) => [k, v.value])))
      setVersionSentDates(Object.fromEntries(Object.entries(latest).map(([k, v]) => [k, v.sentOn])))
    })()
    return () => {
      cancelled = true
    }
  }, [props.editingBid?.id, gcRowsRefresh])
  useEffect(() => {
    setChangingPrimary(false)
  }, [props.editingBid?.id])
  // Their Word PR 4: the payer's payment terms + promise record, as a bar
  // above the GC row. Hooks live above the early return; the bar renders below.
  const termsCustomerId = props.form.values.gcCustomerId || props.editingBid?.customer_id || null
  const [termsRefresh, setTermsRefresh] = useState(0)
  const [termsModalOpen, setTermsModalOpen] = useState(false)
  const customerTerms = useCustomerTermsWarning(termsCustomerId, termsRefresh)

  // The development on bids (punch list #208, v2.6019): the picker's list and inline create, and the
  // suggestion by address for a saved bid with no development whose address other members share.
  // Above the early return, as every hook must be.
  const { developments: developmentsForPicker, createDevelopment } = useDevelopmentPicker(props.open)
  const developmentSuggestion = useDevelopmentAddressSuggestion({
    enabled: props.open && !!props.editingBid,
    address: props.form.values.address,
    developmentId: props.form.values.developmentId || null,
    self: props.editingBid ? { kind: 'bid', id: props.editingBid.id } : null,
    developments: developmentsForPicker,
  })
  if (!props.open) return null
  const {
    editingBid,
    closeBidForm,
    onOpenEvaluateChecklist,
    saveBid,
    form,
    projects,
    estimatorUsers,
    myRole,
    visibleServiceTypes,
    bidDateSent,
    handleBidDateSentInputChange,
    handleBidDateSentBlur,
    onGcRollupDateChanged,
    pendingAttestationForDate,
    pendingBidDateSentAttestation,
    gcCustomerDropdownOpen,
    setGcCustomerDropdownOpen,
    customers,
    loadCustomers,
    openNewCustomerModal,
    getCustomerDisplay,
    getGcBuilderPhone,
    getGcBuilderEmail,
    saveBidAndOpenCounts,
    savingBid,
    autosave,
    onOutcomeRollupPersisted,
    setDeleteBidModalOpen,
    setDeleteConfirmProjectName,
    setError,
    onRequestArchiveFromUnsentWorking,
    archiveFromBoardBlockedReason = null,
    archivedFromBoard = false,
    onRequestUnarchiveFromBoard,
    archiveFromUnsentWorkingBusy = false,
    serviceTypeSwitchSiblings = {},
    onServiceTypeSwitchModalOpen,
    onDuplicateBidToServiceType,
    onOpenExistingBidFromServiceTypeSwitch,
    embedded = false,
  } = props
  const {
    driveLink,
    plansLink,
    countToolingPlansLink,
    bidSubmissionLink,
    itbLinks,
    projectName,
    projectId,
    developmentId,
    bidNumber,
    address,
    gcContactName,
    gcContactPhone,
    gcContactEmail,
    projectContactExpanded,
    estimatorId,
    accountManagerId,
    formServiceTypeId,
    bidDueDate,
    bidDueTime,
    estimatedJobStartDate,
    designDrawingPlanDate,
    schedule,
    submittedTo,
    outcome,
    lossReason,
    lossCategory,
    bidValue,
    agreedValue,
    acceptedAlternateTags,
    declinedAlternateTags,
    profit,
    distanceFromOffice,
    lastContact,
    notes,
    gcCustomerId,
    gcCustomerSearch,
    robotOptOut,
    robotWay,
  } = form.values
  const {
    setDriveLink,
    setPlansLink,
    setCountToolingPlansLink,
    setBidSubmissionLink,
    setItbLinks,
    setProjectName,
    setProjectId,
    setDevelopmentId,
    setBidNumber,
    setAddress,
    setGcContactName,
    setGcContactPhone,
    setGcContactEmail,
    setProjectContactExpanded,
    setEstimatorId,
    setAccountManagerId,
    setFormServiceTypeId,
    setBidDueDate,
    setBidDueTime,
    setEstimatedJobStartDate,
    setDesignDrawingPlanDate,
    setSchedule,
    setSubmittedTo,
    setOutcome,
    setLossReason,
    setLossCategory,
    setBidValue,
    setAgreedValue,
    setAcceptedAlternateTags,
    setDeclinedAlternateTags,
    setProfit,
    setDistanceFromOffice,
    setLastContact,
    setNotes,
    setGcCustomerId,
    setGcCustomerSearch,
    setRobotOptOut,
    setRobotWay,
  } = form.setters
  // Punch list #468, step 2: the choice of three, where this person may set this bid Beside me or the bid is one
  // already. Everywhere else the tick stays and the form reads as it did.
  const besideOffered = props.besideOffered === true
  const robotWayHad = robotWay || startingRobotWay(besideOffered)
  const robotWayNow: RobotWay = robotOptOut ? 'left' : robotWay === 'beside' && !besideOffered && editingBid ? 'beside' : settledRobotWay(robotWayHad, besideOffered)
  const robotWayChoice = robotWayChoiceShown(besideOffered, editingBid ? { robot_way: robotWay } : null)
    ? {
        choices: robotWayChoices(besideOffered, robotWayNow, robotWayHad),
        current: robotWayNow,
        onPick: (way: RobotWay) => {
          setRobotOptOut(way === 'left')
          if (way !== 'left') setRobotWay(way)
        },
      }
    : null
  const bidFormCanSubmit = form.canSubmit
  const bidFormMissingFields = form.missingFields
  const canEditTerms = myRole === 'dev' || myRole === 'master_technician' || isAssistantLike(myRole)
  const footerLabels = bidFormFooterLabels(!!editingBid)
  const autosaveLine = autosave ? bidAutosaveStatusLine({ status: autosave.status, dirty: autosave.dirty, missingFields: bidFormMissingFields }) : null
  const autosaveLineColor = autosaveLine?.tone === 'error' ? 'var(--text-red-700)' : autosaveLine?.tone === 'warn' ? 'var(--text-orange-700)' : 'var(--text-muted)'

  const selectedServiceType = formServiceTypeId.trim()
    ? visibleServiceTypes.find((st) => st.id === formServiceTypeId)
    : undefined
  const serviceTypePillTag = selectedServiceType ? getBidServiceTypeTag(selectedServiceType.name) : null
  const otherServiceTypes = visibleServiceTypes.filter((st) => st.id !== formServiceTypeId)

  function openServiceTypeSwitch() {
    setServiceTypeSwitchOpen(true)
    void Promise.resolve(onServiceTypeSwitchModalOpen?.())
  }

  /** A per-GC due save may have moved the derived bids.bid_due_date/_time (Phase 4 trigger) —
      re-read and sync the form's Due fields so Save can't clobber (the v2.2407 pattern). */
  function refreshDerivedDue() {
    const id = editingBid?.id
    if (!id) return
    void (async () => {
      const { data } = await supabase.from('bids').select('bid_due_date, bid_due_time').eq('id', id).maybeSingle()
      if (!data) return
      const d = data as { bid_due_date: string | null; bid_due_time: string | null }
      setBidDueDate(d.bid_due_date ?? '')
      setBidDueTime(d.bid_due_time ? d.bid_due_time.slice(0, 5) : '')
    })()
  }

  // #136 (v2.5682): the other GCs on the bid, shaped for the promote confirm. The ★ card's
  // × and "make bid's GC" on the alternate cards both end in the promote_bid_gc RPC, which
  // re-keys the departing GC's sent versions, per-GC state and rooms so history never
  // re-badges onto the new GC.
  const canEditPeople = myRole === 'dev' || myRole === 'master_technician' || isAssistantLike(myRole) || myRole === 'estimator'
  const promoteAlternates: PromoteAlternate[] = alternateRows.map((r) => ({
    customerId: r.customer_id,
    name: customers.find((c) => c.id === r.customer_id)?.name ?? 'Unknown customer',
    source: r.source === 'version' ? 'version' : 'manual',
  }))
  const promoteOldCustomer = customers.find((c) => c.id === gcCustomerId) ?? null
  const promoteOldName = promoteOldCustomer?.name ?? (editingBid?.gc_builder_id ? editingBid?.bids_gc_builders?.name ?? null : null)
  const promoteLatestSendByGc = latestSendByGcFromVersions(
    bidVersionRows,
    Object.fromEntries(Object.entries(versionSentDates).map(([k, sentOn]) => [k, { sentOn }])),
  )

  /** The swap itself — both confirm doors and the edit-mode GC dropdown land here. */
  async function runPromote(newGcId: string, oldStays: boolean) {
    const id = editingBid?.id
    if (!id || promoteBusy) return
    if (newGcId === (gcCustomerId || editingBid?.customer_id || '')) {
      setPromoteState(null)
      setChangingPrimary(false)
      setGcCustomerDropdownOpen(false)
      return
    }
    setPromoteBusy(true)
    try {
      // Cast until gen-types runs post-push (the BidGcRecipientsRow pattern).
      const { error } = await (supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>)(
        'promote_bid_gc',
        { p_bid_id: id, p_new_gc_id: newGcId, p_old_gc_stays: oldStays },
      )
      if (error) {
        showToast(`Could not hand the bid over: ${error.message}`, 'error')
        return
      }
      const next = customers.find((c) => c.id === newGcId) ?? null
      setGcCustomerId(newGcId)
      setGcCustomerSearch(next ? getCustomerDisplay(next) : '')
      setChangingPrimary(false)
      setGcCustomerDropdownOpen(false)
      setPromoteState(null)
      setGcRowsRefresh((n) => n + 1)
      refreshDerivedDue()
      showToast(`${next?.name ?? 'The alternate'} is the bid’s GC now.`, 'success')
    } finally {
      setPromoteBusy(false)
    }
  }

  /** Auto-fill Distance to Office: routed Google miles, straight-line estimate as fallback. */
  function runDistanceAutoFill(force: boolean) {
    if (!address.trim()) return
    if (!force && distanceFromOffice.trim()) return
    setDistanceAutoStatus({ kind: 'busy' })
    void (async () => {
      const r = await computeBidDistanceToOffice(address)
      if (r.ok) {
        setDistanceFromOffice(r.milesText)
        setDistanceAutoStatus({ kind: 'done', source: r.source, anchorLabel: r.anchorLabel })
      } else {
        setDistanceAutoStatus({ kind: 'error', message: r.message })
      }
    })()
  }

  return (
        <div
          className={embedded ? undefined : 'bid-form-overlay'}
          style={
            embedded
              ? undefined
              : { position: 'fixed', padding: 'calc(1rem + env(safe-area-inset-top, 0px)) 1rem calc(1rem + env(safe-area-inset-bottom, 0px))', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }
          }
        >
          <style>{`
            @media (max-width: 640px) {
              .bid-form-overlay {
                align-items: stretch !important;
                justify-content: stretch !important;
              }
              .bid-form-grid-2 { grid-template-columns: ${PHONE_ONE_COLUMN} !important; }
              .bid-form-grid-3 { grid-template-columns: ${PHONE_ONE_COLUMN} !important; }
              .bid-form-savebar {
                margin: 1rem -1rem -1rem !important;
                padding: 0.75rem 1rem !important;
                border-radius: 0 !important;
              }
              .bid-form-modal {
                padding: 1rem !important;
                width: 100% !important;
                max-width: 100% !important;
                height: 100vh !important;
                max-height: 100vh !important;
                border-radius: 0 !important;
              }
              .bid-form-modal-header {
                grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) !important;
                gap: 0.5rem !important;
              }
              .bid-form-modal-header h2 {
                font-size: 1.1rem !important;
              }
              .bid-form-project-link {
                max-width: 9rem !important;
              }
              .bid-form-project-link label { display: none !important; }
            }
          `}</style>
          <div
            className={embedded ? undefined : 'bid-form-modal'}
            style={
              embedded
                ? undefined
                : { background: 'var(--surface)', padding: '1rem 2rem 2rem', borderRadius: 8, maxWidth: '720px', width: '90%', maxHeight: 'min(90vh, 100%)', overflow: 'auto' }
            }
          >
            <div
              className="bid-form-modal-header"
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
                alignItems: 'center',
                gap: '0.75rem',
                marginBottom: '1.5rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
                <h2 style={{ margin: 0, minWidth: 0 }}>{editingBid ? 'Edit Bid' : 'New Bid'}</h2>
                {onOpenEvaluateChecklist ? (
                  <button
                    type="button"
                    onClick={onOpenEvaluateChecklist}
                    title="Go/no-go — is this bid worth pursuing?"
                    style={{
                      padding: '0.25rem 0.6rem',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      border: '1px solid var(--border-strong)',
                      borderRadius: 999,
                      background: 'var(--surface)',
                      color: 'var(--text-700)',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                  >
                    Go/no-go
                  </button>
                ) : null}
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                {selectedServiceType ? (
                  <button
                    type="button"
                    aria-label={`Service type: ${selectedServiceType.name}. Choose another trade or copy bid.`}
                    aria-haspopup="dialog"
                    aria-expanded={serviceTypeSwitchOpen}
                    onClick={openServiceTypeSwitch}
                    style={{
                      padding: '0.1rem 0.35rem',
                      fontSize: '0.6875rem',
                      fontWeight: 500,
                      borderRadius: 4,
                      maxWidth: 'min(40vw, 12rem)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      border: 'none',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      ...serviceTypePillStyle(selectedServiceType),
                    }}
                  >
                    {serviceTypePillTag ? `[${serviceTypePillTag.tag}]` : selectedServiceType.name}
                  </button>
                ) : null}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.6rem', minWidth: 0 }}>
                {/* Project link (v2.3215): the job several bids and estimates roll up into — an
                    overarching thing, rarely touched, so it sits small at the top right instead of
                    as a full-width field under the name. */}
                <div
                  className="bid-form-project-link"
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.15rem', minWidth: 0, maxWidth: '15rem', flex: '1 1 auto' }}
                  title="Project — the job this bid belongs to when several bids or estimates roll up into one. Rarely needed."
                >
                  <label htmlFor="bid-form-linked-project" style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-faint)' }}>
                    Project
                  </label>
                  <div style={{ width: '100%', minWidth: 0 }}>
                    <SearchableSelect
                      id="bid-form-linked-project"
                      value={projectId}
                      onChange={setProjectId}
                      options={projects.map((p) => ({
                        value: p.id,
                        label: `${p.name ?? 'Unnamed project'}${formatProjectNumberLabel(p.project_number) ? ` — ${formatProjectNumberLabel(p.project_number)}` : ''}`,
                      }))}
                      emptyOption={{ value: '', label: 'Not linked' }}
                      placeholder="Not linked"
                      listAriaLabel="Linked project"
                      listMinWidthPx={260}
                      triggerStyle={{ padding: '0.2rem 0.45rem', minHeight: 0, fontSize: '0.75rem', color: projectId ? 'var(--text-strong)' : 'var(--text-muted)', borderColor: projectId ? 'var(--border-strong)' : 'var(--border)' }}
                    />
                  </div>
                  {(() => {
                    // One-tap suggestion: free-text name exactly matches a project (trim/case-insensitive).
                    if (projectId) return null
                    const needle = projectName.trim().toLowerCase()
                    if (!needle) return null
                    const match = projects.find((p) => (p.name ?? '').trim().toLowerCase() === needle)
                    if (!match) return null
                    return (
                      <button
                        type="button"
                        onClick={() => setProjectId(match.id)}
                        style={{
                          padding: '0.1rem 0.45rem',
                          fontSize: '0.7rem',
                          border: '1px dashed var(--border-sky)',
                          borderRadius: 6,
                          background: 'var(--surface)',
                          color: 'var(--text-sky-700)',
                          fontFamily: 'inherit',
                          cursor: 'pointer',
                          maxWidth: '100%',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Suggested: link to “{match.name}”
                      </button>
                    )
                  })()}
                </div>
                <BidFormDevelopmentPicker
                  developmentId={developmentId}
                  setDevelopmentId={setDevelopmentId}
                  developments={developmentsForPicker}
                  onCreateDevelopment={createDevelopment}
                  canCreate={canEditTerms}
                />
                {embedded ? null : (
                  <button
                    type="button"
                    onClick={closeBidForm}
                    aria-label="Cancel"
                    title="Cancel"
                    style={{
                      padding: '0.5rem 0.7rem',
                      lineHeight: 1,
                      background: 'var(--bg-muted)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 5,
                      cursor: 'pointer',
                      color: 'var(--text-strong)',
                      flexShrink: 0,
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
            {editingBid ? (
              <DevelopmentAddressSuggestionLine
                suggestion={developmentSuggestion}
                onPut={(id) => setDevelopmentId(id)}
                style={{ margin: '-1rem 0 1rem', justifyContent: 'flex-end' }}
              />
            ) : null}
            <form
              onSubmit={(e) => {
                // Enter-key implicit submits bypass the disabled Save button — same gate.
                // The Edit tab autosaves (v2.3130): Enter has nothing to submit there.
                if (loggingContact || autosave) {
                  e.preventDefault()
                  return
                }
                saveBid(e)
              }}
            >
              <div
                className="bid-form-hero"
                style={{
                  display: 'grid',
                  gap: '1rem',
                  marginBottom: '1rem',
                  gridTemplateColumns: 'minmax(0, 1fr) 8rem',
                  alignItems: 'start',
                }}
              >
                <div>
                  <label htmlFor="bid-form-project-name" style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Project Name *</label>
                  <input
                    id="bid-form-project-name"
                    type="text"
                    value={projectName}
                    onChange={(e) => {
                      setProjectName(e.target.value)
                      setError(null)
                    }}
                    required
                    style={{ width: '100%', padding: '0.5rem 0.6rem', fontSize: '1.15rem', fontWeight: 700, border: '1px solid var(--border-strong)', borderRadius: 5 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Bid #</label>
                  <input
                    type="text"
                    value={editingBid ? bidNumber : ''}
                    onChange={(e) => { if (editingBid && (myRole === 'dev' || myRole === 'master_technician' || isAssistantLike(myRole))) { setBidNumber(e.target.value); setError(null) } }}
                    placeholder={editingBid ? 'e.g. 456' : 'Auto'}
                    readOnly={!editingBid || myRole === 'estimator' || myRole === 'primary'}
                    disabled={!editingBid || myRole === 'estimator' || myRole === 'primary'}
                    style={{
                      width: '100%',
                      padding: '0.5rem',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 4,
                      ...((!editingBid || myRole === 'estimator' || myRole === 'primary') && { background: 'var(--bg-muted)', color: 'var(--text-muted)', cursor: 'not-allowed' }),
                    }}
                  />
                </div>
              </div>
              <div className="bid-form-grid-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label htmlFor="bid-form-estimator" style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Estimator</label>
                  <SearchableSelect
                    id="bid-form-estimator"
                    value={estimatorId}
                    onChange={setEstimatorId}
                    options={estimatorUsers.map((u) => ({ value: u.id, label: u.name || u.email }))}
                    emptyOption={{ value: '', label: '—' }}
                    placeholder="—"
                    listAriaLabel="Estimator"
                  />
                </div>
                <div>
                  <label htmlFor="bid-form-account-man" style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Account Man</label>
                  <SearchableSelect
                    id="bid-form-account-man"
                    value={accountManagerId}
                    onChange={setAccountManagerId}
                    options={estimatorUsers.map((u) => ({ value: u.id, label: u.name || u.email }))}
                    emptyOption={{ value: '', label: '—' }}
                    placeholder="—"
                    listAriaLabel="Account manager"
                  />
                </div>
                <div>
                  <label htmlFor="bid-form-service-type" style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Service Type *</label>
                  <SearchableSelect
                    id="bid-form-service-type"
                    value={formServiceTypeId}
                    onChange={setFormServiceTypeId}
                    options={visibleServiceTypes.map((st) => ({ value: st.id, label: st.name }))}
                    emptyOption={{ value: '', label: 'Select service type…' }}
                    placeholder="Select service type…"
                    required
                    listAriaLabel="Service type"
                  />
                </div>
              </div>
              {/* v2.4162 · Plans, right under the name: the robots' one required input, always a Drive link.
                  The division folder to open, the name to copy, Find fills the link in; a pasted link is the exception. */}
              <div style={FORM_SECTION_STYLE} data-testid="bid-form-plans-section">
                <div style={FORM_SECTION_LABEL_STYLE}>Plans <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>· the robot reads this folder</span></div>
                <BidPlansFolderSteps
                  projectName={projectName}
                  bidNumber={bidNumber}
                  bidId={editingBid?.id ?? null}
                  serviceTypeName={selectedServiceType?.name ?? ''}
                  onFound={(link) => setPlansLink(link)}
                />
                <div style={{ marginBottom: '0.75rem' }}>
                  <label htmlFor="bid-form-plans-link" style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Plans link <span style={{ color: 'var(--text-faint)' }}>· filled by Find, or paste a link to plans that live somewhere else</span></label>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <input id="bid-form-plans-link" type="url" value={plansLink} onChange={(e) => setPlansLink(e.target.value)} placeholder="https://drive.google.com/drive/... " style={{ flex: 1, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 5 }} />
                    <PasteButton onPaste={setPlansLink} label="Paste a link instead" />
                  </div>
                </div>
                {/* v2.6169: every set of plans on the bid, each with its name, date, memo and link; Robot reads this
                    set copies a set's link into the Plans link above. Saved bids only: a set needs a bid id. */}
                {editingBid?.id ? <BidPlanSetsField bidId={editingBid.id} plansLink={plansLink} onRobotSetChange={setPlansLink} pricedOnSetId={editingBid.priced_on_set_id ?? null} /> : null}
                {/* v2.3142: will the robots shadow this bid? Green with the facts, amber
                    with the fix, or neutral when opted out. Same probe the dispatcher uses. */}
                <RobotReadinessLine
                  plansLink={plansLink}
                  address={address}
                  distanceFromOffice={distanceFromOffice}
                  bidDueDate={bidDueDate}
                  serviceTypeId={formServiceTypeId}
                  serviceTypeName={selectedServiceType?.name ?? ''}
                  robotOptOut={robotOptOut}
                  onRobotOptOutChange={setRobotOptOut}
                  way={robotWayChoice}
                  distanceBusy={distanceAutoStatus?.kind === 'busy'}
                />
              </div>
              <div style={FORM_SECTION_STYLE}>
                <div style={FORM_SECTION_LABEL_STYLE}>Status &amp; dates</div>
                <div className="bid-form-grid-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '1rem' }}>
                  <div>
                    <label htmlFor="bid-form-bid-due-date" style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Bid Due Date</label>
                    <input
                      id="bid-form-bid-due-date"
                      type="date"
                      className={DATE_BOX_FIT_CLASS}
                      value={bidDueDate}
                      onChange={(e) => {
                        setBidDueDate(e.target.value)
                        if (!e.target.value) {
                          setBidDueTime('')
                          setDueTimeOpen(false)
                        }
                      }}
                      style={{ width: '100%', ...DATE_BOX_FIT, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }}
                    />
                    {bidDueTime === '' && !dueTimeOpen ? (
                      <button
                        type="button"
                        onClick={() => setDueTimeOpen(true)}
                        disabled={!bidDueDate}
                        title={bidDueDate ? 'Add the time of day this bid is due' : 'Pick a due date first'}
                        style={{
                          marginTop: '0.35rem',
                          padding: 0,
                          background: 'none',
                          border: 'none',
                          fontSize: '0.8125rem',
                          color: bidDueDate ? 'var(--text-link)' : 'var(--text-faint)',
                          cursor: bidDueDate ? 'pointer' : 'default',
                        }}
                      >
                        + Add due time
                      </button>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.35rem' }}>
                        <input
                          id="bid-form-bid-due-time"
                          type="time"
                          className={DATE_BOX_FIT_CLASS}
                          aria-label="Bid due time"
                          value={bidDueTime}
                          onChange={(e) => setBidDueTime(e.target.value)}
                          style={{ flex: 1, ...DATE_BOX_FIT, padding: '0.35rem 0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }}
                        />
                        <button
                          type="button"
                          aria-label="Remove due time"
                          title="Remove due time"
                          onClick={() => {
                            setBidDueTime('')
                            setDueTimeOpen(false)
                          }}
                          style={{
                            padding: '0.2rem 0.45rem',
                            background: 'none',
                            border: '1px solid var(--border)',
                            borderRadius: 4,
                            color: 'var(--text-muted)',
                            cursor: 'pointer',
                            lineHeight: 1,
                          }}
                        >
                          ×
                        </button>
                      </div>
                    )}
                  </div>
                  {editingBid && bidHasVersions === null ? <span role="status">Checking bid versions…</span> : editingBid && bidHasVersions ? (
                    // v2.2407 (Option A): a bid with versions tracks "sent" per GC — the panel
                    // writes the same send records the Cover Letter does, and the bid-level date
                    // becomes a derived first-send roll-up (nothing hand-types it here any more).
                    <BidGcSentPanel
                      key={editingBid.id}
                      onParentRead={(d) => onGcRollupDateChanged(d, true)}
                      bidId={editingBid.id}
                      ownGcName={gcCustomerSearch || 'To Plans'}
                      ownGcCustomerId={editingBid.customer_id ?? null}
                      bidOutcome={outcome || null}
                      onOutcomeRollupChanged={(next) => {
                        setOutcome(next ?? '')
                        onOutcomeRollupPersisted?.(next ?? '')
                      }}
                      currentBidDateSent={editingBid.bid_date_sent ?? null}
                      onRollupDateChanged={onGcRollupDateChanged}
                    />
                  ) : (
                  <div>
                    <label htmlFor="bid-form-bid-date-sent" style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Bid Date Sent</label>
                    <input
                      id="bid-form-bid-date-sent"
                      type="date"
                      className={DATE_BOX_FIT_CLASS}
                      value={bidDateSent}
                      onChange={handleBidDateSentInputChange}
                      onBlur={handleBidDateSentBlur}
                      style={{ width: '100%', ...DATE_BOX_FIT, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }}
                    />
                    {bidDateSent.trim() &&
                      (() => {
                        const dNorm = normalizeBidDateInput(bidDateSent)
                        const sentLine = sentDayLine(dNorm, todayYmdInAppTz())
                        const serverSent = editingBid ? normalizeBidDateInput(editingBid.bid_date_sent) : ''
                        const bidRow = editingBid as Bid | null
                        const fromPending =
                          pendingAttestationForDate === dNorm && pendingBidDateSentAttestation !== null
                        const ackById = fromPending
                          ? pendingBidDateSentAttestation!.bid_date_sent_attested_by
                          : serverSent === dNorm
                            ? bidRow?.bid_date_sent_attested_by ?? null
                            : null
                        return (
                          <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: '0.35rem', lineHeight: 1.45 }}>
                            <div data-testid="bid-form-sent-line">{sentLine}</div>
                            {ackById ? (
                              <div>Acknowledged by {bidAttestationDisplayName(estimatorUsers, ackById)}</div>
                            ) : dNorm && serverSent === dNorm && !fromPending ? (
                              <div style={{ color: 'var(--text-amber-700)' }}>No attestation on file (saved before this feature).</div>
                            ) : null}
                          </div>
                        )
                      })()}
                  </div>
                  )}
                  <div>
                    <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Last Contact</label>
                    {editingBid ? (
                      // Per-GC Phase 1: a contact IS a ledger entry — the raw field is for
                      // unsaved bids only (no bid id to attach entries to yet).
                      <BidLogContactControl bidId={editingBid.id} lastContactLocal={lastContact} onLogged={setLastContact} onOpenChange={setLoggingContact} />
                    ) : (
                      <input type="datetime-local" className={DATE_BOX_FIT_CLASS} value={lastContact} onChange={(e) => setLastContact(e.target.value)} style={{ width: '100%', ...DATE_BOX_FIT, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                    )}
                  </div>
                </div>
                {/* The promised schedule (punch list #367): a start and an end a person types. The Development page's By date view draws it. */}
                <div style={{ marginTop: '0.9rem', maxWidth: 520 }} data-testid="bid-form-schedule">
                  <div style={{ marginBottom: '0.5rem', fontWeight: 500 }}>
                    Schedule <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.85em' }}>the promised start and end; leave Start empty when the bid promises none</span>
                  </div>
                  <BidScheduleFields
                    draft={schedule}
                    onChange={(next) => {
                      setScheduleTouched(true)
                      setSchedule(next)
                    }}
                    today={todayYmdInAppTz()}
                    showProblem={scheduleTouched}
                    idPrefix="bid-form-schedule"
                  />
                </div>
                <div style={{ marginTop: '0.9rem', display: 'flex', gap: '1rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div>
                    <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Win / Loss</label>
                    <div role="group" aria-label="Win or loss" style={{ display: 'inline-flex', border: '1px solid var(--border-strong)', borderRadius: 6, overflow: 'hidden' }}>
                      {OUTCOME_SEGMENTS.map((seg, i) => {
                        // Per-GC Phase 2: on a bid with versions, Won / Lost live on the GC rows
                        // above — the bid level derives. Started/Complete stays hand-set, and
                        // Open stays clickable as the reset escape hatch.
                        const perGcLocked = bidHasVersions === true && !!editingBid && (seg.value === 'won' || seg.value === 'lost') && outcome !== seg.value
                        return (
                        <button
                          key={seg.label}
                          type="button"
                          aria-pressed={outcome === seg.value}
                          disabled={perGcLocked}
                          title={perGcLocked ? 'Set Won / Lost per GC in the Sent panel above — the bid rolls up' : undefined}
                          onClick={() => setOutcome(seg.value)}
                          style={{
                            fontFamily: 'inherit',
                            fontSize: '0.82rem',
                            fontWeight: 400,
                            padding: '0.38rem 0.7rem',
                            border: 'none',
                            borderRight: i < OUTCOME_SEGMENTS.length - 1 ? '1px solid var(--border-strong)' : 'none',
                            cursor: perGcLocked ? 'not-allowed' : 'pointer',
                            opacity: perGcLocked ? 0.55 : 1,
                            ...(outcome === seg.value
                              ? outcomeSegmentSelectedStyle(seg.value)
                              : { background: 'var(--surface)', color: 'var(--text-700)' }),
                          }}
                        >
                          {seg.label}
                        </button>
                        )
                      })}
                    </div>
                  </div>
                  {outcome === 'lost' && (
                    <div style={{ flexBasis: '100%', minWidth: '16rem' }}>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Why did we lose?</label>
                      <BidLossCategoryChips
                        value={lossCategory}
                        onSelect={(key) => setLossCategory((prev) => (prev === key ? null : key))}
                        suggestedKey={suggestLossCategoryFromNote(lossReason)}
                        suggestedHint="suggested from your note — click to confirm"
                      />
                      <input
                        type="text"
                        value={lossReason}
                        onChange={(e) => setLossReason(e.target.value)}
                        placeholder="what they said (optional)"
                        aria-label="What they said"
                        style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4, marginTop: '0.5rem' }}
                      />
                      <div style={{ fontSize: '0.75rem', color: lossCategory != null ? 'var(--text-muted)' : 'var(--text-amber-700)', marginTop: '0.3rem' }}>
                        {lossCategory != null
                          ? 'Recorded — this bid won’t wait in Followup → Why we lost.'
                          : LOSS_UNCATEGORIZED_NUDGE}
                      </div>
                      {lossCategory == null ? (
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                          Don’t know yet? Leave it — the bid waits in Followup → Why we lost for the GC calls.
                        </div>
                      ) : null}
                    </div>
                  )}
                  {outcome === 'won' && (
                    <div style={{ flex: 1, minWidth: '12rem' }}>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Start Date</label>
                      <input type="date" className={DATE_BOX_FIT_CLASS} value={estimatedJobStartDate} onChange={(e) => setEstimatedJobStartDate(e.target.value)} style={{ width: '100%', ...DATE_BOX_FIT, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                    </div>
                  )}
                  {outcome === 'won' && editingBid && letterOptionVersions(bidVersionRows).length >= 2 ? (() => {
                    // v2.4728: a letter with options — which one did the GC take? The answer lands on that
                    // version (won), makes it the bid's active version, and sets the agreed value from its
                    // sent value plus the accepted add-ons. The other option is not lost; it just was not taken.
                    const options = letterOptionVersions(bidVersionRows)
                    const taken = wonOptionVersionId(options)
                    const alts = offeredAlternates(editingBid).filter((a) => a.offered)
                    const choose = async (versionId: string) => {
                      if (wonOptionBusy) return
                      setWonOptionBusy(true)
                      setWonOptionError(null)
                      try {
                        const result = await recordWonOption({ bidId: editingBid.id, chosenVersionId: versionId })
                        if ('error' in result) {
                          setWonOptionError(result.error)
                          return
                        }
                        setBidVersionRows((prev) => prev.map((v) => (v.id === versionId ? { ...v, outcome: 'won' } : v.outcome === 'won' && options.some((o) => o.id === v.id) ? { ...v, outcome: null } : v)))
                        const value = agreedValueForOption(result.sentValue, alts, acceptedAlternateTags)
                        if (value != null) setAgreedValue(String(value))
                      } finally {
                        setWonOptionBusy(false)
                      }
                    }
                    return (
                      <div data-testid="bid-won-option" style={{ flexBasis: '100%', minWidth: 0, display: 'grid', gap: '0.35rem', padding: '0.5rem 0.75rem', border: '1px solid var(--text-amber-700)', borderRadius: 8, background: 'var(--bg-amber-tint)' }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-amber-700)' }}>Which option did they take?</span>
                        <div role="radiogroup" aria-label="Which option did they take?" style={{ display: 'grid', gap: '0.3rem' }}>
                          {options.map((o, i) => {
                            const sent = versionSentValues[o.id] ?? null
                            const on = taken === o.id
                            return (
                              <button
                                key={o.id}
                                type="button"
                                role="radio"
                                aria-checked={on}
                                disabled={wonOptionBusy}
                                onClick={() => void choose(o.id)}
                                style={{ font: 'inherit', textAlign: 'left', display: 'flex', alignItems: 'baseline', gap: '0.5rem', padding: '0.3rem 0.6rem', borderRadius: 6, border: `1px solid ${on ? 'var(--text-amber-700)' : 'var(--border-strong)'}`, background: on ? 'var(--surface)' : 'transparent', cursor: wonOptionBusy ? 'wait' : 'pointer', fontWeight: on ? 700 : 500 }}
                              >
                                <span>{on ? '●' : '○'} Option {i + 1} — {o.name}</span>
                                <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 400 }}>{sent != null ? <MoneyText text={`sent $${formatCurrency(sent)}`} /> : 'not sent yet'}</span>
                              </button>
                            )
                          })}
                        </div>
                        <span style={{ fontSize: '0.75rem', color: wonOptionError ? 'var(--text-red-700)' : 'var(--text-muted)' }}>
                          {wonOptionError
                            ? wonOptionError
                            : taken
                              ? <>Recorded. <strong style={{ color: 'var(--text-strong)' }}>{options.find((o) => o.id === taken)?.name}</strong> is the active version now, so the job and the takeoff follow it. The agreed value is its sent value plus any alternate they took.</>
                              : 'Pick the option the GC signed for. It becomes the active version, so the job and the takeoff follow it.'}
                        </span>
                      </div>
                    )
                  })() : null}
                  {outcome === 'won' && editingBid && offeredAlternates(editingBid).some((a) => a.offered) ? (() => {
                    // v2.4211: the customer's answer to the with-and-without alternates — accepted ones fold
                    // into the agreed value; a declined one's rows leave the job's numbers.
                    const alts = offeredAlternates(editingBid).filter((a) => a.offered)
                    const sent = bidValue.trim() ? parseFloat(bidValue.replace(/[$,]/g, '')) : NaN
                    const agreed = agreedValueFromAcceptance(Number.isFinite(sent) ? sent : null, alts, acceptedAlternateTags)
                    return (
                      <div data-testid="bid-won-alternates" style={{ flexBasis: '100%', minWidth: 0, display: 'grid', gap: '0.3rem', padding: '0.5rem 0.75rem', border: '1px solid var(--text-amber-700)', borderRadius: 8, background: 'var(--bg-amber-tint)' }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-amber-700)' }}>Which alternates did they take?</span>
                        {alts.map((a) => {
                          // v2.4225: three answers, Not sure to start — an autosave mid-edit can never
                          // decline an alternate nobody answered; only "Declined" drops its rows from the job.
                          const answer = alternateAnswer(a.tag, { accepted_alternate_tags: acceptedAlternateTags, declined_alternate_tags: declinedAlternateTags })
                          const choose = (next: AlternateAnswer) => {
                            const lists = setAlternateAnswer({ accepted: acceptedAlternateTags, declined: declinedAlternateTags }, a.tag, next)
                            setAcceptedAlternateTags(lists.accepted)
                            setDeclinedAlternateTags(lists.declined)
                            const value = agreedValueFromAcceptance(Number.isFinite(sent) ? sent : null, alts, lists.accepted)
                            if (value != null) setAgreedValue(String(value))
                          }
                          const pill = (value: AlternateAnswer, label: string) => (
                            <button
                              key={value}
                              type="button"
                              aria-pressed={answer === value}
                              onClick={() => choose(value)}
                              style={{ font: 'inherit', fontSize: '0.75rem', fontWeight: 600, padding: '0.1rem 0.55rem', border: 'none', borderLeft: value === 'taken' ? 'none' : '1px solid var(--border-strong)', background: answer === value ? (value === 'taken' ? '#15803d' : value === 'declined' ? 'var(--text-muted)' : '#b45309') : 'var(--surface)', color: answer === value ? (value === 'taken' ? '#fff' : (value === 'declined' ? 'var(--surface)' : '#fff')) : 'var(--text-muted)', cursor: 'pointer' }}
                            >
                              {label}
                            </button>
                          )
                          return (
                            <div key={a.key} data-testid={`bid-won-alternate-${a.key}`} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.85rem', flexWrap: 'wrap' }}>
                              <span role="group" aria-label={`Did they take ${a.tag}?`} style={{ display: 'inline-flex', border: '1px solid var(--border-strong)', borderRadius: 999, overflow: 'hidden' }}>
                                {pill('taken', 'Taken')}
                                {pill('declined', 'Declined')}
                                {pill('unanswered', 'Not sure')}
                              </span>
                              <span><strong>{a.tag}</strong> <span style={{ fontSize: '0.6rem', fontWeight: 700, letterSpacing: '0.06em', padding: '0 0.3rem', borderRadius: 3, border: '1px solid var(--text-amber-700)', color: 'var(--text-amber-700)' }}>ALT</span></span>
                            <span style={{ color: 'var(--text-muted)' }}>{a.amount != null ? <MoneyText text={`adds $${formatCurrency(a.amount)}`} /> : 'not priced on the letter yet'}</span>
                            </div>
                          )
                        })}
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {agreed != null ? <>Agreed value <strong style={{ color: 'var(--text-strong)' }}><Money amount={agreed} /></strong> · the sent value stays <Money amount={Number.isFinite(sent) ? sent : 0} /></> : 'Set the bid value and the agreed value follows.'}
                        </span>
                      </div>
                    )
                  })() : null}
                  {editingBid ? (
                    // Tier-1 #8: the Job block lives beside Win/Loss — the person recording the win is
                    // the person who needs the job next. (It used to hide at the bottom of the Copy Bid
                    // popover; that popover is about copying bids again.)
                    <div style={{ flexBasis: '100%', minWidth: 0 }}>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Job</label>
                      <BidWonJobActions bidId={editingBid.id} won={outcome === 'won' || outcome === 'started_or_complete'} />
                    </div>
                  ) : null}
                </div>
              </div>
              <div style={{ ...FORM_SECTION_STYLE, width: '100%' }}>
                <div style={FORM_SECTION_LABEL_STYLE}>Location</div>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Project Address <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>— street, town, state zip</span></label>
                  <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} onBlur={() => runDistanceAutoFill(false)} placeholder="e.g. 12925 FM 20, Kingsbury, Texas 78638" style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                </div>
                <div>
                    <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Distance to Office (miles)</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <input type="number" min={0} step={0.1} value={distanceFromOffice} onChange={(e) => setDistanceFromOffice(e.target.value)} onWheel={(e) => e.currentTarget.blur()} style={{ width: '8ch', maxWidth: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                      {address && (
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            color: 'var(--text-link)',
                            textDecoration: 'none',
                            cursor: 'pointer',
                          }}
                          title={`View ${address} on map`}
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 640 640"
                            style={{ width: '16px', height: '16px', fill: 'currentColor' }}
                          >
                            <path d="M576 112C576 103.7 571.7 96 564.7 91.6C557.7 87.2 548.8 86.8 541.4 90.5L416.5 152.1L244 93.4C230.3 88.7 215.3 89.6 202.1 95.7L77.8 154.3C69.4 158.2 64 166.7 64 176L64 528C64 536.2 68.2 543.9 75.1 548.3C82 552.7 90.7 553.2 98.2 549.7L225.5 489.8L396.2 546.7C409.9 551.3 424.7 550.4 437.8 544.2L562.2 485.7C570.6 481.7 576 473.3 576 464L576 112zM208 146.1L208 445.1L112 490.3L112 191.3L208 146.1zM256 449.4L256 148.3L384 191.8L384 492.1L256 449.4zM432 198L528 150.6L528 448.8L432 494L432 198z" />
                          </svg>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => runDistanceAutoFill(true)}
                        disabled={distanceAutoStatus?.kind === 'busy' || !address.trim()}
                        title={address.trim() ? 'Compute driving miles from the project address' : 'Enter the project address first'}
                        style={{
                          padding: '0.35rem 0.6rem',
                          fontSize: '0.8125rem',
                          background: 'var(--bg-subtle)',
                          border: '1px solid var(--border-strong)',
                          borderRadius: 5,
                          color: 'var(--text-700)',
                          cursor: distanceAutoStatus?.kind === 'busy' || !address.trim() ? 'default' : 'pointer',
                        }}
                      >
                        {distanceAutoStatus?.kind === 'busy' ? 'Measuring…' : '\u21BB Auto'}
                      </button>
                    </div>
                  {distanceAutoStatus && distanceAutoStatus.kind !== 'busy' ? (
                    <div style={{ marginTop: '0.35rem', fontSize: '0.78rem', color: distanceAutoStatus.kind === 'error' ? 'var(--text-amber-700)' : 'var(--text-muted)', lineHeight: 1.4 }}>
                      {distanceAutoStatus.kind === 'error'
                        ? distanceAutoStatus.message
                        : distanceAutoStatus.source === 'routed'
                          ? `Driving miles via Google — from ${distanceAutoStatus.anchorLabel}`
                          : `\u2248 straight-line estimate — from ${distanceAutoStatus.anchorLabel}`}
                    </div>
                  ) : null}
                </div>
                {/* What the city holds on this address (punch list #307), for the people who read Permits. */}
                {canResearchPermits(myRole as Parameters<typeof canResearchPermits>[0]) &&
                  (() => {
                    // The question under the site's permit is about the bid's GC: every customer row of its name, read as one.
                    const gc = customers.find((c) => c.id === gcCustomerId) ?? null
                    const gcIds = gc ? [gc.id, ...customers.filter((c) => c.id !== gc.id && nameKey(c.name) != null && nameKey(c.name) === nameKey(gc.name)).map((c) => c.id)] : []
                    return <BidSitePermits address={address} projectName={projectName} bidValue={bidValue} customerIds={gcIds} customerName={gc?.name ?? null} />
                  })()}
              </div>
              <div style={FORM_SECTION_STYLE}>
                <div style={FORM_SECTION_LABEL_STYLE}>Files &amp; links</div>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>
                    Project Folder{'\u00A0'.repeat(10)}
                    bid folders:{' '}
                    <a href="https://drive.google.com/drive/folders/1HRAnLDgQ-0__1o4umf59w6zpfW3rFvtB?usp=sharing" target="_blank" rel="noopener noreferrer" onClick={(e) => { e.preventDefault(); openInExternalBrowser('https://drive.google.com/drive/folders/1HRAnLDgQ-0__1o4umf59w6zpfW3rFvtB?usp=sharing') }} style={{ color: 'var(--text-blue-500)' }}>
                      [plumbing]
                    </a>
                    {' '}
                    <a href="https://drive.google.com/drive/folders/10gkh2r2xtyy2vlT3p_HnqgJI28vNN1q2?usp=sharing" target="_blank" rel="noopener noreferrer" onClick={(e) => { e.preventDefault(); openInExternalBrowser('https://drive.google.com/drive/folders/10gkh2r2xtyy2vlT3p_HnqgJI28vNN1q2?usp=sharing') }} style={{ color: 'var(--text-blue-500)' }}>
                      [electrical]
                    </a>
                    {' '}
                    <a href="https://drive.google.com/drive/folders/1PU1lRZOxSwm--bCQ1LcQ7eXYu5GTDKOL?usp=drive_link" target="_blank" rel="noopener noreferrer" onClick={(e) => { e.preventDefault(); openInExternalBrowser('https://drive.google.com/drive/folders/1PU1lRZOxSwm--bCQ1LcQ7eXYu5GTDKOL?usp=drive_link') }} style={{ color: 'var(--text-blue-500)' }}>
                      [HVAC]
                    </a>
                  </label>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <input id="bid-form-drive-link" type="url" value={driveLink} onChange={(e) => setDriveLink(e.target.value)} placeholder="https://drive.google.com/drive/... " style={{ flex: 1, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                    <PasteButton onPaste={setDriveLink} label="Paste project folder link" />
                  </div>
                </div>
                <div className="bid-form-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                  <div>
                    <label htmlFor="bid-form-count-tooling-link" style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>CountTooling Plans</label>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <input id="bid-form-count-tooling-link" type="url" value={countToolingPlansLink} onChange={(e) => setCountToolingPlansLink(e.target.value)} placeholder="https://counttooling.com/?t=... " style={{ flex: 1, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                      <PasteButton onPaste={setCountToolingPlansLink} label="Paste CountTooling link" />
                    </div>
                    {/* v2.5520: every CountTooling project behind the counts; the first keeps this field in step. */}
                    {editingBid?.id ? <BidCountSourcesField bidId={editingBid.id} onFirstLinkChange={setCountToolingPlansLink} /> : null}
                  </div>
                </div>
                {/* v2.3175: price requests on this bid — the app's own and the ones sent by hand,
                    one row each, grouped by house, two link columns. Saved bids only: rows need a bid id. */}
                {editingBid?.id ? (
                  <BidPriceRequestsTable
                    bidId={editingBid.id}
                    bidLabel={`B${(editingBid.bid_number ?? '').trim() || '—'}${(editingBid.project_name ?? '').trim() ? ` · ${(editingBid.project_name ?? '').trim()}` : ''}`}
                    serviceTypeId={formServiceTypeId || null}
                    pricingHref={`/bids?tab=pricing&bidId=${editingBid.id}`}
                  />
                ) : null}
                <div className="bid-form-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Bid Submission</label>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <input id="bid-form-bid-submission-link" type="url" value={bidSubmissionLink} onChange={(e) => setBidSubmissionLink(e.target.value)} placeholder="https://drive.google.com/drive/... " style={{ flex: 1, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                      <PasteButton onPaste={setBidSubmissionLink} label="Paste bid submission link" />
                    </div>
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Design Drawing Plan Date</label>
                    <input type="date" className={DATE_BOX_FIT_CLASS} value={designDrawingPlanDate} onChange={(e) => setDesignDrawingPlanDate(e.target.value)} style={{ width: '100%', ...DATE_BOX_FIT, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                  </div>
                </div>
              </div>
              <div style={FORM_SECTION_STYLE}>
                <div style={FORM_SECTION_LABEL_STYLE}>People</div>
                {(() => {
                  const primaryCustomer = customers.find((c) => c.id === gcCustomerId) ?? null
                  const legacyBuilderName = !primaryCustomer && editingBid?.gc_builder_id ? editingBid?.bids_gc_builders?.name ?? null : null
                  const primaryName = primaryCustomer?.name ?? legacyBuilderName
                  if (!primaryName || changingPrimary) return null
                  return (
                    <div style={{ marginBottom: '0.45rem' }}>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>GCs on this bid</label>
                      <GcCard
                        name={primaryName}
                        address={primaryCustomer?.address ?? null}
                        phone={getGcBuilderPhone()}
                        email={getGcBuilderEmail()}
                        role="primary"
                        action={
                          <button
                            type="button"
                            onClick={() => {
                              setChangingPrimary(true)
                              setGcCustomerDropdownOpen(true)
                            }}
                            style={{ fontFamily: 'inherit', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-link)', background: 'none', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap' }}
                          >
                            change {'\u25b8'}
                          </button>
                        }
                        onRemove={
                          editingBid && canEditPeople && canTakeOffBidGc(promoteAlternates)
                            ? () => setPromoteState({ mode: 'remove' })
                            : undefined
                        }
                        removeBusy={promoteBusy}
                        details={
                          editingBid ? (
                            <BidGcDetailsEditor
                              bidId={editingBid.id}
                              gcCustomerId={null}
                              canEdit={myRole === 'dev' || myRole === 'master_technician' || isAssistantLike(myRole) || myRole === 'estimator'}
                              onBidDueMaybeChanged={refreshDerivedDue}
                            />
                          ) : undefined
                        }
                      />
                      {/* The jobs we priced for this GC and what the city shows on each (punch list #307). One GC under two customer rows of one name is read as one. */}
                      {primaryCustomer && canResearchPermits(myRole as Parameters<typeof canResearchPermits>[0]) && (
                        <div style={{ marginTop: '0.6rem' }}>
                          <BidGcPermits
                            customerIds={[primaryCustomer.id, ...customers.filter((c) => c.id !== primaryCustomer.id && nameKey(c.name) != null && nameKey(c.name) === nameKey(primaryCustomer.name)).map((c) => c.id)]}
                            customerName={primaryCustomer.name}
                            currentBidId={editingBid?.id ?? null}
                          />
                        </div>
                      )}
                    </div>
                  )
                })()}
                {(changingPrimary || !(gcCustomerId || (editingBid?.gc_builder_id && editingBid?.bids_gc_builders))) ? (
                <div style={{ marginBottom: '1rem', position: 'relative' }}>
                <label htmlFor="bid-form-gc-builder" style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>
                  GC/Builder (customer)
                  {changingPrimary ? (
                    <button
                      type="button"
                      onClick={() => {
                        setChangingPrimary(false)
                        setGcCustomerDropdownOpen(false)
                      }}
                      style={{ fontFamily: 'inherit', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-link)', background: 'none', border: 'none', cursor: 'pointer', marginLeft: '0.6rem' }}
                    >
                      keep current {'\u21a9'}
                    </button>
                  ) : null}
                </label>
                <input
                  id="bid-form-gc-builder"
                  type="text"
                  value={gcCustomerSearch}
                  onChange={(e) => {
                    const value = e.target.value
                    setGcCustomerSearch(value)
                    setGcCustomerDropdownOpen(true)
                    // #136: on a saved bid the pick itself swaps the GC (promote RPC), so
                    // typing is just searching — clearing the id here would let autosave
                    // write customer_id NULL mid-search.
                    if (gcCustomerId && !editingBid) {
                      const selected = customers.find((c) => c.id === gcCustomerId)
                      if (!selected || !value || getCustomerDisplay(selected).toLowerCase() !== value.toLowerCase()) {
                        setGcCustomerId('')
                      }
                    }
                  }}
                  onFocus={() => setGcCustomerDropdownOpen(true)}
                  onBlur={() => setTimeout(() => setGcCustomerDropdownOpen(false), 200)}
                  placeholder="Search customers..."
                  style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }}
                />
                {gcCustomerDropdownOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 4,
                      maxHeight: 200,
                      overflowY: 'auto',
                      zIndex: 100,
                      marginTop: 2,
                      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                    }}
                  >
                    {/* #136: the GCs already on this bid come first — one press, no retyping.
                        In edit mode the pick runs the promote swap (attribution re-keys). */}
                    {editingBid && promoteAlternates.length > 0 ? (() => {
                      const q = gcCustomerSearch.toLowerCase()
                      const onBid = promoteAlternates.filter((a) => a.name.toLowerCase().includes(q))
                      if (onBid.length === 0) return null
                      return (
                        <>
                          <div style={{ padding: '0.3rem 0.5rem', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-muted)', background: 'var(--bg-muted)', borderBottom: '1px solid var(--border)' }}>
                            On this bid
                          </div>
                          {onBid.map((a) => (
                            <div
                              key={a.customerId}
                              onClick={() => void runPromote(a.customerId, false)}
                              style={{ padding: '0.5rem', cursor: 'pointer', borderBottom: '1px solid var(--border)' }}
                              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-muted)' }}
                              onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--surface)' }}
                            >
                              <div style={{ fontWeight: 500 }}>{a.name}</div>
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
                                {a.source === 'version' ? 'own packet on this bid' : 'got the same letter'}
                              </div>
                            </div>
                          ))}
                          <div style={{ padding: '0.3rem 0.5rem', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--text-muted)', background: 'var(--bg-muted)', borderBottom: '1px solid var(--border)' }}>
                            All customers
                          </div>
                        </>
                      )
                    })() : null}
                    {(myRole === 'dev' || myRole === 'master_technician' || isAssistantLike(myRole) || myRole === 'estimator') && (
                      <div
                        onClick={() => {
                          openNewCustomerModal?.({
                            onCreated: (c) => {
                              void loadCustomers()
                              if (!c) return
                              if (editingBid) {
                                void runPromote(c.id, false)
                                return
                              }
                              setGcCustomerId(c.id)
                              setGcCustomerSearch(getCustomerDisplay(c))
                              setChangingPrimary(false)
                            },
                          })
                          setGcCustomerDropdownOpen(false)
                        }}
                        onMouseDown={(e) => e.preventDefault()}
                        style={{
                          padding: '0.5rem',
                          cursor: 'pointer',
                          borderBottom: '1px solid var(--border)',
                          color: 'var(--text-link)',
                          fontWeight: 500,
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = 'var(--bg-muted)'
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = 'var(--surface)'
                        }}
                      >
                        + Add new customer
                      </div>
                    )}
                    {customers
                      .filter((c) => {
                        // Alternates already listed under "On this bid" above (#136).
                        if (editingBid && promoteAlternates.some((a) => a.customerId === c.id)) return false
                        const searchLower = gcCustomerSearch.toLowerCase()
                        const nameLower = c.name.toLowerCase()
                        const addressLower = (c.address || '').toLowerCase()
                        return nameLower.includes(searchLower) || addressLower.includes(searchLower)
                      })
                      .map((c) => (
                        <div
                          key={c.id}
                          onClick={() => {
                            if (editingBid) {
                              void runPromote(c.id, false)
                              return
                            }
                            setGcCustomerId(c.id)
                            setGcCustomerSearch(getCustomerDisplay(c))
                            setGcCustomerDropdownOpen(false)
                            setChangingPrimary(false)
                          }}
                          style={{
                            padding: '0.5rem',
                            cursor: 'pointer',
                            borderBottom: '1px solid var(--border)',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = 'var(--bg-muted)'
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'var(--surface)'
                          }}
                        >
                          <div style={{ fontWeight: 500 }}>{c.name}</div>
                          {c.address && <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: 2 }}>{c.address}</div>}
                        </div>
                      ))}
                    {customers.filter((c) => {
                      const searchLower = gcCustomerSearch.toLowerCase()
                      return c.name.toLowerCase().includes(searchLower) || (c.address || '').toLowerCase().includes(searchLower)
                    }).length === 0 && (
                      <div style={{ padding: '0.5rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>No customers found</div>
                    )}
                  </div>
                )}
              </div>
                ) : null}
              
              {promoteState && editingBid ? (
                <PromoteBidGcModal
                  mode={promoteState.mode}
                  oldGcName={promoteOldName ?? 'the current GC'}
                  oldIsCustomer={!!(gcCustomerId || editingBid.customer_id)}
                  alternates={promoteAlternates}
                  targetCustomerId={promoteState.mode === 'promote' ? promoteState.customerId : undefined}
                  recommendedId={recommendedSuccessor(promoteAlternates, promoteLatestSendByGc)}
                  busy={promoteBusy}
                  onConfirm={(newGcId, oldStays) => void runPromote(newGcId, oldStays)}
                  onClose={() => setPromoteState(null)}
                />
              ) : null}
              <CustomerTermsBar warning={customerTerms.warning} onEditTerms={canEditTerms && termsCustomerId ? () => setTermsModalOpen(true) : undefined} />
              {termsModalOpen && termsCustomerId ? (
                <CustomerTermsModal
                  customerId={termsCustomerId}
                  customerName={customers.find((c) => c.id === termsCustomerId)?.name ?? gcCustomerSearch ?? 'Customer'}
                  record={customerTerms.record}
                  onClose={() => setTermsModalOpen(false)}
                  onSaved={() => setTermsRefresh((n) => n + 1)}
                />
              ) : null}
              <BidGcRecipientsRow
                bidId={editingBid?.id ?? null}
                bidCustomerId={gcCustomerId || editingBid?.customer_id || null}
                customers={customers}
                canEdit={myRole === 'dev' || myRole === 'master_technician' || isAssistantLike(myRole) || myRole === 'estimator'}
                refreshToken={gcRowsRefresh}
                onRowsChange={setAlternateRows}
                onMakePrimary={editingBid ? (customerId) => setPromoteState({ mode: 'promote', customerId }) : undefined}
                onCreateNew={
                  (myRole === 'dev' || myRole === 'master_technician' || isAssistantLike(myRole) || myRole === 'estimator') && openNewCustomerModal
                    ? (onCreated) =>
                        openNewCustomerModal({
                          onCreated: (c) => {
                            void loadCustomers()
                            onCreated(c)
                          },
                        })
                    : undefined
                }
                renderGcDetails={
                  editingBid
                    ? (customerId) => (
                        <BidGcDetailsEditor
                          bidId={editingBid.id}
                          gcCustomerId={customerId}
                          canEdit={myRole === 'dev' || myRole === 'master_technician' || isAssistantLike(myRole) || myRole === 'estimator'}
                          onBidDueMaybeChanged={refreshDerivedDue}
                        />
                      )
                    : undefined
                }
              />
              <div className="bid-form-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem', alignItems: 'start' }}>
                <div>
                <button
                  type="button"
                  aria-expanded={projectContactExpanded}
                  onClick={() => setProjectContactExpanded((p) => !p)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: 0,
                    marginBottom: projectContactExpanded ? '0.5rem' : 0,
                    border: 'none',
                    background: 'none',
                    cursor: 'pointer',
                    fontWeight: 500,
                    fontSize: 'inherit',
                    color: 'inherit',
                    width: '100%',
                    textAlign: 'left',
                  }}
                >
                  <span aria-hidden>{projectContactExpanded ? '\u25BC' : '\u25B6'}</span>
                  Project Contact: {gcContactName.trim() || gcContactPhone.trim() || gcContactEmail.trim() ? (gcContactName.trim() || '—') : '—'}
                </button>
                {projectContactExpanded && (
                  <div style={{ paddingLeft: '1.25rem', borderLeft: '2px solid var(--border)' }}>
                    <div style={{ marginBottom: '0.75rem' }}>
                      <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 500 }}>Project Contact Name</label>
                      <input type="text" value={gcContactName} onChange={(e) => setGcContactName(e.target.value)} style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                    </div>
                    <div style={{ marginBottom: '0.75rem' }}>
                      <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 500 }}>Project Contact Phone</label>
                      <input type="tel" value={gcContactPhone} onChange={(e) => setGcContactPhone(e.target.value)} style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                    </div>
                    <div style={{ marginBottom: 0 }}>
                      <label style={{ display: 'block', marginBottom: '0.25rem', fontWeight: 500 }}>Project Contact Email</label>
                      <input type="email" value={gcContactEmail} onChange={(e) => setGcContactEmail(e.target.value)} style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                    </div>
                  </div>
                )}
              </div>
                <div>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Submitted to (name, phone, email):</label>
                <input type="text" value={submittedTo} onChange={(e) => setSubmittedTo(e.target.value)} placeholder="e.g. Architect name, 555-123-4567, architect@example.com" style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                </div>
              </div>
              </div>
              <div style={FORM_SECTION_STYLE}>
                <div style={FORM_SECTION_LABEL_STYLE}>ITB &amp; submission links</div>
                <div style={{ display: 'grid', gap: '0.6rem' }}>
                  {itbLinks.map((link, i) => (
                    <div key={i} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <input
                        type="url"
                        aria-label={`ITB link ${i + 1}`}
                        value={link}
                        onChange={(e) => setItbLinks((prev) => prev.map((l, j) => (j === i ? e.target.value : l)))}
                        placeholder="https://app.planhub.com/… or buildingconnected.com/…"
                        style={{ flex: 1, minWidth: 0, padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }}
                      />
                      {link.trim() ? (
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', flexShrink: 0 }}>{itbLinkLabel(link)}</span>
                      ) : null}
                      <PasteButton onPaste={(text) => setItbLinks((prev) => prev.map((l, j) => (j === i ? text : l)))} label={`Paste ITB link ${i + 1}`} />
                      <button
                        type="button"
                        aria-label={`Remove ITB link ${i + 1}`}
                        title="Remove link"
                        onClick={() => setItbLinks((prev) => prev.filter((_, j) => j !== i))}
                        style={{ padding: '0.3rem 0.5rem', background: 'none', border: '1px solid var(--border)', borderRadius: 4, color: 'var(--text-muted)', cursor: 'pointer', lineHeight: 1 }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <div>
                    <button
                      type="button"
                      onClick={() => setItbLinks((prev) => [...prev, ''])}
                      style={{ padding: '0.35rem 0.7rem', fontSize: '0.82rem', background: 'var(--bg-subtle)', border: '1px dashed var(--border-strong)', borderRadius: 5, color: 'var(--text-700)', cursor: 'pointer' }}
                    >
                      + Add ITB link
                    </button>
                  </div>
                </div>
              </div>
              <div style={FORM_SECTION_STYLE}>
                <div style={FORM_SECTION_LABEL_STYLE}>Money</div>
              <div className="bid-form-grid-3" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label htmlFor="bid-form-bid-value" style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Bid Value</label>
                  <input id="bid-form-bid-value" type="number" step="0.01" value={bidValue} onChange={(e) => setBidValue(e.target.value)} onWheel={(e) => e.currentTarget.blur()} style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Agreed Value</label>
                  <input type="number" step="0.01" value={agreedValue} onChange={(e) => setAgreedValue(e.target.value)} onWheel={(e) => e.currentTarget.blur()} style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Maximum Profit</label>
                  <input type="number" step="0.01" value={profit} onChange={(e) => setProfit(e.target.value)} onWheel={(e) => e.currentTarget.blur()} style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
                </div>
              </div>
              </div>
              <div style={{ ...FORM_SECTION_STYLE, marginBottom: '1.5rem' }}>
                <div style={FORM_SECTION_LABEL_STYLE}>Notes</div>
                <textarea aria-label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Anything the next person should know…" style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-strong)', borderRadius: 4 }} />
              </div>
              <div
                className="bid-form-savebar"
                style={{
                  position: 'sticky',
                  bottom: 0,
                  zIndex: 5,
                  margin: '1.5rem -2rem -2rem',
                  padding: '0.85rem 2rem',
                  background: 'var(--surface)',
                  borderTop: '1px solid var(--border)',
                  borderRadius: '0 0 8px 8px',
                  display: 'flex',
                  gap: '0.6rem',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                }}
              >
                {editingBid && (
                  <>
                    <button
                      type="button"
                      onClick={() => { setDeleteBidModalOpen(true); setDeleteConfirmProjectName(''); setError(null) }}
                      style={{ padding: '0.45rem 0.25rem', background: 'none', border: 'none', color: '#b91c1b', cursor: 'pointer', fontSize: '0.85rem' }}
                    >
                      Delete bid…
                    </button>
                    {onRequestArchiveFromUnsentWorking ? (
                      /* Always drawn. Greyed (aria-disabled, so the press still fires and a screen reader hears
                         "dimmed") when the kernel has a reason — the parent toasts that reason on the press. An
                         archived bid gets the way back instead of a grey button pointing at another window. */
                      <button
                        type="button"
                        onClick={() =>
                          archivedFromBoard && onRequestUnarchiveFromBoard
                            ? onRequestUnarchiveFromBoard()
                            : onRequestArchiveFromUnsentWorking()
                        }
                        disabled={archiveFromUnsentWorkingBusy || savingBid}
                        aria-disabled={archiveFromBoardBlockedReason ? true : undefined}
                        title={
                          archiveFromBoardBlockedReason ??
                          (archivedFromBoard
                            ? 'Back onto the Unsent / Working board'
                            : 'Hide from the working board, unsent lists and clock quick picks (column placement kept)')
                        }
                        style={{
                          padding: '0.45rem 0.7rem',
                          fontSize: '0.85rem',
                          color: 'var(--text-700)',
                          background: 'var(--surface)',
                          border: '1px solid var(--border-strong)',
                          borderRadius: 4,
                          opacity: archiveFromBoardBlockedReason ? 0.5 : 1,
                          cursor:
                            archiveFromUnsentWorkingBusy || savingBid
                              ? 'wait'
                              : archiveFromBoardBlockedReason
                                ? 'not-allowed'
                                : 'pointer',
                        }}
                      >
                        {archiveFromUnsentWorkingBusy
                          ? archivedFromBoard
                            ? 'Putting back…'
                            : 'Archiving…'
                          : archivedFromBoard
                            ? 'Put back on board'
                            : 'Archive from board'}
                      </button>
                    ) : null}
                  </>
                )}
                <span style={{ flex: 1 }} />
                {autosave && autosaveLine ? (
                  // Edit tab (v2.3130): changes save as you make them — the footer says where that stands.
                  <span role="status" aria-live="polite" style={{ fontSize: '0.8rem', color: autosaveLineColor, display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                    {autosaveLine.text}
                    {autosaveLine.tone === 'error' ? (
                      <button type="button" onClick={autosave.retry} style={{ fontFamily: 'inherit', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-link)', background: 'none', border: 'none', padding: 0, cursor: 'pointer', textDecoration: 'underline' }}>
                        Retry
                      </button>
                    ) : null}
                  </span>
                ) : !bidFormCanSubmit && !savingBid && bidFormMissingFields.length > 0 ? (
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-orange-700)' }}>Required: {bidFormMissingFields.join(', ')}</span>
                ) : null}
                <button
                  type="button"
                  onClick={saveBidAndOpenCounts}
                  disabled={!bidFormCanSubmit || savingBid || loggingContact || autosave?.closeFlushState === 'saving'}
                  title={loggingContact ? 'Finish or cancel the contact you’re logging first' : !bidFormCanSubmit ? `Required: ${bidFormMissingFields.join(', ')}` : autosave ? 'Saves anything still pending, closes the window, and opens Counts on this bid' : undefined}
                  style={{ padding: '0.5rem 1rem', background: 'var(--bg-muted)', color: 'var(--text-strong)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer' }}
                >
                  {footerLabels.openCounts}
                </button>
                {footerLabels.primary ? (
                  <button type="submit" disabled={!bidFormCanSubmit || savingBid || loggingContact} title={loggingContact ? 'Finish or cancel the contact you’re logging first' : !bidFormCanSubmit ? `Required: ${bidFormMissingFields.join(', ')}` : undefined} style={{ padding: '0.5rem 1rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }}>
                    {savingBid ? 'Saving…' : footerLabels.primary}
                  </button>
                ) : null}
              </div>
              {autosave && autosave.closeFlushState !== 'idle' ? (
                // Close guard (v2.3130): a ✕ inside the debounce window flushes first; a failed flush keeps the window open.
                <div
                  role="alert"
                  style={{
                    position: 'sticky',
                    bottom: 0,
                    zIndex: 6,
                    margin: '0 -2rem -2rem',
                    padding: '0.6rem 2rem',
                    background: autosave.closeFlushState === 'error' ? 'var(--bg-red-tint)' : 'var(--bg-muted)',
                    borderTop: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.6rem',
                    flexWrap: 'wrap',
                    fontSize: '0.8rem',
                    color: autosave.closeFlushState === 'error' ? 'var(--text-red-700)' : 'var(--text-muted)',
                  }}
                >
                  {autosave.closeFlushState === 'saving' ? (
                    <span>Saving your latest changes…</span>
                  ) : (
                    <>
                      <span style={{ flex: 1 }}>Couldn’t save your latest changes — the window stays open so nothing is lost.</span>
                      <button type="button" onClick={autosave.retryClose} style={{ padding: '0.3rem 0.7rem', background: '#2563eb', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontFamily: 'inherit' }}>
                        Retry
                      </button>
                      <button type="button" onClick={autosave.keepEditing} style={{ padding: '0.3rem 0.7rem', background: 'var(--surface)', color: 'var(--text-700)', border: '1px solid var(--border-strong)', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontFamily: 'inherit' }}>
                        Keep editing
                      </button>
                      <button type="button" onClick={autosave.closeWithoutSaving} style={{ padding: '0.3rem 0.7rem', background: 'transparent', color: 'var(--text-red-700)', border: '1px solid var(--border-red)', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontFamily: 'inherit' }}>
                        Close without saving
                      </button>
                    </>
                  )}
                </div>
              ) : null}
            </form>
          </div>

          {serviceTypeSwitchOpen ? (
            <div
              role="presentation"
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 1002,
                paddingTop: 'var(--app-top-chrome, 0px)',
              }}
              onClick={(e) => {
                if (e.target === e.currentTarget) setServiceTypeSwitchOpen(false)
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="bid-service-type-switch-title"
                style={{
                  background: 'var(--surface)',
                  padding: '1.25rem 1.5rem',
                  borderRadius: 8,
                  maxWidth: '420px',
                  width: '90%',
                  maxHeight: 'min(85vh, 100%)',
                  overflow: 'auto',
                  boxShadow: '0 10px 40px rgba(0,0,0,0.2)',
                }}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <h2 id="bid-service-type-switch-title" style={{ margin: 0, fontSize: '1.05rem' }}>
                    Copy Bid
                  </h2>
                  <button
                    type="button"
                    onClick={() => setServiceTypeSwitchOpen(false)}
                    style={{
                      padding: '0.25rem 0.5rem',
                      background: 'var(--bg-muted)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 4,
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    Close
                  </button>
                </div>
                <p style={{ margin: '0 0 1rem 0', fontSize: '0.8125rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  You can open a bid this customer already has for this project. You can copy this bid into another trade, or duplicate it in this trade. A copy takes the counts, the takeoff, the labor and this bid’s own prices. A bid with versions copies the version you are on.
                </p>
                {!editingBid ? (
                  <p style={{ margin: '0 0 1rem 0', fontSize: '0.8125rem', color: 'var(--text-amber-700)' }}>
                    Save the bid first to enable <strong>Copy to new … bid</strong>.
                  </p>
                ) : null}
                {selectedServiceType ? (
                  <div
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                      padding: '0.65rem 0.75rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.5rem',
                      marginBottom: '0.75rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          padding: '0.1rem 0.35rem',
                          fontSize: '0.6875rem',
                          fontWeight: 500,
                          borderRadius: 4,
                          ...serviceTypePillStyle(selectedServiceType),
                        }}
                      >
                        {serviceTypePillTag ? `[${serviceTypePillTag.tag}]` : selectedServiceType.name}
                      </span>
                      <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>{selectedServiceType.name} (this bid’s trade)</span>
                    </div>
                    <button
                      type="button"
                      disabled={!editingBid || !onDuplicateBidToServiceType || duplicatingToServiceTypeId === selectedServiceType.id || savingBid}
                      title={!editingBid ? 'Save this bid first' : undefined}
                      onClick={async () => {
                        if (!onDuplicateBidToServiceType || !editingBid) return
                        setDuplicatingToServiceTypeId(selectedServiceType.id)
                        try {
                          await onDuplicateBidToServiceType(selectedServiceType.id)
                          setServiceTypeSwitchOpen(false)
                        } finally {
                          setDuplicatingToServiceTypeId(null)
                        }
                      }}
                      style={{
                        padding: '0.4rem 0.75rem',
                        fontSize: '0.8125rem',
                        alignSelf: 'flex-start',
                        background: !editingBid || !onDuplicateBidToServiceType ? 'var(--bg-200)' : '#2563eb',
                        color: !editingBid || !onDuplicateBidToServiceType ? 'var(--text-muted)' : 'white',
                        border: 'none',
                        borderRadius: 4,
                        cursor: !editingBid || !onDuplicateBidToServiceType ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {duplicatingToServiceTypeId === selectedServiceType.id
                        ? 'Duplicating…'
                        : `Duplicate this ${selectedServiceType.name} bid`}
                    </button>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-faint)' }}>
                      Makes a copy in this trade named “{'{project}'} (copy)”. A bid with versions copies the version you are on.
                    </span>
                  </div>
                ) : null}
                {otherServiceTypes.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }}>No other service types are available for your account.</p>
                ) : (
                  <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {otherServiceTypes.map((st) => {
                      const tag = getBidServiceTypeTag(st.name)
                      const labelShort = tag ? `[${tag.tag}]` : st.name
                      const siblings = serviceTypeSwitchSiblings[st.id] ?? []
                      const dupBusy = duplicatingToServiceTypeId === st.id
                      return (
                        <li
                          key={st.id}
                          style={{
                            border: '1px solid var(--border)',
                            borderRadius: 6,
                            padding: '0.65rem 0.75rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.5rem',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <span
                              style={{
                                padding: '0.1rem 0.35rem',
                                fontSize: '0.6875rem',
                                fontWeight: 500,
                                borderRadius: 4,
                                ...serviceTypePillStyle(st),
                              }}
                            >
                              {labelShort}
                            </span>
                            <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>{st.name}</span>
                          </div>
                          {siblings.length > 0 ? (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
                              {siblings.map((sib) => (
                                <button
                                  key={sib.id}
                                  type="button"
                                  onClick={() => {
                                    onOpenExistingBidFromServiceTypeSwitch?.(sib.id)
                                    setServiceTypeSwitchOpen(false)
                                  }}
                                  disabled={!onOpenExistingBidFromServiceTypeSwitch}
                                  style={{
                                    padding: '0.35rem 0.65rem',
                                    fontSize: '0.8125rem',
                                    background: 'var(--bg-blue-tint)',
                                    border: '1px solid #3b82f6',
                                    color: 'var(--text-blue-700)',
                                    borderRadius: 4,
                                    cursor: onOpenExistingBidFromServiceTypeSwitch ? 'pointer' : 'not-allowed',
                                  }}
                                >
                                  Open B{sib.bid_number?.trim() || '—'}
                                </button>
                              ))}
                            </div>
                          ) : null}
                          <button
                            type="button"
                            disabled={!editingBid || !onDuplicateBidToServiceType || dupBusy || savingBid}
                            title={!editingBid ? 'Save this bid first' : undefined}
                            onClick={async () => {
                              if (!onDuplicateBidToServiceType || !editingBid) return
                              setDuplicatingToServiceTypeId(st.id)
                              try {
                                await onDuplicateBidToServiceType(st.id)
                                setServiceTypeSwitchOpen(false)
                              } finally {
                                setDuplicatingToServiceTypeId(null)
                              }
                            }}
                            style={{
                              padding: '0.4rem 0.75rem',
                              fontSize: '0.8125rem',
                              alignSelf: 'flex-start',
                              background: !editingBid || !onDuplicateBidToServiceType ? 'var(--bg-200)' : '#2563eb',
                              color: !editingBid || !onDuplicateBidToServiceType ? 'var(--text-muted)' : 'white',
                              border: 'none',
                              borderRadius: 4,
                              cursor: !editingBid || !onDuplicateBidToServiceType ? 'not-allowed' : 'pointer',
                            }}
                          >
                            {dupBusy ? 'Copying…' : `Copy to new ${st.name} bid`}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </div>
          ) : null}
        </div>

  )
}
