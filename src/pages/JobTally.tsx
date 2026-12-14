import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { pageTabStyle } from '../lib/pageTabStyle'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { cameFromMaterials, materialsJobPage, withoutStaleFrom } from '../lib/materials/boxRow'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { usePeopleAccess } from '../hooks/usePeopleAccess'
import { useOrgDefault } from '../hooks/useOrgDefault'
import { useOnSiteAddress } from '../hooks/useOnSiteAddress'
import { orgDefaultBool } from '../lib/orgDefaults'
import { readDeviceString } from '../lib/deviceString'
import { canMarkTallyPayroll } from '../lib/people/payWeekLinks'
import { withSupabaseRetry } from '../utils/errorHandling'
import type { Database } from '../types/database'
import type { UserRole } from '../hooks/useAuth'
import { isAssistantLike, isSubcontractorLikeRole } from '../lib/subcontractorLikeRole'
import { MercuryTransactionNoteIcon } from '../components/icons/MercuryTransactionNoteIcon'
import { MercuryTransactionAllocationsModal } from '../components/MercuryTransactionAllocationsModal'
import { TallyJobTransactionsModal } from '../components/tally/TallyJobTransactionsModal'
import { TallyClockWindowAllocateModal } from '../components/tally/TallyClockWindowAllocateModal'
import { TallySortModeCardList } from '../components/tally/TallySortModeCardList'
import { TallyTeamQueue } from '../components/tally/TallyTeamQueue'
import { TicketPress } from '../components/tickets/TicketPress'
import { MyTickets } from '../components/tickets/MyTickets'
import { mercurySwipeAtIso } from '../lib/mercurySwipeTime'
import { TallySortPurchaseModal } from '../components/tally/TallySortPurchaseModal'
import TallyOnSiteTab, { type OnSitePart } from '../components/tally/TallyOnSiteTab'
import { TallyChooseJobSheet } from '../components/tally/TallyChooseJobSheet'
import { formatTallyCurrency, formatTallyPostedParts } from '../lib/tally/formatTallyPosted'
import { APP_SETTINGS_KEY_JOB_TALLY_MIN_POSTED_YMD, normalizeJobTallyMinPostedYmd } from '../lib/appSettingsKeys'
import { mercuryRowPassesSortingStartDate } from '../lib/bankingSortingConfig'
import { parseTallyJobSplitsJson } from '../lib/tallyJobSplits'
import { filterTallyLinkedMercuryRowsBySearchQuery } from '../lib/tallyTransactionSearch'
import { tallyStaleGloss } from '../lib/tally/tallyStaleGloss'
import { useTallyUnlinkedCounts } from '../hooks/useTallyUnlinkedCounts'
import { TALLY_STALE_MIN_AGE_DAYS } from '../lib/tallyStaleMinAgeDays'
import {
  type TallyLinkedMercuryRow,
  mercuryTxRowFromTallyRpc,
  tallyRowIsResolved,
  tallyUniqueJobSplitEntries,
} from '../lib/mercuryTxRowFromTally'
import { fetchTallyLinkedMercuryRows } from '../lib/tally/fetchTallyLinkedMercuryRows'
import { listMyTicketJobsByCharge } from '../lib/tickets/ticketMatchIo'
import { mercuryBankDescriptionFromRaw } from '../lib/mercuryBankDescriptionFromRaw'
import { useToastContext } from '../contexts/ToastContext'
import { formatErrorMessage } from '../utils/errorHandling'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../lib/offlineRecoveryState'
import OfflineRetryPanel from '../components/OfflineRetryPanel'
import { buildTallyPayrollRuleFlagsToInsert, canEditTallyPayrollRules, type TallyPayrollRuleForMatch } from '../lib/tallyPayrollRules'
import { buildPayrollRuleSeedFromTransaction, type TallyPayrollRuleFormSeed } from '../lib/tallyPayrollRuleSeed'
import { TallyPayrollRulesModal } from '../components/tally/TallyPayrollRulesModal'
import { TallyMarkPayrollConfirmModal } from '../components/tally/TallyMarkPayrollConfirmModal'
import { EmptyState } from '../components/EmptyState'
import { emptyWords, emptyWordsWithPress } from '../lib/emptyWords'
import { ORANGE_UNDER_WORDS, WORDS_ON_ORANGE } from '../lib/orangeUnderWords'
import { MoneyText } from '../components/Money'

type TallyLinkedDebitCardRow = Database['public']['Functions']['list_my_linked_mercury_debit_cards_for_tally']['Returns'][number]
type TallyTxSortKey = 'posted_at' | 'amount' | 'counterparty_name'

/** The Choose job sheet searches the Click number, the customer and the trade's letter too (punch list #216). */
type JobForTally = { id: string; hcp_number: string; job_name: string; job_address: string; click_number?: string | null; customer_name?: string | null; service_type_id?: string | null }
type ServiceType = { id: string; name: string }
type MaterialPart = Database['public']['Tables']['material_parts']['Row']
type TallyEntry = {
  id: string
  fixtureName: string
  partId: string
  partName: string
  manufacturer: string | null
  quantity: number
  isFixtureSent?: boolean
}

const TOUCH_MIN = 48

type JobTallyTab = 'materials-estimate' | 'transactions' | 'on-site'
type TallyTxScope = 'all' | 'unlinked'


function TallyPostedDateOpenButton({
  posted,
  onOpen,
}: {
  posted: { date: string; weekday: string }
  onOpen: () => void
}) {
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const active = hover || focus
  return (
    <button
      type="button"
      onClick={onOpen}
      title="Split this transaction across jobs from your clock: posted day, previous day, and next day (Chicago calendar)."
      aria-label={`Split by clock for ${posted.date} ${posted.weekday}`}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={{
        display: 'block',
        margin: 0,
        padding: '0.35rem 0.4rem',
        minHeight: TOUCH_MIN,
        width: '100%',
        textAlign: 'left',
        font: 'inherit',
        cursor: 'pointer',
        borderRadius: 6,
        border: focus ? '1px solid #1d4ed8' : hover ? '1px solid #93c5fd' : '1px solid var(--border)',
        background: active ? 'var(--bg-blue-tint)' : 'var(--bg-slate-tint)',
        boxShadow: focus ? '0 0 0 2px rgba(29, 78, 216, 0.2)' : 'none',
      }}
    >
      <div style={{ color: 'var(--text-strong)', fontWeight: 600 }}>
        {posted.date} <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem', fontWeight: 400 }}>{posted.weekday}</span>
      </div>
      <div
        style={{
          color: 'var(--text-blue-700)',
          fontWeight: 600,
          textDecoration: 'underline',
          textUnderlineOffset: 3,
        }}
      >
        Split by clock
      </div>
    </button>
  )
}

function formatLinkedCardDisplayLabel(card: TallyLinkedDebitCardRow): string {
  const n = typeof card.nickname === 'string' ? card.nickname.trim() : ''
  if (n !== '') return n
  const id = card.mercury_debit_card_id
  return `Card ${id.slice(0, 8)}…`
}

function tallyCardFilterChipButtonStyle(active: boolean): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.2rem',
    padding: '0.15rem 0.45rem',
    margin: 0,
    font: 'inherit',
    fontSize: '0.8125rem',
    borderRadius: 4,
    cursor: 'pointer',
    textDecoration: 'none',
    color: 'var(--text-blue-700)',
    ...(active
      ? { border: '1px solid #2563eb', background: 'var(--bg-blue-tint)', fontWeight: 600 }
      : { border: '1px solid var(--border)', background: 'var(--surface)', fontWeight: 400 }),
  }
}

function tallyJobsSubRowBannerStyle(allocated: boolean): CSSProperties {
  return {
    width: '100%',
    boxSizing: 'border-box',
    padding: '0.4rem 0.65rem',
    borderRadius: 6,
    border: allocated ? '1px solid #a7f3d0' : '1px solid var(--border-amber)',
    background: allocated ? 'var(--bg-emerald-tint)' : 'var(--bg-amber-tint)',
    borderLeft: allocated ? '3px solid #059669' : '3px solid #d97706',
  }
}

function sortTallyRowsStable(
  list: TallyLinkedMercuryRow[],
  sort: { key: TallyTxSortKey; dir: 'asc' | 'desc' },
): TallyLinkedMercuryRow[] {
  const mult = sort.dir === 'asc' ? 1 : -1
  const key = sort.key
  return [...list].sort((a, b) => {
    let cmp = 0
    if (key === 'posted_at') {
      const ta = a.posted_at ? new Date(a.posted_at).getTime() : 0
      const tb = b.posted_at ? new Date(b.posted_at).getTime() : 0
      cmp = ta === tb ? 0 : ta < tb ? -1 : 1
    } else if (key === 'amount') {
      const na = Number(a.amount)
      const nb = Number(b.amount)
      cmp = na === nb ? 0 : na < nb ? -1 : 1
    } else if (key === 'counterparty_name') {
      const sa =
        `${a.counterparty_name ?? ''} ${a.note ?? ''} ${a.tally_user_note ?? ''}`.toLowerCase().trim()
      const sb =
        `${b.counterparty_name ?? ''} ${b.note ?? ''} ${b.tally_user_note ?? ''}`.toLowerCase().trim()
      cmp = sa === sb ? 0 : sa < sb ? -1 : 1
    }
    if (cmp !== 0) return cmp * mult
    return a.mercury_transaction_id.localeCompare(b.mercury_transaction_id)
  })
}

function TallySortTh({
  label,
  column,
  sort,
  onSort,
}: {
  label: string
  column: TallyTxSortKey
  sort: { key: TallyTxSortKey; dir: 'asc' | 'desc' }
  onSort: (key: TallyTxSortKey) => void
}) {
  const active = sort.key === column
  const arrow = active ? (sort.dir === 'asc' ? ' ↑' : ' ↓') : ''
  return (
    <th
      role="columnheader"
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      onClick={() => onSort(column)}
      style={{
        padding: '0.5rem 0.6rem',
        borderBottom: '1px solid var(--border)',
        cursor: 'pointer',
        userSelect: 'none',
        whiteSpace: 'nowrap',
        textAlign: 'left',
        fontSize: '0.75rem',
        color: 'var(--text-700)',
      }}
    >
      {label}
      {arrow}
    </th>
  )
}

/** Compact since the third tab (punch list #209): three share the row, a long label wraps, 40 px tall. */
const tabStyle = (active: boolean): CSSProperties => ({
  ...pageTabStyle(active),
  padding: '4px 0.5rem',
  borderTopWidth: 4,
  borderBottomWidth: 4,
  minHeight: 40,
  fontSize: '0.8rem',
  lineHeight: 1.15,
  flex: '1 1 0',
  flexShrink: 1,
  minWidth: 0,
  whiteSpace: 'normal',
  textAlign: 'center',
})

export default function JobTally() {
  const { user: authUser, profileName } = useAuth()
  const { showToast } = useToastContext()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  /** The box was opened from the office's Materials desk on a phone (v2.8284): its back press returns there. */
  const fromMaterials = cameFromMaterials(searchParams)
  // The mark lasts while that box is open (`withoutStaleFrom`). Once the person is on the Tally's own list, a box they open goes back to the list.
  useEffect(() => {
    const next = withoutStaleFrom(searchParams)
    if (next) setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])
  // On site is the tab the tally opens on (v2.6229, the owner's word): the crew's side of Materials on site, first in the row.
  const [activeTab, setActiveTab] = useState<JobTallyTab>('on-site')
  const [role, setRole] = useState<string | null>(null)
  // Punch list #188 row 62 (v2.6761): the rules decide what counts as payroll, her chore, so the controller holds them with a dev.
  const canEditPayrollRules = canEditTallyPayrollRules(role)
  // #72 PR 2a: office roles land on the team's queue (Team); My card is their own card's table.
  const isTallyOffice = role === 'dev' || role === 'master_technician' || isAssistantLike(role)
  const tallyTxView: 'team' | 'mine' = searchParams.get('view') === 'mine' ? 'mine' : 'team'
  const showTallyTeam = isTallyOffice && tallyTxView === 'team'
  // T5-03 (J7-9): "Mark payroll" follows payroll access (dev, controller, pay-approved master) —
  // DB policy + RPC widened in 20260906130000. Payroll RULES are the controller's and a dev's (canEditPayrollRules, v2.6761).
  const { canAccessPay: tallyCanAccessPay } = usePeopleAccess(authUser?.id)
  const canMarkPayroll = canMarkTallyPayroll({ isDev: role === 'dev', canAccessPay: tallyCanAccessPay })
  // "Mark as payroll": tx ids currently flagged payroll (merged onto rows for resolved-ness).
  const [payrollFlaggedIds, setPayrollFlaggedIds] = useState<Set<string>>(new Set())
  // Tx ids with any flag row (marked or tombstoned) — rules never re-touch these.
  const [payrollDecidedIds, setPayrollDecidedIds] = useState<Set<string>>(new Set())
  const [payrollRulesModalOpen, setPayrollRulesModalOpen] = useState(false)
  // "Mark payroll" y/n confirm: the row awaiting confirmation, and the seed for "Create rule…".
  const [pendingPayrollTx, setPendingPayrollTx] = useState<TallyLinkedMercuryRow | null>(null)
  const [payrollMarkBusy, setPayrollMarkBusy] = useState(false)
  const [payrollRulesSeed, setPayrollRulesSeed] = useState<TallyPayrollRuleFormSeed | null>(null)
  const [payrollAutoApply, setPayrollAutoApply] = useState(() => {
    try {
      return localStorage.getItem('jobs-tally-payroll-autoapply') === 'true'
    } catch {
      return false
    }
  })
  // T5-08 (X16): org / role default when this device has not chosen.
  const autoApplyOrgDefault = useOrgDefault('tally.payroll_auto_apply', role, readDeviceString('jobs-tally-payroll-autoapply'))
  useEffect(() => {
    if (!autoApplyOrgDefault.loaded || autoApplyOrgDefault.source === 'device' || autoApplyOrgDefault.source === 'fallback') return
    const b = orgDefaultBool(autoApplyOrgDefault.value)
    if (b !== null) setPayrollAutoApply(b)
  }, [autoApplyOrgDefault.loaded, autoApplyOrgDefault.source, autoApplyOrgDefault.value])
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([])
  const [selectedServiceTypeId, setSelectedServiceTypeId] = useState<string | null>(null)
  const [jobs, setJobs] = useState<JobForTally[]>([])
  const [jobsLoading, setJobsLoading] = useState(true)
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null)
  const [fixtureName, setFixtureName] = useState('')
  const [partSearch, setPartSearch] = useState('')
  const [partResults, setPartResults] = useState<MaterialPart[]>([])
  const [partSearching, setPartSearching] = useState(false)
  const [selectedPart, setSelectedPart] = useState<MaterialPart | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [entries, setEntries] = useState<TallyEntry[]>([])
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [lastSaveHadPartEntries, setLastSaveHadPartEntries] = useState(false)
  const [poCreateError, setPoCreateError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [jobPickerOpen, setJobPickerOpen] = useState(false)
  const [showMyJobsOnly, setShowMyJobsOnly] = useState(false)
  const [myJobIds, setMyJobIds] = useState<Set<string> | null>(null)
  const [tallyTxRows, setTallyTxRows] = useState<TallyLinkedMercuryRow[]>([])
  /** Counter tickets (punch list #295, PR 3): the holder's own ticket on each charge, by charge id. */
  const [tallyTicketByTx, setTallyTicketByTx] = useState<ReadonlyMap<string, { ticketId: string; jobId: string | null }>>(() => new Map())
  const [linkedDebitCards, setLinkedDebitCards] = useState<TallyLinkedDebitCardRow[]>([])
  const [tallyTxLoading, setTallyTxLoading] = useState(false)
  /** The transactions read's failure with its class: a lost signal offers Retry and reads again when it comes back (v2.5962). */
  const [tallyTxError, setTallyTxError] = useState<OfflineRecoveryLastError | null>(null)
  const [tallyTxSort, setTallyTxSort] = useState<{ key: TallyTxSortKey; dir: 'asc' | 'desc' }>({
    key: 'posted_at',
    dir: 'desc',
  })
  const [tallyAllocModalRow, setTallyAllocModalRow] = useState<TallyLinkedMercuryRow | null>(null)
  const [tallyClockAllocateRow, setTallyClockAllocateRow] = useState<TallyLinkedMercuryRow | null>(null)
  /** Sort mode (phone card flow, sub-like roles): open flag + purchase to start on. */
  const [tallySortModeOpen, setTallySortModeOpen] = useState(false)
  const [tallySortModeStartTxId, setTallySortModeStartTxId] = useState<string | null>(null)
  const [tallyJobDrilldown, setTallyJobDrilldown] = useState<{ jobId: string; label: string } | null>(null)
  const [tallyDebitCardFilterId, setTallyDebitCardFilterId] = useState<string | null>(null)
  // The Dashboard card's own counts (v2.2896): the same hook the Needs You
  // "N purchases need a job" card reads, so the header can say the card's
  // number beside this page's — "105 unlinked · 100 over 2 days old".
  const tallyCardCounts = useTallyUnlinkedCounts(Boolean(authUser?.id))
  const refetchTallyCardCounts = tallyCardCounts.refetch
  const [tallyTxScope, setTallyTxScope] = useState<TallyTxScope>('unlinked')
  const [tallyTxSearchQuery, setTallyTxSearchQuery] = useState('')
  const [tallyOpenNoteTxId, setTallyOpenNoteTxId] = useState<string | null>(null)
  const [tallyOpenUserNoteTxId, setTallyOpenUserNoteTxId] = useState<string | null>(null)
  const [tallyUserNoteDraft, setTallyUserNoteDraft] = useState('')
  const [tallyUserNoteSaving, setTallyUserNoteSaving] = useState(false)
  const [tallyUserNoteError, setTallyUserNoteError] = useState<string | null>(null)
  const [tallyGlobalMinPostedYmd, setTallyGlobalMinPostedYmd] = useState<string | null>(null)

  /** Sort-mode card memo save (empty clears); mirrors the table rows' saveMyNote. */
  const saveTallyUserNoteForCard = useCallback(
    async (txId: string, note: string): Promise<string | null> => {
      try {
        await withSupabaseRetry(
          async () =>
            supabase.rpc('upsert_mercury_tally_transaction_note', {
              p_mercury_transaction_id: txId,
              p_body: note,
            }),
          'save tally my note (card)',
        )
        const t = note.trim()
        setTallyTxRows((prev) =>
          prev.map((r) => (r.mercury_transaction_id === txId ? { ...r, tally_user_note: t } : r)),
        )
        return null
      } catch (err) {
        return formatErrorMessage(err, 'Could not save note.')
      }
    },
    [],
  )

  const loadTallyTransactions = useCallback(async () => {
    if (!authUser?.id) return
    setTallyTxLoading(true)
    setTallyTxError(null)
    refetchTallyCardCounts()
    try {
      const [txData, cardData] = await Promise.all([
        fetchTallyLinkedMercuryRows(supabase, 'load transaction list'),
        withSupabaseRetry(
          () => supabase.rpc('list_my_linked_mercury_debit_cards_for_tally'),
          'load transaction list',
        ),
      ])
      const rows = (txData ?? []) as TallyLinkedMercuryRow[]
      // Payroll flags: merge is_payroll onto each row + track decided ids — for everyone who can
      // mark payroll (dev, controller, pay-approved master; RLS has_payroll_access()). It was
      // dev-only, so a controller's mark never showed and the row stayed unlinked (v2.3837).
      if (canMarkPayroll && rows.length > 0) {
        try {
          // Fetch the WHOLE flags table (it only holds payroll-decided txs, so it's
          // inherently small). Filtering with .in(<thousands of row ids>) exceeded the
          // request-URL limit, failed, and was swallowed below — marked rows then
          // reappeared under "Show unlinked" because is_payroll never merged.
          const flags = await withSupabaseRetry(
            () =>
              supabase
                .from('mercury_tally_payroll_flags')
                .select('mercury_transaction_id, is_payroll'),
            'load tally payroll flags',
          )
          const flagRows = (flags ?? []) as Array<{ mercury_transaction_id: string; is_payroll: boolean }>
          const flagged = new Set(flagRows.filter((f) => f.is_payroll).map((f) => f.mercury_transaction_id))
          const decided = new Set(flagRows.map((f) => f.mercury_transaction_id))
          for (const r of rows) r.is_payroll = flagged.has(r.mercury_transaction_id)
          setPayrollFlaggedIds(flagged)
          setPayrollDecidedIds(decided)
        } catch (e) {
          // flags are best-effort; rows still render without the payroll chip
          console.error('Tally payroll flags merge failed:', e)
        }
      } else {
        setPayrollFlaggedIds(new Set())
        setPayrollDecidedIds(new Set())
      }
      setTallyTxRows(rows)
      setLinkedDebitCards((cardData ?? []) as TallyLinkedDebitCardRow[])
      if (authUser?.id) void listMyTicketJobsByCharge(authUser.id).then(setTallyTicketByTx).catch(() => undefined)
    } catch (e) {
      setTallyTxError(recoveryFailureFromError(e, "Couldn't load transactions"))
      setTallyTxRows([])
      setLinkedDebitCards([])
    } finally {
      setTallyTxLoading(false)
    }
  }, [authUser?.id, canMarkPayroll, refetchTallyCardCounts])

  const setTallyPayrollFlag = useCallback(
    async (mercuryTransactionId: string, isPayroll: boolean) => {
      try {
        await withSupabaseRetry(
          () =>
            supabase.rpc('set_tally_payroll_flag', {
              p_mercury_transaction_id: mercuryTransactionId,
              p_is_payroll: isPayroll,
            }),
          'set tally payroll flag',
        )
        await loadTallyTransactions()
        showToast(isPayroll ? 'Marked as payroll' : 'Payroll mark removed', 'success')
      } catch (e) {
        showToast(formatErrorMessage(e, 'Could not update payroll mark'), 'error')
      }
    },
    [loadTallyTransactions, showToast],
  )

  const applyPayrollRules = useCallback(
    async (opts?: { silent?: boolean }) => {
      // The rules window's gate: whoever is shown Apply now runs it (the RPC admits the same two roles, 20261109005000).
      if (!canEditPayrollRules) return
      try {
        const rulesData = await withSupabaseRetry(
          () => supabase.from('mercury_tally_payroll_rules').select('id, enabled, sort_order, criteria').eq('enabled', true),
          'load tally payroll rules',
        )
        const rules = (rulesData ?? []) as TallyPayrollRuleForMatch[]
        if (rules.length === 0) {
          if (!opts?.silent) showToast('No enabled payroll rules yet.', 'info')
          return
        }
        const txIdsWithJobSplits = new Set(
          tallyTxRows.filter((r) => tallyUniqueJobSplitEntries(r.job_splits).length > 0).map((r) => r.mercury_transaction_id),
        )
        const { toFlag, blockedByJobSplits } = buildTallyPayrollRuleFlagsToInsert({
          txs: tallyTxRows.map((r) => ({
            mercury_transaction_id: r.mercury_transaction_id,
            amount: r.amount,
            counterparty_name: r.counterparty_name ?? null,
            raw: r.raw,
          })),
          rules,
          decidedTxIds: payrollDecidedIds,
          txIdsWithJobSplits,
        })
        if (toFlag.length === 0) {
          if (!opts?.silent) {
            showToast(
              blockedByJobSplits.length > 0
                ? `No new payroll marks. ${blockedByJobSplits.length} matched but are split to jobs — resolve those manually.`
                : 'No new transactions matched the payroll rules.',
              'info',
            )
          }
          return
        }
        const inserted = await withSupabaseRetry(
          () => supabase.rpc('bulk_apply_tally_payroll_rule_flags', { p_rows: toFlag as unknown as Database['public']['Functions']['bulk_apply_tally_payroll_rule_flags']['Args']['p_rows'] }),
          'bulk apply tally payroll rule flags',
        )
        await loadTallyTransactions()
        const n = Number(inserted ?? 0)
        showToast(
          `Marked ${n} transaction${n === 1 ? '' : 's'} as payroll` +
            (blockedByJobSplits.length > 0 ? ` · ${blockedByJobSplits.length} skipped (split to jobs)` : ''),
          'success',
        )
      } catch (e) {
        if (!opts?.silent) showToast(formatErrorMessage(e, 'Could not apply payroll rules'), 'error')
      }
    },
    [canEditPayrollRules, tallyTxRows, payrollDecidedIds, loadTallyTransactions, showToast],
  )

  // Auto-apply payroll rules on load (the rules window's switch, so its two roles). Signature = undecided tx ids, so a pass that
  // flags/decides transactions shrinks the set and won't re-fire for the same ones.
  const payrollAutoApplySigRef = useRef<string>('')
  useEffect(() => {
    if (!canEditPayrollRules || !payrollAutoApply || tallyTxLoading) return
    const undecided = tallyTxRows
      .map((r) => r.mercury_transaction_id)
      .filter((id) => !payrollDecidedIds.has(id))
      .sort()
    const sig = undecided.join(',')
    if (sig === '' || sig === payrollAutoApplySigRef.current) return
    payrollAutoApplySigRef.current = sig
    void applyPayrollRules({ silent: true })
  }, [canEditPayrollRules, payrollAutoApply, tallyTxLoading, tallyTxRows, payrollDecidedIds, applyPayrollRules])

  const tallyTxRowsGlobalFiltered = useMemo(() => {
    if (!tallyGlobalMinPostedYmd) return tallyTxRows
    return tallyTxRows.filter((r) => mercuryRowPassesSortingStartDate(r.posted_at, tallyGlobalMinPostedYmd))
  }, [tallyTxRows, tallyGlobalMinPostedYmd])

  const tallyJobLabelById = useMemo(() => {
    const m: Record<string, string> = {}
    for (const j of jobs) {
      m[j.id] = `${j.hcp_number} · ${j.job_name}`.trim() || j.id
    }
    for (const row of tallyTxRowsGlobalFiltered) {
      const splits = row.job_splits
      if (!Array.isArray(splits)) continue
      for (const item of splits) {
        if (!item || typeof item !== 'object') continue
        const o = item as Record<string, unknown>
        const id = typeof o.job_id === 'string' ? o.job_id : null
        if (!id || m[id]) continue
        const hn = typeof o.hcp_number === 'string' ? o.hcp_number : ''
        const jn = typeof o.job_name === 'string' ? o.job_name : ''
        m[id] = `${hn} · ${jn}`.trim() || id
      }
    }
    return m
  }, [jobs, tallyTxRowsGlobalFiltered])

  /** The ticket chips on the purchase cards and the ticket's job first in the sort window (punch list #295, PR 3). */
  const tallyTicketChips = useMemo(() => {
    const out = new Map<string, { jobLabel: string | null }>()
    for (const [txId, t] of tallyTicketByTx) out.set(txId, { jobLabel: t.jobId ? (tallyJobLabelById[t.jobId] ?? null) : null })
    return out
  }, [tallyTicketByTx, tallyJobLabelById])
  const tallyTicketJobs = useMemo(() => {
    const out = new Map<string, { jobId: string; main: string }>()
    for (const [txId, t] of tallyTicketByTx) if (t.jobId) out.set(txId, { jobId: t.jobId, main: tallyJobLabelById[t.jobId] ?? 'The job on your ticket' })
    return out
  }, [tallyTicketByTx, tallyJobLabelById])

  const tallyNicknameByDebitCard = useMemo(() => {
    const m: Record<string, string> = {}
    for (const c of linkedDebitCards) {
      const nick = typeof c.nickname === 'string' ? c.nickname.trim() : ''
      if (nick === '') continue
      m[String(c.mercury_debit_card_id).toLowerCase()] = nick
    }
    return m
  }, [linkedDebitCards])

  const tallyNicknameByAccount = useMemo(() => {
    const m: Record<string, string> = {}
    for (const row of tallyTxRowsGlobalFiltered) {
      const aid = row.mercury_account_id
      if (!aid) continue
      const nick =
        typeof row.mercury_account_nickname === 'string' ? row.mercury_account_nickname.trim() : ''
      if (nick === '') continue
      m[aid] = nick
    }
    return m
  }, [tallyTxRowsGlobalFiltered])

  const setTallyTxSortForColumn = useCallback((key: TallyTxSortKey) => {
    setTallyTxSort((s) =>
      s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'posted_at' ? 'desc' : 'asc' },
    )
  }, [])

  const tallyTxRowsFiltered = useMemo(() => {
    if (!tallyDebitCardFilterId) return tallyTxRowsGlobalFiltered
    return tallyTxRowsGlobalFiltered.filter((r) => r.mercury_debit_card_id === tallyDebitCardFilterId)
  }, [tallyTxRowsGlobalFiltered, tallyDebitCardFilterId])

  const tallyUnlinkedCountInScope = useMemo(
    () => tallyTxRowsFiltered.filter((r) => !tallyRowIsResolved(r)).length,
    [tallyTxRowsFiltered],
  )

  const tallyTxRowsForTable = useMemo(() => {
    if (tallyTxScope === 'all') return tallyTxRowsFiltered
    return tallyTxRowsFiltered.filter((r) => !tallyRowIsResolved(r))
  }, [tallyTxRowsFiltered, tallyTxScope])

  const tallyTxRowsForSearch = useMemo(
    () => filterTallyLinkedMercuryRowsBySearchQuery(tallyTxRowsForTable, tallyTxSearchQuery, tallyJobLabelById),
    [tallyTxRowsForTable, tallyTxSearchQuery, tallyJobLabelById],
  )

  const tallyTxSorted = useMemo(
    () => sortTallyRowsStable(tallyTxRowsForSearch, tallyTxSort),
    [tallyTxRowsForSearch, tallyTxSort],
  )

  useEffect(() => {
    if (
      tallyDebitCardFilterId &&
      !linkedDebitCards.some((c) => c.mercury_debit_card_id === tallyDebitCardFilterId)
    ) {
      setTallyDebitCardFilterId(null)
    }
  }, [linkedDebitCards, tallyDebitCardFilterId])

  useEffect(() => {
    if (activeTab !== 'transactions' || !authUser?.id) return
    void loadTallyTransactions()
  }, [activeTab, authUser?.id, loadTallyTransactions])

  useEffect(() => {
    if (tallyOpenNoteTxId === null && tallyOpenUserNoteTxId === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setTallyOpenNoteTxId(null)
      setTallyOpenUserNoteTxId(null)
      setTallyUserNoteError(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tallyOpenNoteTxId, tallyOpenUserNoteTxId])

  useEffect(() => {
    if (!authUser?.id) return
    supabase.from('users').select('role').eq('id', authUser.id).single().then(({ data }) => {
      const r = (data as { role: string } | null)?.role ?? null
      setRole(r)
    })
  }, [authUser?.id])

  useEffect(() => {
    if (!authUser?.id) return
    let cancelled = false
    ;(async () => {
      try {
        const data = await withSupabaseRetry(
          async () =>
            supabase
              .from('app_settings')
              .select('value_text')
              .eq('key', APP_SETTINGS_KEY_JOB_TALLY_MIN_POSTED_YMD)
              .maybeSingle(),
          'load job tally min posted for tally page',
        )
        if (cancelled) return
        const row = data as { value_text: string | null } | null
        setTallyGlobalMinPostedYmd(normalizeJobTallyMinPostedYmd(row?.value_text ?? null))
      } catch {
        if (!cancelled) setTallyGlobalMinPostedYmd(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [authUser?.id])

  // app_settings is not in the supabase_realtime publication, so this
  // listener was always a no-op. The min-posted YMD is read once on mount;
  // a route reload picks up cross-tab changes. Removed in Tier 1 cleanup.

  useEffect(() => {
    const t = searchParams.get('tab')
    if (t === 'transactions') {
      setActiveTab('transactions')
      return
    }
    if (t === 'materials') {
      setActiveTab('materials-estimate')
      return
    }
    if (t === 'on-site') {
      setActiveTab('on-site')
      return
    }
    setActiveTab('on-site')
    setSearchParams(
      (p) => {
        const next = new URLSearchParams(p)
        next.set('tab', 'on-site')
        return next
      },
      { replace: true }
    )
  }, [searchParams, setSearchParams])

  useEffect(() => {
    if (role == null) return
    setJobsLoading(true)
    if (isSubcontractorLikeRole(role as UserRole)) {
      supabase.rpc('list_jobs_for_tally').then(({ data, error: err }) => {
        setJobsLoading(false)
        if (err) {
          setError(err.message)
          return
        }
        setJobs((data ?? []) as JobForTally[])
        if ((data ?? []).length > 0 && !selectedJobId) {
          setSelectedJobId((data as JobForTally[])[0]?.id ?? null)
        }
      })
    } else {
      supabase
        .from('jobs_ledger')
        .select('id, hcp_number, click_number, job_name, job_address, customer_name, service_type_id')
        .eq('billing_only', false)
        .order('hcp_number', { ascending: false })
        .then(({ data, error: err }) => {
          setJobsLoading(false)
          if (err) {
            setError(err.message)
            return
          }
          setJobs((data ?? []) as JobForTally[])
          if ((data ?? []).length > 0 && !selectedJobId) {
            setSelectedJobId((data as JobForTally[])[0]?.id ?? null)
          }
        })
    }
  }, [role])

  // Materials on site (punch list #209): a link from the Job Mode card or a label's QR names the job
  // (`?job=`) and maybe its container (`?container=`). Both stay on the address while that box is open
  // and leave it when the person leaves the box (v2.6904), so a reload or Back comes back to the box.
  const jobIds = useMemo(() => jobs.map((j) => j.id), [jobs])
  const onSiteAddress = useOnSiteAddress({ jobIds, onTab: activeTab === 'on-site', selectedJobId, selectJob: setSelectedJobId })
  /** A box's own screen is open on the On site tab: the page's tabs and its ticket press fold away. */
  const boxOpen = activeTab === 'on-site' && onSiteAddress.openContainerId != null

  const searchPartsForOnSite = useCallback(
    async (term: string): Promise<OnSitePart[]> => {
      // A comma or a bracket is PostgREST's own grammar inside `or`, so the typed words lose them.
      const q = term.trim().toLowerCase().replace(/[,()]/g, ' ').replace(/\s+/g, ' ').trim()
      if (!q) return []
      let qb = supabase.from('material_parts').select('id, name, manufacturer').or(`name.ilike.%${q}%,manufacturer.ilike.%${q}%`).limit(20).order('name')
      if (selectedServiceTypeId) qb = qb.eq('service_type_id', selectedServiceTypeId)
      const { data } = await qb
      return (data ?? []) as OnSitePart[]
    },
    [selectedServiceTypeId]
  )

  useEffect(() => {
    if (!authUser?.id) return
    supabase
      .from('jobs_ledger_team_members')
      .select('job_id')
      .eq('user_id', authUser.id)
      .then(({ data }) => setMyJobIds(new Set((data ?? []).map((r) => r.job_id))))
  }, [authUser?.id])

  useEffect(() => {
    supabase
      .from('service_types')
      .select('id, name')
      .eq('billing_only', false)
      .order('sequence_order', { ascending: true })
      .then(({ data, error: err }) => {
        if (err) {
          setError(err.message)
          return
        }
        const types = (data ?? []) as ServiceType[]
        setServiceTypes(types)
        const plumbing = types.find((st) => st.name === 'Plumbing')
        const defaultId = plumbing?.id ?? types[0]?.id ?? null
        if (defaultId) setSelectedServiceTypeId((prev) => (prev && types.some((st) => st.id === prev) ? prev : defaultId))
      })
  }, [])

  const searchParts = useCallback(
    (term: string) => {
      if (!term.trim()) {
        setPartResults([])
        return
      }
      if (!selectedServiceTypeId) {
        setPartResults([])
        return
      }
      setPartSearching(true)
      const q = term.trim().toLowerCase()
      supabase
        .from('material_parts')
        .select('id, name, manufacturer, notes')
        .eq('service_type_id', selectedServiceTypeId)
        .or(`name.ilike.%${q}%,manufacturer.ilike.%${q}%,notes.ilike.%${q}%`)
        .limit(30)
        .order('name')
        .then(({ data, error: err }) => {
          setPartSearching(false)
          if (err) {
            setError(err.message)
            return
          }
          setPartResults((data ?? []) as MaterialPart[])
        })
    },
    [selectedServiceTypeId]
  )

  useEffect(() => {
    const t = setTimeout(() => searchParts(partSearch), 300)
    return () => clearTimeout(t)
  }, [partSearch, searchParts])

  function addEntry() {
    if (!selectedPart || !fixtureName.trim()) return
    setSaved(false)
    setPoCreateError(null)
    const qty = Math.max(1, Math.round(quantity))
    setEntries((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        fixtureName: fixtureName.trim(),
        partId: selectedPart.id,
        partName: selectedPart.name,
        manufacturer: selectedPart.manufacturer,
        quantity: qty,
        isFixtureSent: false,
      },
    ])
    setSelectedPart(null)
    setQuantity(1)
    setPartSearch('')
    setPartResults([])
  }

  function removeEntry(id: string) {
    setEntries((prev) => prev.filter((e) => e.id !== id))
  }

  function adjustEntryQuantity(id: string, delta: number) {
    setEntries((prev) =>
      prev.map((e) =>
        e.id === id && !e.isFixtureSent ? { ...e, quantity: Math.max(1, Math.round(e.quantity) + delta) } : e
      )
    )
  }

  function sendFixtureToOffice() {
    if (!fixtureName.trim()) return
    setSaved(false)
    setPoCreateError(null)
    setEntries((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        fixtureName: fixtureName.trim(),
        partId: '',
        partName: '',
        manufacturer: null,
        quantity: 1,
        isFixtureSent: true,
      },
    ])
    setFixtureName('')
  }

  async function handleSave() {
    if (!authUser?.id || !selectedJobId || entries.length === 0) return
    setSaving(true)
    setError(null)
    setPoCreateError(null)
    const partEntries = entries.filter((e) => !e.isFixtureSent && e.partId)
    const allRows = entries.map((e, i) => ({
      job_id: selectedJobId,
      fixture_name: e.fixtureName,
      part_id: e.isFixtureSent ? null : e.partId,
      quantity: e.quantity,
      sequence_order: i,
      created_by_user_id: authUser.id,
    }))
    const { data: inserted, error: insertErr } = await supabase
      .from('jobs_tally_parts')
      .insert(allRows)
      .select('id')
    if (insertErr) {
      setError(insertErr.message)
      setSaving(false)
      return
    }
    let poId: string | null = null
    if (partEntries.length > 0) {
      const pEntries = partEntries.map((e) => ({ part_id: e.partId, quantity: e.quantity }))
      const { data: poResult, error: poErr } = await supabase.rpc('create_po_from_job_tally', {
        p_job_id: selectedJobId,
        p_entries: pEntries,
      })
      poId = poResult && typeof poResult === 'object' && 'po_id' in poResult ? (poResult as { po_id: string }).po_id : null
      if (poId && inserted?.length) {
        const partInsertedIds = entries
          .map((e, i) => (!e.isFixtureSent ? inserted[i]?.id : null))
          .filter((id): id is string => !!id)
        if (partInsertedIds.length > 0) {
          await supabase
            .from('jobs_tally_parts')
            .update({ purchase_order_id: poId })
            .in('id', partInsertedIds)
        }
      }
      if (poErr || (poResult && typeof poResult === 'object' && 'error' in poResult)) {
        const msg = poErr?.message ?? (poResult as { error?: string })?.error ?? 'Unknown error'
        setPoCreateError(msg)
      }
    }
    setSaving(false)
    setSaved(true)
    setLastSaveHadPartEntries(partEntries.length > 0)
    setEntries([])
    setFixtureName('')
    setSelectedPart(null)
    setQuantity(1)
    setPartSearch('')
  }

  if (role == null) {
    return <div style={{ padding: '1rem' }}>Loading…</div>
  }

  const selectedJob = jobs.find((j) => j.id === selectedJobId)

  return (
    <div
      style={{
        padding: '1rem',
        // v2.6117: as a flex item in Layout's column with auto side margins, the page was sized by its
        // content, so it (and the tab row with it) grew and shrank with whatever each tab had loaded. Pin
        // it to its container like `.pageWrap` (v2.1003). The max widths are outer widths already (index.css
        // makes every box border-box), so v2.6134 took back the 2rem v2.6117 had added to them.
        width: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
        maxWidth: showTallyTeam && activeTab === 'transactions' ? 760 : 480,
        margin: '0 auto',
      }}
    >
      {/* The title row folds with the tabs while a box is open (punch list #398): the app's bar has Home, and the box's own back press leads to the boxes. */}
      <div data-testid="tally-title" style={{ marginBottom: '1rem', display: boxOpen ? 'none' : 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem' }}>
        <Link to="/dashboard" style={{ fontSize: '0.875rem', color: 'var(--text-link)', textDecoration: 'none' }}>
          ← Dashboard
        </Link>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
          <h1 style={{ fontSize: '1.25rem', margin: 0, fontWeight: 700 }}>Job Parts Tally</h1>
          {activeTab === 'materials-estimate' &&
            (serviceTypes.length === 0 ? (
              <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Loading…</span>
            ) : (
              <select
                value={selectedServiceTypeId ?? ''}
                onChange={(e) => {
                  const id = e.target.value || null
                  setSelectedServiceTypeId(id)
                  setPartResults([])
                  setPartSearch('')
                }}
                style={{
                  padding: '0.25rem 0.5rem',
                  fontSize: '0.8125rem',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 6,
                  background: 'var(--surface)',
                }}
              >
                {serviceTypes.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            ))}
        </div>
      </div>

      {/* While a box is open the page's own tabs and its ticket press fold away (Take from a box, v2.7824): the box's
          screen starts at the top, and the only camera press on it is the box's own. The box's back press brings them back. */}
      <div
        data-testid="tally-tabs"
        style={{
          display: boxOpen ? 'none' : 'flex',
          alignItems: 'center',
          gap: 0,
          borderBottom: '1px solid var(--border)',
          marginBottom: '1rem',
          width: '100%',
        }}
      >
        <button
          type="button"
          onClick={() => {
            setActiveTab('on-site')
            setSearchParams((p) => {
              const next = new URLSearchParams(p)
              next.set('tab', 'on-site')
              return next
            })
          }}
          style={tabStyle(activeTab === 'on-site')}
        >
          On site
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('transactions')
            setSearchParams((p) => {
              const next = new URLSearchParams(p)
              next.set('tab', 'transactions')
              return next
            })
          }}
          style={tabStyle(activeTab === 'transactions')}
        >
          Transactions
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('materials-estimate')
            setSearchParams((p) => {
              const next = new URLSearchParams(p)
              next.set('tab', 'materials')
              return next
            })
          }}
          style={tabStyle(activeTab === 'materials-estimate')}
        >
          Materials Estimate
        </button>
      </div>

      {/* A photo of a supply house ticket, from every tab (punch list #295): the camera first, the job after. */}
      {authUser?.id && !boxOpen ? <TicketPress userId={authUser.id} byName={profileName ?? authUser.email?.split('@')[0] ?? 'someone'} /> : null}

      {activeTab === 'transactions' && isTallyOffice ? (
        <div role="group" aria-label="Whose card charges" style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.25rem' }}>
          {(['team', 'mine'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={tallyTxView === v}
              onClick={() =>
                setSearchParams(
                  (p) => {
                    const next = new URLSearchParams(p)
                    if (v === 'team') next.delete('view')
                    else next.set('view', 'mine')
                    return next
                  },
                  { replace: true },
                )
              }
              style={tabStyle(tallyTxView === v)}
            >
              {v === 'team' ? 'Team' : 'My card'}
            </button>
          ))}
        </div>
      ) : null}

      {activeTab === 'transactions' && showTallyTeam && <TallyTeamQueue canMarkPayroll={canMarkPayroll} />}

      {activeTab === 'transactions' && !showTallyTeam && authUser?.id ? <MyTickets userId={authUser.id} onMatched={() => void loadTallyTransactions()} /> : null}

      {activeTab === 'transactions' && !showTallyTeam && (
        <div style={{ padding: '0.5rem 0 1rem' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'nowrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.35rem',
              marginBottom: '0.5rem',
              width: '100%',
              maxWidth: '100%',
              overflowX: 'auto',
              WebkitOverflowScrolling: 'touch',
            }}
          >
            <div
              style={{
                flex: '1 1 auto',
                minWidth: 0,
                textAlign: 'left',
                paddingRight: '0.25rem',
              }}
            >
              {!tallyTxLoading && tallyTxRowsGlobalFiltered.length > 0 ? (
                <span
                  aria-live="polite"
                  style={{
                    fontSize: '0.8125rem',
                    color: 'var(--text-slate-500)',
                    lineHeight: 1.5,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  <span style={{ fontWeight: 600, color: 'var(--text-700)' }}>Transactions to sort:</span>
                  {tallyUnlinkedCountInScope > 0 ? (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        marginLeft: '0.35rem',
                        padding: '0.125rem 0.5rem',
                        borderRadius: 9999,
                        background: ORANGE_UNDER_WORDS,
                        color: WORDS_ON_ORANGE,
                        fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {tallyUnlinkedCountInScope === 1
                        ? '1 unlinked'
                        : `${tallyUnlinkedCountInScope} unlinked`}
                    </span>
                  ) : (
                    <span>{` ${tallyUnlinkedCountInScope} unlinked`}</span>
                  )}
                  {tallyDebitCardFilterId == null && tallyStaleGloss(tallyCardCounts.staleUnlinked, TALLY_STALE_MIN_AGE_DAYS) != null ? (
                    <span style={{ color: 'var(--text-slate-500)' }} title="The Dashboard's “purchases need a job” card counts only the rows over this age.">
                      {` · ${tallyStaleGloss(tallyCardCounts.staleUnlinked, TALLY_STALE_MIN_AGE_DAYS)} (the Dashboard card's count)`}
                    </span>
                  ) : null}
                  {tallyTxSearchQuery.trim() !== '' ? (
                    <span style={{ color: 'var(--text-slate-500)' }}>
                      {' '}
                      · Showing {tallyTxRowsForSearch.length} of {tallyTxRowsForTable.length}
                    </span>
                  ) : null}
                </span>
              ) : null}
            </div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'nowrap',
                alignItems: 'center',
                gap: '0.35rem',
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                onClick={() => setTallyTxScope('all')}
                aria-pressed={tallyTxScope === 'all'}
                aria-label={
                  tallyTxScope === 'all'
                    ? 'Showing all transactions including assigned to jobs (selected)'
                    : 'Show all transactions including those assigned to jobs'
                }
                style={tallyCardFilterChipButtonStyle(tallyTxScope === 'all')}
              >
                Show all
              </button>
              <button
                type="button"
                onClick={() => setTallyTxScope('unlinked')}
                aria-pressed={tallyTxScope === 'unlinked'}
                aria-label={
                  tallyTxScope === 'unlinked'
                    ? 'Showing only transactions not assigned to jobs (selected)'
                    : 'Show only transactions not assigned to jobs'
                }
                style={tallyCardFilterChipButtonStyle(tallyTxScope === 'unlinked')}
              >
                Show unlinked
              </button>
              {canEditPayrollRules ? (
                <button
                  type="button"
                  onClick={() => {
                    setPayrollRulesSeed(null)
                    setPayrollRulesModalOpen(true)
                  }}
                  title="Manage payroll auto-mark rules and apply them"
                  style={tallyCardFilterChipButtonStyle(false)}
                >
                  Payroll rules
                </button>
              ) : null}
            </div>
          </div>
          {canMarkPayroll && payrollFlaggedIds.size > 0 ? (
            <div style={{ textAlign: 'center', margin: '0 0 0.5rem', fontSize: '0.8125rem', color: '#7c3aed' }}>
              {(() => {
                const rows = tallyTxRowsFiltered.filter((r) => r.is_payroll)
                const total = rows.reduce((s, r) => s + Math.abs(Number(r.amount) || 0), 0)
                return `Payroll: ${rows.length} · $${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
              })()}
            </div>
          ) : null}
          {!tallyTxLoading ? (
            <div
              style={{
                margin: '0 0 0.75rem',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: '100%',
              }}
            >
              {linkedDebitCards.length === 0 ? (
                <p
                  style={{
                    color: 'var(--text-muted)',
                    fontSize: '0.8125rem',
                    margin: 0,
                    lineHeight: 1.5,
                    textAlign: 'center',
                  }}
                >
                  No debit cards linked
                </p>
              ) : (
                <>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'nowrap',
                      alignItems: 'center',
                      gap: '0.35rem',
                      width: '100%',
                      maxWidth: '100%',
                      overflowX: 'auto',
                      WebkitOverflowScrolling: 'touch',
                    }}
                  >
                    <div
                      style={{
                        color: 'var(--text-muted)',
                        fontSize: '0.8125rem',
                        lineHeight: 1.5,
                        textAlign: 'left',
                        flexShrink: 0,
                        paddingRight: '0.25rem',
                      }}
                    >
                      <span style={{ fontWeight: 500, color: 'var(--text-700)' }}>Filter by card</span>
                      <span>
                        {' · '}
                        {linkedDebitCards.length} card{linkedDebitCards.length === 1 ? '' : 's'} linked
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTallyDebitCardFilterId(null)}
                      aria-pressed={tallyDebitCardFilterId === null}
                      aria-label={
                        tallyDebitCardFilterId === null
                          ? 'Showing all cards (selected)'
                          : 'Show transactions from all cards'
                      }
                      style={{
                        ...tallyCardFilterChipButtonStyle(tallyDebitCardFilterId === null),
                        flexShrink: 0,
                      }}
                    >
                      All cards
                    </button>
                    {linkedDebitCards.map((c) => {
                      const label = formatLinkedCardDisplayLabel(c)
                      const active = tallyDebitCardFilterId === c.mercury_debit_card_id
                      return (
                        <button
                          key={c.mercury_debit_card_id}
                          type="button"
                          title={`Full card id: ${c.mercury_debit_card_id}`}
                          onClick={() =>
                            setTallyDebitCardFilterId(active ? null : c.mercury_debit_card_id)
                          }
                          aria-pressed={active}
                          aria-label={
                            active
                              ? `Clear card filter, ${label}`
                              : `Show only transactions for ${label}`
                          }
                          style={{ ...tallyCardFilterChipButtonStyle(active), flexShrink: 0 }}
                        >
                          {label}
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          ) : null}
          {tallyTxError ? (
            // A read is safe to repeat: when the signal returns the list reads again by itself.
            <OfflineRetryPanel
              failure={tallyTxError}
              onRetry={loadTallyTransactions}
              surface="job-tally-transactions"
              idempotent
              busy={tallyTxLoading}
              style={{ margin: '0 0 0.75rem' }}
            />
          ) : null}
          {/* Under a failure no empty line: "No card transactions to show yet" would be a guess. */}
          {tallyTxError ? null : tallyTxLoading ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: 0 }}>Loading…</p>
          ) : tallyTxRows.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: 0, lineHeight: 1.5 }}>
              No card transactions to show yet. Once your debit card is linked to your user, purchases will appear here.
            </p>
          ) : tallyTxRowsGlobalFiltered.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: 0, lineHeight: 1.5 }}>
              Every loaded transaction is before the org minimum posted date (
              <strong>{tallyGlobalMinPostedYmd ?? '—'}</strong>). A dev can change or clear this under Settings, Templates
              &amp; testing, Job Parts Tally.
            </p>
          ) : tallyDebitCardFilterId && tallyTxRowsFiltered.length === 0 ? (
            // Empty words (punch list #184, sweep C): the card filter hides the rows, so its reset is the press.
            <EmptyState main="No transactions for this card." next={{ label: 'Show all cards', onPress: () => setTallyDebitCardFilterId(null) }} />
          ) : tallyTxScope === 'unlinked' &&
            tallyTxRowsFiltered.length > 0 &&
            tallyTxRowsForTable.length === 0 ? (
            // Every charge in view has a job: Show all brings back the linked ones.
            <EmptyState
              main={tallyDebitCardFilterId ? 'No unlinked transactions for this card.' : 'No unlinked transactions.'}
              next={{ label: 'Show all', onPress: () => setTallyTxScope('all') }}
            />
          ) : (
            <>
              {!tallyTxLoading && tallyTxRowsGlobalFiltered.length > 0 ? (
                <div
                  style={{
                    marginBottom: '0.65rem',
                    width: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: '0.35rem',
                      width: '100%',
                    }}
                  >
                    <input
                      id="job-tally-tx-search"
                      type="search"
                      value={tallyTxSearchQuery}
                      onChange={(e) => setTallyTxSearchQuery(e.target.value)}
                      placeholder="Counterparty, Mercury memo, personal memo, job, amount…"
                      autoComplete="off"
                      aria-label="Search transactions"
                      style={{
                        flex: '1 1 200px',
                        minWidth: 0,
                        padding: '0.45rem 0.55rem',
                        fontSize: '0.875rem',
                        lineHeight: 1.35,
                        border: '1px solid var(--border-strong)',
                        borderRadius: 6,
                        color: 'var(--text-strong)',
                      }}
                    />
                    {tallyTxSearchQuery.trim() !== '' ? (
                      <button
                        type="button"
                        onClick={() => setTallyTxSearchQuery('')}
                        style={{
                          flexShrink: 0,
                          padding: '0.4rem 0.65rem',
                          fontSize: '0.8125rem',
                          fontWeight: 500,
                          lineHeight: 1.25,
                          borderRadius: 6,
                          border: '1px solid var(--border-strong)',
                          background: 'var(--surface)',
                          color: 'var(--text-700)',
                          cursor: 'pointer',
                        }}
                      >
                        Clear
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
              {tallyTxRowsForTable.length > 0 &&
              tallyTxSearchQuery.trim() !== '' &&
              tallyTxRowsForSearch.length === 0 ? (
                <EmptyState {...emptyWordsWithPress(emptyWords({ kind: 'filter', noun: 'transactions', query: tallyTxSearchQuery }), { onPress: () => setTallyTxSearchQuery('') })} />
              ) : (
                isSubcontractorLikeRole(role as UserRole) ? (
                  /* Phone card flow (v2.1542): sub-like roles sort purchases card-by-card
                     instead of the sideways-scrolling table. */
                  <TallySortModeCardList
                    rows={tallyTxSorted}
                    unlinkedCount={tallyUnlinkedCountInScope}
                    jobLabelById={tallyJobLabelById}
                    onStartSort={(txId) => {
                      setTallySortModeStartTxId(txId ?? null)
                      setTallySortModeOpen(true)
                    }}
                    onOpenAllocations={(row) => setTallyAllocModalRow(row)}
                    onSaveMyNote={saveTallyUserNoteForCard}
                    ticketByTx={tallyTicketChips}
                  />
                ) : (
                <div
                  style={{
                    overflowX: 'auto',
                    WebkitOverflowScrolling: 'touch',
                    marginLeft: '-0.25rem',
                    marginRight: '-0.25rem',
                  }}
                >
                  <table style={{ width: '100%', minWidth: 380, borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
                <thead>
                  <tr>
                    <TallySortTh label="Posted" column="posted_at" sort={tallyTxSort} onSort={setTallyTxSortForColumn} />
                    <TallySortTh label="Amount" column="amount" sort={tallyTxSort} onSort={setTallyTxSortForColumn} />
                    <TallySortTh label="Counterparty" column="counterparty_name" sort={tallyTxSort} onSort={setTallyTxSortForColumn} />
                  </tr>
                </thead>
                <tbody>
                  {tallyTxSorted.map((row) => {
                    const txId = row.mercury_transaction_id
                    const bankDescription = mercuryBankDescriptionFromRaw(row.raw)
                    const noteText = row.note?.trim() ?? ''
                    const hasNote = noteText.length > 0
                    const noteOpen = tallyOpenNoteTxId === txId
                    const notePanelId = `tally-tx-note-${txId}`
                    const userNoteText = row.tally_user_note?.trim() ?? ''
                    const hasUserNote = userNoteText.length > 0
                    const userNoteOpen = tallyOpenUserNoteTxId === txId
                    const userNotePanelId = `tally-tx-my-note-${txId}`
                    const iconBtnBase: CSSProperties = {
                      flexShrink: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '0.35rem',
                      minWidth: 32,
                      minHeight: 32,
                      margin: 0,
                      borderRadius: 6,
                      cursor: 'pointer',
                    }
                    const saveMyNote = async () => {
                      setTallyUserNoteSaving(true)
                      setTallyUserNoteError(null)
                      try {
                        await withSupabaseRetry(
                          async () =>
                            supabase.rpc('upsert_mercury_tally_transaction_note', {
                              p_mercury_transaction_id: txId,
                              p_body: tallyUserNoteDraft,
                            }),
                          'save tally my note',
                        )
                        const t = tallyUserNoteDraft.trim()
                        setTallyTxRows((prev) =>
                          prev.map((r) => (r.mercury_transaction_id === txId ? { ...r, tally_user_note: t } : r)),
                        )
                      } catch (err) {
                        setTallyUserNoteError(formatErrorMessage(err, 'Could not save note.'))
                      } finally {
                        setTallyUserNoteSaving(false)
                      }
                    }
                    const clearMyNote = async () => {
                      setTallyUserNoteSaving(true)
                      setTallyUserNoteError(null)
                      try {
                        await withSupabaseRetry(
                          async () =>
                            supabase.rpc('upsert_mercury_tally_transaction_note', {
                              p_mercury_transaction_id: txId,
                              p_body: '',
                            }),
                          'clear tally my note',
                        )
                        setTallyUserNoteDraft('')
                        setTallyTxRows((prev) =>
                          prev.map((r) => (r.mercury_transaction_id === txId ? { ...r, tally_user_note: '' } : r)),
                        )
                      } catch (err) {
                        setTallyUserNoteError(formatErrorMessage(err, 'Could not clear note.'))
                      } finally {
                        setTallyUserNoteSaving(false)
                      }
                    }
                    return (
                    <Fragment key={txId}>
                      <tr style={{ borderTop: '1px solid var(--border)' }}>
                        <td style={{ padding: '0.45rem 0.6rem', verticalAlign: 'top' }}>
                          {(() => {
                            const posted = formatTallyPostedParts(row.posted_at)
                            if (!posted) return '—'
                            return (
                              <TallyPostedDateOpenButton
                                posted={posted}
                                onOpen={() => setTallyClockAllocateRow(row)}
                              />
                            )
                          })()}
                        </td>
                        <td
                          style={{
                            padding: '0.45rem 0.6rem',
                            verticalAlign: 'top',
                            whiteSpace: 'nowrap',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          <MoneyText text={formatTallyCurrency(Number(row.amount))} />
                        </td>
                        <td style={{ padding: '0.45rem 0.6rem', verticalAlign: 'top', maxWidth: 220 }}>
                          <>
                                <div
                                  style={{
                                    fontWeight: 500,
                                    color: 'var(--text-strong)',
                                    wordBreak: 'break-word',
                                    marginBottom: 4,
                                  }}
                                >
                                  {row.counterparty_name?.trim() || '—'}
                                </div>
                                {bankDescription ? (
                                  <div style={{ fontSize: '0.72rem', color: 'var(--text-slate-500)', marginBottom: 4 }}>
                                    {bankDescription}
                                  </div>
                                ) : null}
                                <div
                                  style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    alignItems: 'center',
                                    justifyContent: 'flex-end',
                                    gap: '0.35rem',
                                  }}
                                >
                                  {hasNote ? (
                                    <button
                                      type="button"
                                      title="Mercury memo"
                                      onClick={() =>
                                        setTallyOpenNoteTxId(noteOpen ? null : txId)
                                      }
                                      aria-expanded={noteOpen}
                                      aria-controls={notePanelId}
                                      aria-label={
                                        noteOpen
                                          ? 'Hide Mercury memo from Mercury'
                                          : 'Show Mercury memo from Mercury'
                                      }
                                      style={{
                                        ...iconBtnBase,
                                        border: '1px solid var(--border)',
                                        background: 'var(--bg-subtle)',
                                        color: 'var(--text-600)',
                                      }}
                                    >
                                      <MercuryTransactionNoteIcon />
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    title="Add or edit personal memo"
                                    onClick={() => {
                                      setTallyUserNoteError(null)
                                      if (userNoteOpen) {
                                        setTallyOpenUserNoteTxId(null)
                                      } else {
                                        setTallyUserNoteDraft(row.tally_user_note?.trim() ?? '')
                                        setTallyOpenUserNoteTxId(txId)
                                      }
                                    }}
                                    aria-expanded={userNoteOpen}
                                    aria-controls={userNotePanelId}
                                    aria-label={
                                      userNoteOpen
                                        ? 'Hide personal memo'
                                        : 'Add or edit personal memo'
                                    }
                                    style={{
                                      ...iconBtnBase,
                                      border: hasUserNote ? '1px solid #93c5fd' : '1px solid var(--border)',
                                      background: hasUserNote ? 'var(--bg-blue-tint)' : 'var(--bg-subtle)',
                                      color: 'var(--text-blue-700)',
                                      fontSize: '0.6875rem',
                                      fontWeight: 600,
                                      padding: '0.25rem 0.4rem',
                                      minWidth: 0,
                                    }}
                                  >
                                    + memo
                                  </button>
                                </div>
                                {hasNote ? (
                                  <div
                                    id={notePanelId}
                                    role="region"
                                    aria-label="Mercury memo"
                                    hidden={!noteOpen}
                                    style={{
                                      color: 'var(--text-slate-500)',
                                      fontSize: '0.75rem',
                                      marginTop: 6,
                                      wordBreak: 'break-word',
                                    }}
                                  >
                                    {noteText}
                                  </div>
                                ) : null}
                          </>
                        </td>
                      </tr>
                      {userNoteOpen ? (
                        <tr>
                          <td
                            colSpan={3}
                            style={{
                              padding: '0.35rem 0.6rem 0.5rem',
                              verticalAlign: 'top',
                              background: 'var(--bg-page)',
                              borderTop: '1px solid var(--border)',
                            }}
                          >
                            <div
                              id={userNotePanelId}
                              role="region"
                              aria-label="Personal memo"
                              style={{
                                padding: '0.5rem 0.55rem',
                                borderRadius: 6,
                                border: '1px solid var(--border)',
                                background: 'var(--surface)',
                              }}
                            >
                              <div
                                style={{
                                  fontSize: '0.6875rem',
                                  color: 'var(--text-muted)',
                                  marginBottom: 6,
                                }}
                              >
                                Transaction details that will help sorting:{' '}
                                <span style={{ color: 'var(--text-faint)' }}>· max 2000 chars</span>
                              </div>
                              <textarea
                                value={tallyUserNoteDraft}
                                onChange={(e) => setTallyUserNoteDraft(e.target.value)}
                                maxLength={2000}
                                rows={3}
                                style={{
                                  width: '100%',
                                  boxSizing: 'border-box',
                                  font: 'inherit',
                                  fontSize: '0.8125rem',
                                  padding: '0.35rem 0.45rem',
                                  borderRadius: 4,
                                  border: '1px solid var(--border-strong)',
                                  resize: 'vertical',
                                  minHeight: 64,
                                }}
                                disabled={tallyUserNoteSaving}
                              />
                              <div
                                style={{
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  gap: '0.35rem',
                                  marginTop: 8,
                                  alignItems: 'center',
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={() => void saveMyNote()}
                                  disabled={tallyUserNoteSaving}
                                  style={{
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    padding: '0.25rem 0.55rem',
                                    borderRadius: 4,
                                    border: '1px solid #2563eb',
                                    background: '#2563eb',
                                    color: '#fff',
                                    cursor: tallyUserNoteSaving ? 'wait' : 'pointer',
                                    opacity: tallyUserNoteSaving ? 0.75 : 1,
                                  }}
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void clearMyNote()}
                                  disabled={
                                    tallyUserNoteSaving ||
                                    (tallyUserNoteDraft.trim() === '' && !hasUserNote)
                                  }
                                  style={{
                                    fontSize: '0.75rem',
                                    fontWeight: 500,
                                    padding: '0.25rem 0.55rem',
                                    borderRadius: 4,
                                    border: '1px solid var(--border)',
                                    background: 'var(--surface)',
                                    color: 'var(--text-700)',
                                    cursor: tallyUserNoteSaving ? 'wait' : 'pointer',
                                  }}
                                >
                                  Clear
                                </button>
                              </div>
                              {tallyUserNoteError ? (
                                <p
                                  style={{
                                    color: 'var(--text-red-700)',
                                    fontSize: '0.75rem',
                                    margin: '6px 0 0',
                                  }}
                                >
                                  {tallyUserNoteError}
                                </p>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      ) : null}
                      <tr>
                        <td
                          colSpan={3}
                          style={{
                            padding: '0.25rem 1rem 0.45rem 0.6rem',
                            verticalAlign: 'top',
                            fontSize: '0.8125rem',
                            textAlign: 'right',
                          }}
                        >
                          {(() => {
                            const jobEntries = tallyUniqueJobSplitEntries(row.job_splits)
                            const rowFlexEnd: CSSProperties = {
                              display: 'flex',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              justifyContent: 'flex-end',
                              gap: '0.35rem',
                            }
                            const assignJobsCompactBtn = (
                              <button
                                type="button"
                                onClick={() => setTallyAllocModalRow(row)}
                                style={{
                                  fontSize: '0.75rem',
                                  fontWeight: 500,
                                  lineHeight: 1.25,
                                  padding: '0.15rem 0.45rem',
                                  minHeight: 0,
                                  borderRadius: 4,
                                  border: '1px solid #93c5fd',
                                  background: 'var(--bg-blue-tint)',
                                  color: 'var(--text-blue-700)',
                                  cursor: 'pointer',
                                }}
                              >
                                Assign jobs
                              </button>
                            )
                            const markPayrollBtn = canMarkPayroll ? (
                              <button
                                type="button"
                                onClick={() => setPendingPayrollTx(row)}
                                title="Mark as payroll — resolves this transaction without allocating it to any job"
                                style={{
                                  fontSize: '0.75rem',
                                  fontWeight: 500,
                                  lineHeight: 1.25,
                                  padding: '0.15rem 0.45rem',
                                  minHeight: 0,
                                  borderRadius: 4,
                                  border: '1px solid var(--border-strong)',
                                  background: 'var(--surface)',
                                  color: 'var(--text-muted)',
                                  cursor: 'pointer',
                                }}
                              >
                                Mark payroll
                              </button>
                            ) : null
                            if (canMarkPayroll && row.is_payroll) {
                              return (
                                <div style={tallyJobsSubRowBannerStyle(true)}>
                                  <div style={rowFlexEnd}>
                                    <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#7c3aed' }}>Payroll ✓</span>
                                    <span aria-hidden="true" style={{ color: '#c4b5fd' }}>{' | '}</span>
                                    <button
                                      type="button"
                                      onClick={() => void setTallyPayrollFlag(row.mercury_transaction_id, false)}
                                      style={{
                                        fontSize: '0.75rem',
                                        fontWeight: 500,
                                        padding: '0.15rem 0.45rem',
                                        borderRadius: 4,
                                        border: '1px solid var(--border-strong)',
                                        background: 'var(--surface)',
                                        color: 'var(--text-muted)',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      Unmark
                                    </button>
                                  </div>
                                </div>
                              )
                            }
                            if (jobEntries.length > 0) {
                              return (
                                <div style={tallyJobsSubRowBannerStyle(true)}>
                                  <div style={rowFlexEnd}>
                                    {jobEntries.map((j, i) => (
                                      <Fragment key={j.jobId}>
                                        {i > 0 ? (
                                          <span aria-hidden="true" style={{ color: '#6ee7b7' }}>
                                            ;{' '}
                                          </span>
                                        ) : null}
                                        <button
                                          type="button"
                                          onClick={() => setTallyJobDrilldown({ jobId: j.jobId, label: j.label })}
                                          aria-label={`View transactions for ${j.label}`}
                                          style={{
                                            fontSize: '0.8125rem',
                                            fontWeight: 500,
                                            color: 'var(--text-blue-700)',
                                            background: 'none',
                                            border: 'none',
                                            padding: 0,
                                            cursor: 'pointer',
                                            textDecoration: 'underline',
                                            textUnderlineOffset: 2,
                                            fontFamily: 'inherit',
                                            textAlign: 'inherit',
                                          }}
                                        >
                                          {j.label}
                                        </button>
                                      </Fragment>
                                    ))}
                                    <span aria-hidden="true" style={{ color: '#047857' }}>
                                      {' | '}
                                    </span>
                                    {assignJobsCompactBtn}
                                  </div>
                                </div>
                              )
                            }
                            if (row.jobs_summary?.trim()) {
                              return (
                                <div style={tallyJobsSubRowBannerStyle(true)}>
                                  <div style={rowFlexEnd}>
                                    <span style={{ color: 'var(--text-strong)' }}>{row.jobs_summary.trim()}</span>
                                    <span aria-hidden="true" style={{ color: '#047857' }}>
                                      {' | '}
                                    </span>
                                    {assignJobsCompactBtn}
                                  </div>
                                </div>
                              )
                            }
                            if (row.invoices_summary?.trim()) {
                              return (
                                <div style={tallyJobsSubRowBannerStyle(true)}>
                                  <div style={rowFlexEnd}>
                                    <span style={{ color: 'var(--text-strong)' }}>
                                      Invoice: {row.invoices_summary.trim()}
                                    </span>
                                    <span aria-hidden="true" style={{ color: '#047857' }}>
                                      {' | '}
                                    </span>
                                    {assignJobsCompactBtn}
                                  </div>
                                </div>
                              )
                            }
                            return (
                              <div style={tallyJobsSubRowBannerStyle(false)}>
                                <div style={{ ...rowFlexEnd, width: '100%' }}>
                                  <span style={{ fontSize: '0.75rem', color: 'var(--text-amber-800)' }}>No jobs assigned yet</span>
                                  <span aria-hidden="true" style={{ color: 'var(--text-amber-800)' }}>
                                    {' | '}
                                  </span>
                                  {assignJobsCompactBtn}
                                  {markPayrollBtn}
                                </div>
                              </div>
                            )
                          })()}
                        </td>
                      </tr>
                    </Fragment>
                    )
                  })}
                </tbody>
              </table>
                </div>
                )
              )}
            </>
          )}
        </div>
      )}

      {activeTab === 'materials-estimate' && (
        <>
      {error && (
        <p style={{ color: 'var(--text-red-700)', marginBottom: '1rem', fontSize: '0.875rem' }}>{error}</p>
      )}

      {saved && (
        <div style={{ marginBottom: '1rem' }}>
          <p style={{ color: 'var(--text-green-600)', fontSize: '0.875rem', fontWeight: 500, margin: 0 }}>
            Parts saved.
            {poCreateError ? (
              <span style={{ color: 'var(--text-red-700)', display: 'block', marginTop: '0.25rem' }}>
                Purchase order could not be created: {poCreateError}. You can create one manually in Materials.
              </span>
            ) : lastSaveHadPartEntries ? (
              ' Purchase order created.'
            ) : null}
          </p>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: '0.25rem', marginBottom: 0 }}>
            You can tally another job or go back to Dashboard.
          </p>
        </div>
      )}

      {/* Step 1: Select job */}
      <div style={{ marginBottom: '1.5rem' }}>
        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, fontSize: '1rem' }}>
          Job / HCP
        </label>
        {jobsLoading ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>Loading jobs…</p>
        ) : jobs.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            No jobs assigned. Ask your supervisor to add you as a team member on a job.
          </p>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setJobPickerOpen(true)}
              style={{
                width: '100%',
                padding: '0.75rem 1rem',
                fontSize: '1rem',
                minHeight: TOUCH_MIN,
                border: '1px solid var(--border-strong)',
                borderRadius: 8,
                background: 'var(--surface)',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
              }}
            >
              <span>
                {selectedJob
                  ? `${selectedJob.hcp_number || '—'} · ${selectedJob.job_name || '—'}`
                  : 'Choose job…'}
              </span>
              <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>▼</span>
            </button>
            {jobPickerOpen && (
              <TallyChooseJobSheet
                jobs={jobs}
                onlyIds={showMyJobsOnly ? myJobIds : null}
                onClearOnly={() => setShowMyJobsOnly(false)}
                selectedJobId={selectedJobId}
                viewerUserId={authUser?.id ?? null}
                onPick={(id) => {
                  onSiteAddress.pickJob(id)
                  setJobPickerOpen(false)
                }}
                onClose={() => setJobPickerOpen(false)}
              />
            )}
            {!isSubcontractorLikeRole(role as UserRole) && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.5rem', fontWeight: 400, fontSize: '0.875rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={showMyJobsOnly}
                  onChange={(e) => setShowMyJobsOnly(e.target.checked)}
                />
                Show my jobs only
              </label>
            )}
          </>
        )}
      </div>

      {selectedJob && (
        <>
          {/* Step 2: Fixture name */}
          <div style={{ marginBottom: '1.5rem' }}>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, fontSize: '1rem' }}>
              Fixture or tie-in
            </label>
            <input
              type="text"
              value={fixtureName}
              onChange={(e) => setFixtureName(e.target.value)}
              placeholder="e.g. Kitchen sink, Water heater"
              style={{
                width: '100%',
                padding: '0.75rem 1rem',
                fontSize: '1rem',
                minHeight: TOUCH_MIN,
                boxSizing: 'border-box',
                border: '1px solid var(--border-strong)',
                borderRadius: 8,
              }}
            />
            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
              Fill in parts or{' '}
              <button
                type="button"
                onClick={sendFixtureToOffice}
                disabled={!fixtureName.trim()}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: 'var(--text-link)',
                  textDecoration: 'underline',
                  cursor: fixtureName.trim() ? 'pointer' : 'not-allowed',
                  fontSize: 'inherit',
                }}
              >
                send
              </button>
              {' '}this item to the office for them to price.
            </p>
          </div>

          {/* Step 3: Search part (hidden when part selected; re-shown after Add or Cancel) */}
          {!selectedPart && (
            <div style={{ marginBottom: '1.5rem' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, fontSize: '1rem' }}>
                Search part
              </label>
              <input
                type="text"
                value={partSearch}
                onChange={(e) => setPartSearch(e.target.value)}
                placeholder="Part name or manufacturer"
                style={{
                  width: '100%',
                  padding: '0.75rem 1rem',
                  fontSize: '1rem',
                  minHeight: TOUCH_MIN,
                  boxSizing: 'border-box',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 8,
                }}
              />
              {partSearching && <p style={{ marginTop: '0.25rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>Searching…</p>}
              {partResults.length > 0 && (
                <ul style={{ listStyle: 'none', padding: 0, margin: '0.5rem 0 0 0', border: '1px solid var(--border)', borderRadius: 8, maxHeight: 200, overflow: 'auto' }}>
                  {partResults.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedPart(p)}
                        style={{
                          display: 'block',
                          width: '100%',
                          padding: '0.75rem 1rem',
                          textAlign: 'left',
                          border: 'none',
                          borderBottom: '1px solid var(--border)',
                          background: 'var(--surface)',
                          cursor: 'pointer',
                          fontSize: '1rem',
                          minHeight: TOUCH_MIN,
                        }}
                      >
                        {p.name}
                        {p.manufacturer && (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginLeft: '0.5rem' }}>
                            {' · '}{p.manufacturer}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Step 4: Quantity + Add */}
          {selectedPart && (
            <div style={{ marginBottom: '1.5rem', padding: '1rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-subtle)' }}>
              <p style={{ margin: '0 0 0.5rem 0', fontWeight: 500 }}>
                {selectedPart.name}
                {selectedPart.manufacturer && (
                  <span style={{ color: 'var(--text-muted)', marginLeft: '0.5rem' }}>{' · '}{selectedPart.manufacturer}</span>
                )}
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  {quantity > 1 && (
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      style={{
                        width: TOUCH_MIN,
                        height: TOUCH_MIN,
                        padding: 0,
                        fontSize: '1.25rem',
                        border: '1px solid var(--border-strong)',
                        borderRadius: 8,
                        background: 'var(--surface)',
                        cursor: 'pointer',
                      }}
                    >
                      −
                    </button>
                  )}
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Math.round(parseFloat(e.target.value) || 1)))}
                    style={{
                      width: '5rem',
                      padding: '0.5rem',
                      fontSize: '1rem',
                      textAlign: 'center',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 8,
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => q + 1)}
                    style={{
                      width: TOUCH_MIN,
                      height: TOUCH_MIN,
                      padding: 0,
                      fontSize: '1.25rem',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 8,
                      background: 'var(--surface)',
                      cursor: 'pointer',
                    }}
                  >
                    +
                  </button>
                </div>
                <button
                  type="button"
                  onClick={addEntry}
                  disabled={!fixtureName.trim()}
                  style={{
                    padding: '0.75rem 1.25rem',
                    fontSize: '1rem',
                    fontWeight: 600,
                    background: '#2563eb',
                    color: 'white',
                    border: 'none',
                    borderRadius: 8,
                    cursor: fixtureName.trim() ? 'pointer' : 'not-allowed',
                    minHeight: TOUCH_MIN,
                  }}
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPart(null)}
                  style={{
                    padding: '0.75rem 1rem',
                    fontSize: '0.875rem',
                    background: 'var(--bg-muted)',
                    color: 'var(--text-700)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: 8,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Entries list */}
          {entries.length > 0 && (
            <div style={{ marginBottom: '1.5rem' }}>
              <h2 style={{ fontSize: '1rem', margin: '0 0 0.5rem 0', fontWeight: 600 }}>Parts to save</h2>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {entries.map((e) => (
                  <li
                    key={e.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.75rem 1rem',
                      marginBottom: '0.5rem',
                      border: e.isFixtureSent ? '1px solid var(--border-green)' : '1px solid var(--border)',
                      borderRadius: 8,
                      background: e.isFixtureSent ? 'var(--bg-green-100)' : 'var(--surface)',
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 500 }}>{e.fixtureName}</span>
                      {e.isFixtureSent ? (
                        <div style={{ fontSize: '0.875rem', color: 'var(--text-green-700)', marginTop: '0.25rem' }}>
                          Sent to office for pricing
                        </div>
                      ) : (
                        <>
                          <span style={{ color: 'var(--text-muted)', marginLeft: '0.5rem' }}>{' · '}{e.partName}</span>
                          {e.manufacturer && (
                            <span style={{ color: 'var(--text-faint)', fontSize: '0.875rem', marginLeft: '0.25rem' }}>
                              ({e.manufacturer})
                            </span>
                          )}
                          <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                            Qty: {e.quantity}
                          </div>
                        </>
                      )}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {!e.isFixtureSent && e.quantity > 1 && (
                          <button
                            type="button"
                            onClick={() => adjustEntryQuantity(e.id, -1)}
                            style={{
                              width: TOUCH_MIN,
                              height: TOUCH_MIN,
                              padding: 0,
                              fontSize: '1rem',
                              border: '1px solid var(--border-strong)',
                              borderRadius: 8,
                              background: 'var(--surface)',
                              cursor: 'pointer',
                            }}
                            title="Decrease by 1"
                          >
                            ↓
                          </button>
                        )}
                        {!e.isFixtureSent && (
                          <button
                            type="button"
                            onClick={() => adjustEntryQuantity(e.id, 1)}
                            style={{
                              width: TOUCH_MIN,
                              height: TOUCH_MIN,
                              padding: 0,
                              fontSize: '1rem',
                              border: '1px solid var(--border-strong)',
                              borderRadius: 8,
                              background: 'var(--surface)',
                              cursor: 'pointer',
                            }}
                            title="Increase by 1"
                          >
                            ↑
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeEntry(e.id)}
                          style={{
                            padding: '0.5rem',
                            minWidth: TOUCH_MIN,
                            minHeight: TOUCH_MIN,
                            fontSize: '0.875rem',
                            background: 'var(--bg-red-100)',
                            color: 'var(--text-red-800)',
                            border: 'none',
                            borderRadius: 8,
                            cursor: 'pointer',
                          }}
                        >
                          Remove
                        </button>
                      </div>
                      <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{e.fixtureName}</span>
                    </div>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                style={{
                  width: '100%',
                  padding: '1rem 1.5rem',
                  marginTop: '0.75rem',
                  fontSize: '1.125rem',
                  fontWeight: 600,
                  background: '#059669',
                  color: 'white',
                  border: 'none',
                  borderRadius: 8,
                  cursor: saving ? 'not-allowed' : 'pointer',
                  minHeight: TOUCH_MIN,
                }}
              >
                {saving ? 'Sending…' : 'Send to Office'}
              </button>
            </div>
          )}
        </>
      )}
        </>
      )}

      {activeTab === 'on-site' && (
        <TallyOnSiteTab
          jobs={jobs}
          jobsLoading={jobsLoading}
          selectedJobId={selectedJobId}
          onPickJob={onSiteAddress.pickJob}
          byUserId={authUser?.id ?? null}
          byName={profileName ?? authUser?.email?.split('@')[0] ?? 'someone'}
          searchParts={searchPartsForOnSite}
          initialContainerId={onSiteAddress.asked.containerId}
          initialStickerCode={onSiteAddress.asked.stickerCode}
          askSeq={onSiteAddress.asked.seq}
          onOpenContainer={onSiteAddress.reportOpen}
          onOpenSticker={onSiteAddress.reportSticker}
          boxBack={fromMaterials && selectedJobId ? { label: 'Back to Materials', onBack: () => navigate(materialsJobPage(selectedJobId)) } : undefined}
        />
      )}

      <TallyJobTransactionsModal
        open={tallyJobDrilldown !== null}
        onClose={() => setTallyJobDrilldown(null)}
        jobId={tallyJobDrilldown?.jobId ?? null}
        jobLabel={tallyJobDrilldown?.label ?? ''}
        rows={tallyTxRowsGlobalFiltered}
      />

      <TallyClockWindowAllocateModal
        open={tallyClockAllocateRow !== null}
        onClose={() => setTallyClockAllocateRow(null)}
        userId={authUser?.id ?? null}
        transactionId={tallyClockAllocateRow?.mercury_transaction_id ?? null}
        swipeAtIso={tallyClockAllocateRow ? mercurySwipeAtIso(tallyClockAllocateRow.raw, tallyClockAllocateRow.posted_at) : null}
        transactionAmount={
          tallyClockAllocateRow != null ? Number(tallyClockAllocateRow.amount) : 0
        }
        onSaved={() => {
          setTallyClockAllocateRow(null)
          void loadTallyTransactions()
        }}
      />

      {authUser?.id ? (
        <TallySortPurchaseModal
          open={tallySortModeOpen}
          rows={tallyTxSorted}
          startTxId={tallySortModeStartTxId}
          userId={authUser.id}
          onClose={() => setTallySortModeOpen(false)}
          onSaved={() => void loadTallyTransactions()}
          onOpenFullAssign={(row) => {
            setTallySortModeOpen(false)
            setTallyAllocModalRow(row)
          }}
          ticketJobByTx={tallyTicketJobs}
        />
      ) : null}

      <MercuryTransactionAllocationsModal
        open={tallyAllocModalRow !== null}
        onClose={() => setTallyAllocModalRow(null)}
        transaction={tallyAllocModalRow ? mercuryTxRowFromTallyRpc(tallyAllocModalRow) : null}
        initialAllocations={tallyAllocModalRow ? parseTallyJobSplitsJson(tallyAllocModalRow.job_splits) : []}
        initialPersonId={null}
        initialUserId={null}
        jobLabelById={tallyJobLabelById}
        nicknameByDebitCard={tallyNicknameByDebitCard}
        nicknameByAccount={tallyNicknameByAccount}
        usersOptions={[]}
        tallySelfService
        recentPersonPicksStorageKey={null}
        onSaved={() => {
          setTallyAllocModalRow(null)
          void loadTallyTransactions()
        }}
      />
      {canEditPayrollRules ? (
        <TallyPayrollRulesModal
          open={payrollRulesModalOpen}
          onClose={() => {
            setPayrollRulesModalOpen(false)
            setPayrollRulesSeed(null)
          }}
          autoApply={payrollAutoApply}
          onToggleAutoApply={(next) => {
            setPayrollAutoApply(next)
            try {
              localStorage.setItem('jobs-tally-payroll-autoapply', String(next))
            } catch {
              // session-only if unavailable
            }
          }}
          onApplyNow={() => applyPayrollRules()}
          sampleTransactions={tallyTxRows}
          initialForm={payrollRulesSeed}
          onRuleSaved={() => void applyPayrollRules()}
        />
      ) : null}
      {canMarkPayroll ? (
        <TallyMarkPayrollConfirmModal
          open={pendingPayrollTx !== null}
          busy={payrollMarkBusy}
          counterpartyName={pendingPayrollTx?.counterparty_name ?? null}
          bankDescription={pendingPayrollTx ? mercuryBankDescriptionFromRaw(pendingPayrollTx.raw) : null}
          amountLabel={pendingPayrollTx ? formatTallyCurrency(Number(pendingPayrollTx.amount)) : ''}
          postedLabel={(() => {
            const posted = pendingPayrollTx ? formatTallyPostedParts(pendingPayrollTx.posted_at) : null
            return posted ? `${posted.date} · ${posted.weekday}` : null
          })()}
          onCancel={() => setPendingPayrollTx(null)}
          onConfirm={() => {
            const tx = pendingPayrollTx
            if (!tx || payrollMarkBusy) return
            setPayrollMarkBusy(true)
            // setTallyPayrollFlag never throws — it catches and toasts internally.
            void setTallyPayrollFlag(tx.mercury_transaction_id, true).finally(() => {
              setPayrollMarkBusy(false)
              setPendingPayrollTx(null)
            })
          }}
          // Payroll RULES are the controller's and a dev's (the rules modal mounts under canEditPayrollRules) — no door for the rest (v2.3837, v2.6761).
          onCreateRule={
            canEditPayrollRules
              ? () => {
                  const tx = pendingPayrollTx
                  if (!tx) return
                  setPayrollRulesSeed(buildPayrollRuleSeedFromTransaction(tx))
                  setPendingPayrollTx(null)
                  setPayrollRulesModalOpen(true)
                }
              : undefined
          }
        />
      ) : null}
    </div>
  )
}
