import { reviewLienOwner } from '../../lib/jobs/lienOwnerReviewIo'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { SIGNER_PHONE_FILL_WORDS } from '../../lib/jobs/lienSigner'
import { AFFIDAVIT_PILE_WORDS, buildPlaybookGridRow, playbookGridHtml, PLAYBOOK_GRID_COLUMNS, type PlaybookGridRow } from '../../lib/jobs/lienOwnerCall'
import { parsePaymentBond } from '../../lib/jobs/lienDeskRetainage'
import { printAndFile } from '../../lib/sent/sentCopiesIo'
import { supabase } from '../../lib/supabase'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import { useToastContext } from '../../contexts/ToastContext'
import { useIsMobile } from '../../hooks/useIsMobile'
import { ModalFullScreenButton, useModalFullScreen } from '../ModalFullScreenToggle'
import { useGcOnNoticeData, type GcOnNoticeData } from '../../hooks/useGcOnNoticeData'
import { useZzTestJobsHidden } from '../../lib/jobs/zzTestJobSwitch'
import { useLienJobSuppliers } from '../../hooks/useLienJobSuppliers'
import { lienSupplierLetterParagraphFor } from '../../lib/jobs/lienJobSuppliers'
import { legalRpc } from '../../hooks/useLegalMatters'
import { canSendLienOnWord, isLienLeader, isLienOffice, type LienDeskEntry } from '../../lib/jobs/lienDesk'
import { lienStandInWords } from '../../lib/jobs/lienBillMonths'
import {
  GC_NOTICE_REASONS,
  daysUntil,
  defaultGcNoticeCoverLetter,
  gcNoticeBatchReason,
  gcNoticeFooterWords,
  gcNoticeMonthWords,
  gcNoticeReasonLabel,
  type GcNoticeJob,
  type GcNoticeReasonKey,
  COVER_LETTER_KINDS,
  coverLetterKindFor,
  gcNoticeFormClaim,
  gcNoticeSavedRun,
  type CoverLetterKind,
} from '../../lib/jobs/gcOnNotice'
import { closePaidLienDeskItems, markLienDeskItemsPrinted, takeBackLienDeskItems, saveLienDeskDraft, sendLienDeskItemOnWord, setCustomerLienNoticePolicy, submitLienDeskItem, undoLienDeskApprovals } from '../../lib/jobs/lienDeskIo'
import { signLienDeskItem } from '../../lib/jobs/lienDeskSignIo'
import { useLienDeskSignatureInks } from '../../hooks/useLienDeskSignatureInks'
import { leaderPresent, type LienWordChannel } from '../../lib/jobs/lienWord'
import { LienWordRecordRow } from './LienWordRecordRow'
import { buildLienNoticeFieldsForJob, DEFAULT_CLAIMANT_NAME, homesteadStatementApplies } from '../../lib/jobs/lienNoticeDraft'
import { claimDeltaWords, correctionSetWords } from '../../lib/jobs/lienClaimCorrection'
import { lookLienClaimCorrection } from '../../lib/jobs/lienClaimCorrectionIo'
import { getBillingStripeModePref } from '../../lib/billingStripeModePref'
import { buildLienDeskRun } from '../../lib/jobs/lienDeskRun'
import { eligibleForUseAll, propertyKey, readsAs, type OwnerToConfirmRow } from '../../lib/jobs/ownerConfirm'
import { confirmOwnerForProperty } from '../../lib/jobs/ownerConfirmWrite'
import { cachedLookupPropertyRecord, getCachedPropertyLookup } from '../../lib/customers/propertyLookupCache'
import { propertyLookupErrorMessage, type PropertyLookupOutcome } from '../../lib/customers/propertyLookupClient'
import { parcelProvenanceLine, titleCaseUpperWords } from '../../lib/customers/propertyRecord'
import { txCountyCadPropertyUrl, txCountyCadSearchUrl } from '../../lib/txCountyLookup'
import { openInExternalBrowser } from '../../lib/openInExternalBrowser'
import { effectiveJobLedgerNumber } from '../../lib/ledgerDisplayPrefixes'
import { formatUsdNoCents } from '../../lib/jobs/jobFormatting'
import { workMonthShort } from '../../lib/jobs/forecastWorkMonths'
import { formatYmdMonthDay } from '../../lib/jobs/billedExpectedPay'
import { demandDate } from '../../lib/jobsDocuments/demandLetter'
import { CUSTOMER_PAYMENT_TERMS } from '../../lib/customerPaymentTerms'
import type { PhysicalInvoiceIssuer } from '../../lib/physicalInvoiceIssuer'
import {
  buildGcNoticeSteps,
  countGcNoticeChanges,
  daysLeftWords,
  gcNoticeChanges,
  gcNoticeClaimTotals,
  gcNoticeNextWindow,
  gcNoticeOwnersSettled,
  sortOwnerRowsAttentionFirst,
  splitNoticeMonths,
  type GcNoticeStepKey,
} from '../../lib/jobs/gcOnNoticeSteps'
import { jobsSharingProperty, normalizePropertyKind, propertyKindWords, sharedPropertyWords, type PropertyKind } from '../../lib/jobs/propertyKind'
import { savePropertyKind } from '../../lib/jobs/propertyKindWrite'
import LienDeskRunModal from './LienDeskRunModal'
import PropertyKindSwitch from './PropertyKindSwitch'
import GcNoticePreviewModal, { type GcNoticePreviewEntry } from './GcNoticePreviewModal'
import { gcNoticePreviewableJobs } from '../../lib/jobs/gcNoticePreview'
import { GcNoticeStepBar, GcNoticeStepPill, GcNoticeStepSection } from './GcNoticeStepShell'
import { useGcNoticeStepSpy } from '../../hooks/useGcNoticeStepSpy'
import GcNoticeJobsBand from './GcNoticeJobsBand'
import { shareBillsWithOwnersOfJobs, unshareBillsTurnedOn } from '../../lib/jobs/ownerBillShareIo'
import { gcRunReceiptHasUndo, gcRunUndoMessage, gcRunUndoStripWords, type GcRunReceipt, type GcRunTermsBefore } from '../../lib/jobs/gcNoticeRunUndo'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { EmptyState } from '../EmptyState'

/**
 * Put a GC on notice (v2.3470, PR 1 of `to-dos/gc-on-notice/`).
 *
 * One modal, the GC already picked, in the order the work goes: the owners
 * (the app looked every property up on the appraisal roll — Use all found,
 * a miss gets the door), what each notice claims (every unnoticed month, a
 * closed window named as information, an unbilled job's contract balance
 * said out loud), then the decision once — a reason kept on every notice's
 * record, the GC's standing rule, its payment terms, the Legal desk matter —
 * and **Approve all N** (master / dev) or **The leader said to send them**
 * (office, with the note) → N approved desk items → the run. The office can
 * also send the whole set to the leader. The cover letter is PR 2.
 *
 * The page is long on a real GC, so the four steps are made hard to lose
 * (v2.3665): a step bar pinned to the top of the scroll with each step's live
 * status, numbered step sections on a connecting line, a brief that says the
 * money once, Step 1 folded when every owner is on the job, and the claims
 * table giving its color to the windows still open. The statuses and totals
 * come from `gcOnNoticeSteps`; the shell is `GcNoticeStepShell`.
 */
export type GcOnNoticeModalProps = {
  open: boolean
  gcId: string | null
  onClose: () => void
  todayYmd: string
  authRole: string | null
  authUserId: string | null
  authName: string
  issuer: PhysicalInvoiceIssuer | null
  signerNameFor: (masterUserId: string | null) => string
  /** The signer's own phone for `{{phone}}` (v2.3753) — the letterhead's when he has none. */
  signerPhoneFor?: (masterUserId: string | null) => string
  /**
   * "Find the owner ›" / "link a property ›" — Edit Job, opened on its Property record row when `focus` says so.
   * The jobs band (v2.3819) adds the doors its chips name: 'status' (the stepper), 'pct' (% done, on Bill), 'bill' (Bill), 'line-items' (Bill → ① Line Items).
   */
  onOpenEditJob: (jobId: string, focus?: 'property-record' | 'gc' | 'lien-contract' | 'status' | 'pct' | 'bill' | 'line-items') => void
  /** The jobs band's row → the Job window on its Job tab (v2.3819). Without it a row opens the bill's line items. */
  onOpenJob?: (jobId: string) => void
  /** After any write — the desk and the board re-read. */
  onChanged: () => void
  /** Bumped by the owner of the Job window each time a job opened from this run is saved: the band and the steps re-read. */
  rereadKey?: number
}

const chip = (bg: string, fg: string): CSSProperties => ({ display: 'inline-block', padding: '0 6px', borderRadius: 5, fontSize: '0.68rem', fontWeight: 600, lineHeight: '18px', whiteSpace: 'nowrap', background: bg, color: fg, verticalAlign: 'middle' })
/** Filled buttons carry a white label, so the fill is a literal that holds in both themes — the `--text-*` tokens go pale in dark mode (v2.3656 on the desk). */
const FILL = { primary: '#2563eb', green: '#166534', amber: '#92400e' } as const
const btn = (kind: 'primary' | 'green' | 'amber' | 'plain' = 'plain', disabled = false): CSSProperties => ({
  padding: '5px 10px',
  borderRadius: 7,
  border: `1px solid ${kind === 'plain' ? 'var(--border-strong)' : 'transparent'}`,
  background: kind === 'plain' ? 'var(--surface)' : FILL[kind],
  color: kind === 'plain' ? 'var(--text-700)' : '#fff',
  fontSize: '0.8125rem',
  fontWeight: 600,
  cursor: disabled ? 'default' : 'pointer',
  opacity: disabled ? 0.55 : 1,
  whiteSpace: 'nowrap',
})
/** The footer's buttons are the window's decision — a size up from the row buttons. */
const footBtn = (kind: 'primary' | 'green' | 'plain' = 'plain', disabled = false): CSSProperties => ({ ...btn(kind, disabled), padding: '8px 14px', borderRadius: 8, fontSize: '0.84rem', fontWeight: 700 })
/** Not yet billed, on the brief's split bar (saturated, literal in both themes). */
const UNBILLED_FILL = '#d97706'
const swatch: CSSProperties = { display: 'inline-block', width: 8, height: 8, borderRadius: 2, marginRight: 5 }
const card: CSSProperties = { border: '1px solid var(--border)', borderRadius: 9, background: 'var(--surface)', overflow: 'hidden' }
const th: CSSProperties = { textAlign: 'left', fontSize: '0.69rem', fontWeight: 600, color: 'var(--text-muted)', padding: '7px 12px', background: 'var(--bg-subtle)', whiteSpace: 'nowrap' }
const td: CSSProperties = { padding: '9px 12px', borderTop: '1px solid var(--border)', verticalAlign: 'top', fontSize: '0.8125rem' }
const totalTd: CSSProperties = { ...td, background: 'var(--bg-subtle)', fontWeight: 700 }
const num: CSSProperties = { textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }
const faint: CSSProperties = { fontSize: '0.75rem', color: 'var(--text-muted)' }
const factLabel: CSSProperties = { color: 'var(--text-muted)' }
const fieldLabel: CSSProperties = { fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-700)' }
const fillCode: CSSProperties = { fontSize: '0.72rem', background: 'var(--bg-muted)', padding: '1px 5px', borderRadius: 4 }
const linkBtn: CSSProperties = { background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontSize: '0.75rem', color: 'var(--text-link)', fontWeight: 600 }
/** A window still open carries the color; one closing within a week goes red; "None open" is quiet. Closed months are a plain column. */
const openMonthChip = (tone: 'open' | 'soon' | 'none'): CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'baseline',
  gap: 5,
  padding: '2px 9px',
  borderRadius: 6,
  fontSize: '0.75rem',
  fontWeight: 600,
  whiteSpace: 'nowrap',
  background: tone === 'soon' ? 'var(--bg-red-tint)' : tone === 'none' ? 'var(--bg-muted)' : 'var(--bg-blue-tint)',
  color: tone === 'soon' ? 'var(--text-red-600)' : tone === 'none' ? 'var(--text-700)' : 'var(--text-blue-700)',
})
// All five steps (v2.4571): the grid was left out, so its pill never lit while scrolling.
const STEP_KEYS: ReadonlyArray<GcNoticeStepKey> = ['owners', 'claims', 'letter', 'decision', 'grid']

type Tick = { rule: boolean; terms: boolean; legal: boolean; owners: boolean }

function jobLabel(d: GcOnNoticeData, jobId: string): string {
  const j = d.desk.jobsById[jobId]
  const n = j ? effectiveJobLedgerNumber(j.hcp_number, j.click_number) || '—' : '—'
  const name = (j?.job_name ?? '').trim()
  return name ? `${n} · ${name}` : n
}

function statusWords(j: GcNoticeJob): string {
  const months = `${j.months.length} mo`
  return j.isBilled ? `Billed · ${months} · ${formatUsdNoCents(j.claimAmount)} open` : `${j.jobStatus === 'working' ? 'Working' : 'Not billed'} · ${months} · ${formatUsdNoCents(j.claimAmount)} unbilled`
}

function ownerText(l: PropertyLookupOutcome): string {
  if (!l.ok) return ''
  return titleCaseUpperWords(l.proposal.ownerCompany || l.proposal.ownerName)
}

/** The property's kind and homestead flag for the § 53.254(g) statement (v2.3744) — from the saved record; null when the job has none. */
function propertyFactsFor(job: { customer_address_id?: string | null } | undefined, addressesById?: Record<string, { property_kind?: string | null; homestead?: boolean | null }>): { propertyKind: string; homestead: boolean } | null {
  const a = job?.customer_address_id ? addressesById?.[job.customer_address_id] : undefined
  return a ? { propertyKind: (a.property_kind ?? '').trim(), homestead: a.homestead === true } : null
}

export default function GcOnNoticeModal({ open, gcId, onClose, todayYmd, authRole, authUserId, authName, issuer, signerNameFor, signerPhoneFor, onOpenEditJob, onOpenJob, onChanged, rereadKey = 0 }: GcOnNoticeModalProps) {
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  const isMobile = useIsMobile()
  /** v2.4065: the title-bar toggle — the window fills the screen above the app's bottom bar, and remembers the choice. */
  const { fullScreen, toggle: toggleFullScreen, showToggle } = useModalFullScreen('gc-on-notice')
  // What this does: its words open under the title line (they were a <details> on a line of their own until v2.4539).
  const [whatOpen, setWhatOpen] = useState(false)
  /** ZZ test jobs off the run for every role but a dev who shows them (punch list #61, PR 3). */
  const hideZzTestJobs = useZzTestJobsHidden(authRole)
  const { data, loading, refetch } = useGcOnNoticeData(open ? gcId : null, todayYmd, hideZzTestJobs)
  // The supply houses on the run's jobs (v2.4725): the letter's last paragraph names the ones still owed.
  const supplierJobIds = useMemo(() => data?.jobs.map((j) => j.jobId) ?? [], [data])
  const suppliers = useLienJobSuppliers(supplierJobIds, open)
  // The Job window saves on its own clock; its owner says when (the run's data is this window's, not the desk's).
  useEffect(() => {
    if (rereadKey > 0) refetch()
  }, [rereadKey, refetch])
  const leader = isLienLeader(authRole)
  // The drawn signatures' ink by item (v2.5082), for the run's papers.
  const inks = useLienDeskSignatureInks(data?.desk.items ?? null, open)
  const office = isLienOffice(authRole)
  const canWord = canSendLienOnWord(authRole)

  // Step 1: the roll's answer per property, saved rows for the sitting.
  const [lookups, setLookups] = useState<Record<string, PropertyLookupOutcome>>({})
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [busyAll, setBusyAll] = useState<{ done: number; total: number } | null>(null)
  const [typed, setTyped] = useState<Record<string, { name: string; address: string }>>({})
  // Step 4
  const [reason, setReason] = useState<GcNoticeReasonKey>('not_paying_subs')
  const [note, setNote] = useState('')
  const [ticks, setTicks] = useState<Tick>({ rule: true, terms: true, legal: true, owners: true })
  // Step 3 (v2.3482): the letter written once for all; seeded from the GC's name the first time the data lands.
  // Counsel's letters (v2.3745): one per property kind, edited on its own tab; the unresponsive letter replaces all three when the GC is not answering.
  const [letters, setLetters] = useState<Record<CoverLetterKind, string>>({ commercial: '', residential: '', homestead: '' })
  const [unresponsiveLetter, setUnresponsiveLetter] = useState('')
  const [gcUnresponsive, setGcUnresponsive] = useState(false)
  const [letterTab, setLetterTab] = useState<CoverLetterKind>('commercial')
  const [includeLetter, setIncludeLetter] = useState(true)
  const letterSeededFor = useRef<string | null>(null)
  const [wordOpen, setWordOpen] = useState(false)
  const [wordNote, setWordNote] = useState('')
  const [wordChannel, setWordChannel] = useState<LienWordChannel>('phone')
  const [busy, setBusy] = useState(false)
  const [runOpen, setRunOpen] = useState(false)
  const runPendingRef = useRef(false)
  // What the last Approve all changed, kept for this sitting so the run window can offer to undo it (v2.4541).
  const [runReceipt, setRunReceipt] = useState<GcRunReceipt | null>(null)
  const [undoBusy, setUndoBusy] = useState(false)
  const cancelRef = useRef(false)
  // The step bar (v2.3665): which step is in view, and Step 1 folded once every owner is on the job (null — the app decides).
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [ownersOpenChoice, setOwnersOpenChoice] = useState<boolean | null>(null)
  // Step 2's kind switch (v2.3667): the job whose answered kind is being changed, and the property being saved.
  const [kindEditing, setKindEditing] = useState<string | null>(null)
  const [kindBusy, setKindBusy] = useState<string | null>(null)
  // Reading a notice before approving it (v2.3668): which previewable row is open, and the month that was clicked.
  const [preview, setPreview] = useState<{ index: number; month: string | null } | null>(null)
  const [currentStep, jumpToStep] = useGcNoticeStepSpy(scrollRef, STEP_KEYS, open && !!data && data.jobs.length > 0)

  // Properties that still need an owner: group the missing rows by address and look them up.
  const missingByProperty = useMemo(() => {
    if (!data) return [] as { key: string; address: string; jobs: OwnerToConfirmRow[] }[]
    const map = new Map<string, { key: string; address: string; jobs: OwnerToConfirmRow[] }>()
    for (const j of data.jobs) {
      if (j.ownerState !== 'missing') continue
      const row = data.ownerRowByJob[j.jobId]
      if (!row) continue
      const key = propertyKey(row.jobAddress)
      const g = map.get(key) ?? { key, address: row.jobAddress, jobs: [] }
      g.jobs.push(row)
      map.set(key, g)
    }
    return [...map.values()]
  }, [data])

  useEffect(() => {
    if (!open) {
      cancelRef.current = true
      return
    }
    cancelRef.current = false
    setLookups({})
    setTyped({})
    setWordOpen(false)
    setRunOpen(false)
    setRunReceipt(null)
    setOwnersOpenChoice(null)
    setKindEditing(null)
    setPreview(null)
    runPendingRef.current = false
    return () => {
      cancelRef.current = true
    }
  }, [open, gcId])

  useEffect(() => {
    if (!open || missingByProperty.length === 0) return
    const seeded: Record<string, PropertyLookupOutcome> = {}
    const todo: typeof missingByProperty = []
    for (const p of missingByProperty) {
      if (!p.address) continue
      const hit = getCachedPropertyLookup(p.address)
      if (hit) seeded[p.key] = hit
      else todo.push(p)
    }
    if (Object.keys(seeded).length) setLookups((prev) => ({ ...prev, ...seeded }))
    if (todo.length === 0) return
    setProgress({ done: 0, total: todo.length })
    void (async () => {
      let done = 0
      for (const p of todo) {
        if (cancelRef.current) return
        const res = await cachedLookupPropertyRecord(p.address)
        if (cancelRef.current) return
        done += 1
        setLookups((prev) => ({ ...prev, [p.key]: res }))
        setProgress({ done, total: todo.length })
      }
      setProgress(null)
    })()
  }, [open, missingByProperty])

  useEffect(() => {
    if (!data?.gc || letterSeededFor.current === data.gc.id) return
    letterSeededFor.current = data.gc.id
    const claimantName = (issuer?.companyName ?? '').trim() || DEFAULT_CLAIMANT_NAME
    setLetters({
      commercial: defaultGcNoticeCoverLetter({ gcName: data.gc.name, claimantName, kind: 'commercial' }),
      residential: defaultGcNoticeCoverLetter({ gcName: data.gc.name, claimantName, kind: 'residential' }),
      homestead: defaultGcNoticeCoverLetter({ gcName: data.gc.name, claimantName, kind: 'homestead' }),
    })
    setUnresponsiveLetter(defaultGcNoticeCoverLetter({ gcName: data.gc.name, claimantName, gcUnresponsive: true }))
    // Notices already sent to the leader from this window (v2.4571): open on what the office saved, not on the defaults,
    // so Approve all does not write the defaults over the office's letter, reason and note.
    const saved = gcNoticeSavedRun(data.jobs, (jobId) => coverLetterKindFor(propertyFactsFor(data.desk.jobsById[jobId], data.desk.addressesById)))
    if (saved) {
      if (saved.reason) {
        setReason(saved.reason)
        setNote(saved.note)
      }
      setIncludeLetter(saved.includeLetter)
      if (saved.includeLetter) setLetters((cur) => ({ ...cur, ...saved.letters }))
    }
  }, [data, issuer])

  /** Which of counsel's letters a job gets: the unresponsive letter for every job while the tick is on, else its property's kind. */
  const letterKindFor = (job: { customer_address_id?: string | null } | undefined): CoverLetterKind => coverLetterKindFor(propertyFactsFor(job, data?.desk.addressesById))
  const letterFor = (job: { customer_address_id?: string | null } | undefined): string => (gcUnresponsive ? unresponsiveLetter : letters[letterKindFor(job)])
  const kindsInRun = useMemo(() => {
    const present = new Set<CoverLetterKind>()
    for (const j of data?.jobs ?? []) if (j.readiness === 'ready') present.add(coverLetterKindFor(propertyFactsFor(data?.desk.jobsById[j.jobId], data?.desk.addressesById)))
    return COVER_LETTER_KINDS.filter((k) => present.has(k.key))
  }, [data])
  useEffect(() => {
    if (kindsInRun.length && !kindsInRun.some((k) => k.key === letterTab)) setLetterTab(kindsInRun[0]!.key)
  }, [kindsInRun, letterTab])
  const activeLetter = gcUnresponsive ? unresponsiveLetter : letters[letterTab]
  const setActiveLetter = (text: string) => (gcUnresponsive ? setUnresponsiveLetter(text) : setLetters((prev) => ({ ...prev, [letterTab]: text })))
  const anyLetterEmpty = gcUnresponsive ? !unresponsiveLetter.trim() : kindsInRun.some((k) => !letters[k.key].trim())

  // The run opens once the re-read after Approve all has landed.
  useEffect(() => {
    if (!runPendingRef.current || loading || !data) return
    runPendingRef.current = false
    setRunOpen(true)
  }, [loading, data])

  if (!open) return null

  const gc = data?.gc ?? null
  const gcName = gc?.name || 'this GC'
  const s = data?.summary ?? null

  const foundOnRoll = missingByProperty.filter((p) => {
    const l = lookups[p.key]
    return l?.ok && l.proposal.found && eligibleForUseAll(readsAs(p.jobs[0]!, l.parcel))
  })
  const foundJobs = foundOnRoll.reduce((n, p) => n + p.jobs.length, 0)

  async function saveProperty(p: { key: string; address: string; jobs: OwnerToConfirmRow[] }): Promise<boolean> {
    const l = lookups[p.key]
    if (!l?.ok || !l.proposal.found) return false
    try {
      await confirmOwnerForProperty({ address: p.address, jobs: p.jobs, source: { kind: 'proposal', proposal: l.proposal }, userId: authUserId })
      return true
    } catch (e) {
      showToast(`Could not save the owner on ${p.address}: ${formatErrorMessage(e, 'write failed')}`, 'error')
      return false
    }
  }
  async function takeOneFound(p: { key: string; address: string; jobs: OwnerToConfirmRow[] }) {
    if (busyKey || busyAll) return
    setBusyKey(p.key)
    const ok = await saveProperty(p)
    setBusyKey(null)
    if (ok) {
      showToast(`Owner of record saved on ${p.address} — ${p.jobs.length} job${p.jobs.length === 1 ? '' : 's'} covered`, 'success')
      refetch()
      onChanged()
    }
  }
  async function takeAllFound() {
    if (busyKey || busyAll || foundOnRoll.length === 0) return
    const list = [...foundOnRoll]
    setBusyAll({ done: 0, total: list.length })
    let okCount = 0
    for (let i = 0; i < list.length; i++) {
      if (await saveProperty(list[i]!)) okCount += 1
      setBusyAll({ done: i + 1, total: list.length })
    }
    setBusyAll(null)
    if (okCount > 0) {
      showToast(`Owner of record saved on ${okCount} propert${okCount === 1 ? 'y' : 'ies'}`, 'success')
      refetch()
      onChanged()
    }
  }
  async function saveTyped(p: { key: string; address: string; jobs: OwnerToConfirmRow[] }) {
    const t = typed[p.key]
    if (!t || !t.name.trim() || !t.address.trim() || busyKey || busyAll) return
    setBusyKey(p.key)
    try {
      await confirmOwnerForProperty({
        address: p.address,
        jobs: p.jobs,
        source: {
          kind: 'record',
          record: { county: '', legal_description: '', property_kind: '', homestead: false, owner_mode: 'building_owner', owner_name: '', owner_company: t.name.trim(), owner_mailing_address: t.address.trim(), parcel_source: '', parcel_tax_year: '', parcel_id: '', parcel_looked_up_at: '' } as never,
        },
        userId: authUserId,
      })
      showToast(`Owner of record saved on ${p.address}`, 'success')
      refetch()
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not save the owner'), 'error')
    } finally {
      setBusyKey(null)
    }
  }
  async function confirmUnconfirmed(j: GcNoticeJob) {
    const job = data?.desk.jobsById[j.jobId]
    if (!job?.customer_address_id || busyKey) return
    setBusyKey(j.jobId)
    try {
      if (!await reviewLienOwner(j.jobId, confirmDialog)) return
      refetch()
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not confirm the owner'), 'error')
    } finally {
      setBusyKey(null)
    }
  }

  /** The kind lives on the saved property, so every job at the address follows; the re-read brings the new § 53.056 dates. */
  async function pickPropertyKind(j: GcNoticeJob, kind: PropertyKind) {
    const addressId = data?.desk.jobsById[j.jobId]?.customer_address_id
    if (!addressId || kindBusy) return
    setKindBusy(addressId)
    try {
      await savePropertyKind(addressId, kind)
      setKindEditing(null)
      refetch()
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not save the property kind'), 'error')
    } finally {
      setKindBusy(null)
    }
  }

  const batchReason = gcNoticeBatchReason(reason, note)

  /** Steps 1–2 → N desk items with the same reason, then the approval the role allows, then the ticks. */
  async function approveAll(mode: 'leader' | 'word' | 'to_leader') {
    if (!data || !gc || busy) return
    const ready = data.jobs.filter((j) => j.readiness === 'ready')
    if (ready.length === 0) return
    setBusy(true)
    let done = 0
    // The receipt of this click (v2.4541): filled as each write lands, so a click that stops halfway can still be undone.
    const receipt: GcRunReceipt = { gcId: gc.id, gcName: gc.name, itemIds: [], rule: null, terms: null, owners: null, legal: null }
    try {
      for (const j of ready) {
        const job = data.desk.jobsById[j.jobId]
        // The whole balance, every month (the owner, 2026-09-25 — counsel's timely-only reading is back with counsel); the claim
        // set by hand (v2.3684) is inside j's figures already. gcNoticeFormClaim is the preview's too (v2.3818).
        const form = gcNoticeFormClaim(j)
        const months = form.months
        const jobLetter = letterFor(job)
        const fields = {
          notice: buildLienNoticeFieldsForJob({
            jobName: job?.job_name,
            jobAddress: job?.job_address,
            homesteadStatement: homesteadStatementApplies(propertyFactsFor(job, data.desk.addressesById)),
            originalContractorName: gc.name,
            openBalance: form.openBalance,
            claimSplit: form.claimSplit || undefined,
            contactPerson: signerNameFor(job?.master_user_id ?? null),
            issuer,
            todayYmd,
            retainageHeld: job?.lien_retainage_held ?? null,
            serviceTypeName: job?.service_type?.name,
          }),
          gcEmail: gc.email,
          batchReason,
          // The month is the job's creation month, not clock hours (v2.3747): the record says where the date came from.
          ...(j.datedFromCreation ? { monthsDatedFromCreation: true as const } : {}),
          ...(includeLetter && jobLetter.trim() ? { coverLetter: jobLetter.trim() } : {}),
        }
        // Counsel's letter everywhere (v2.3828): unticked means the form alone — there is no standard note any more.
        const id = await saveLienDeskDraft({ itemId: j.item?.id ?? null, jobId: j.jobId, months, fields, coverNote: includeLetter && jobLetter.trim().length > 0, userId: authUserId })
        receipt.itemIds.push(id)
        // A claim over the app's balance goes to the leader whatever the mode: never a remembered word (v2.3682's gate, kept here) —
        // but a leader standing at the desk or typing it in (v2.3813) is the leader deciding it.
        // Sign and approve (v2.5082): one press under the leader's own sign-in places his name on every notice in the batch, each its own record.
        if (mode === 'leader') {
          const signed = await signLienDeskItem({ itemId: id, fields, signer: { userId: authUserId, printedName: authName }, payload: { mode: 'type' }, onDevice: null, approve: true })
          if (!signed.ok) throw new Error(signed.message)
        }
        else if (mode === 'word' && (!j.claimOver || leaderPresent(wordChannel))) await sendLienDeskItemOnWord(id, { note: wordNote, channel: wordChannel })
        else await submitLienDeskItem(id, { status: 'awaiting_approval', reason: j.claimOver ? 'claim_by_hand' : data.gcHasPriorNotice ? 'no_rule' : 'first_notice' })
        // Approving the run is a person looking at every claim: a carried correction counts as looked at.
        if (data.desk.claimCorrectionsByJob[j.jobId]?.carry) await lookLienClaimCorrection(j.jobId, authName).catch(() => undefined)
        done += 1
      }
      if (mode !== 'to_leader') {
        const consequences: string[] = []
        if (ticks.rule && gc.policy !== 'send') {
          await setCustomerLienNoticePolicy(gc.id, 'send', batchReason)
          receipt.rule = { from: gc.policy === 'hold' ? 'hold' : 'ask' }
          consequences.push('standing rule → send without asking')
        }
        if (ticks.terms && data.gcTerms !== 'winding_down') {
          // The terms as they stand, read before they change: an undo puts back exactly these.
          const before = (await withSupabaseRetry(
            () => supabase.from('customers').select('payment_terms, payment_terms_note, payment_terms_set_by, payment_terms_set_at').eq('id', gc.id).maybeSingle(),
            'GC on notice: payment terms before',
          )) as unknown as GcRunTermsBefore | null
          await withSupabaseRetry(
            () => supabase.from('customers').update({ payment_terms: 'winding_down', payment_terms_note: batchReason, payment_terms_set_by: authUserId, payment_terms_set_at: new Date().toISOString() } as never).eq('id', gc.id),
            'GC on notice: payment terms',
          )
          if (before) receipt.terms = { before, fromLabel: termsLabel || 'what they were' }
          consequences.push('terms → Winding down')
        }
        if (ticks.legal) {
          const jobIds = [...new Set([...data.legalMatterJobIds, ...data.jobs.map((j) => j.jobId)])]
          const err = await legalRpc('legal_matter_save_review', { p_payer_key: `c:${gc.id}`, p_customer_id: gc.id, p_payer_name: gc.name, p_job_ids: jobIds })
          if (err) showToast(`The Legal desk matter could not be saved: ${err}`, 'error')
          else {
            receipt.legal = { jobs: jobIds.length }
            consequences.push(`Legal desk matter · ${jobIds.length} jobs`)
          }
        }
        // The fourth tick (v2.3826): every owner in the run sees their property's bills on their portal.
        if (ticks.owners && changes.some((c) => c.key === 'owners')) {
          try {
            const share = await shareBillsWithOwnersOfJobs(ready.map((j) => j.jobId))
            const n = share.owners
            receipt.owners = { turnedOn: share.turnedOn }
            if (n > 0) consequences.push(`${n} owner${n === 1 ? '' : 's'} see their property's bills`)
          } catch (e) {
            showToast(`The owners' portals could not be updated: ${formatErrorMessage(e)}`, 'error')
          }
        }
        showToast(`${done} notice${done === 1 ? '' : 's'} approved for ${gc.name}${consequences.length ? ` · ${consequences.join(' · ')}` : ''}. The run is next.`, 'success')
        setRunReceipt(receipt)
        runPendingRef.current = true
      } else {
        showToast(`${done} notice${done === 1 ? '' : 's'} sent to the leader for ${gc.name}.`, 'success')
      }
      setWordOpen(false)
      refetch()
      onChanged()
    } catch (e) {
      showToast(formatErrorMessage(e, `Stopped after ${done} of ${ready.length}`), 'error')
      // What did land can still be undone from the run window.
      if (mode !== 'to_leader' && receipt.itemIds.length > 0) setRunReceipt(receipt)
      refetch()
      onChanged()
    } finally {
      setBusy(false)
    }
  }

  /** Undo the last Approve all (v2.4541): asks first, naming what goes back and what stays, then takes back what the receipt holds. */
  async function undoRun() {
    if (!gcRunReceiptHasUndo(runReceipt) || undoBusy) return
    const r = runReceipt
    const yes = await confirmDialog({ title: `Undo the approval for ${r.gcName}?`, message: gcRunUndoMessage(r), confirmLabel: 'Undo the approval', cancelLabel: 'Keep the run', danger: true, cancelIsSafe: true })
    if (!yes) return
    setUndoBusy(true)
    const missed: string[] = []
    let back = 0
    try {
      back = await undoLienDeskApprovals(r.itemIds, authUserId)
    } catch (e) {
      missed.push(`the notices (${formatErrorMessage(e, 'not moved')})`)
    }
    if (r.rule) await setCustomerLienNoticePolicy(r.gcId, r.rule.from, 'Undone: the run was approved by mistake').catch(() => missed.push('the standing rule'))
    if (r.terms) {
      await withSupabaseRetry(() => supabase.from('customers').update(r.terms!.before as never).eq('id', r.gcId), 'GC on notice: payment terms back').catch(() => missed.push('the payment terms'))
    }
    if (r.owners) await unshareBillsTurnedOn(r.owners.turnedOn).catch(() => missed.push("the owners' bills"))
    setUndoBusy(false)
    if (missed.length) showToast(`Undo did not finish: ${missed.join(', ')} could not be put back. Nothing else was changed.`, 'error')
    else showToast(`Undone. ${back} ${back === 1 ? 'notice is a draft' : 'notices are drafts'} again for ${r.gcName}.${r.legal ? ' The Legal desk matter stays.' : ''}`, 'success')
    setRunReceipt(null)
    setRunOpen(false)
    refetch()
    onChanged()
  }

  const runEntries: LienDeskEntry[] = data ? data.desk.queue.entries.filter((e) => e.item?.status === 'approved') : []
  const readyCount = s?.ready ?? 0
  const blocked = busy || readyCount === 0 || loading
  const hasRows = !!data && !!s && data.jobs.length > 0

  // What the step bar, the step headers and the claims table read (kernel: gcOnNoticeSteps).
  const termsLabel = CUSTOMER_PAYMENT_TERMS.find((t) => t.key === data?.gcTerms)?.label ?? data?.gcTerms ?? ''
  const changes = data && s ? gcNoticeChanges({ policy: gc?.policy, termsKey: data.gcTerms, termsLabel, legalMatterExists: data.legalMatterExists, legalMatterJobs: data.legalMatterJobIds.length, jobs: s.jobs, publicOwners: s.publicOwners, ownerJobs: data.jobs.filter((j) => j.customerId && j.gcCustomerId && j.customerId !== j.gcCustomerId).length }) : []
  const steps = s
    ? buildGcNoticeSteps({ summary: s, foundOnRoll: foundJobs, foundOwners: foundOnRoll.length, lookingUp: progress != null, claimTotalWords: formatUsdNoCents(s.claimTotal), includeLetter, letterIsEmpty: anyLetterEmpty, reasonLabel: gcNoticeReasonLabel(reason), changes: countGcNoticeChanges(changes, ticks), gridJobs: data?.jobs.length ?? 0, ownersAnswered: (data?.jobs ?? []).filter((j) => data?.desk.ownerCallByJob[j.jobId]).length })
    : []
  const stepOf = (key: GcNoticeStepKey) => steps.find((st) => st.key === key)!
  // The grid (v2.3767): counsel's spreadsheet — one row per job from what the run already knows plus the four facts PRs 1–3 added.
  const gridRows: PlaybookGridRow[] = (() => {
    if (!data) return []
    const fmt = { day: formatYmdMonthDay, month: workMonthShort, money: formatUsdNoCents }
    return data.jobs.map((j) => {
      const job = data.desk.jobsById[j.jobId]
      const facts = propertyFactsFor(job, data.desk.addressesById)
      const kind = normalizePropertyKind(j.propertyKind)
      const county = data.countyByJob[j.jobId] ?? ''
      const split = splitNoticeMonths(j.months)
      const lastMonth = [...j.noticedMonths, ...j.months.map((m) => m.key)].sort().pop() ?? ''
      return buildPlaybookGridRow(
        {
          jobId: j.jobId,
          label: jobLabel(data, j.jobId),
          owner: (data.ownerLineByJob[j.jobId] ?? '').split(' · mail to')[0] ?? '',
          kindWords: `${facts?.homestead ? 'Home' : propertyKindWords(kind)}${county ? ` · ${county}` : ''}`,
          homestead: Boolean(facts?.homestead),
          lastMonth,
          unpaid: j.claimAmount,
          noticedMonths: j.noticedMonths,
          openMonths: split.open.map((m) => ({ key: m.key, deadline: m.deadline })),
          affidavitBy: j.affidavitBy,
          bond: parsePaymentBond(job?.lien_payment_bond),
          retainage: data.desk.retainage.entries.find((r) => r.jobId === j.jobId) ?? null,
          call: data.desk.ownerCallByJob[j.jobId] ?? null,
          letterTwo: data.desk.letterTwoByJob[j.jobId] ?? null,
        },
        fmt,
      )
    })
  })()
  const totals = data ? gcNoticeClaimTotals(data.jobs) : null
  const nextWindow = data ? gcNoticeNextWindow(data.jobs, todayYmd) : null
  const ownersOpen = ownersOpenChoice ?? (s ? !gcNoticeOwnersSettled(s) : true)
  const ownerRows = data ? sortOwnerRowsAttentionFirst(data.jobs) : []
  const ticksLocked = !leader && !canWord
  // One notice per job: the rows a notice is written for, each with what the preview needs to draw its pages.
  const previewEntries: GcNoticePreviewEntry[] = data
    ? gcNoticePreviewableJobs(data.jobs).map((j) => {
        const job = data.desk.jobsById[j.jobId]
        return {
          job: j,
          ownerLine: data.ownerLineByJob[j.jobId] ?? '',
          input: {
            job: j,
            label: jobLabel(data, j.jobId),
            jobNumber: job ? effectiveJobLedgerNumber(job.hcp_number, job.click_number) || '' : '',
            jobName: job?.job_name,
            jobAddress: job?.job_address,
            homesteadStatement: homesteadStatementApplies(propertyFactsFor(job, data.desk.addressesById)),
            letterKind: letterKindFor(job),
            propertyKind: propertyFactsFor(job, data.desk.addressesById)?.propertyKind ?? '',
            phone: signerPhoneFor ? signerPhoneFor(job?.master_user_id ?? null) : (issuer?.phone ?? '').trim(),
            retainageHeld: job?.lien_retainage_held ?? null,
            serviceTypeName: job?.service_type?.name,
            gcName,
            contactPerson: signerNameFor(job?.master_user_id ?? null),
            issuer,
            todayYmd,
            supplyHouses: lienSupplierLetterParagraphFor(suppliers.byJob.get(j.jobId), { propertyKind: propertyFactsFor(job, data.desk.addressesById)?.propertyKind ?? '', todayYmd, payerName: gcName, claim: j.claimAmount }),
          },
        }
      })
    : []
  const openPreview = (jobId: string, month: string | null = null) => {
    const index = previewEntries.findIndex((e) => e.job.jobId === jobId)
    if (index >= 0) setPreview({ index, month })
  }

  // The overlay ends above the Dispatch / Job mode footer (--app-bottom-chrome) so the footer's buttons are never under the bar — as on the desk (v2.3522). The top pads by the status bar (--app-top-chrome), as on the desk.
  return (
    <div role="dialog" aria-modal="true" aria-label="Put a GC on notice" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 'var(--app-bottom-chrome, 0px)', paddingTop: 'var(--app-top-chrome, 0px)', background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 790 }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: fullScreen ? 0 : 10, width: fullScreen ? '100vw' : 'min(1140px, calc(100vw - 2rem))', height: fullScreen ? 'calc(100dvh - var(--app-top-chrome, 0px) - var(--app-bottom-chrome, 0px))' : undefined, maxHeight: fullScreen ? 'calc(100dvh - var(--app-top-chrome, 0px) - var(--app-bottom-chrome, 0px))' : 'calc(100dvh - 2rem - var(--app-top-chrome, 0px) - var(--app-bottom-chrome, 0px))', display: 'grid', gridTemplateRows: 'auto 1fr auto', overflow: 'hidden' }} data-gc-on-notice-panel>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem', padding: '0.85rem 1.25rem 0.7rem', borderBottom: '1px solid var(--border)' }}>
          <div style={{ display: 'grid', gap: '0.25rem', minWidth: 0 }}>
            {/* v2.4539: the notice chip and What this does sit on the title's line; they wrap under it only when the window is narrow. */}
            <div style={{ display: 'flex', gap: '0.3rem 0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', gap: '0.6rem', alignItems: 'center', minWidth: 0 }}>
                <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" style={{ flex: 'none' }}>
                  <path d="M12 3 1.8 20.5h20.4L12 3Z" fill="#f59e0b" />
                  <path d="M12 9.5v5.2" stroke="#1a1a1a" strokeWidth="2" strokeLinecap="round" fill="none" />
                  <circle cx="12" cy="17.6" r="1.15" fill="#1a1a1a" />
                </svg>
                <h2 style={{ margin: 0, fontSize: '1.125rem', letterSpacing: '-0.01em' }}>Put {gcName} on notice</h2>
              </span>
              {data && hasRows ? data.gcHasPriorNotice ? <span style={chip('var(--bg-subtle)', 'var(--text-muted)')}>noticed before</span> : <span style={chip('var(--bg-amber-tint)', 'var(--text-amber-800)')}>first notice we've sent them</span> : null}
              <button
                type="button"
                aria-expanded={whatOpen}
                aria-controls="gc-notice-what-this-does"
                onClick={() => setWhatOpen((o) => !o)}
                style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', font: 'inherit', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-link)', whiteSpace: 'nowrap' }}
              >
                <span aria-hidden>{whatOpen ? '▾' : '▸'}</span> What this does
              </button>
            </div>
            {whatOpen ? (
              <p id="gc-notice-what-this-does" style={{ margin: 0, paddingLeft: 'calc(22px + 0.6rem)', fontSize: '0.78rem', color: 'var(--text-muted)', maxWidth: '82ch' }}>
                Every job with this GC and unpaid work. One § 53.056 notice per job naming every unnoticed month, to the owner of record and to {gcName}, in one run. Once an owner has it, they may withhold what we are owed from any payment to {gcName} and never owe it twice (§ 53.081).
              </p>
            ) : null}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
            {showToggle ? <ModalFullScreenButton fullScreen={fullScreen} onToggle={toggleFullScreen} /> : null}
            <button type="button" onClick={onClose} aria-label="Close" style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '1.25rem', color: 'var(--text-muted)', padding: 4 }}>×</button>
          </div>
        </div>

        <div ref={scrollRef} style={{ overflow: 'auto', minHeight: 0, position: 'relative' }}>
          {loading && !data ? <p style={{ ...faint, margin: 0, padding: '0.9rem 1.25rem' }}>Reading every job with unpaid work under {gcName}…</p> : null}
          {!loading && data && data.jobs.length === 0 ? (
            <EmptyState compact main={`Nothing to send. No job with unpaid work names ${gcName} as its GC.`} />
          ) : null}
          {data && s && totals && hasRows ? (
            <>
              <GcNoticeStepBar steps={steps} current={currentStep} onJump={jumpToStep} compact={isMobile} />
              <div style={{ padding: '1rem 1.25rem 1.5rem', display: 'grid' }}>
                {/* the brief: what is open and what is known, said once */}
                <div data-testid="gc-notice-brief" style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'minmax(260px, 5fr) 7fr', gap: '1rem 1.75rem', paddingBottom: '1.1rem', marginBottom: '1.1rem', borderBottom: '1px solid var(--border)' }}>
                  <div>
                    <div style={faint}>Open with {gcName}, across {s.jobs} job{s.jobs === 1 ? '' : 's'}</div>
                    <div style={{ fontSize: '1.875rem', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>{formatUsdNoCents(s.openOnBills + s.notYetBilled)}</div>
                    {s.openOnBills + s.notYetBilled > 0 ? (
                      <div aria-hidden="true" style={{ display: 'flex', gap: 2, height: 8, borderRadius: 4, overflow: 'hidden', margin: '0.6rem 0 0.4rem' }}>
                        {s.openOnBills > 0 ? <span style={{ flex: s.openOnBills, background: FILL.primary }} /> : null}
                        {s.notYetBilled > 0 ? <span style={{ flex: s.notYetBilled, background: UNBILLED_FILL }} /> : null}
                      </div>
                    ) : null}
                    <div style={{ display: 'flex', gap: '0.25rem 1rem', flexWrap: 'wrap', fontSize: '0.75rem', color: 'var(--text-700)' }}>
                      <span><span aria-hidden="true" style={{ ...swatch, background: FILL.primary }} /><strong>{formatUsdNoCents(s.openOnBills)}</strong> open on bills · {s.billedJobs} job{s.billedJobs === 1 ? '' : 's'}</span>
                      <span><span aria-hidden="true" style={{ ...swatch, background: UNBILLED_FILL }} /><strong>{formatUsdNoCents(s.notYetBilled)}</strong> not yet billed · {s.unbilledJobs} job{s.unbilledJobs === 1 ? '' : 's'} · claims the contract balance</span>
                    </div>
                  </div>
                  <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '0.3rem 0.9rem', fontSize: '0.8125rem', margin: 0, alignContent: 'start' }}>
                    <dt style={factLabel}>Their word</dt>
                    <dd style={{ margin: 0 }}>{data.promise ? <span style={chip('var(--bg-subtle)', 'var(--text-green-800)')}>✓ promised {formatYmdMonthDay(data.promise.promisedYmd)}{data.promise.markedByName ? ` · ${data.promise.markedByName}` : ''}</span> : 'No live promise'}</dd>
                    <dt style={factLabel}>Standing rule</dt>
                    <dd style={{ margin: 0 }}>{gc?.policy === 'send' ? 'Send without asking' : gc?.policy === 'hold' ? 'Hold' : 'Ask each time'}</dd>
                    <dt style={factLabel}>Payment terms</dt>
                    <dd style={{ margin: 0 }}>{termsLabel}</dd>
                    <dt style={factLabel}>Legal desk</dt>
                    <dd style={{ margin: 0 }}>{data.legalMatterExists ? `A matter exists · ${data.legalMatterJobIds.length} job${data.legalMatterJobIds.length === 1 ? '' : 's'} on it` : 'No matter yet'}</dd>
                    <dt style={factLabel}>Unpaid work</dt>
                    <dd style={{ margin: 0 }}>{s.unpaidMonths} month{s.unpaidMonths === 1 ? '' : 's'}</dd>
                    {nextWindow ? (
                      <>
                        <dt style={factLabel}>Next window</dt>
                        <dd style={{ margin: 0, color: nextWindow.days <= 7 ? 'var(--text-red-600)' : undefined }}>
                          <strong>{formatYmdMonthDay(nextWindow.deadline)}</strong> · {daysLeftWords(nextWindow.days)} · {nextWindow.jobs} job{nextWindow.jobs === 1 ? '' : 's'}{nextWindow.days <= 7 ? ' — a run recorded today keeps it' : ''}
                        </dd>
                      </>
                    ) : null}
                  </dl>
                  {data.promise ? <div style={{ gridColumn: '1 / -1', fontSize: '0.75rem', color: 'var(--text-amber-800)' }}>A live promise: the desk would send these to the leader either way — "paper, or their word".</div> : null}
                </div>

                {/* THE JOBS, BY STAGE (v2.3819, punch list #43): the ledger the steps act on — see the record and mark it right before the notices claim against it */}
                <GcNoticeJobsBand data={data} todayYmd={todayYmd} isMobile={isMobile} onOpenJob={onOpenJob} onOpenEditJob={onOpenEditJob} />

                {/* STEP 1 */}
                <GcNoticeStepSection
                  step={stepOf('owners')}
                  current={currentStep === 'owners'}
                  title="The owners"
                  description={progress ? `Looking up ${Math.min(progress.done + 1, progress.total)} of ${progress.total} on the appraisal roll…` : 'A notice can only go to an owner of record. The app looks every property without one up on the appraisal roll as this opens.'}
                  right={
                    <>
                      {office && (foundOnRoll.length > 0 || busyAll != null) ? (
                        <button type="button" onClick={() => void takeAllFound()} disabled={busyAll != null || busyKey != null || foundOnRoll.length === 0} style={btn('green', busyAll != null || busyKey != null || foundOnRoll.length === 0)} data-testid="gc-notice-use-all">
                          {busyAll ? `Saving ${busyAll.done} of ${busyAll.total}…` : `Use all found · ${foundOnRoll.length} ▸`}
                        </button>
                      ) : null}
                      <GcNoticeStepPill tone={stepOf('owners').tone} testId="gc-notice-owners-pill">{stepOf('owners').tone === 'done' ? '✓ ' : ''}{s.ownersOnFile + s.publicOwners} of {s.jobs} on file</GcNoticeStepPill>
                    </>
                  }
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap', padding: '0.5rem 0.75rem', borderRadius: 9, fontSize: '0.8125rem', border: `1px solid ${stepOf('owners').tone === 'done' ? 'var(--border-green)' : 'var(--border-amber)'}`, background: stepOf('owners').tone === 'done' ? 'var(--bg-green-tint)' : 'var(--bg-amber-tint)' }}>
                    <span>{gcNoticeOwnersSettled(s) ? 'Every job has an owner of record on the job. Nothing to do here.' : stepOf('owners').status}</span>
                    <button type="button" style={linkBtn} onClick={() => setOwnersOpenChoice(!ownersOpen)} aria-expanded={ownersOpen} data-testid="gc-notice-owners-toggle">
                      {ownersOpen ? 'Hide the owners ▴' : `Show the ${s.jobs} owner${s.jobs === 1 ? '' : 's'} ▾`}
                    </button>
                  </div>
                  {ownersOpen ? (
                    <div style={card}>
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                          <thead><tr><th style={th}>Job</th><th style={th}>Property</th><th style={th}>Owner of record</th><th style={{ ...th, textAlign: 'right' }}></th></tr></thead>
                          <tbody>
                            {ownerRows.map((j) => {
                              const row = data.ownerRowByJob[j.jobId]
                              const key = row ? propertyKey(row.jobAddress) : j.jobId
                              const group = missingByProperty.find((p) => p.key === key)
                              const l = group ? lookups[group.key] : undefined
                              const proposal = l?.ok ? l.proposal : null
                              const parcel = l?.ok ? l.parcel : null
                              const chips = proposal?.found && row ? readsAs(row, parcel) : []
                              const county = proposal?.county.county || data.countyByJob[j.jobId] || ''
                              const propId = proposal?.provenance?.propId ?? ''
                              const cadUrl = txCountyCadPropertyUrl(county, propId) || txCountyCadSearchUrl(county)
                              const provenance = proposal?.provenance ? parcelProvenanceLine({ parcel_source: proposal.provenance.source, parcel_tax_year: proposal.provenance.taxYear, parcel_id: '' }) : ''
                              const t = typed[key] ?? { name: '', address: '' }
                              const rowBg = j.ownerState === 'public' ? 'var(--bg-red-tint)' : j.ownerState === 'missing' && l && !(proposal?.found) ? 'var(--bg-amber-tint)' : undefined
                              return (
                                <tr key={j.jobId} style={{ background: rowBg }} data-testid="gc-notice-owner-row" data-owner-state={j.ownerState}>
                                  <td style={{ ...td, whiteSpace: isMobile ? undefined : 'nowrap' }}><strong>{jobLabel(data, j.jobId)}</strong><div style={faint}>{statusWords(j)}</div></td>
                                  <td style={td}>{row?.jobAddress || '—'}<div style={faint}>{county || '—'}</div></td>
                                  <td style={td}>
                                    {j.ownerState === 'on_file' ? (
                                      <><span style={{ color: 'var(--text-green-800)', fontWeight: 700 }}>✓</span> {data.ownerLineByJob[j.jobId]}</>
                                    ) : j.ownerState === 'public' ? (
                                      <><span style={{ color: 'var(--text-red-600)', fontWeight: 700 }}>✗</span> {data.ownerLineByJob[j.jobId]}<div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 2 }}><span style={chip('var(--bg-red-tint)', 'var(--text-red-600)')}>public owner — bond claim, not a lien</span><span style={faint}>left out of the run · talk to the attorney</span></div></>
                                    ) : j.ownerState === 'unconfirmed' ? (
                                      <><span style={{ color: 'var(--text-amber-800)', fontWeight: 700 }}>!</span> {data.ownerLineByJob[j.jobId]}<div style={faint}>Check the owner and parcel. Take back any outdated paper before sending.</div></>
                                    ) : !l ? (
                                      <><span style={{ color: 'var(--text-red-600)', fontWeight: 700 }}>✗</span> missing<div style={faint}>{progress ? 'waiting for the roll…' : 'not looked up'}</div></>
                                    ) : proposal?.found ? (
                                      <>
                                        <span style={{ color: 'var(--text-green-800)', fontWeight: 700 }}>✓</span> {ownerText(l)}{proposal.ownerMailingAddress ? ` · mail to ${titleCaseUpperWords(proposal.ownerMailingAddress)}` : ' · no mailing address on the roll'}
                                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 2 }}>
                                          {chips.map((c) => <span key={c.key} style={chip(c.tone === 'red' ? 'var(--bg-red-tint)' : c.tone === 'amber' ? 'var(--bg-amber-tint)' : 'var(--bg-muted)', c.tone === 'red' ? 'var(--text-red-600)' : c.tone === 'amber' ? 'var(--text-amber-800)' : 'var(--text-muted)')}>{c.label}</span>)}
                                          <span style={faint}>the roll says{provenance ? ` · ${provenance}` : ''}{group && group.jobs.length > 1 ? ` · one Use covers ${group.jobs.length} jobs here` : ''}</span>
                                          {cadUrl ? <button type="button" style={linkBtn} onClick={() => openInExternalBrowser(cadUrl)}>{propId ? `this parcel on ${county} CAD ↗` : `${county} CAD ↗`}</button> : null}
                                        </div>
                                      </>
                                    ) : (
                                      <>
                                        <span style={{ color: 'var(--text-red-600)', fontWeight: 700 }}>✗</span> {l.ok ? 'No parcel under the pin' : propertyLookupErrorMessage(l.error)}
                                        <div style={{ ...faint, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                                          <span>the roll could not place it ·</span>
                                          <button type="button" style={linkBtn} onClick={() => onOpenEditJob(j.jobId)}>Find the owner ›</button>
                                          <span>· or type it:</span>
                                        </div>
                                      </>
                                    )}
                                  </td>
                                  <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                                    {j.ownerState === 'on_file' ? <span style={chip('var(--bg-green-tint)', 'var(--text-green-800)')}>on the job</span> : null}
                                    {j.ownerState === 'public' ? <span style={chip('var(--bg-muted)', 'var(--text-muted)')}>excluded</span> : null}
                                    {j.ownerState === 'unconfirmed' && office ? <button type="button" onClick={() => void confirmUnconfirmed(j)} disabled={busyKey != null} style={btn('primary', busyKey != null)}>Confirm</button> : null}
                                    {j.ownerState === 'missing' && group && proposal?.found && office ? (
                                      <button type="button" onClick={() => void takeOneFound(group)} disabled={busyKey != null || busyAll != null || !eligibleForUseAll(chips)} style={btn('primary', busyKey != null || busyAll != null || !eligibleForUseAll(chips))} data-testid="gc-notice-use">
                                        {busyKey === group.key ? 'Saving…' : 'Use'}
                                      </button>
                                    ) : null}
                                    {j.ownerState === 'missing' && group && l && !proposal?.found && office ? (
                                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                                        <input value={t.name} onChange={(ev) => setTyped((prev) => ({ ...prev, [key]: { ...t, name: ev.target.value } }))} placeholder="Owner name…" aria-label={`Owner name for ${row?.jobAddress ?? j.jobId}`} style={{ width: 130, fontSize: '0.75rem', padding: '3px 6px', border: '1px solid var(--border-strong)', borderRadius: 6 }} />
                                        <input value={t.address} onChange={(ev) => setTyped((prev) => ({ ...prev, [key]: { ...t, address: ev.target.value } }))} placeholder="Mailing address…" aria-label={`Mailing address for ${row?.jobAddress ?? j.jobId}`} style={{ width: 170, fontSize: '0.75rem', padding: '3px 6px', border: '1px solid var(--border-strong)', borderRadius: 6 }} />
                                        <button type="button" onClick={() => void saveTyped(group)} disabled={busyKey != null || !t.name.trim() || !t.address.trim()} style={btn('plain', busyKey != null || !t.name.trim() || !t.address.trim())}>Save</button>
                                      </div>
                                    ) : null}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : null}
                </GcNoticeStepSection>

                {/* STEP 2 */}
                <GcNoticeStepSection
                  step={stepOf('claims')}
                  current={currentStep === 'claims'}
                  title="What each notice claims"
                  description="Every unpaid month with approved hours and no notice yet — not only the ones closing in the next 30 days; a job with no clock hours is dated from the month it was created, and its row says so. Each notice claims the job's whole unpaid balance and names every month; a month whose window has closed is named as information — its lien is gone. A job whose every window has closed gets no notice. Click a row or a month to read that job's notice."
                  right={
                    <>
                      {previewEntries.length > 0 ? (
                        <button type="button" onClick={() => setPreview({ index: 0, month: null })} style={btn('plain')} data-testid="gc-notice-preview-all">
                          Preview {previewEntries.length === 1 ? 'the notice' : `all ${previewEntries.length}`} ›
                        </button>
                      ) : null}
                      <GcNoticeStepPill tone={stepOf('claims').tone}>{stepOf('claims').status}</GcNoticeStepPill>
                    </>
                  }
                >
                  {totals.kindUnknown > 0 ? (
                    <div data-testid="gc-notice-kind-callout" style={{ padding: '0.5rem 0.75rem', border: '1px solid var(--border-amber)', background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)', borderRadius: 9, fontSize: '0.78rem' }}>
                      <strong>{totals.kindUnknown === totals.rows ? `Property kind isn't set on any of these ${totals.rows} job${totals.rows === 1 ? '' : 's'}.` : `Property kind isn't set on ${totals.kindUnknown} of these ${totals.rows} jobs.`}</strong> Commercial dates are shown for {totals.kindUnknown === 1 ? 'it' : 'them'}; a residential property is due a month earlier. Answer it on the row — the dates follow.
                    </div>
                  ) : null}
                  <div style={card}>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                        <thead><tr><th style={th}>Job</th><th style={th}>Windows still open</th><th style={th}>Window closed · named as information</th><th style={th}>Attorney’s letter</th><th style={{ ...th, textAlign: 'right' }}>Affidavit by</th><th style={{ ...th, textAlign: 'right' }}>Claim</th></tr></thead>
                        <tbody>
                          {data.jobs.filter((j) => j.readiness !== 'public_owner').map((j) => {
                            const split = splitNoticeMonths(j.months)
                            const canPreview = j.timelyMonths.length > 0
                            return (
                              <tr
                                key={j.jobId}
                                data-testid="gc-notice-claim-row"
                                data-readiness={j.readiness}
                                // The whole row reads the notice; its own controls (the kind switch, the doors, the months) keep their clicks.
                                onClick={canPreview ? (e) => { if (!(e.target as HTMLElement).closest('button, input, a, [role="group"]')) openPreview(j.jobId) } : undefined}
                                style={{ cursor: canPreview ? 'pointer' : undefined }}
                              >
                                <td style={{ ...td, whiteSpace: isMobile ? undefined : 'nowrap' }}>
                                  <strong>{jobLabel(data, j.jobId)}</strong>
                                  {canPreview ? <> <button type="button" style={linkBtn} onClick={() => openPreview(j.jobId)} data-testid="gc-notice-preview-row">Preview ›</button></> : null}
                                  {(() => {
                                    const kind = normalizePropertyKind(j.propertyKind)
                                    const addressId = data.desk.jobsById[j.jobId]?.customer_address_id ?? null
                                    const shared = sharedPropertyWords(jobsSharingProperty(j.jobId, data.jobs.map((x) => x.jobId), (id) => data.desk.jobsById[id]?.customer_address_id).map((id) => jobLabel(data, id).split(' · ')[0]!))
                                    // No saved property on the job: there is nowhere to keep the answer yet — Edit Job links one.
                                    if (!addressId && !kind) return <div style={faint}>{propertyKindWords(kind)} · <button type="button" style={linkBtn} onClick={() => onOpenEditJob(j.jobId, 'property-record')}>link a property ›</button></div>
                                    if (office && addressId && (!kind || kindEditing === j.jobId)) {
                                      return (
                                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 3 }}>
                                          <PropertyKindSwitch value={kind} onPick={(k) => void pickPropertyKind(j, k)} disabled={kindBusy != null} label={`Property kind for ${jobLabel(data, j.jobId)}`} />
                                          {kindBusy === addressId ? <span style={faint}>saving…</span> : shared ? <span style={faint}>{shared}</span> : null}
                                        </div>
                                      )
                                    }
                                    return (
                                      <div style={faint}>
                                        {propertyKindWords(kind)}
                                        {office && kind && addressId ? <> · <button type="button" style={linkBtn} onClick={() => setKindEditing(j.jobId)}>change</button></> : null}
                                        {shared ? ` · ${shared}` : ''}
                                      </div>
                                    )
                                  })()}
                                  {j.readiness === 'already_sent' ? <div><span style={chip('var(--bg-green-tint)', 'var(--text-green-800)')}>approved · to print</span></div> : j.item?.status === 'awaiting_approval' ? <div><span style={chip('var(--bg-blue-tint)', 'var(--text-blue-700)')}>awaiting the leader</span></div> : j.item?.status === 'held' ? <div><span style={chip('var(--bg-muted)', 'var(--text-muted)')}>held · folded into this run</span></div> : null}
                                </td>
                                <td style={td}>
                                  {j.months.length === 0 ? <span style={faint}>every month is already noticed{j.noticedMonths.length ? ` (${j.noticedMonths.map(workMonthShort).join(', ')})` : ''}</span> : split.open.length === 0 ? <span style={openMonthChip('none')}>None open</span> : (
                                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                                      {split.open.map((m) => {
                                        const d = daysUntil(m.deadline || null, todayYmd)
                                        return (
                                          <button key={m.key} type="button" onClick={() => openPreview(j.jobId, m.key)} title="Read this job's notice" style={{ ...openMonthChip(d != null && d <= 7 ? 'soon' : 'open'), border: 'none', fontFamily: 'inherit', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }} data-testid="gc-notice-open-month">
                                            <strong>{workMonthShort(m.key)}</strong>{m.deadline ? <span style={{ fontWeight: 500 }}>by {formatYmdMonthDay(m.deadline)}{d != null ? ` · ${daysLeftWords(d)}` : ''}</span> : null}
                                          </button>
                                        )
                                      })}
                                    </div>
                                  )}
                                  {j.datedFromCreation ? <div style={{ ...faint, marginTop: 4 }} data-testid="gc-notice-dated-from-creation">{lienStandInWords(j.datedFromBill === true)}</div> : null}
                                </td>
                                <td style={{ ...td, color: 'var(--text-muted)' }} data-testid="gc-notice-closed-months">
                                  {split.closed.length === 0 ? '—' : split.closed.map((m, i) => (
                                    <span key={m.key}>
                                      {i > 0 ? ', ' : ''}
                                      <button type="button" onClick={() => openPreview(j.jobId, m.key)} title={`${gcNoticeMonthWords(m, workMonthShort, formatYmdMonthDay)} — read this job's notice`} style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', color: 'inherit', cursor: 'pointer', textDecoration: 'underline dotted', textUnderlineOffset: 3 }}>{workMonthShort(m.key)}</button>
                                    </span>
                                  ))}
                                </td>
                                <td style={{ ...td, color: 'var(--text-muted)' }} data-testid="gc-notice-letter-two">
                                  {(() => {
                                    // Letter two (v2.3760): where the second owner letter stands on this job's sent notice.
                                    const lt = data.desk.letterTwoByJob[j.jobId]
                                    if (!lt || lt.state === 'none') return '—'
                                    const tone = lt.state === 'overdue' ? chip('var(--bg-red-tint)', 'var(--text-red-600)') : lt.state === 'due' ? chip('var(--bg-amber-tint)', 'var(--text-amber-800)') : lt.state === 'sent' || lt.state === 'gc_authorized' || lt.state === 'owner_called' ? chip('var(--bg-green-tint)', 'var(--text-green-800)') : chip('var(--bg-subtle)', 'var(--text-muted)')
                                    return <span style={tone}>{lt.words}</span>
                                  })()}
                                </td>
                                <td style={{ ...td, ...num }} data-testid="gc-notice-affidavit-by">
                                  {/* A past date is a closed window, not a date ahead (v2.3818). */}
                                  {!j.affidavitBy ? '—' : j.timelyMonths.length === 0 && j.noticedMonths.length === 0 ? <span style={{ color: 'var(--text-muted)' }} title="No notice on record and none to send — no affidavit can follow">—</span> : j.affidavitBy < todayYmd ? <span style={{ color: 'var(--text-red-600)' }} title="The affidavit window has closed — the lien can no longer be filed">closed {formatYmdMonthDay(j.affidavitBy)}</span> : formatYmdMonthDay(j.affidavitBy)}
                                </td>
                                <td style={{ ...td, ...num }} data-testid="gc-notice-claim-cell">
                                  {/* The form's claim — the whole balance, the figure the run prints; a job with no open window gets no notice (v2.3818; whole balance v2.3821). */}
                                  {j.timelyMonths.length === 0 ? (
                                    <div style={{ display: 'grid', gap: 2, justifyItems: 'end' }}>
                                      <strong style={{ color: 'var(--text-muted)' }}>no notice</strong>
                                      <span style={faint}>every window closed · {formatUsdNoCents(j.claimAmount)} still owed</span>
                                    </div>
                                  ) : (
                                    <>
                                      <strong>{formatUsdNoCents(j.claimAmount)}</strong>
                                      {j.staleMonths.length > 0 ? <div style={faint} title="The claim is the job's whole unpaid balance; a month whose window has closed is named as information">includes {j.staleMonths.map(workMonthShort).join(', ')} · window{j.staleMonths.length === 1 ? '' : 's'} closed</div> : null}
                                    </>
                                  )}
                                  {j.claimCorrected ? (
                                    <div style={{ display: 'grid', gap: 2, justifyItems: 'end' }} data-gc-claim-corrected title={data.desk.claimCorrectionsByJob[j.jobId] ? correctionSetWords(data.desk.claimCorrectionsByJob[j.jobId]!, formatYmdMonthDay) : undefined}>
                                      <span style={chip(j.claimOver ? 'var(--bg-red-tint)' : 'var(--bg-amber-tint)', j.claimOver ? 'var(--text-red-700)' : 'var(--text-amber-800)')}>set by hand{j.claimOver ? ' · over the balance — the leader decides' : ''}</span>
                                      <span style={faint}>{claimDeltaWords(j.claimDelta, j.openBalance)}</span>
                                    </div>
                                  ) : null}
                                  {j.isBilled ? <div style={faint}>open on bills</div> : (
                                    <div style={{ display: 'grid', gap: 2, justifyItems: 'end' }}>
                                      <span style={chip('var(--bg-amber-tint)', 'var(--text-amber-800)')}>unbilled · contract balance</span>
                                      <button type="button" style={linkBtn} onClick={() => onOpenEditJob(j.jobId, 'bill')}>Bill the finished work first ›</button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            )
                          })}
                          <tr data-testid="gc-notice-claim-total">
                            <td style={{ ...totalTd }}>{totals.notices} notice{totals.notices === 1 ? '' : 's'}{totals.leftOut > 0 ? <div style={{ ...faint, fontWeight: 400 }}>{totals.leftOut} job{totals.leftOut === 1 ? '' : 's'} left out · every window closed · {formatUsdNoCents(totals.leftOutOwed)} still owed</div> : null}</td>
                            <td style={{ ...totalTd }}>{totals.openWindows} open window{totals.openWindows === 1 ? '' : 's'}</td>
                            <td style={{ ...totalTd, color: 'var(--text-muted)', fontWeight: 600 }}>{totals.closedWindows} named as information</td>
                            <td style={{ ...totalTd }}></td>
                            <td style={{ ...totalTd }}></td>
                            <td style={{ ...totalTd, ...num }} data-testid="gc-notice-claim-total-amount">{formatUsdNoCents(totals.total)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div style={faint}>Each row is the same document the Lien window prints, filled from the same job; the unpaid invoices ride behind it as the statute allows (§ 53.056(a-3)).</div>
                </GcNoticeStepSection>

                {/* STEP 3 — the cover letter: counsel's wording, one per property kind (v2.3482 · v2.3745) */}
                <GcNoticeStepSection
                  step={stepOf('letter')}
                  current={currentStep === 'letter'}
                  title={`The cover letter, one per property kind`}
                  description="Printed as the first page of each owner's copy, on the letterhead, signed by the master. Each job takes the letter for its property — commercial, residential or homestead — and the fills print per notice. Untick it and the owner's copy is the form alone."
                  right={
                    <label style={{ display: 'inline-flex', gap: 7, alignItems: 'center', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-700)' }}>
                      <input type="checkbox" checked={includeLetter} onChange={(ev) => setIncludeLetter(ev.target.checked)} disabled={!office} /> Include the cover letter
                    </label>
                  }
                >
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'minmax(0, 1fr) 260px', gap: '0.85rem' }}>
                    <div style={{ display: 'grid', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem', alignItems: 'center' }}>
                        <div role="tablist" aria-label="Letter by property kind" style={{ display: 'inline-flex', gap: 4 }}>
                          {(kindsInRun.length ? kindsInRun : COVER_LETTER_KINDS.slice(0, 1)).map((k) => (
                            <button
                              key={k.key}
                              type="button"
                              role="tab"
                              aria-selected={!gcUnresponsive && letterTab === k.key}
                              disabled={gcUnresponsive}
                              onClick={() => setLetterTab(k.key)}
                              style={{ padding: '3px 10px', borderRadius: 999, border: '1px solid var(--border-strong)', background: !gcUnresponsive && letterTab === k.key ? 'var(--text-700)' : 'var(--surface)', color: !gcUnresponsive && letterTab === k.key ? 'var(--surface)' : 'var(--text-700)', fontSize: '0.75rem', fontWeight: 600, cursor: gcUnresponsive ? 'default' : 'pointer', opacity: gcUnresponsive ? 0.5 : 1 }}
                            >
                              {k.label}
                            </button>
                          ))}
                        </div>
                        <label style={{ display: 'inline-flex', gap: 7, alignItems: 'center', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-700)' }}>
                          <input type="checkbox" checked={gcUnresponsive} onChange={(ev) => setGcUnresponsive(ev.target.checked)} disabled={!office || !includeLetter} /> {gcName} is not answering — send the unresponsive letter to every owner
                        </label>
                      </div>
                      {/* The letter is paper: it stays light in both themes, like the desk's notice (v2.3522). */}
                      <div data-theme="light" style={{ display: 'grid' }}>
                        <textarea
                          value={activeLetter}
                          onChange={(ev) => setActiveLetter(ev.target.value)}
                          disabled={!office || !includeLetter}
                          aria-label={gcUnresponsive ? 'Cover letter — GC not answering' : `Cover letter — ${COVER_LETTER_KINDS.find((k) => k.key === letterTab)?.label ?? letterTab}`}
                          rows={16}
                          style={{ width: '100%', fontFamily: 'Georgia, "Times New Roman", serif', fontSize: '0.8125rem', lineHeight: 1.6, padding: '1.1rem 1.4rem', border: '1px solid var(--border-strong)', borderRadius: 4, boxShadow: '0 1px 3px rgba(0,0,0,0.18)', background: 'var(--surface)', color: 'var(--text-base)', opacity: includeLetter ? 1 : 0.55, resize: 'vertical' }}
                        />
                      </div>
                    </div>
                    <div style={{ display: 'grid', gap: '0.7rem', alignContent: 'start', fontSize: '0.75rem', color: 'var(--text-700)' }}>
                      <div style={{ border: '1px solid var(--border)', borderRadius: 9, padding: '0.5rem 0.75rem', background: 'var(--bg-subtle)', display: 'grid', gap: 3 }}>
                        <strong>Counsel's wording · 2026-09-22</strong>
                        <div>One number — the claim on the form, the job's whole unpaid balance. One real deadline — before the next payment to {gcName}. Three ways to end it, none of them a joint check. The release the day funds clear. The master plumber takes the call.</div>
                      </div>
                      <div style={{ display: 'grid', gap: 5 }}>
                        <div style={{ fontWeight: 600 }}>Filled in per notice</div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 8px', alignItems: 'baseline' }}>
                          <code style={fillCode}>{'{{property}}'}</code><span>the job's address</span>
                          <code style={fillCode}>{'{{months}}'}</code><span>the months the notice claims</span>
                          <code style={fillCode}>{'{{amount}}'}</code><span>the claim on the form</span>
                          <code style={fillCode}>{'{{stale_note}}'}</code><span>blank on these notices — the claim is the whole balance</span>
                          <code style={fillCode}>{'{{contact}}'}</code><span>the master who signs</span>
                          <code style={fillCode}>{'{{phone}}'}</code><span>{SIGNER_PHONE_FILL_WORDS}</span>
                          <code style={fillCode}>{'{{affidavit_month}}'}</code><span>"fourth" on commercial work, "third" on residential</span>
                          <code style={fillCode}>{'{{job}}'}</code><span>the job number</span>
                        </div>
                      </div>
                      <div style={{ color: 'var(--text-muted)' }}>The letter is saved on every notice's record, so the office sees exactly what each owner read. The GC's copy carries the statutory form only — no letter, no smear.</div>
                    </div>
                  </div>
                </GcNoticeStepSection>

                {/* STEP 4 — the decision */}
                <GcNoticeStepSection
                  step={stepOf('decision')}
                  current={currentStep === 'decision'}
                  title="The decision, once"
                  description={`Made once for the whole run, and kept on every notice's record and on ${gcName}'s card.`}
                >
                  <div style={{ display: 'grid', gap: '0.4rem' }}>
                    <div style={fieldLabel}>Why now</div>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', fontSize: '0.8125rem' }}>
                      {GC_NOTICE_REASONS.map((r) => (
                        <label key={r.key} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', padding: '5px 12px', border: `1px solid ${reason === r.key ? 'var(--text-link)' : 'var(--border-strong)'}`, borderRadius: 999, background: reason === r.key ? 'var(--bg-blue-tint)' : 'var(--surface)', fontWeight: reason === r.key ? 600 : 400, cursor: 'pointer' }}>
                          <input type="radio" name="gc-notice-reason" checked={reason === r.key} onChange={() => setReason(r.key)} disabled={!office} />
                          {r.label}
                        </label>
                      ))}
                    </div>
                    <input value={note} onChange={(ev) => setNote(ev.target.value)} placeholder="What you know — who said what, when (kept on the record)" aria-label="Reason note" disabled={!office} style={{ fontSize: '0.8125rem', padding: '7px 10px', border: '1px solid var(--border-strong)', borderRadius: 6, width: '100%' }} />
                  </div>
                  <div style={{ display: 'grid', gap: '0.4rem' }}>
                    <div style={fieldLabel}>Also change, when the notices are approved</div>
                    <div style={card}>
                      {changes.map((c, i) => (
                        <label key={c.key} data-testid="gc-notice-change" style={{ display: 'grid', gridTemplateColumns: isMobile ? 'auto 1fr' : 'auto minmax(0, 1fr) auto', gap: '2px 12px', alignItems: 'start', padding: '0.65rem 0.75rem', borderTop: i > 0 ? '1px solid var(--border)' : undefined, cursor: ticksLocked ? 'default' : 'pointer' }}>
                          <input type="checkbox" checked={ticks[c.key]} onChange={(ev) => setTicks((t) => ({ ...t, [c.key]: ev.target.checked }))} disabled={ticksLocked} style={{ marginTop: 3, gridRow: 'span 2' }} />
                          <strong style={{ fontSize: '0.84rem' }}>{c.title}</strong>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-700)', whiteSpace: isMobile ? undefined : 'nowrap', gridRow: isMobile ? undefined : 'span 2', gridColumn: isMobile ? 2 : undefined, alignSelf: 'center' }}>
                            {c.alreadySet ? <><span style={{ color: 'var(--text-muted)' }}>{c.label}: </span>{c.to} <span style={chip('var(--bg-subtle)', 'var(--text-muted)')}>already set</span></> : <><span style={{ color: 'var(--text-muted)' }}>{c.label}: </span><s style={{ color: 'var(--text-muted)' }}>{c.from}</s> → <strong>{c.to}</strong></>}
                          </span>
                          <span style={{ gridColumn: 2, fontSize: '0.78rem', color: 'var(--text-muted)' }}>{c.why}</span>
                        </label>
                      ))}
                    </div>
                    {ticksLocked ? <div style={faint}>The ticks are the leader's — they apply when he approves.</div> : null}
                  </div>
                </GcNoticeStepSection>

                {/* STEP 5 — the grid (v2.3767): counsel's spreadsheet, one row per job, printed for counsel */}
                <GcNoticeStepSection
                  step={stepOf('grid')}
                  current={currentStep === 'grid'}
                  title="The grid"
                  description="Counsel's spreadsheet — one row per job, every date and every fact the memo asks for. The owner's call fills Paid out, 10% held and Their contract done; a ? is an answer the office still owes it."
                  right={<button type="button" onClick={() => { if (!printAndFile(playbookGridHtml(gcName, gridRows, demandDate(todayYmd), { month: workMonthShort, money: formatUsdNoCents }), { kind: 'lien_grid', title: `The grid for ${gcName}`, recipientName: 'Counsel', jobIds: gridRows.map((r) => r.jobId), customerId: gcId })) showToast('Popup blocked — allow popups to print the grid.', 'error') }} style={btn('plain')} data-testid="gc-notice-print-grid">Print the grid ↗</button>}
                  last
                >
                  <div style={{ overflowX: 'auto' }} data-testid="gc-notice-grid">
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                      <thead><tr>{PLAYBOOK_GRID_COLUMNS.map((c) => <th key={c.key} style={{ ...th, whiteSpace: 'nowrap' }}>{c.label}</th>)}</tr></thead>
                      <tbody>
                        {gridRows.map((r) => (
                          <tr key={r.jobId} data-testid="gc-notice-grid-row" data-pile={r.pile ?? 'none'}>
                            <td style={td}><strong>{r.label}</strong></td>
                            <td style={td}>{r.owner}</td>
                            <td style={td}>{r.kindWords}{r.homestead ? <div style={{ ...faint, color: 'var(--text-amber-800)' }}>counsel reads the original contract before the affidavit goes to the clerk</div> : null}</td>
                            <td style={td}>{r.lastMonth ? workMonthShort(r.lastMonth) : '—'}</td>
                            <td style={{ ...td, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{formatUsdNoCents(r.unpaid)}</td>
                            <td style={td}>{r.notice56}</td>
                            <td style={td}>{r.notice57}</td>
                            <td style={td}>{r.affidavitBy}</td>
                            <td style={td}>{r.bond === 'yes' ? 'yes' : r.bond === 'no' ? 'no' : <span style={chip('var(--bg-amber-tint)', 'var(--text-amber-800)')}>?</span>}</td>
                            <td style={td}>{r.paidOut}</td>
                            <td style={td}>{r.reserved}</td>
                            <td style={td}>{r.theirContractDone}{r.holdEndsOn ? <div style={faint}>10% hold ends {r.holdEndsOn}</div> : null}</td>
                            <td style={td}>{r.letterTwo}</td>
                            <td style={td}>{r.pile ? <span style={r.pile === 'A' ? chip('var(--bg-green-tint)', 'var(--text-green-800)') : r.pile === 'B' ? chip('var(--bg-amber-tint)', 'var(--text-amber-800)') : chip('var(--bg-red-tint)', 'var(--text-red-600)')}>{r.pile} · {AFFIDAVIT_PILE_WORDS[r.pile].short}</span> : r.paidOut === '?' ? <span style={chip('var(--bg-subtle)', 'var(--text-muted)')}>no call yet</span> : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div style={faint}>Piles: <strong>A</strong> {AFFIDAVIT_PILE_WORDS.A.short} — {AFFIDAVIT_PILE_WORDS.A.next}. <strong>B</strong> {AFFIDAVIT_PILE_WORDS.B.short} — {AFFIDAVIT_PILE_WORDS.B.next}. <strong>C</strong> {AFFIDAVIT_PILE_WORDS.C.short} — {AFFIDAVIT_PILE_WORDS.C.next}. The owner's call is recorded on the sent notice, from the Lien desk.</div>
                </GcNoticeStepSection>
              </div>
            </>
          ) : null}
        </div>

        {/* footer */}
        {data && s && hasRows ? (
          <div style={{ display: 'grid', gap: '0.5rem', padding: '0.65rem 1.25rem 0.75rem', borderTop: '1px solid var(--border)', background: 'var(--bg-subtle)' }}>
            {wordOpen ? (
              <LienWordRecordRow
                note={wordNote}
                onNote={setWordNote}
                channel={wordChannel}
                onChannel={setWordChannel}
                radioName="gc-word-channel"
                recorderName={authName}
                actionLabel={`Record it and send all ${readyCount} ▸`}
                onAction={() => void approveAll('word')}
                actionDisabled={blocked || !wordNote.trim()}
                onCancel={() => setWordOpen(false)}
                btn={btn}
              />
            ) : null}
            <div style={{ display: 'flex', gap: '0.5rem 1.25rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: '0.8125rem', color: 'var(--text-700)', flex: '1 1 320px', minWidth: 0 }}>
                <strong>{gcNoticeFooterWords(s, { foundOnRoll: foundJobs })}</strong>
                <span style={{ fontVariantNumeric: 'tabular-nums' }}> · {s.envelopes} envelope{s.envelopes === 1 ? '' : 's'} · {formatUsdNoCents(s.claimTotal)} claimed</span>
                <div style={faint}>
                  Approving moves every ready notice to <em>Approved · to print</em>. Nothing is mailed or recorded until the Lien desk prints and mails them.
                  {runEntries.length > 0 ? ` ${runEntries.length} approved notice${runEntries.length === 1 ? '' : 's'} already wait${runEntries.length === 1 ? 's' : ''} to print.` : ''}
                </div>
              </div>
              {wordOpen ? null : (
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end' }}>
                  {runEntries.length > 0 && office ? <button type="button" onClick={() => setRunOpen(true)} style={footBtn('plain')}>Open the run · {runEntries.length} ▸</button> : null}
                  {canWord ? (
                    <button type="button" onClick={() => { setWordNote(`${authName ? '' : ''}the leader, ${demandDate(todayYmd)}`); setWordOpen(true) }} disabled={blocked} style={footBtn('plain', blocked)}>The leader said to send them…</button>
                  ) : null}
                  {office && !leader ? <button type="button" onClick={() => void approveAll('to_leader')} disabled={blocked} style={footBtn('primary', blocked)}>Send all {readyCount} to the leader ▸</button> : null}
                  {leader ? <button type="button" onClick={() => void approveAll('leader')} disabled={blocked} style={footBtn('green', blocked)} data-testid="gc-notice-approve-all">Sign and approve all {readyCount} and send the run ▸</button> : null}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
      {preview && data && previewEntries.length > 0 ? (
        <GcNoticePreviewModal
          entries={previewEntries}
          index={preview.index}
          month={preview.month}
          gcName={gcName}
          gcAddress={gc?.address ?? ''}
          includeLetter={includeLetter}
          letterFor={(job) => letterFor(data?.desk.jobsById[job.jobId])}
          todayYmd={todayYmd}
          onIndex={(index) => setPreview({ index, month: null })}
          onClose={() => setPreview(null)}
          onEditLetter={() => {
            setPreview(null)
            jumpToStep('letter')
          }}
        />
      ) : null}
      {runOpen && data ? (
        <LienDeskRunModal
          notices={buildLienDeskRun(runEntries, data.desk, issuer, signerNameFor, todayYmd, signerPhoneFor, { suppliers: suppliers.byJob, inks, leaderFor: (id) => ({ userId: id, name: signerNameFor(id).split(',')[0]?.trim() ?? '' }) })}
          viewer={{ userId: authUserId, name: authName }}
          stripeMode={authRole === 'dev' ? getBillingStripeModePref() : 'live'}
          issuer={issuer}
          todayYmd={todayYmd}
          userId={authUserId}
          onClose={() => setRunOpen(false)}
          // Printed is a state (v2.4119): the same stamp the Lien desk's run writes, so these reach In the mail · tracking owed.
          onPrinted={async (ids) => {
            await markLienDeskItemsPrinted(ids, authUserId).catch(() => undefined)
            refetch()
            onChanged()
          }}
          onTakeBack={async (ids) => {
            const n = await takeBackLienDeskItems(ids, { userId: authUserId, userName: authName || null })
            refetch()
            onChanged()
            return n
          }}
          onClosePaid={async (ids) => {
            const out = await closePaidLienDeskItems(ids, { userId: authUserId, userName: authName || null })
            refetch()
            onChanged()
            return out
          }}
          onRecorded={() => {
            // A recorded run is mailed: there is nothing left to undo.
            setRunReceipt(null)
            refetch()
            onChanged()
          }}
          undo={gcRunReceiptHasUndo(runReceipt) ? { words: gcRunUndoStripWords(runReceipt), busy: undoBusy, onUndo: () => void undoRun() } : undefined}
        />
      ) : null}
    </div>
  )
}
