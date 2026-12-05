import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Database, Json } from '../../types/database'
import { supabase } from '../../lib/supabase'
import { addWorker } from '../../lib/people/addWorker'
import { withSupabaseRetry, formatErrorMessage } from '../../utils/errorHandling'
import { fetchAllRows } from '../../lib/supabasePaging'
import { useToastContext } from '../../contexts/ToastContext'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { mercuryBankDescriptionFromRaw } from '../../lib/mercuryBankDescriptionFromRaw'
import { useCategoryTags } from '../../lib/banking/categoryTagsData'
import { BankingMercuryCategoryTagsModal } from './BankingMercuryCategoryTagsModal'
import {
  buildMercuryTxSearchHaystackWithJobPerson,
  mercuryTxMatchesSearchQuery,
  type BankingMercurySearchNicknames,
} from '../../lib/bankingMercurySearch'
import type { MercuryJobSplit } from '../MercuryTransactionAllocationsModal'
import { ensureDragSortDefaultLabels, isInternalTransfersLabel } from '../../lib/dragSortDefaultLabels'
import {
  clearAccountingLedgerFiltersStorage,
  readAccountingApprovalsGroupByLabel,
  readAccountingLedgerFiltersRaw,
  readAccountingLedgerSort,
  writeAccountingApprovalsGroupByLabel,
  writeAccountingLedgerFiltersRaw,
  writeAccountingLedgerSort,
} from '../../lib/bankingDragSortStorage'
import {
  compareMercuryLedgerRows,
  DEFAULT_MERCURY_LEDGER_SORT,
  nextMercuryLedgerSortState,
  type MercuryLedgerSortState,
} from '../../lib/bankingMercuryLedgerTableSort'
import {
  activeBankingAccountingLedgerFilterCount,
  defaultBankingAccountingLedgerFilters,
  filterRowsByAccountingLedgerFilters,
  parseBankingAccountingLedgerFiltersJson,
  serializeBankingAccountingLedgerFiltersForStorage,
  withLedgerFilterKindsNormalizedIfAllSelected,
  type BankingAccountingLedgerFiltersV1,
} from '../../lib/bankingAccountingLedgerFilters'
import {
  counterpartyFrequenciesAboveMin,
  counterpartyFrequencyCountMap,
  counterpartyNameFrequencyKey,
} from '../../lib/bankingMercuryCounterpartyFrequency'
import {
  accountingRuleLabelDisplayText,
  accountingRuleRowMatchesSearch,
  sortAccountingRulesForTable,
} from '../../lib/accountingRulesTableSearch'
import { mercuryTxDragSortBankNoteRowVisible } from './MercuryTxNotesDisclosure'
import {
  type AccountingLabelRuleCriteriaV1,
  accountingRuleEffectiveClauseCount,
  matchAccountingLabelRuleCriteria,
  parseAccountingLabelRuleCriteria,
} from '../../lib/accountingLabelRuleMatch'
import { approveAllDead, approveAllPressLook } from '../../lib/accountingApproveAllPress'
import { buildAccountingRuleOverlapReport } from '../../lib/accountingRuleOverlap'
import {
  buildAccountingRulesToInsert,
  type ApplyRulesToInsertRow,
} from '../../lib/applyAccountingRulesPreflight'
import {
  buildAutoApplySignature,
  shouldAutoApplyAccountingRules,
} from '../../lib/accountingApplyRulesAutoTrigger'
import {
  ACCOUNTING_LABEL_AUTO_APPROVE_SETTING_KEY,
  parseAutoApproveSettingValue,
  shouldAutoApproveSuggestion,
} from '../../lib/accountingLabelAutoApprove'
import { recordNavClick } from '../../lib/navClickTelemetry'
import { AR_APPLIED_INCOME_SETTING_KEY, parseArIncomeSettingValue } from '../../lib/jobs/arBankLabel'
import { isMissingRpcError } from '../../lib/customers/customersListBundle'
import { BankingMercuryAccountingOverlapsModal } from './BankingMercuryAccountingOverlapsModal'
import { BankingMercuryAccountingApplyRulesConfirmModal } from './BankingMercuryAccountingApplyRulesConfirmModal'
import { BankingMercuryAccountingRulesModal } from './BankingMercuryAccountingRulesModal'
import { AccountingApprovalCard } from './AccountingApprovalCard'
import type { SearchableSelectOption, SearchableSelectSelectableOption } from '../SearchableSelect'
import { bankingPersonKindTag, parseBankingAttributionValue } from '../../lib/bankingAttributionOptions'
import { useIsNarrowScreen } from '../../hooks/useIsNarrowScreen'
import {
  BACKFILL_READ_CHUNK,
  BACKFILL_WRITE_CHUNK,
  chunkIds,
  planAttributionBackfill,
} from '../../lib/banking/ruleAttributionBackfill'
import { AccountingApprovalGroupHeader } from './AccountingApprovalGroupHeader'
import { BankingMercuryDuplicatesPanel } from './BankingMercuryDuplicatesPanel'
import {
  filterApprovalItems,
  groupApprovalItemsByLabel,
  type ApprovalGroupItem,
} from '../../lib/accountingApprovalGroups'
import {
  BankingMercuryDragSortLedgerNotesEditorRow,
  BankingMercuryDragSortLedgerNotesPreviewRow,
  BankingMercuryDragSortLedgerRow,
  BankingMercuryDragSortLedgerThead,
  dragSortJobPrimaryLine,
  dragSortPersonSubline,
  formatBankingDate,
  formatUsd,
  mercuryTxCombinedNoteInlineText,
  mercuryTxPipeLineAriaLabel,
} from './bankingMercuryDragSortLedger'
import { MERCURY_TRANSACTIONS_BANKING_LIST_COLUMNS } from '../../lib/fetchMercuryTransactionRaws'
import {
  AccountingRuleFormModal,
  emptyRuleForm,
  ruleRowToForm,
  suggestedRuleNameFromCounterparty,
  type AccountingRuleFormState,
  type AccountingRuleSaveDraft,
} from './AccountingRuleFormModal'
import { AccountingLabelQuickAssignModal } from './AccountingLabelQuickAssignModal'
import { BankingMercuryAccountingLedgerFilterModal } from './BankingMercuryAccountingLedgerFilterModal'
import { MercuryCounterpartyFrequencyModal } from './MercuryCounterpartyFrequencyModal'
import { EmptyState } from '../EmptyState'
import { emptyWords, emptyWordsWithPress } from '../../lib/emptyWords'
import { bankingTableEmptyWords } from '../../lib/banking/bankingEmptyWords'
import { MoneyText } from '../Money'

type MercuryTxRow = Database['public']['Tables']['mercury_transactions']['Row']
type DragLabelRow = Database['public']['Tables']['mercury_drag_sort_labels']['Row']
type RuleRow = Database['public']['Tables']['mercury_accounting_label_rules']['Row']
type SuggestionRow = Database['public']['Tables']['mercury_accounting_label_suggestions']['Row']

export type BankingMercuryAccountingMercurySearchEnrich = {
  allocationsByTxId: Map<string, MercuryJobSplit[]>
  jobLabelById: Record<string, string>
  personIdByTxId: Map<string, string | null>
  userIdByTxId: Map<string, string | null>
  personNameById: Record<string, string>
  userNameById: Record<string, string>
}

export type BankingMercuryAccountingTabProps = {
  userId: string
  filteredTransactions: MercuryTxRow[]
  loading: boolean
  loadError: string | null
  mercurySearchNicknameCtx: BankingMercurySearchNicknames
  mercurySearchEnrich: BankingMercuryAccountingMercurySearchEnrich
  allocationsByTxId: Map<string, MercuryJobSplit[]>
  personIdByTxId: Map<string, string | null>
  userIdByTxId: Map<string, string | null>
  personNameById: Record<string, string>
  userNameById: Record<string, string>
  jobLabelById: Record<string, string>
  nicknameByDebitCard: Record<string, string>
  onEditAllocations?: (r: MercuryTxRow) => void
  orgNotesByTxId: Map<string, string>
  onOrgNoteUpdated: (txId: string, body: string) => void
  /**
   * **Hide labeled transactions** toggle. Lifted to `Banking.tsx` so the
   * parent's tab-aware `loadRowsForActiveView` can swap to the unlabeled-only
   * RPC when this is on (the default for the Accounting tab).
   */
  hideLabeledTransactions: boolean
  /** Toolbar checkbox handler; parent persists per-user. */
  onHideLabeledTransactionsChange: (v: boolean) => void
  /**
   * **Apply rules by default** toggle (RECENT_FEATURES v2.580). When on,
   * the auto-apply effect runs `computeApplyRulesPreflight` →
   * `executeApplyRules` after every successful transaction load, bypassing
   * the 200-match confirm modal but preserving the 500-per-click cap.
   * Lifted to `Banking.tsx` for per-user persistence.
   */
  applyRulesByDefault: boolean
  onApplyRulesByDefaultChange: (v: boolean) => void
  /**
   * Monotonic counter the parent bumps after `handleSync` and
   * `handleBackfill`. The child watches it in a ref-reset effect that
   * nulls `lastAutoAppliedSignatureRef`, so a fresh Mercury sync re-fires
   * one auto-apply pass even when the unlabeled id set didn't change
   * (e.g. a sync that only updated counterparties).
   */
  autoApplyResetTick: number
  /**
   * The caller's role (Banking's `myRole`). Gates the org-level **Rule matches
   * approve themselves** switch (dev / master_technician may flip it; everyone
   * else sees its state) and tags `label_suggestion_approved` telemetry. The
   * switch replaced the per-user v2.581 "Approve by default" browser effect —
   * approval now happens server-side where the suggestion is minted
   * (`auto_approve_pending_accounting_label_suggestions`).
   */
  myRole: string | null
  /**
   * Called after a successful mutation that adds or removes a row in
   * `mercury_transaction_drag_sort_assignments` (manual label apply / clear,
   * approve, approve all). Lets the parent re-fire `loadRowsForActiveView`
   * so the unlabeled-only list shrinks (or grows) in place. Reject and
   * Apply-rules don't touch the assignments table directly, so they do not
   * call this.
   */
  onAfterAssignmentChange?: () => void
  /** Quick-assign person write (v2.1742): parent patches its attribution maps so the row updates live. */
  onAttributionChange?: (
    txId: string,
    patch: { personId: string | null; userId: string | null; displayName: string | null },
  ) => void
  /**
   * Keyset infinite-scroll for the "show labeled" (Hide labeled = off) view.
   * The parent paginates `list_mercury_transactions_keyset`; this child fires
   * `onLoadMoreLabeled` as the user nears the bottom. `labeledHasMore` is
   * already gated to the Accounting-show-labeled state by the parent, so the
   * trigger is inert (no-op) on the Hide-on / other-tab paths.
   */
  labeledHasMore?: boolean
  labeledLoadingMore?: boolean
  onLoadMoreLabeled?: () => void
  /** People/users for the rule form's "Also attribute to person" field (v2.1725). */
  attributionOptions?: SearchableSelectOption[]
  /** Present only while a Banking filter (account, kind, search) is on: clears them, the empty table's press. */
  onClearBankingFilters?: () => void
}

type PendingApproval = {
  suggestionId: string
  txId: string
  tx: MercuryTxRow | null
  ruleId: string
  ruleName: string
  suggestedLabelId: string
  suggestedLabelName: string
  /** When the rule made the suggestion: the group header's age (punch list #184 sweep B). */
  createdAt: string | null
}

function criteriaToJson(c: AccountingLabelRuleCriteriaV1): NonNullable<Json> {
  return c as unknown as NonNullable<Json>
}

const TEST_PREVIEW_LIMIT = 40

/**
 * Hard ceiling on how many pending suggestions one **Apply rules to transactions**
 * click can create. Above this we slice — even if the user confirmed the preflight
 * — so the Approvals UI never paints the full match set when it's huge. Forces the
 * natural review-then-iterate cadence the page is built around.
 */
const APPLY_RULES_PER_CLICK_CAP = 500

/**
 * Threshold above which **Apply rules** prompts the user via
 * `BankingMercuryAccountingApplyRulesConfirmModal` instead of inserting silently.
 * Inserts under this threshold (the common case) are unchanged.
 */
const APPLY_RULES_CONFIRM_THRESHOLD = 200

/**
 * Initial visible window of approval cards in the Approvals section. The list
 * uses **Show 50 more** + **Show all** controls to extend the window — keeps
 * first-paint of large queues bounded without dropping any data.
 */
const APPROVALS_PAGE_SIZE = 50

type ApplyRulesPreflight = {
  toInsert: ApplyRulesToInsertRow[]
  totalMatches: number
}

/**
 * Hard cap on `.in('id', ids)` batch size for `loadPending` lookups. With a few
 * thousand pending suggestions, the unchunked URL exceeds Cloudflare/HTTP/2's
 * header limits and the connection is reset (`ERR_HTTP2_PROTOCOL_ERROR` /
 * `ERR_CONNECTION_RESET`), which then takes down every other in-flight Supabase
 * stream sharing that TCP connection. Same fix pattern as
 * `MERCURY_TRANSACTION_ID_IN_CHUNK_SIZE` in `fetchMercuryRelationsByTxIds.ts`.
 */
const ACCOUNTING_PENDING_ID_IN_CHUNK_SIZE = 200

async function fetchAccountingPendingRuleNames(ruleIds: string[]): Promise<Array<{ id: string; name: string }>> {
  const out: Array<{ id: string; name: string }> = []
  for (let i = 0; i < ruleIds.length; i += ACCOUNTING_PENDING_ID_IN_CHUNK_SIZE) {
    const chunk = ruleIds.slice(i, i + ACCOUNTING_PENDING_ID_IN_CHUNK_SIZE)
    if (chunk.length === 0) continue
    const rows = await withSupabaseRetry(async () => {
      return supabase.from('mercury_accounting_label_rules').select('id,name').in('id', chunk)
    }, 'accounting pending rule names')
    out.push(...((rows ?? []) as Array<{ id: string; name: string }>))
  }
  return out
}

async function fetchAccountingPendingLabelNames(labelIds: string[]): Promise<Array<{ id: string; name: string }>> {
  const out: Array<{ id: string; name: string }> = []
  for (let i = 0; i < labelIds.length; i += ACCOUNTING_PENDING_ID_IN_CHUNK_SIZE) {
    const chunk = labelIds.slice(i, i + ACCOUNTING_PENDING_ID_IN_CHUNK_SIZE)
    if (chunk.length === 0) continue
    const rows = await withSupabaseRetry(async () => {
      return supabase.from('mercury_drag_sort_labels').select('id,name').in('id', chunk)
    }, 'accounting pending label names')
    out.push(...((rows ?? []) as Array<{ id: string; name: string }>))
  }
  return out
}

async function fetchAccountingPendingTxsByIds(txIds: string[]): Promise<MercuryTxRow[]> {
  const out: MercuryTxRow[] = []
  for (let i = 0; i < txIds.length; i += ACCOUNTING_PENDING_ID_IN_CHUNK_SIZE) {
    const chunk = txIds.slice(i, i + ACCOUNTING_PENDING_ID_IN_CHUNK_SIZE)
    if (chunk.length === 0) continue
    const rows = await withSupabaseRetry(async () => {
      return supabase
        .from('mercury_transactions')
        .select(MERCURY_TRANSACTIONS_BANKING_LIST_COLUMNS)
        .in('id', chunk)
    }, 'accounting pending fetch txs')
    out.push(...((rows ?? []) as MercuryTxRow[]))
  }
  return out
}

export function BankingMercuryAccountingTab({
  userId,
  filteredTransactions,
  loading,
  loadError,
  mercurySearchNicknameCtx,
  mercurySearchEnrich,
  allocationsByTxId,
  personIdByTxId,
  userIdByTxId,
  userNameById,
  personNameById,
  jobLabelById,
  nicknameByDebitCard,
  onEditAllocations,
  orgNotesByTxId,
  onOrgNoteUpdated,
  hideLabeledTransactions,
  onHideLabeledTransactionsChange,
  applyRulesByDefault,
  onApplyRulesByDefaultChange,
  autoApplyResetTick,
  myRole,
  onAfterAssignmentChange,
  onAttributionChange,
  labeledHasMore = false,
  labeledLoadingMore = false,
  onLoadMoreLabeled,
  attributionOptions,
  onClearBankingFilters,
}: BankingMercuryAccountingTabProps) {
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  const [accountingSearchText, setAccountingSearchText] = useState('')

  // Org-level auto-approve switch (Tier-2 #27): `app_settings.accounting_label_auto_approve_rule_matches`.
  // null = not loaded yet. Read by everyone on the tab; flipped by dev/leader.
  // The approving itself happens server-side (bulk_insert RPC + mercury-webhook
  // → auto_approve_pending_accounting_label_suggestions) — nothing here runs it.
  // Punch list #188 row 54 (v2.6761): she runs Accounting, so the controller flips the two switches with the owner and a dev.
  const canFlipAutoApprove = myRole === 'dev' || myRole === 'master_technician' || myRole === 'controller'
  const [autoApproveOrgOn, setAutoApproveOrgOn] = useState<boolean | null>(null)
  const [autoApproveSaving, setAutoApproveSaving] = useState(false)
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const { data, error } = await supabase
          .from('app_settings')
          .select('value_text')
          .eq('key', ACCOUNTING_LABEL_AUTO_APPROVE_SETTING_KEY)
          .maybeSingle()
        if (error) throw new Error(error.message)
        const row = data as { value_text: string | null } | null
        if (!cancelled) setAutoApproveOrgOn(parseAutoApproveSettingValue(row?.value_text))
      } catch {
        if (!cancelled) setAutoApproveOrgOn(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])
  const handleAutoApproveOrgChange = useCallback(
    async (next: boolean) => {
      if (!canFlipAutoApprove || autoApproveSaving) return
      const prev = autoApproveOrgOn
      setAutoApproveOrgOn(next)
      setAutoApproveSaving(true)
      try {
        // UPDATE, not upsert: the row is seeded by migration 20260905180000 and
        // the master_technician RLS policy is UPDATE-only on this one key.
        const { error } = await supabase
          .from('app_settings')
          .update({ value_text: next ? 'true' : 'false' })
          .eq('key', ACCOUNTING_LABEL_AUTO_APPROVE_SETTING_KEY)
        if (error) throw new Error(error.message)
        recordNavClick(userId, myRole, 'label_auto_approve_switch', next ? '#on' : '#off')
        showToast(
          next
            ? 'On for the whole org: new rule matches now approve themselves as they arrive. Anything already pending still needs Approve all.'
            : 'Off: new rule matches wait here for approval again.',
          'success',
        )
      } catch (e) {
        setAutoApproveOrgOn(prev)
        showToast(formatErrorMessage(e, 'Could not change the auto-approve switch'), 'error')
      } finally {
        setAutoApproveSaving(false)
      }
    },
    [autoApproveOrgOn, autoApproveSaving, canFlipAutoApprove, myRole, showToast, userId],
  )
  // Applied-means-Income: the second org switch, `app_settings.ar_applied_deposits_count_as_income`.
  // The labelling itself is a trigger on jobs_ledger_payments; this tab only flips the
  // switch and, on the way to "on", runs the one-time backfill of deposits applied
  // before today. `arIncomePreview` is the dry-run count shown while it is off.
  const [arIncomeOrgOn, setArIncomeOrgOn] = useState<boolean | null>(null)
  const [arIncomeSaving, setArIncomeSaving] = useState(false)
  const [arIncomePreview, setArIncomePreview] = useState<{ count: number; dollars: number } | null>(null)
  const [arIncomeResult, setArIncomeResult] = useState<{ count: number; dollars: number } | null>(null)
  const [arIncomeNotLive, setArIncomeNotLive] = useState(false)
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const { data, error } = await supabase
          .from('app_settings')
          .select('value_text')
          .eq('key', AR_APPLIED_INCOME_SETTING_KEY)
          .maybeSingle()
        if (error) throw new Error(error.message)
        const row = data as { value_text: string | null } | null
        if (cancelled) return
        // No row yet = the migration has not been pushed: show the switch, disabled.
        if (!row) {
          setArIncomeNotLive(true)
          setArIncomeOrgOn(false)
          return
        }
        setArIncomeOrgOn(parseArIncomeSettingValue(row.value_text))
      } catch {
        if (!cancelled) setArIncomeOrgOn(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])
  // While the switch is off, say what turning it on would label (dry run; dev/master only).
  useEffect(() => {
    if (!canFlipAutoApprove || arIncomeOrgOn !== false || arIncomeNotLive) {
      setArIncomePreview(null)
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const { data, error } = await supabase.rpc('backfill_ar_applied_income_labels', { p_dry_run: true })
        if (error) {
          if (isMissingRpcError(error.message)) setArIncomeNotLive(true)
          return
        }
        const r = data as { count?: number; dollars?: number } | null
        if (!cancelled && r && typeof r.count === 'number') setArIncomePreview({ count: r.count, dollars: Number(r.dollars) || 0 })
      } catch {
        /* preview only */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [canFlipAutoApprove, arIncomeOrgOn, arIncomeNotLive])
  const handleArIncomeOrgChange = useCallback(
    async (next: boolean) => {
      if (!canFlipAutoApprove || arIncomeSaving || arIncomeNotLive) return
      const prev = arIncomeOrgOn
      setArIncomeOrgOn(next)
      setArIncomeSaving(true)
      try {
        // UPDATE, not upsert: the row is seeded by the migration and the
        // master_technician RLS policy is UPDATE-only on this one key.
        const { error } = await supabase
          .from('app_settings')
          .update({ value_text: next ? 'true' : 'false' })
          .eq('key', AR_APPLIED_INCOME_SETTING_KEY)
        if (error) throw new Error(error.message)
        recordNavClick(userId, myRole, 'ar_income_switch', next ? '#on' : '#off')
        if (!next) {
          setArIncomeResult(null)
          showToast('Off: deposits applied in Accounts Receivable keep whatever label they have, and new ones wait for a rule or a person.', 'success')
          return
        }
        // On: label everything applied before today, once, through the same writer the trigger uses.
        const { data, error: bfError } = await supabase.rpc('backfill_ar_applied_income_labels', { p_dry_run: false })
        if (bfError) throw new Error(bfError.message)
        const r = data as { error?: string; count?: number; dollars?: number } | null
        if (r && typeof r.error === 'string') throw new Error(r.error)
        const count = r && typeof r.count === 'number' ? r.count : 0
        const dollars = r ? Number(r.dollars) || 0 : 0
        setArIncomeResult({ count, dollars })
        showToast(
          count > 0
            ? `On for the whole org. Labelled ${count.toLocaleString()} deposit${count === 1 ? '' : 's'} · $${dollars.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} that were applied before today; every one applied from now on is labelled Income as it is applied.`
            : 'On for the whole org: every deposit applied in Accounts Receivable is labelled Income as it is applied. Nothing from before today needed labelling.',
          'success',
        )
      } catch (e) {
        setArIncomeOrgOn(prev)
        showToast(formatErrorMessage(e, 'Could not change the applied-means-income switch'), 'error')
      } finally {
        setArIncomeSaving(false)
      }
    },
    [arIncomeNotLive, arIncomeOrgOn, arIncomeSaving, canFlipAutoApprove, myRole, showToast, userId],
  )
  // When the parent has already narrowed `filteredTransactions` to the
  // unlabeled set (Hide labeled = on, Accounting tab), the per-row
  // assignment-marking sweep would re-confirm that none of them have a
  // matching `mercury_transaction_drag_sort_assignments` row — pure waste.
  // Mirrors the same condition `Banking.tsx` uses to pick the loader.
  const inputIsUnlabeledOnly = hideLabeledTransactions
  const [labels, setLabels] = useState<DragLabelRow[]>([])
  const [labelsLoading, setLabelsLoading] = useState(true)
  const [labelAssignmentCountById, setLabelAssignmentCountById] = useState<Record<string, number>>({})
  const [assignmentLabelByTxId, setAssignmentLabelByTxId] = useState<Map<string, string>>(() => new Map())
  const [assignmentsLoading, setAssignmentsLoading] = useState(false)
  // Monotonic tokens so an out-of-order async load (the parent's
  // `filteredTransactions` changes on every refresh/scroll page) can't clobber
  // the current view with a stale response.
  const assignmentsLoadSeqRef = useRef(0)
  const pendingLoadSeqRef = useRef(0)
  const [rules, setRules] = useState<RuleRow[]>([])
  // Bank-category tags (v2.2718): the manager modal, the rule form's tag
  // picker and the rules list's chips/filter all read this one load.
  const categoryTags = useCategoryTags(true)
  const [tagsModalOpen, setTagsModalOpen] = useState(false)
  const [rulesLoading, setRulesLoading] = useState(true)
  const [ruleUsageApproved, setRuleUsageApproved] = useState<Record<string, number>>({})
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>([])
  const [pendingLoading, setPendingLoading] = useState(false)
  const [applyRulesBusy, setApplyRulesBusy] = useState(false)
  const [approveAllBusy, setApproveAllBusy] = useState(false)
  const [applyRulesConfirm, setApplyRulesConfirm] = useState<ApplyRulesPreflight | null>(null)
  const [approvalsVisibleCount, setApprovalsVisibleCount] = useState(APPROVALS_PAGE_SIZE)
  // Approvals triage controls: free-text search (filters both views) and the
  // group-by-label toggle (persisted per-user, hydrated below). Grouped view
  // tracks which label buckets are expanded and a per-group visible window.
  const [pendingSearch, setPendingSearch] = useState('')
  const [groupByLabel, setGroupByLabel] = useState(false)
  const [expandedGroupIds, setExpandedGroupIds] = useState<Set<string>>(() => new Set())
  const [groupVisibleCount, setGroupVisibleCount] = useState<Record<string, number>>({})
  // Mirror of `pendingApprovals` so memoized AccountingApprovalCard callbacks
  // can resolve the current row by suggestionId without depending on the array
  // (which would break memo equality every state change).
  const pendingApprovalsRef = useRef<PendingApproval[]>([])
  const [notesExpandedTxId, setNotesExpandedTxId] = useState<string | null>(null)
  // Full-bleed ledger on phones (v2.1749): the table escapes the page's 2rem
  // side padding so every column-width counts; scrolling stays inside it.
  const isNarrowScreen = useIsNarrowScreen()
  const [quickAssignTxId, setQuickAssignTxId] = useState<string | null>(null)
  const [quickAssignMode, setQuickAssignMode] = useState<'assign' | 'person-only'>('assign')
  const [quickAssignBusy, setQuickAssignBusy] = useState(false)

  const [ledgerFiltersApplied, setLedgerFiltersApplied] = useState<BankingAccountingLedgerFiltersV1>(() =>
    defaultBankingAccountingLedgerFilters(),
  )
  const [ledgerFilterModalOpen, setLedgerFilterModalOpen] = useState(false)
  const [counterpartyFrequencyModalOpen, setCounterpartyFrequencyModalOpen] = useState(false)
  const [ledgerFilterDraft, setLedgerFilterDraft] = useState<BankingAccountingLedgerFiltersV1>(() =>
    defaultBankingAccountingLedgerFilters(),
  )
  const [ledgerSort, setLedgerSort] = useState<MercuryLedgerSortState>(() => DEFAULT_MERCURY_LEDGER_SORT)

  const [ruleModalOpen, setRuleModalOpen] = useState(false)
  const [ruleModalMountKey, setRuleModalMountKey] = useState(0)
  const [ruleModalInitial, setRuleModalInitial] = useState<AccountingRuleFormState>(() => emptyRuleForm())
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null)
  const [testModalOpen, setTestModalOpen] = useState(false)
  const [testRows, setTestRows] = useState<MercuryTxRow[]>([])
  const [testTotal, setTestTotal] = useState(0)
  const [testOtherMatchingRulesByTxId, setTestOtherMatchingRulesByTxId] = useState<Map<string, string[]>>(
    () => new Map(),
  )
  const [overlapsModalOpen, setOverlapsModalOpen] = useState(false)
  // When the user clicks a rule inside the Audit overlaps modal, we hide the
  // audit and open Edit Rule on top. The Edit Rule modal's z-index (1200)
  // sits below the audit modal's (1250) and can't be raised because the Test
  // results modal it spawns lives at 1250 too — so a stacked layout would
  // hide Edit Rule behind audit. A `useEffect` watching `ruleModalOpen` flips
  // audit back on once any close path (Cancel / Save / Save and apply /
  // backdrop) runs.
  const auditPendingReopenAfterRuleModalRef = useRef(false)
  const ruleModalOpenPrevRef = useRef(false)
  const [rulesModalOpen, setRulesModalOpen] = useState(false)
  const [rulesTableSearchText, setRulesTableSearchText] = useState('')
  const [rulesTableSort, setRulesTableSort] = useState<{
    column: 'none' | 'name' | 'label'
    direction: 'asc' | 'desc'
  }>({ column: 'none', direction: 'asc' })

  useEffect(() => {
    pendingApprovalsRef.current = pendingApprovals
  }, [pendingApprovals])

  // Reset the visible window when a fresh load brings rows from 0 -> N (e.g.
  // a new Apply rules run). Subsequent in-place edits (e.g. label change,
  // approve, reject) preserve the user's expanded window.
  const prevPendingLenRef = useRef(0)
  useEffect(() => {
    if (prevPendingLenRef.current === 0 && pendingApprovals.length > 0) {
      setApprovalsVisibleCount(APPROVALS_PAGE_SIZE)
    }
    prevPendingLenRef.current = pendingApprovals.length
  }, [pendingApprovals.length])

  useEffect(() => {
    setLedgerFiltersApplied(parseBankingAccountingLedgerFiltersJson(readAccountingLedgerFiltersRaw(userId)))
  }, [userId])

  useEffect(() => {
    setGroupByLabel(readAccountingApprovalsGroupByLabel(userId))
  }, [userId])

  const handleGroupByLabelChange = useCallback(
    (next: boolean) => {
      setGroupByLabel(next)
      writeAccountingApprovalsGroupByLabel(userId, next)
    },
    [userId],
  )

  const toggleGroupExpanded = useCallback((labelId: string) => {
    setExpandedGroupIds((prev) => {
      const next = new Set(prev)
      if (next.has(labelId)) next.delete(labelId)
      else next.add(labelId)
      return next
    })
    setGroupVisibleCount((prev) => (prev[labelId] ? prev : { ...prev, [labelId]: APPROVALS_PAGE_SIZE }))
  }, [])

  useEffect(() => {
    setLedgerSort(readAccountingLedgerSort(userId))
  }, [userId])

  const accountingSearchNorm = useMemo(() => accountingSearchText.trim(), [accountingSearchText])

  const accountingKindOptions = useMemo(() => {
    const set = new Set<string>()
    for (const r of filteredTransactions) set.add(r.kind)
    return Array.from(set).sort()
  }, [filteredTransactions])

  const ledgerFilterCtx = useMemo(
    () => ({ allocationsByTxId, personIdByTxId, userIdByTxId }),
    [allocationsByTxId, personIdByTxId, userIdByTxId],
  )

  const ledgerFiltersActiveCount = useMemo(
    () => activeBankingAccountingLedgerFilterCount(ledgerFiltersApplied),
    [ledgerFiltersApplied],
  )

  const afterAccountingSearch = useMemo(() => {
    if (accountingSearchNorm === '') return filteredTransactions
    return filteredTransactions.filter((r) => {
      const haystack = buildMercuryTxSearchHaystackWithJobPerson(
        r,
        mercurySearchNicknameCtx,
        mercurySearchEnrich,
      )
      return mercuryTxMatchesSearchQuery(haystack, accountingSearchNorm)
    })
  }, [filteredTransactions, accountingSearchNorm, mercurySearchNicknameCtx, mercurySearchEnrich])

  const afterLedgerFilters = useMemo(
    () => filterRowsByAccountingLedgerFilters(afterAccountingSearch, ledgerFiltersApplied, ledgerFilterCtx),
    [afterAccountingSearch, ledgerFiltersApplied, ledgerFilterCtx],
  )

  const loadLabels = useCallback(async () => {
    setLabelsLoading(true)
    try {
      await ensureDragSortDefaultLabels()
      const data = await withSupabaseRetry(async () => {
        return supabase.from('mercury_drag_sort_labels').select('*').order('sort_order').order('id')
      }, 'accounting load labels')
      const labelRows = (data as DragLabelRow[]) ?? []
      setLabels(labelRows)

      try {
        const countRows = await withSupabaseRetry(async () => {
          return supabase.rpc('list_mercury_drag_sort_label_assignment_counts')
        }, 'accounting label assignment counts')
        const next: Record<string, number> = {}
        for (const row of countRows ?? []) {
          const id = row.label_id
          if (id) next[id] = Number(row.assignment_count) || 0
        }
        setLabelAssignmentCountById(next)
      } catch (countErr) {
        showToast(
          formatErrorMessage(countErr, 'Could not load label usage counts'),
          'error',
        )
        setLabelAssignmentCountById({})
      }
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not load labels'), 'error')
      setLabels([])
      setLabelAssignmentCountById({})
    } finally {
      setLabelsLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    void loadLabels()
  }, [loadLabels])

  const loadAssignmentsForList = useCallback(async () => {
    // Bump the token first so any in-flight load (sync early-return or the async
    // sweep below) that resolves after this call is discarded — switching the
    // input set or re-running must not be clobbered by a stale response.
    const seq = ++assignmentsLoadSeqRef.current
    // When the parent already pre-narrowed the input to the unlabeled set,
    // skip the assignment-marking sweep entirely — by definition every row
    // is unlabeled and `assignmentLabelByTxId` should be empty.
    if (inputIsUnlabeledOnly) {
      setAssignmentLabelByTxId(new Map())
      return
    }
    const idSet = new Set(filteredTransactions.map((r) => r.id))
    if (idSet.size === 0) {
      setAssignmentLabelByTxId(new Map())
      return
    }
    setAssignmentsLoading(true)
    try {
      // One PAGED whole-table read then filter to the visible set, instead of chunking the
      // ~10k ids into 400-id batches (~28 sequential round-trips). Paged because the old
      // un-ranged `.limit(100000)` was silently cut to PostgREST's 1,000-row max_rows
      // (J33-N1/N3) — most labeled rows then looked unlabeled in the Sorting Ledger.
      const rows = await fetchAllRows<{ mercury_transaction_id: string; label_id: string }>(
        async (from, to) => ({
          data: (await withSupabaseRetry(
            async () =>
              supabase
                .from('mercury_transaction_drag_sort_assignments')
                .select('mercury_transaction_id, label_id')
                .order('mercury_transaction_id')
                .range(from, to),
            'accounting load drag assignments',
          )) as { mercury_transaction_id: string; label_id: string }[] | null,
          error: null,
        }),
        'accounting load drag assignments',
      )
      if (assignmentsLoadSeqRef.current !== seq) return
      const map = new Map<string, string>()
      for (const row of (rows ?? []) as { mercury_transaction_id: string; label_id: string }[]) {
        if (idSet.has(row.mercury_transaction_id)) {
          map.set(row.mercury_transaction_id, row.label_id)
        }
      }
      setAssignmentLabelByTxId(map)
    } catch (e) {
      if (assignmentsLoadSeqRef.current !== seq) return
      showToast(formatErrorMessage(e, 'Could not load assignments'), 'error')
      setAssignmentLabelByTxId(new Map())
    } finally {
      if (assignmentsLoadSeqRef.current === seq) setAssignmentsLoading(false)
    }
  }, [filteredTransactions, inputIsUnlabeledOnly, showToast])

  useEffect(() => {
    void loadAssignmentsForList()
  }, [loadAssignmentsForList])

  const loadRulesAndUsage = useCallback(async (): Promise<RuleRow[] | null> => {
    setRulesLoading(true)
    try {
      const [rulesData, usageData] = await Promise.all([
        withSupabaseRetry(async () => {
          return supabase.from('mercury_accounting_label_rules').select('*').order('sort_order').order('id')
        }, 'accounting load rules'),
        // Paged (Phase 4 #3(c)): approved suggestions outgrow PostgREST's 1,000-row cap after
        // a few rule passes, and an un-ranged read under-counted every rule's "used N×".
        fetchAllRows<{ rule_id: string }>(
          async (from, to) => ({
            data: (await withSupabaseRetry(
              async () =>
                supabase
                  .from('mercury_accounting_label_suggestions')
                  .select('rule_id')
                  .eq('status', 'approved')
                  .order('id')
                  .range(from, to),
              'accounting rule usage',
            )) as { rule_id: string }[] | null,
            error: null,
          }),
          'accounting rule usage',
        ),
      ])
      const list = (rulesData as RuleRow[]) ?? []
      setRules(list)
      const usage: Record<string, number> = {}
      for (const r of (usageData ?? []) as { rule_id: string }[]) {
        usage[r.rule_id] = (usage[r.rule_id] ?? 0) + 1
      }
      setRuleUsageApproved(usage)
      return list
    } catch (e) {
      showToast(formatErrorMessage(e, 'Could not load rules'), 'error')
      setRules([])
      setRuleUsageApproved({})
      return null
    } finally {
      setRulesLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    void loadRulesAndUsage()
  }, [loadRulesAndUsage])

  const loadPending = useCallback(async () => {
    const seq = ++pendingLoadSeqRef.current
    setPendingLoading(true)
    try {
      // Paged (J33-N3): the pending queue can exceed PostgREST's 1,000-row max_rows after a
      // big rule pass, and an un-ranged read would silently drop the rest. Oldest first (punch
      // list #184 sweep B): a waiting list, so the list and each group's cards lead with the
      // longest wait.
      const list = await fetchAllRows<SuggestionRow>(
        async (from, to) => ({
          data: (await withSupabaseRetry(
            async () =>
              supabase
                .from('mercury_accounting_label_suggestions')
                .select('*')
                .eq('status', 'pending')
                .order('created_at', { ascending: true })
                .order('id')
                .range(from, to),
            'accounting load pending',
          )) as SuggestionRow[] | null,
          error: null,
        }),
        'accounting load pending',
      )
      if (pendingLoadSeqRef.current !== seq) return
      if (list.length === 0) {
        setPendingApprovals([])
        return
      }
      const ruleIds = [...new Set(list.map((s) => s.rule_id))]
      const labelIds = [...new Set(list.map((s) => s.suggested_label_id))]
      const [rulesQ, labelsQ] = await Promise.all([
        fetchAccountingPendingRuleNames(ruleIds),
        fetchAccountingPendingLabelNames(labelIds),
      ])
      const ruleNameById = new Map(rulesQ.map((r) => [r.id, r.name] as const))
      const labelNameById = new Map(labelsQ.map((r) => [r.id, r.name] as const))
      const txMap = new Map(filteredTransactions.map((t) => [t.id, t] as const))
      const missing = [...new Set(list.map((s) => s.mercury_transaction_id))].filter((id) => !txMap.has(id))
      if (missing.length > 0) {
        const fetched = await fetchAccountingPendingTxsByIds(missing)
        if (pendingLoadSeqRef.current !== seq) return
        for (const t of fetched) txMap.set(t.id, t)
      }
      setPendingApprovals(
        list.map((s) => ({
          suggestionId: s.id,
          txId: s.mercury_transaction_id,
          tx: txMap.get(s.mercury_transaction_id) ?? null,
          ruleId: s.rule_id,
          ruleName: ruleNameById.get(s.rule_id) ?? '—',
          suggestedLabelId: s.suggested_label_id,
          suggestedLabelName: labelNameById.get(s.suggested_label_id) ?? '—',
          createdAt: s.created_at,
        })),
      )
    } catch (e) {
      if (pendingLoadSeqRef.current !== seq) return
      showToast(formatErrorMessage(e, 'Could not load approvals'), 'error')
      setPendingApprovals([])
    } finally {
      if (pendingLoadSeqRef.current === seq) setPendingLoading(false)
    }
  }, [filteredTransactions, showToast])

  useEffect(() => {
    void loadPending()
  }, [loadPending])

  const labelById = useMemo(() => {
    const m = new Map<string, DragLabelRow>()
    for (const L of labels) m.set(L.id, L)
    return m
  }, [labels])

  const ruleById = useMemo(() => {
    const m = new Map<string, RuleRow>()
    for (const r of rules) m.set(r.id, r)
    return m
  }, [rules])

  /** 'p:<id>' / 'u:<id>' → display name, from the parent's attribution options (v2.1725). */
  const attributionNameByValue = useMemo(() => {
    const m = new Map<string, string>()
    for (const o of attributionOptions ?? []) {
      if ('value' in o) m.set(o.value, o.label)
    }
    return m
  }, [attributionOptions])

  /** Rule id → display name of its attribution target (v2.1725); absent = rule tags nobody. */
  const ruleAttributionNameById = useMemo(() => {
    const m = new Map<string, string>()
    for (const r of rules) {
      const v = r.attributed_person_id
        ? `p:${r.attributed_person_id}`
        : r.attributed_user_id
          ? `u:${r.attributed_user_id}`
          : null
      if (v) m.set(r.id, attributionNameByValue.get(v) ?? 'a person')
    }
    return m
  }, [attributionNameByValue, rules])

  // ——— Retroactive attribution backfill (v2.1726): after saving a rule that
  // names a person, offer to tag the transactions it already sorted. ———
  const [backfillPrompt, setBackfillPrompt] = useState<{
    ruleName: string
    personId: string | null
    userId: string | null
    personName: string
    candidateTxIds: string[]
  } | null>(null)
  const [backfillBusy, setBackfillBusy] = useState(false)

  const maybeOfferAttributionBackfill = useCallback(
    async (ruleId: string, draft: AccountingRuleSaveDraft) => {
      if (draft.attributedPersonId == null && draft.attributedUserId == null) return
      try {
        // Paged (Phase 4 #3(c)): a `.limit(100000)` is still cut to 1,000 rows by PostgREST,
        // so a big rule's backfill offer would have silently skipped the rest.
        const rows = await fetchAllRows<{ mercury_transaction_id: string }>(
          async (from, to) => ({
            data: (await withSupabaseRetry(
              async () =>
                supabase
                  .from('mercury_accounting_label_suggestions')
                  .select('mercury_transaction_id')
                  .eq('rule_id', ruleId)
                  .eq('status', 'approved')
                  .order('id')
                  .range(from, to),
              'accounting backfill candidates',
            )) as { mercury_transaction_id: string }[] | null,
            error: null,
          }),
          'accounting backfill candidates',
        )
        const ids = [...new Set(rows.map((r) => r.mercury_transaction_id))]
        if (ids.length === 0) return
        const value = draft.attributedPersonId ? `p:${draft.attributedPersonId}` : `u:${draft.attributedUserId}`
        setBackfillPrompt({
          ruleName: draft.name,
          personId: draft.attributedPersonId,
          userId: draft.attributedUserId,
          personName:
            attributionNameByValue.get(value) ?? mintedPersonNameByValueRef.current.get(value) ?? 'this person',
          candidateTxIds: ids,
        })
      } catch {
        // The offer is best-effort decoration — the rule save already succeeded.
      }
    },
    [attributionNameByValue],
  )

  /** Names of people minted from the rule form this session — the parent's
   * options list only refreshes on reload, so the backfill prompt reads from
   * here first (v2.1727). */
  const mintedPersonNameByValueRef = useRef(new Map<string, string>())

  /** "Add …" from the rule form's person picker (v2.1727): mints a roster sub. */
  const createPersonFromRuleForm = useCallback(
    async (name: string): Promise<SearchableSelectSelectableOption | null> => {
      const trimmed = name.trim()
      if (trimmed === '') return null
      try {
        // Punch list #260 (v2.6514): a users row with no login and the People record linked to it (`add_worker`).
        const added = await addWorker(supabase, { name: trimmed, kind: 'sub' })
        const row = { id: added.personId, name: trimmed }
        showToast(`Added ${row.name} to People (sub).`, 'success')
        mintedPersonNameByValueRef.current.set(`p:${row.id}`, row.name)
        return { value: `p:${row.id}`, label: `${row.name} · ${bankingPersonKindTag('sub')}` }
      } catch (e) {
        showToast(formatErrorMessage(e, 'Could not add person'), 'error')
        return null
      }
    },
    [showToast],
  )

  const runAttributionBackfill = useCallback(async () => {
    const prompt = backfillPrompt
    if (!prompt) return
    setBackfillBusy(true)
    try {
      const attributed = new Set<string>()
      for (const c of chunkIds(prompt.candidateTxIds, BACKFILL_READ_CHUNK)) {
        const rows = await withSupabaseRetry(
          async () =>
            supabase.from('mercury_transaction_attributions').select('mercury_transaction_id').in('mercury_transaction_id', c),
          'accounting backfill existing attributions',
        )
        for (const r of (rows ?? []) as { mercury_transaction_id: string }[]) attributed.add(r.mercury_transaction_id)
      }
      const plan = planAttributionBackfill(prompt.candidateTxIds, attributed)
      for (const c of chunkIds(plan.toTag, BACKFILL_WRITE_CHUNK)) {
        await withSupabaseRetry(
          async () =>
            supabase.from('mercury_transaction_attributions').upsert(
              c.map((txId) => ({ mercury_transaction_id: txId, person_id: prompt.personId, user_id: prompt.userId })),
              { onConflict: 'mercury_transaction_id', ignoreDuplicates: true },
            ),
          'accounting backfill attributions',
        )
      }
      showToast(
        plan.toTag.length === 0
          ? `Nothing to tag — every transaction this rule sorted already has a person.`
          : `Tagged ${plan.toTag.length.toLocaleString()} transaction${plan.toTag.length === 1 ? '' : 's'} as ${prompt.personName}${
              plan.skipped > 0 ? ` · ${plan.skipped.toLocaleString()} kept their existing person` : ''
            }.`,
        'success',
      )
      setBackfillPrompt(null)
    } catch (e) {
      showToast(formatErrorMessage(e, 'Backfill failed'), 'error')
    } finally {
      setBackfillBusy(false)
    }
  }, [backfillPrompt, showToast])

  const overlapReport = useMemo(() => {
    if (!overlapsModalOpen) return null
    const ruleInputs = rules.map((r) => ({
      id: r.id,
      name: r.name,
      label_id: r.label_id,
      sort_order: r.sort_order,
      enabled: r.enabled,
      criteria: parseAccountingLabelRuleCriteria(r.criteria),
    }))
    return buildAccountingRuleOverlapReport(ruleInputs, filteredTransactions, {
      assignmentLabelByTxId,
    })
  }, [overlapsModalOpen, rules, filteredTransactions, assignmentLabelByTxId])

  const overlapTxByIdMap = useMemo(() => {
    if (!overlapsModalOpen) return new Map<string, MercuryTxRow>()
    const m = new Map<string, MercuryTxRow>()
    for (const tx of filteredTransactions) m.set(tx.id, tx)
    return m
  }, [overlapsModalOpen, filteredTransactions])

  const rulesSearchNorm = useMemo(() => rulesTableSearchText.trim().toLowerCase(), [rulesTableSearchText])

  const rulesFilteredForTable = useMemo(() => {
    if (rulesSearchNorm === '') return rules
    return rules.filter((r) => {
      const labelText = accountingRuleLabelDisplayText(r.label_id, labelById.get(r.label_id)?.name)
      return accountingRuleRowMatchesSearch(r.name, labelText, rulesSearchNorm, ruleAttributionNameById.get(r.id))
    })
  }, [rules, labelById, rulesSearchNorm, ruleAttributionNameById])

  const rulesSortedForTable = useMemo(() => {
    if (rulesTableSort.column === 'none') return rulesFilteredForTable
    return sortAccountingRulesForTable(
      rulesFilteredForTable,
      rulesTableSort.column,
      rulesTableSort.direction,
      (r) => accountingRuleLabelDisplayText(r.label_id, labelById.get(r.label_id)?.name),
    )
  }, [rulesFilteredForTable, rulesTableSort.column, rulesTableSort.direction, labelById])

  const onRulesSortHeaderClick = useCallback((col: 'name' | 'label') => {
    setRulesTableSort((prev) => {
      if (prev.column === col) {
        return { column: col, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
      }
      return { column: col, direction: 'asc' }
    })
  }, [])

  const displayTransactions = useMemo(() => {
    if (!hideLabeledTransactions) return afterLedgerFilters
    // Parent already filtered server-side; skip the redundant client filter.
    if (inputIsUnlabeledOnly) return afterLedgerFilters
    return afterLedgerFilters.filter((tx) => !assignmentLabelByTxId.has(tx.id))
  }, [hideLabeledTransactions, afterLedgerFilters, assignmentLabelByTxId, inputIsUnlabeledOnly])

  const sortedDisplayTransactions = useMemo(() => {
    const copy = [...displayTransactions]
    copy.sort((a, b) => compareMercuryLedgerRows(a, b, ledgerSort.key, ledgerSort.dir))
    return copy
  }, [displayTransactions, ledgerSort])

  // Infinite scroll for the "show labeled" (Hide off) view: load the next
  // keyset page when the user nears the bottom. Inert unless `labeledHasMore`
  // (the parent gates it to the Accounting-show-labeled state). Mirrors the
  // Materials parts-book window-scroll pattern.
  useEffect(() => {
    if (!labeledHasMore || !onLoadMoreLabeled) return
    const onScroll = () => {
      if (labeledLoadingMore) return
      const scrollTop = window.scrollY || document.documentElement.scrollTop
      const distanceFromBottom = document.documentElement.scrollHeight - scrollTop - window.innerHeight
      if (distanceFromBottom < 400) onLoadMoreLabeled()
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    // Fire once in case the first page doesn't fill the viewport (no scroll yet).
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [labeledHasMore, labeledLoadingMore, onLoadMoreLabeled])

  const counterpartyFrequencyByKey = useMemo(
    () => counterpartyFrequencyCountMap(displayTransactions),
    [displayTransactions],
  )

  const counterpartyFrequencyRows = useMemo(
    () => counterpartyFrequenciesAboveMin(displayTransactions),
    [displayTransactions],
  )

  const upsertDragAssignment = useCallback(async (txId: string, labelId: string) => {
    await withSupabaseRetry(async () => {
      return supabase
        .from('mercury_transaction_drag_sort_assignments')
        .upsert({ mercury_transaction_id: txId, label_id: labelId }, { onConflict: 'mercury_transaction_id' })
    }, 'accounting upsert assignment')
  }, [])

  const removeAssignment = useCallback(async (txId: string) => {
    await withSupabaseRetry(async () => {
      return supabase.from('mercury_transaction_drag_sort_assignments').delete().eq('mercury_transaction_id', txId)
    }, 'accounting delete assignment')
  }, [])

  const clearRowDragSortLabel = useCallback(
    async (txId: string) => {
      const prevLabel = assignmentLabelByTxId.get(txId) ?? null
      setAssignmentLabelByTxId((cur) => {
        const next = new Map(cur)
        next.delete(txId)
        return next
      })
      try {
        await removeAssignment(txId)
        onAfterAssignmentChange?.()
      } catch (e) {
        // Restore only this row from current state, so a concurrent edit to a
        // different transaction isn't wiped by the rollback.
        setAssignmentLabelByTxId((cur) => {
          const next = new Map(cur)
          if (prevLabel === null) next.delete(txId)
          else next.set(txId, prevLabel)
          return next
        })
        showToast(formatErrorMessage(e, 'Could not remove label'), 'error')
      }
    },
    [assignmentLabelByTxId, onAfterAssignmentChange, removeAssignment, showToast],
  )

  const closeQuickAssign = useCallback(() => {
    if (quickAssignBusy) return
    setQuickAssignTxId(null)
  }, [quickAssignBusy])

  /**
   * Hand-set attribution from the quick-assign popup (v2.1742). Full upsert
   * (not ignoreDuplicates) — an explicit pick here overwrites a rule-set
   * person, same precedence as the tx detail modal. Parent maps are patched
   * via onAttributionChange so the row's " | Person" updates live.
   */
  const writeQuickAttribution = useCallback(
    async (txId: string, personValue: string) => {
      const parsed = parseBankingAttributionValue(personValue)
      await withSupabaseRetry(
        async () =>
          supabase.from('mercury_transaction_attributions').upsert(
            { mercury_transaction_id: txId, person_id: parsed.personId, user_id: parsed.userId },
            { onConflict: 'mercury_transaction_id' },
          ),
        'accounting quick assign attribution',
      )
      const label =
        attributionNameByValue.get(personValue) ?? mintedPersonNameByValueRef.current.get(personValue) ?? null
      // Options labels carry a "· Kind" tag people-side; the maps want the plain name.
      const displayName = label ? label.replace(/\s·\s[^·]+$/, '') : null
      onAttributionChange?.(txId, { personId: parsed.personId, userId: parsed.userId, displayName })
    },
    [attributionNameByValue, onAttributionChange],
  )

  const handleQuickAssignLabel = useCallback(
    async (labelId: string, personValue: string) => {
      const txId = quickAssignTxId
      if (!txId || quickAssignBusy) return
      // Internal Transfers and job splits are mutually exclusive.
      if (isInternalTransfersLabel(labels.find((L) => L.id === labelId))) {
        const splits = allocationsByTxId.get(txId) ?? []
        if (splits.length > 0) {
          showToast(
            'Internal Transfers cannot be applied to a transaction with job splits. Clear the splits first.',
            'error',
          )
          return
        }
      }
      const prevMap = new Map(assignmentLabelByTxId)
      const next = new Map(prevMap)
      next.set(txId, labelId)
      setAssignmentLabelByTxId(next)
      setQuickAssignBusy(true)
      try {
        await upsertDragAssignment(txId, labelId)
        if (personValue !== '') {
          try {
            await writeQuickAttribution(txId, personValue)
            showToast('Label and person applied.', 'success')
          } catch (e) {
            showToast(
              `Label applied, but tagging the person failed: ${formatErrorMessage(e, 'unknown error')}`,
              'error',
            )
          }
        } else {
          showToast('Accounting label applied.', 'success')
        }
        setQuickAssignTxId(null)
        onAfterAssignmentChange?.()
      } catch (e) {
        setAssignmentLabelByTxId(prevMap)
        showToast(formatErrorMessage(e, 'Could not assign label'), 'error')
      } finally {
        setQuickAssignBusy(false)
      }
    },
    [
      allocationsByTxId,
      assignmentLabelByTxId,
      labels,
      onAfterAssignmentChange,
      quickAssignBusy,
      quickAssignTxId,
      showToast,
      upsertDragAssignment,
      writeQuickAttribution,
    ],
  )

  /** "| add person" on a labeled row: person write only. */
  const handleQuickAssignPerson = useCallback(
    async (personValue: string) => {
      const txId = quickAssignTxId
      if (!txId || quickAssignBusy || personValue === '') return
      setQuickAssignBusy(true)
      try {
        await writeQuickAttribution(txId, personValue)
        showToast('Person tagged.', 'success')
        setQuickAssignTxId(null)
      } catch (e) {
        showToast(formatErrorMessage(e, 'Could not tag person'), 'error')
      } finally {
        setQuickAssignBusy(false)
      }
    },
    [quickAssignBusy, quickAssignTxId, showToast, writeQuickAttribution],
  )

  /**
   * Owner sketch (v2.1747): with nothing pending and no active search, the
   * Approvals section collapses to its header row (Rules stays reachable) —
   * the search box, toggles, explainer, and "No pending suggestions." hide.
   */
  const approvalsIdle = !pendingLoading && pendingApprovals.length === 0 && pendingSearch.trim() === ''

  const quickAssignTransactionSummary = useMemo(() => {
    if (!quickAssignTxId) return undefined
    const tx =
      sortedDisplayTransactions.find((t) => t.id === quickAssignTxId) ??
      displayTransactions.find((t) => t.id === quickAssignTxId) ??
      filteredTransactions.find((t) => t.id === quickAssignTxId)
    if (!tx) return undefined
    return `${formatUsd(Number(tx.amount))} · ${tx.counterparty_name ?? '—'}`
  }, [quickAssignTxId, sortedDisplayTransactions, displayTransactions, filteredTransactions])

  // Suggestion ids that can't be approved in bulk: Internal Transfers suggested
  // for a transaction that already has job splits (mutually exclusive). Decided
  // by the same kernel the server-side auto-approver runs, so what stays pending
  // here is exactly what the server left for a human. Shared by the bulk
  // approvers and the grouped-view conflict badges.
  const conflictSuggestionIds = useMemo(() => {
    const s = new Set<string>()
    for (const p of pendingApprovals) {
      const decision = shouldAutoApproveSuggestion(
        {
          status: 'pending',
          suggestedLabelDefaultKey: labels.find((L) => L.id === p.suggestedLabelId)?.default_key ?? null,
          txHasJobSplits: (allocationsByTxId.get(p.txId) ?? []).length > 0,
          txHasAssignment: false,
        },
        { enabled: true },
        { autoApproveRuleMatches: true },
      )
      if (!decision.approve && decision.reason === 'internal_transfers_conflict') s.add(p.suggestionId)
    }
    return s
  }, [pendingApprovals, labels, allocationsByTxId])

  // Projection of pending approvals for the pure grouping/filter kernel.
  const pendingApprovalItems = useMemo<ApprovalGroupItem[]>(
    () =>
      pendingApprovals.map((p) => ({
        suggestionId: p.suggestionId,
        txId: p.txId,
        suggestedLabelId: p.suggestedLabelId,
        suggestedLabelName: p.suggestedLabelName,
        ruleName: p.ruleName,
        amount: p.tx ? Number(p.tx.amount) : null,
        counterpartyName: p.tx?.counterparty_name ?? null,
        createdAt: p.createdAt,
      })),
    [pendingApprovals],
  )
  const filteredApprovalItems = useMemo(
    () => filterApprovalItems(pendingApprovalItems, pendingSearch),
    [pendingApprovalItems, pendingSearch],
  )
  const filteredSuggestionIds = useMemo(
    () => new Set(filteredApprovalItems.map((i) => i.suggestionId)),
    [filteredApprovalItems],
  )
  // Search-aware PendingApproval[] feeding both views and the global Approve all.
  const pendingFilteredApprovals = useMemo(
    () =>
      pendingSearch.trim().length === 0
        ? pendingApprovals
        : pendingApprovals.filter((p) => filteredSuggestionIds.has(p.suggestionId)),
    [pendingApprovals, filteredSuggestionIds, pendingSearch],
  )
  const approvalGroups = useMemo(
    () => groupApprovalItemsByLabel(filteredApprovalItems, conflictSuggestionIds),
    [filteredApprovalItems, conflictSuggestionIds],
  )
  // Label id → its filtered PendingApproval rows, so the grouped view can render
  // a bucket's cards without re-scanning the whole list per group.
  const pendingByLabel = useMemo(() => {
    const m = new Map<string, PendingApproval[]>()
    for (const p of pendingFilteredApprovals) {
      const arr = m.get(p.suggestedLabelId)
      if (arr) arr.push(p)
      else m.set(p.suggestedLabelId, [p])
    }
    return m
  }, [pendingFilteredApprovals])
  const approvableFilteredCount = useMemo(
    () => pendingFilteredApprovals.reduce((n, p) => (conflictSuggestionIds.has(p.suggestionId) ? n : n + 1), 0),
    [pendingFilteredApprovals, conflictSuggestionIds],
  )
  const conflictFilteredCount = pendingFilteredApprovals.length - approvableFilteredCount
  // The global Approve all cannot be pressed: it takes the dead press's grey pair, never its green (`accountingApproveAllPress.ts`).
  const approveAllPressDead = approveAllDead({ loading: pendingLoading, approvable: approvableFilteredCount, busy: approveAllBusy })

  const handleApprove = useCallback(
    async (p: PendingApproval, chosenLabelId: string) => {
      // Internal Transfers and job splits are mutually exclusive — block
      // approving a suggestion that would label a tx with existing splits
      // as Internal Transfers.
      if (isInternalTransfersLabel(labels.find((L) => L.id === chosenLabelId))) {
        const splits = allocationsByTxId.get(p.txId) ?? []
        if (splits.length > 0) {
          showToast(
            'Internal Transfers cannot be applied to a transaction with job splits. Clear the splits first.',
            'error',
          )
          return
        }
      }
      const prevMap = new Map(assignmentLabelByTxId)
      try {
        await upsertDragAssignment(p.txId, chosenLabelId)
        await withSupabaseRetry(async () => {
          return supabase
            .from('mercury_accounting_label_suggestions')
            .update({
              status: 'approved',
              final_label_id: chosenLabelId,
              resolved_at: new Date().toISOString(),
              resolved_by: userId,
            })
            .eq('id', p.suggestionId)
        }, 'accounting approve suggestion')
        // People in Rules (v2.1725): the rule may also attribute a person.
        // ignoreDuplicates = a hand-set attribution always wins (PK on tx id);
        // mirrors the bulk-approve RPC's ON CONFLICT DO NOTHING.
        const approvedRule = ruleById.get(p.ruleId)
        if (approvedRule && (approvedRule.attributed_person_id != null || approvedRule.attributed_user_id != null)) {
          await withSupabaseRetry(async () => {
            return supabase.from('mercury_transaction_attributions').upsert(
              {
                mercury_transaction_id: p.txId,
                person_id: approvedRule.attributed_person_id,
                user_id: approvedRule.attributed_user_id,
              },
              { onConflict: 'mercury_transaction_id', ignoreDuplicates: true },
            )
          }, 'accounting approve attribution')
        }
        const next = new Map(prevMap)
        next.set(p.txId, chosenLabelId)
        setAssignmentLabelByTxId(next)
        setPendingApprovals((rows) => rows.filter((r) => r.suggestionId !== p.suggestionId))
        setRuleUsageApproved((u) => ({ ...u, [p.ruleId]: (u[p.ruleId] ?? 0) + 1 }))
        // Telemetry: label_suggestion_approved{by: user} (the rule half is the
        // server's resolved_by NULL + the webhook log line).
        recordNavClick(userId, myRole, 'label_suggestion_approved', '#by:user')
        showToast('Accounting label applied.', 'success')
        void loadRulesAndUsage()
        onAfterAssignmentChange?.()
      } catch (e) {
        setAssignmentLabelByTxId(prevMap)
        showToast(formatErrorMessage(e, 'Approve failed'), 'error')
      }
    },
    [
      allocationsByTxId,
      assignmentLabelByTxId,
      labels,
      loadRulesAndUsage,
      myRole,
      onAfterAssignmentChange,
      ruleById,
      showToast,
      upsertDragAssignment,
      userId,
    ],
  )

  // Reusable bulk-reject core: dismiss a set of pending suggestions (single row,
  // a whole label group, or "all"). Chunked delete keeps large groups within
  // request limits.
  const rejectPendingItems = useCallback(
    async (items: PendingApproval[]) => {
      if (items.length === 0) return
      const ids = items.map((p) => p.suggestionId)
      const REJECT_CHUNK = 500
      try {
        for (let i = 0; i < ids.length; i += REJECT_CHUNK) {
          const slice = ids.slice(i, i + REJECT_CHUNK)
          await withSupabaseRetry(async () => {
            return supabase.from('mercury_accounting_label_suggestions').delete().in('id', slice)
          }, 'accounting reject suggestions')
        }
        const idSet = new Set(ids)
        setPendingApprovals((rows) => rows.filter((r) => !idSet.has(r.suggestionId)))
        showToast(
          ids.length === 1 ? 'Suggestion dismissed.' : `Dismissed ${ids.length.toLocaleString()} suggestions.`,
          'success',
        )
      } catch (e) {
        showToast(formatErrorMessage(e, 'Reject failed'), 'error')
        void loadPending()
      }
    },
    [loadPending, showToast],
  )

  // Reusable bulk-approve core: approve a set of pending suggestions to each
  // row's suggested label. Splits off Internal-Transfers-with-splits conflicts
  // (they need manual cleanup), applies the rest via the chunked bulk RPC, and
  // optimistically updates assignments. Used by the global Approve all and the
  // grouped per-label Approve all (the v2.581 browser auto-approve effect is
  // gone — rule matches approve themselves server-side behind the org switch).
  const approvePendingItems = useCallback(
    async (items: PendingApproval[]) => {
      if (pendingLoading || items.length === 0) return
      const skipped: PendingApproval[] = []
      const snapshot: PendingApproval[] = []
      for (const p of items) {
        if (conflictSuggestionIds.has(p.suggestionId)) skipped.push(p)
        else snapshot.push(p)
      }
      if (snapshot.length === 0) {
        showToast(
          'These suggestions would label a transaction with job splits as Internal Transfers. Clear the splits first.',
          'error',
        )
        return
      }
      const prevAssignments = new Map(assignmentLabelByTxId)
      setApproveAllBusy(true)
      const APPROVE_CHUNK = 500
      try {
        for (let i = 0; i < snapshot.length; i += APPROVE_CHUNK) {
          const chunk = snapshot.slice(i, i + APPROVE_CHUNK)
          const pItems = chunk.map((p) => ({
            suggestion_id: p.suggestionId,
            mercury_transaction_id: p.txId,
            label_id: p.suggestedLabelId,
          }))
          await withSupabaseRetry(async () => {
            return supabase.rpc('bulk_approve_accounting_label_suggestions', { p_items: pItems })
          }, 'accounting bulk approve')
        }
        const next = new Map(prevAssignments)
        for (const p of snapshot) {
          next.set(p.txId, p.suggestedLabelId)
        }
        setAssignmentLabelByTxId(next)
        const approvedIds = new Set(snapshot.map((p) => p.suggestionId))
        setPendingApprovals((rows) => rows.filter((r) => !approvedIds.has(r.suggestionId)))
        setRuleUsageApproved((u) => {
          const out = { ...u }
          for (const p of snapshot) {
            out[p.ruleId] = (out[p.ruleId] ?? 0) + 1
          }
          return out
        })
        recordNavClick(userId, myRole, 'label_suggestion_approved', `#by:user:${snapshot.length}`)
        const approvedMsg =
          snapshot.length === 1 ? 'Approved 1 suggestion.' : `Approved ${snapshot.length.toLocaleString()} suggestions.`
        const skippedMsg =
          skipped.length === 0
            ? ''
            : skipped.length === 1
              ? ' Skipped 1 Internal Transfers suggestion with job splits.'
              : ` Skipped ${skipped.length.toLocaleString()} Internal Transfers suggestions with job splits.`
        showToast(`${approvedMsg}${skippedMsg}`, skipped.length > 0 ? 'info' : 'success')
        void loadRulesAndUsage()
        void loadPending()
        onAfterAssignmentChange?.()
      } catch (e) {
        setAssignmentLabelByTxId(prevAssignments)
        showToast(formatErrorMessage(e, 'Approve all failed'), 'error')
        void loadPending()
        void loadAssignmentsForList()
      } finally {
        setApproveAllBusy(false)
      }
    },
    [
      assignmentLabelByTxId,
      conflictSuggestionIds,
      loadAssignmentsForList,
      loadPending,
      loadRulesAndUsage,
      myRole,
      onAfterAssignmentChange,
      pendingLoading,
      showToast,
      userId,
    ],
  )

  const handleReject = useCallback(
    async (p: PendingApproval) => {
      await rejectPendingItems([p])
    },
    [rejectPendingItems],
  )

  // Global Approve all — operates on the search-filtered set so it does what the
  // user currently sees.
  const handleApproveAll = useCallback(async () => {
    await approvePendingItems(pendingFilteredApprovals)
  }, [approvePendingItems, pendingFilteredApprovals])

  const GROUP_BULK_CONFIRM_THRESHOLD = 25

  const handleApproveGroup = useCallback(
    async (labelId: string) => {
      const items = pendingFilteredApprovals.filter(
        (p) => p.suggestedLabelId === labelId && !conflictSuggestionIds.has(p.suggestionId),
      )
      if (items.length === 0) return
      if (
        items.length > GROUP_BULK_CONFIRM_THRESHOLD &&
        !(await confirmDialog({
          message: `Approve ${items.length.toLocaleString()} suggestions to "${items[0]?.suggestedLabelName}"?`,
          confirmLabel: 'Approve',
        }))
      ) {
        return
      }
      await approvePendingItems(items)
    },
    [approvePendingItems, conflictSuggestionIds, pendingFilteredApprovals, confirmDialog],
  )

  const handleRejectGroup = useCallback(
    async (labelId: string) => {
      const items = pendingFilteredApprovals.filter((p) => p.suggestedLabelId === labelId)
      if (items.length === 0) return
      if (
        items.length > GROUP_BULK_CONFIRM_THRESHOLD &&
        !(await confirmDialog({
          message: `Dismiss all ${items.length.toLocaleString()} suggestions in "${items[0]?.suggestedLabelName}"?`,
          confirmLabel: 'Dismiss',
        }))
      ) {
        return
      }
      setApproveAllBusy(true)
      try {
        await rejectPendingItems(items)
      } finally {
        setApproveAllBusy(false)
      }
    },
    [pendingFilteredApprovals, rejectPendingItems, confirmDialog],
  )

  // Stable callbacks for AccountingApprovalCard. These look up the current
  // PendingApproval row by id from `pendingApprovalsRef` (not via state) so
  // their identity is stable across re-renders — combined with React.memo,
  // changing one card's label / approving / rejecting only re-renders the
  // affected card.
  const handleApproveCard = useCallback(
    (suggestionId: string, _txId: string, labelId: string) => {
      const row = pendingApprovalsRef.current.find((r) => r.suggestionId === suggestionId)
      if (!row) return
      void handleApprove(row, labelId)
    },
    [handleApprove],
  )

  const handleRejectCard = useCallback(
    (suggestionId: string) => {
      const row = pendingApprovalsRef.current.find((r) => r.suggestionId === suggestionId)
      if (!row) return
      void handleReject(row)
    },
    [handleReject],
  )

  const handleLabelChangeCard = useCallback(
    (suggestionId: string, nextLabelId: string) => {
      setPendingApprovals((rows) =>
        rows.map((r) =>
          r.suggestionId === suggestionId
            ? {
                ...r,
                suggestedLabelId: nextLabelId,
                suggestedLabelName: labelById.get(nextLabelId)?.name ?? nextLabelId,
              }
            : r,
        ),
      )
    },
    [labelById],
  )

  const openLedgerFilterModal = useCallback(() => {
    setLedgerFilterDraft({ ...ledgerFiltersApplied })
    setLedgerFilterModalOpen(true)
  }, [ledgerFiltersApplied])

  const applyLedgerFilterModal = useCallback(
    (finalDraft: BankingAccountingLedgerFiltersV1) => {
      const normalized = withLedgerFilterKindsNormalizedIfAllSelected(finalDraft, accountingKindOptions)
      setLedgerFiltersApplied(normalized)
      const raw = serializeBankingAccountingLedgerFiltersForStorage(normalized)
      if (raw == null) clearAccountingLedgerFiltersStorage(userId)
      else writeAccountingLedgerFiltersRaw(userId, raw)
      setLedgerFilterModalOpen(false)
    },
    [userId, accountingKindOptions],
  )

  const cancelLedgerFilterModal = useCallback(() => {
    setLedgerFilterModalOpen(false)
  }, [])

  const clearLedgerFiltersAndClose = useCallback(() => {
    const d = defaultBankingAccountingLedgerFilters()
    setLedgerFiltersApplied(d)
    clearAccountingLedgerFiltersStorage(userId)
    setLedgerFilterModalOpen(false)
  }, [userId])

  /**
   * Read-only preflight: walks rule snapshot + filtered transactions and
   * returns the *uncapped* `(tx, rule, label)` rows the engine would insert.
   * Returns `null` when there is nothing to do (no rules, no enabled rules,
   * no matches) — caller should toast and bail.
   *
   * Surfaces a server hop for the current pending-suggestion id set so the
   * preflight matches what the executor will see.
   */
  const computeApplyRulesPreflight = useCallback(
    async (ruleRows: RuleRow[]): Promise<ApplyRulesPreflight | null> => {
      if (ruleRows.length === 0) {
        showToast('No rules defined.', 'info')
        return null
      }
      const enabled = ruleRows.filter((r) => r.enabled)
      if (enabled.length === 0) {
        showToast('No enabled rules.', 'info')
        return null
      }
      const pendingTxRows = (await withSupabaseRetry(async () => {
        return supabase.from('mercury_accounting_label_suggestions').select('mercury_transaction_id').eq('status', 'pending')
      }, 'accounting apply pending ids')) as { mercury_transaction_id: string }[] | null
      const pendingTxIds = new Set((pendingTxRows ?? []).map((r) => r.mercury_transaction_id))
      const assignedTxIds = new Set(assignmentLabelByTxId.keys())

      const rulesForPreflight = enabled.map((r) => ({
        id: r.id,
        label_id: r.label_id,
        sort_order: r.sort_order,
        enabled: r.enabled,
        criteria: parseAccountingLabelRuleCriteria(r.criteria),
      }))

      // Apply rules scans Banking-filtered rows only (not Accounting search / ledger modal filters / hide labeled).
      const toInsert = buildAccountingRulesToInsert({
        rules: rulesForPreflight,
        filteredTransactions,
        assignedTxIds,
        pendingTxIds,
      })

      if (toInsert.length === 0) {
        showToast('No new suggestions (all matched txs already labeled or pending).', 'success')
        return null
      }
      return { toInsert, totalMatches: toInsert.length }
    },
    [assignmentLabelByTxId, filteredTransactions, showToast],
  )

  /**
   * Side-effecting executor: takes a preflight, slices to
   * `APPLY_RULES_PER_CLICK_CAP`, chunks the insert, toasts the result, and
   * reloads the pending list. Owns the `applyRulesBusy` flag.
   */
  const executeApplyRules = useCallback(
    async (preflight: ApplyRulesPreflight) => {
      setApplyRulesBusy(true)
      try {
        const capped = preflight.toInsert.slice(0, APPLY_RULES_PER_CLICK_CAP)
        const droppedByCap = Math.max(0, preflight.toInsert.length - capped.length)
        const INSERT_CHUNK = 2000
        let created = 0
        for (let i = 0; i < capped.length; i += INSERT_CHUNK) {
          const slice = capped.slice(i, i + INSERT_CHUNK)
          const insertedBatch = await withSupabaseRetry(async () => {
            return supabase.rpc('bulk_insert_accounting_label_suggestions', { p_rows: slice })
          }, 'accounting bulk insert suggestions')
          created += insertedBatch ?? 0
        }
        if (created === 0) {
          showToast('No new suggestions (all matched txs already labeled or pending).', 'success')
        } else {
          const base = autoApproveOrgOn
            ? created === 1
              ? 'Created 1 suggestion — it approves itself (org switch on); only conflicts wait here.'
              : `Created ${created.toLocaleString()} suggestions — rule matches approve themselves (org switch on); only conflicts wait here.`
            : created === 1
              ? 'Created 1 pending suggestion.'
              : `Created ${created.toLocaleString()} pending suggestions.`
          const tail =
            droppedByCap > 0
              ? ` ${droppedByCap.toLocaleString()} more match — apply again after reviewing.`
              : ''
          showToast(`${base}${tail}`, droppedByCap > 0 ? 'info' : 'success')
        }
        void loadPending()
      } catch (e) {
        showToast(formatErrorMessage(e, 'Apply rules failed'), 'error')
      } finally {
        setApplyRulesBusy(false)
      }
    },
    [autoApproveOrgOn, loadPending, showToast],
  )

  const applyRulesWithSnapshot = useCallback(
    async (ruleRows: RuleRow[]) => {
      const preflight = await computeApplyRulesPreflight(ruleRows)
      if (preflight == null) return
      // Above the confirm threshold, hand off to the modal — execute fires
      // from its onConfirm.
      if (preflight.totalMatches > APPLY_RULES_CONFIRM_THRESHOLD) {
        setApplyRulesConfirm(preflight)
        return
      }
      await executeApplyRules(preflight)
    },
    [computeApplyRulesPreflight, executeApplyRules],
  )

  const applyRules = useCallback(async () => {
    await applyRulesWithSnapshot(rules)
  }, [applyRulesWithSnapshot, rules])

  // The Rules window's count (punch list #184): the preflight's own matcher over what the tab already holds,
  // run while the window is open, so **Apply rules · 37 matches** says what the press makes. The press still
  // runs `computeApplyRulesPreflight` with its fresh pending read, so the count it inserts is exact.
  const rulesWindowApplyMatches = useMemo(() => {
    if (!rulesModalOpen || rulesLoading || pendingLoading || assignmentsLoading) return null
    const enabled = rules.filter((r) => r.enabled)
    if (enabled.length === 0) return 0
    return buildAccountingRulesToInsert({
      rules: enabled.map((r) => ({ id: r.id, label_id: r.label_id, sort_order: r.sort_order, enabled: r.enabled, criteria: parseAccountingLabelRuleCriteria(r.criteria) })),
      filteredTransactions,
      assignedTxIds: new Set(assignmentLabelByTxId.keys()),
      pendingTxIds: new Set(pendingApprovals.map((p) => p.txId)),
    }).length
  }, [rulesModalOpen, rulesLoading, pendingLoading, assignmentsLoading, rules, filteredTransactions, assignmentLabelByTxId, pendingApprovals])

  /**
   * Auto-apply path (RECENT_FEATURES v2.580). Deliberately bypasses
   * `applyRulesWithSnapshot` (which gates on `APPLY_RULES_CONFIRM_THRESHOLD`
   * and pops the modal) and goes straight to `executeApplyRules`. The 500
   * per-pass cap inside `executeApplyRules` still applies, and its existing
   * "Created N. M more match — apply again after reviewing." toast is the
   * cue users see when a single pass didn't cover everything.
   */
  const runAutoApply = useCallback(async () => {
    const preflight = await computeApplyRulesPreflight(rules)
    if (preflight == null) return
    await executeApplyRules(preflight)
  }, [computeApplyRulesPreflight, executeApplyRules, rules])

  // Tracks the last `(tx-id-set, enabled-rule-id-set)` snapshot we ran
  // auto-apply on. Stops the effect from re-firing when `loadPending`
  // round-trips with no behavior change. Reset by `autoApplyResetTick` so
  // a fresh Mercury sync still triggers one pass even on identical id sets.
  const lastAutoAppliedSignatureRef = useRef<string | null>(null)

  useEffect(() => {
    lastAutoAppliedSignatureRef.current = null
  }, [autoApplyResetTick])

  useEffect(() => {
    const sig = buildAutoApplySignature(filteredTransactions, rules)
    const allow = shouldAutoApplyAccountingRules({
      enabled: applyRulesByDefault,
      loading,
      rulesLoading,
      assignmentsLoading,
      applyRulesBusy,
      rulesCount: rules.length,
      currentSignature: sig,
      lastSignature: lastAutoAppliedSignatureRef.current,
    })
    if (!allow) return
    lastAutoAppliedSignatureRef.current = sig
    void runAutoApply()
  }, [
    applyRulesByDefault,
    filteredTransactions,
    rules,
    loading,
    rulesLoading,
    assignmentsLoading,
    applyRulesBusy,
    runAutoApply,
  ])

  const cancelApplyRulesConfirm = useCallback(() => {
    setApplyRulesConfirm(null)
  }, [])

  const confirmApplyRulesAfterModal = useCallback(async () => {
    const preflight = applyRulesConfirm
    if (preflight == null) return
    setApplyRulesConfirm(null)
    await executeApplyRules(preflight)
  }, [applyRulesConfirm, executeApplyRules])

  const openNewRuleModal = () => {
    setRuleModalInitial(emptyRuleForm())
    setEditingRuleId(null)
    setRuleModalMountKey((k) => k + 1)
    setRuleModalOpen(true)
  }

  const openNewRuleFromCounterparty = useCallback(
    (counterparty: string) => {
      const t = counterparty.trim()
      if (t === '') return
      setRuleModalInitial({
        ...emptyRuleForm(),
        name: suggestedRuleNameFromCounterparty(counterparty),
        counterpartyValue: t,
        counterpartyOp: 'contains',
      })
      setEditingRuleId(null)
      setRuleModalMountKey((k) => k + 1)
      setRuleModalOpen(true)
    },
    [],
  )

  const openEditRuleModal = useCallback(
    (rule: RuleRow) => {
      setRuleModalInitial(ruleRowToForm(rule, labels[0]?.id ?? rule.label_id))
      setEditingRuleId(rule.id)
      setRuleModalMountKey((k) => k + 1)
      setRuleModalOpen(true)
    },
    [labels],
  )

  const openEditRuleById = useCallback(
    (ruleId: string) => {
      const rule = ruleById.get(ruleId)
      if (!rule) {
        showToast('Could not open that rule. Try reloading the page.', 'error')
        return
      }
      openEditRuleModal(rule)
    },
    [openEditRuleModal, ruleById, showToast],
  )

  const openEditRuleByIdFromOverlaps = useCallback(
    (ruleId: string) => {
      auditPendingReopenAfterRuleModalRef.current = true
      setOverlapsModalOpen(false)
      openEditRuleById(ruleId)
    },
    [openEditRuleById],
  )

  useEffect(() => {
    const wasOpen = ruleModalOpenPrevRef.current
    ruleModalOpenPrevRef.current = ruleModalOpen
    if (wasOpen && !ruleModalOpen && auditPendingReopenAfterRuleModalRef.current) {
      auditPendingReopenAfterRuleModalRef.current = false
      setOverlapsModalOpen(true)
    }
  }, [ruleModalOpen])

  const runTestFromCriteria = useCallback(
    (c: AccountingLabelRuleCriteriaV1) => {
      const matched: MercuryTxRow[] = []
      // Rule test preview uses Banking-filtered rows only (not Accounting search / ledger modal filters).
      for (const tx of filteredTransactions) {
        if (matchAccountingLabelRuleCriteria(tx, c)) matched.push(tx)
      }
      const visible = matched.slice(0, TEST_PREVIEW_LIMIT)

      // Compute, per visible matched tx, which OTHER enabled rules (excluding the
      // rule currently being edited) also match. Surfaces silent overlap to the
      // rule author without changing how Apply tie-breaks.
      const otherMatchesByTxId = new Map<string, string[]>()
      const otherRulesParsed = rules
        .filter((r) => r.enabled && (editingRuleId == null || r.id !== editingRuleId))
        .map((r) => ({ rule: r, criteria: parseAccountingLabelRuleCriteria(r.criteria) }))
        .filter((x) => x.criteria != null && accountingRuleEffectiveClauseCount(x.criteria) > 0)
        .sort((a, b) => a.rule.sort_order - b.rule.sort_order || a.rule.id.localeCompare(b.rule.id))
      for (const tx of visible) {
        const ids: string[] = []
        for (const { rule, criteria } of otherRulesParsed) {
          if (criteria == null) continue
          if (matchAccountingLabelRuleCriteria(tx, criteria)) ids.push(rule.id)
        }
        if (ids.length > 0) otherMatchesByTxId.set(tx.id, ids)
      }

      setTestTotal(matched.length)
      setTestRows(visible)
      setTestOtherMatchingRulesByTxId(otherMatchesByTxId)
      setTestModalOpen(true)
    },
    [filteredTransactions, rules, editingRuleId],
  )

  const saveRuleDraft = useCallback(
    async (draft: AccountingRuleSaveDraft) => {
      try {
        if (editingRuleId) {
          await withSupabaseRetry(async () => {
            return supabase
              .from('mercury_accounting_label_rules')
              .update({
                name: draft.name,
                enabled: draft.enabled,
                label_id: draft.labelId,
                criteria: criteriaToJson(draft.criteria),
                attributed_person_id: draft.attributedPersonId,
                attributed_user_id: draft.attributedUserId,
              })
              .eq('id', editingRuleId)
          }, 'accounting update rule')
          showToast('Rule updated.', 'success')
        } else {
          const nextOrder = rules.length === 0 ? 0 : Math.max(...rules.map((r) => r.sort_order)) + 1
          await withSupabaseRetry(async () => {
            return supabase.from('mercury_accounting_label_rules').insert({
              name: draft.name,
              enabled: draft.enabled,
              label_id: draft.labelId,
              sort_order: nextOrder,
              criteria: criteriaToJson(draft.criteria),
              attributed_person_id: draft.attributedPersonId,
              attributed_user_id: draft.attributedUserId,
              created_by: userId,
            })
          }, 'accounting insert rule')
          showToast('Rule saved.', 'success')
        }
        setRuleModalOpen(false)
        void loadRulesAndUsage()
        if (editingRuleId) void maybeOfferAttributionBackfill(editingRuleId, draft)
      } catch (e) {
        showToast(formatErrorMessage(e, 'Could not save rule'), 'error')
      }
    },
    [editingRuleId, loadRulesAndUsage, maybeOfferAttributionBackfill, rules, showToast, userId],
  )

  const saveRuleDraftAndApply = useCallback(
    async (draft: AccountingRuleSaveDraft) => {
      try {
        if (editingRuleId) {
          await withSupabaseRetry(async () => {
            return supabase
              .from('mercury_accounting_label_rules')
              .update({
                name: draft.name,
                enabled: draft.enabled,
                label_id: draft.labelId,
                criteria: criteriaToJson(draft.criteria),
                attributed_person_id: draft.attributedPersonId,
                attributed_user_id: draft.attributedUserId,
              })
              .eq('id', editingRuleId)
          }, 'accounting update rule')
          showToast('Rule updated.', 'success')
        } else {
          const nextOrder = rules.length === 0 ? 0 : Math.max(...rules.map((r) => r.sort_order)) + 1
          await withSupabaseRetry(async () => {
            return supabase.from('mercury_accounting_label_rules').insert({
              name: draft.name,
              enabled: draft.enabled,
              label_id: draft.labelId,
              sort_order: nextOrder,
              criteria: criteriaToJson(draft.criteria),
              attributed_person_id: draft.attributedPersonId,
              attributed_user_id: draft.attributedUserId,
              created_by: userId,
            })
          }, 'accounting insert rule')
          showToast('Rule saved.', 'success')
        }
        const fresh = await loadRulesAndUsage()
        if (fresh != null) {
          await applyRulesWithSnapshot(fresh)
        }
        setRuleModalOpen(false)
        if (editingRuleId) void maybeOfferAttributionBackfill(editingRuleId, draft)
      } catch (e) {
        showToast(formatErrorMessage(e, 'Could not save rule'), 'error')
      }
    },
    [applyRulesWithSnapshot, editingRuleId, loadRulesAndUsage, maybeOfferAttributionBackfill, rules, showToast, userId],
  )

  const closeRuleModal = useCallback(() => setRuleModalOpen(false), [])

  const deleteRuleCore = useCallback(
    async (rule: RuleRow) => {
      try {
        await withSupabaseRetry(async () => {
          return supabase.from('mercury_accounting_label_rules').delete().eq('id', rule.id)
        }, 'accounting delete rule')
        showToast('Rule deleted.', 'success')
        void loadRulesAndUsage()
        void loadPending()
      } catch (e) {
        showToast(formatErrorMessage(e, 'Delete failed'), 'error')
        throw e
      }
    },
    [loadPending, loadRulesAndUsage, showToast],
  )

  const deleteRule = useCallback(
    async (rule: RuleRow) => {
      if (
        !(await confirmDialog({
          message: `Delete rule "${rule.name}"? Pending suggestions for this rule will be removed.`,
          confirmLabel: 'Delete',
          danger: true,
        }))
      )
        return
      try {
        await deleteRuleCore(rule)
      } catch {
        // toast already shown
      }
    },
    [deleteRuleCore, confirmDialog],
  )

  const ledgerShowDrag = false

  return (
    <>
      {loadError ? (
        <div
          style={{
            marginBottom: '1rem',
            padding: '0.75rem 1rem',
            background: 'var(--bg-red-tint)',
            border: '1px solid #fecaca',
            borderRadius: 4,
            color: 'var(--text-red-800)',
          }}
        >
          {loadError}
        </div>
      ) : null}

      <BankingMercuryDuplicatesPanel onAfterChange={() => onAfterAssignmentChange?.()} />

      <section style={{ marginBottom: '2rem' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem 1rem',
            marginBottom: '0.75rem',
          }}
        >
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>Approvals</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {conflictFilteredCount > 0 ? (
              <span style={{ fontSize: '0.8rem', color: 'var(--text-amber-700)' }}>
                {conflictFilteredCount.toLocaleString()} need splits cleared
              </span>
            ) : null}
            {approvalsIdle ? (
              <span style={{ fontSize: '0.85rem', color: 'var(--text-slate-500)' }}>None pending</span>
            ) : null}
            <button
              type="button"
              onClick={() => setRulesModalOpen(true)}
              disabled={rulesLoading}
              aria-label={`Open rules manager (${rules.length} rules)`}
              style={{
                padding: '0.45rem 0.9rem',
                fontWeight: 600,
                background: rulesLoading ? 'var(--bg-200)' : '#2563eb',
                color: rulesLoading ? 'var(--text-slate-500)' : '#fff',
                border: 'none',
                borderRadius: 6,
                cursor: rulesLoading ? 'not-allowed' : 'pointer',
              }}
            >
              Rules ({rules.length})
            </button>
            <button
              type="button"
              onClick={() => setTagsModalOpen(true)}
              title="Bank-category tags: group the bank's categories and your accounting labels into tags you pick on rules"
              aria-label={`Open tags manager (${categoryTags.tags.length} tags)`}
              style={{
                padding: '0.45rem 0.9rem',
                fontWeight: 600,
                background: 'var(--bg-slate-100)',
                color: 'var(--text-slate-900)',
                border: '1px solid var(--border)',
                borderRadius: 6,
                cursor: 'pointer',
              }}
            >
              Tags ({categoryTags.tags.length})
            </button>
            {approvalsIdle ? null : (
            <button
              type="button"
              title="Approve every pending suggestion shown, using each row’s Accounting Label"
              aria-label="Approve all pending suggestions"
              disabled={approveAllPressDead}
              onClick={() => void handleApproveAll()}
              style={{
                padding: '0.45rem 0.9rem',
                fontWeight: 600,
                border: 'none',
                borderRadius: 6,
                ...approveAllPressLook(approveAllPressDead),
              }}
            >
              {approveAllBusy
                ? 'Approving…'
                : approvableFilteredCount > 0
                  ? `Approve all (${approvableFilteredCount.toLocaleString()})`
                  : 'Approve all'}
            </button>
            )}
          </div>
        </div>
        {approvalsIdle ? null : (
          <>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.5rem 1rem',
            marginBottom: '0.5rem',
          }}
        >
          <input
            type="search"
            value={pendingSearch}
            onChange={(e) => setPendingSearch(e.target.value)}
            placeholder="Search pending (counterparty, label, rule)…"
            aria-label="Search pending suggestions"
            style={{
              flex: '1 1 16rem',
              minWidth: 0,
              padding: '0.4rem 0.6rem',
              border: '1px solid var(--border-strong)',
              borderRadius: 6,
              fontSize: '0.875rem',
            }}
          />
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', cursor: 'pointer' }}
            title="Group pending suggestions into buckets by their suggested Accounting Label, with Approve all / Reject all per bucket."
          >
            <input
              type="checkbox"
              checked={groupByLabel}
              onChange={(e) => handleGroupByLabelChange(e.target.checked)}
            />
            Group by label
          </label>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: '0.85rem',
              cursor: canFlipAutoApprove && autoApproveOrgOn != null && !autoApproveSaving ? 'pointer' : 'default',
              opacity: autoApproveOrgOn == null ? 0.6 : 1,
            }}
            title={
              canFlipAutoApprove
                ? 'Org-wide, server-side: when on, every new rule match approves itself the moment it is created — from the Mercury webhook or Apply rules — whether or not anyone has this tab open. Internal Transfers on a transaction with job splits still waits here for a person. Does not touch what is already pending; use Approve all for that.'
                : 'Org-wide switch (dev or leader flips it): when on, new rule matches approve themselves server-side; only conflicts wait here.'
            }
          >
            <input
              type="checkbox"
              checked={autoApproveOrgOn === true}
              disabled={!canFlipAutoApprove || autoApproveOrgOn == null || autoApproveSaving}
              onChange={(e) => void handleAutoApproveOrgChange(e.target.checked)}
              aria-label="Rule matches approve themselves (org-wide)"
            />
            Rule matches approve themselves
            <span style={{ fontSize: '0.75rem', color: 'var(--text-slate-500)' }}>
              {autoApproveOrgOn == null ? '(loading…)' : autoApproveOrgOn ? '(org-wide · on)' : '(org-wide · off)'}
            </span>
          </label>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: '0.85rem',
              cursor: canFlipAutoApprove && arIncomeOrgOn != null && !arIncomeSaving && !arIncomeNotLive ? 'pointer' : 'default',
              opacity: arIncomeOrgOn == null ? 0.6 : 1,
            }}
            title={
              arIncomeNotLive
                ? 'This is not live in the database yet — the change still has to be pushed.'
                : canFlipAutoApprove
                  ? 'Org-wide, in the database: the first payment recorded against a bank deposit in Accounts Receivable labels that deposit Income, unless a rule or a person already labelled it. A label a person set is never overwritten. Turning it on also labels every deposit applied before today, once.'
                  : 'Org-wide switch (dev or leader flips it): when on, a deposit applied in Accounts Receivable is labelled Income as it is applied.'
            }
          >
            <input
              type="checkbox"
              checked={arIncomeOrgOn === true}
              disabled={!canFlipAutoApprove || arIncomeOrgOn == null || arIncomeSaving || arIncomeNotLive}
              onChange={(e) => void handleArIncomeOrgChange(e.target.checked)}
              aria-label="Deposits applied in Accounts Receivable count as Income (org-wide)"
            />
            Deposits applied in Accounts Receivable count as Income
            <span style={{ fontSize: '0.75rem', color: 'var(--text-slate-500)' }}>
              {arIncomeNotLive ? '(not live yet)' : arIncomeOrgOn == null ? '(loading…)' : arIncomeOrgOn ? '(org-wide · on)' : '(org-wide · off)'}
            </span>
          </label>
        </div>
        <p style={{ margin: '0 0 0.75rem', fontSize: '0.875rem', color: 'var(--text-slate-500)' }}>
          {autoApproveOrgOn
            ? 'New rule matches approve themselves as they arrive. What waits here is the exception list — Internal Transfers on split transactions, and anything created before the switch was turned on. Approve all clears the backlog.'
            : 'Transactions matched by rules await confirmation. Choose a label if different from the suggestion, then Approve.'}
        </p>
        {arIncomeOrgOn === true || arIncomePreview != null ? (
          <p data-testid="ar-income-switch-note" style={{ margin: '-0.35rem 0 0.75rem', fontSize: '0.875rem', color: 'var(--text-slate-500)' }}>
            {arIncomeOrgOn === true
              ? arIncomeResult && arIncomeResult.count > 0
                ? <MoneyText text={`Every deposit applied in Accounts Receivable is labelled Income as it is applied, unless someone already labelled it. Turning this on labelled ${arIncomeResult.count.toLocaleString()} deposit${arIncomeResult.count === 1 ? '' : 's'} · $${arIncomeResult.dollars.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} that were applied before today.`} />
                : 'Every deposit applied in Accounts Receivable is labelled Income as it is applied, unless someone already labelled it.'
              : arIncomePreview && arIncomePreview.count > 0
                ? <MoneyText text={`${arIncomePreview.count.toLocaleString()} deposit${arIncomePreview.count === 1 ? ' is' : 's are'} applied in Accounts Receivable and still unlabelled · $${arIncomePreview.dollars.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}. Turning this on labels them Income, and every one applied after.`} />
                : 'Nothing applied in Accounts Receivable is waiting for a label. Turning this on labels every deposit Income as it is applied.'}
          </p>
        ) : null}
        {pendingLoading ? (
          <div style={{ color: 'var(--text-slate-500)' }}>Loading…</div>
        ) : pendingApprovals.length === 0 ? (
          <EmptyState compact main="Nothing waiting for approval." />
        ) : pendingFilteredApprovals.length === 0 ? (
          <EmptyState compact {...emptyWordsWithPress(emptyWords({ kind: 'filter', noun: 'suggestions', query: pendingSearch }), { onPress: () => setPendingSearch('') })} />
        ) : groupByLabel ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {approvalGroups.map((g) => {
              const expanded = expandedGroupIds.has(g.labelId)
              const groupItems = pendingByLabel.get(g.labelId) ?? []
              const visible = groupVisibleCount[g.labelId] ?? APPROVALS_PAGE_SIZE
              return (
                <div key={g.labelId} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <AccountingApprovalGroupHeader
                    group={g}
                    expanded={expanded}
                    busy={approveAllBusy}
                    onToggle={toggleGroupExpanded}
                    onApproveGroup={(labelId) => void handleApproveGroup(labelId)}
                    onRejectGroup={(labelId) => void handleRejectGroup(labelId)}
                  />
                  {expanded ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', paddingLeft: '1rem' }}>
                      {groupItems.slice(0, visible).map((p) => (
                        <AccountingApprovalCard
                          key={p.suggestionId}
                          approval={p}
                          labels={labels}
                          nicknameByDebitCard={nicknameByDebitCard}
                          approveAllBusy={approveAllBusy}
                          rulesLoading={rulesLoading}
                          onApprove={handleApproveCard}
                          onReject={handleRejectCard}
                          onLabelChange={handleLabelChangeCard}
                          onOpenEditRule={openEditRuleById}
                          attributedPersonName={ruleAttributionNameById.get(p.ruleId) ?? null}
                          attributionAlreadySet={personIdByTxId.get(p.txId) != null || userIdByTxId.get(p.txId) != null}
                        />
                      ))}
                      {groupItems.length > visible ? (
                        <button
                          type="button"
                          onClick={() =>
                            setGroupVisibleCount((prev) => ({
                              ...prev,
                              [g.labelId]: Math.min(groupItems.length, (prev[g.labelId] ?? APPROVALS_PAGE_SIZE) + APPROVALS_PAGE_SIZE),
                            }))
                          }
                          style={{
                            alignSelf: 'flex-start',
                            padding: '0.35rem 0.75rem',
                            background: 'var(--surface)',
                            color: 'var(--text-gray-800)',
                            border: '1px solid var(--border)',
                            borderRadius: 6,
                            cursor: 'pointer',
                            fontWeight: 500,
                            fontSize: '0.85rem',
                          }}
                        >
                          Show {APPROVALS_PAGE_SIZE} more ({(groupItems.length - visible).toLocaleString()} hidden)
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {pendingFilteredApprovals.slice(0, approvalsVisibleCount).map((p) => (
                <AccountingApprovalCard
                  key={p.suggestionId}
                  approval={p}
                  labels={labels}
                  nicknameByDebitCard={nicknameByDebitCard}
                  approveAllBusy={approveAllBusy}
                  rulesLoading={rulesLoading}
                  onApprove={handleApproveCard}
                  onReject={handleRejectCard}
                  onLabelChange={handleLabelChangeCard}
                  onOpenEditRule={openEditRuleById}
                  attributedPersonName={ruleAttributionNameById.get(p.ruleId) ?? null}
                  attributionAlreadySet={personIdByTxId.get(p.txId) != null || userIdByTxId.get(p.txId) != null}
                />
              ))}
            </div>
            {pendingFilteredApprovals.length > approvalsVisibleCount ? (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                  marginTop: '0.75rem',
                  padding: '0.5rem 0.25rem',
                  fontSize: '0.875rem',
                  color: 'var(--text-slate-600)',
                }}
              >
                <span>
                  Showing {approvalsVisibleCount.toLocaleString()} of{' '}
                  {pendingFilteredApprovals.length.toLocaleString()}.
                </span>
                <span style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() =>
                      setApprovalsVisibleCount((n) =>
                        Math.min(pendingFilteredApprovals.length, n + APPROVALS_PAGE_SIZE),
                      )
                    }
                    style={{
                      padding: '0.4rem 0.85rem',
                      background: 'var(--surface)',
                      color: 'var(--text-gray-800)',
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                      cursor: 'pointer',
                      fontWeight: 500,
                    }}
                  >
                    Show {APPROVALS_PAGE_SIZE} more
                  </button>
                  <button
                    type="button"
                    onClick={() => setApprovalsVisibleCount(pendingFilteredApprovals.length)}
                    style={{
                      padding: '0.4rem 0.85rem',
                      background: 'var(--surface)',
                      color: 'var(--text-gray-800)',
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                      cursor: 'pointer',
                      fontWeight: 500,
                    }}
                  >
                    Show all ({pendingFilteredApprovals.length.toLocaleString()})
                  </button>
                </span>
              </div>
            ) : null}
          </>
        )}
          </>
        )}
      </section>

      <section style={{ marginBottom: '1rem' }}>
        <h2
          style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 0.75rem' }}
          aria-label={`Sorting Ledger, ${displayTransactions.length} transactions`}
        >
          Sorting Ledger ({displayTransactions.length})
        </h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', marginBottom: '0.75rem' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.85rem', flex: '1 1 14rem' }}>
            <input
              type="search"
              aria-label="Search transactions"
              placeholder="Search transactions…"
              value={accountingSearchText}
              onChange={(e) => setAccountingSearchText(e.target.value)}
              style={{ padding: '0.45rem 0.65rem', borderRadius: 6, border: '1px solid var(--border)' }}
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={hideLabeledTransactions}
              onChange={(e) => onHideLabeledTransactionsChange(e.target.checked)}
            />
            Hide labeled transactions
          </label>
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem', cursor: 'pointer' }}
            title="When on, runs Apply rules to transactions automatically after every load. Skips the confirm modal but still caps each pass at 500 new pending suggestions."
          >
            <input
              type="checkbox"
              checked={applyRulesByDefault}
              onChange={(e) => onApplyRulesByDefaultChange(e.target.checked)}
            />
            Apply rules by default
          </label>
          <button
            type="button"
            onClick={openLedgerFilterModal}
            style={{
              padding: '0.45rem 0.75rem',
              fontSize: '0.875rem',
              border: '1px solid var(--border)',
              borderRadius: 6,
              background: 'var(--surface)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            More filters
            {ledgerFiltersActiveCount > 0 ? (
              <span
                style={{
                  minWidth: '1.25rem',
                  padding: '0 6px',
                  borderRadius: 999,
                  background: 'var(--bg-indigo-100)',
                  color: 'var(--text-indigo-800)',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  lineHeight: '1.25rem',
                }}
              >
                {ledgerFiltersActiveCount}
              </span>
            ) : null}
          </button>
        </div>
        {loading || assignmentsLoading ? (
          <div style={{ textAlign: 'center', padding: '2rem' }}>Loading…</div>
        ) : (
          <div
            style={{
              overflowX: 'auto',
              border: '1px solid var(--border)',
              borderRadius: 8,
              ...(isNarrowScreen
                ? {
                    // Exact full-bleed regardless of page/main insets (both are
                    // symmetric): pull each edge from container-center to
                    // viewport-center.
                    marginLeft: 'calc(50% - 50vw)',
                    marginRight: 'calc(50% - 50vw)',
                    borderRadius: 0,
                    borderLeft: 'none',
                    borderRight: 'none',
                  }
                : {}),
            }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              <BankingMercuryDragSortLedgerThead
                showDragHandle={ledgerShowDrag}
                showRuleShortcutColumn
                sortState={ledgerSort}
                onSortColumn={(key) => {
                  setLedgerSort((cur) => {
                    const next = nextMercuryLedgerSortState(cur, key)
                    writeAccountingLedgerSort(userId, next)
                    return next
                  })
                }}
                onCounterpartyHeaderClick={() => setCounterpartyFrequencyModalOpen(true)}
                labelColumnHeader="Accounting Label | Person"
              />
              <tbody>
                {sortedDisplayTransactions.map((r) => {
                  const assignId = assignmentLabelByTxId.get(r.id)
                  const assignedLabel = assignId ? labelById.get(assignId) : undefined
                  const assignName = assignedLabel?.name ?? '—'
                  const scheduleLineRaw = assignedLabel?.schedule_c_line?.trim()
                  const scheduleLineSuffix = scheduleLineRaw ? ` · Sch. C L ${scheduleLineRaw}` : ''
                  const labelDetailTitle = assignedLabel?.description?.trim()
                    ? `${assignName}${scheduleLineSuffix}\n${assignedLabel.description.trim()}`
                    : `${assignName}${scheduleLineSuffix}`.trim() || undefined
                  const allocs = allocationsByTxId.get(r.id) ?? []
                  const jobLine = dragSortJobPrimaryLine(allocs, jobLabelById)
                  const personLine = dragSortPersonSubline(
                    r.id,
                    personIdByTxId,
                    userIdByTxId,
                    personNameById,
                    userNameById,
                  )
                  const editorOpen = notesExpandedTxId === r.id
                  const orgNoteBody = orgNotesByTxId.get(r.id) ?? ''
                  const bankDescriptionText = mercuryBankDescriptionFromRaw(r.raw)
                  const bankDescriptionTrimForPipe =
                    typeof bankDescriptionText === 'string' ? bankDescriptionText.trim() : ''
                  const dragSortCombinedNoteAria = mercuryTxCombinedNoteInlineText(r, orgNoteBody)
                  const dragSortPipeAriaLabel =
                    mercuryTxPipeLineAriaLabel(bankDescriptionTrimForPipe, dragSortCombinedNoteAria) || 'Bank and note preview'
                  const showDragSortBankNoteBand = mercuryTxDragSortBankNoteRowVisible(r, orgNoteBody, bankDescriptionText)
                  const notesStripeBelow = showDragSortBankNoteBand || editorOpen
                  const cpCount =
                    counterpartyFrequencyByKey.get(counterpartyNameFrequencyKey(r.counterparty_name)) ?? 0
                  return (
                    <Fragment key={r.id}>
                      <BankingMercuryDragSortLedgerRow
                        row={r}
                        jobLineText={jobLine.text}
                        jobLineMuted={jobLine.muted}
                        jobLineTitle={jobLine.detailTitle}
                        jobLineIsNotSplit={allocs.length === 0}
                        personLineText={personLine.text}
                        personUnassigned={personLine.unassigned}
                        assignId={assignId}
                        assignName={assignName}
                        labelDetailTitle={labelDetailTitle}
                        nicknameByDebitCard={nicknameByDebitCard}
                        onRemoveLabel={clearRowDragSortLabel}
                        onEditAllocations={onEditAllocations}
                        notesOpen={editorOpen}
                        onNotesToggle={() => setNotesExpandedTxId((cur) => (cur === r.id ? null : r.id))}
                        suppressBottomDivider={notesStripeBelow}
                        showDragHandle={ledgerShowDrag}
                        showRuleShortcutColumn
                        counterpartyOccurrenceCount={cpCount}
                        ruleShortcutDisabled={
                          labelsLoading || labels.length === 0 || !(r.counterparty_name ?? '').trim()
                        }
                        onRuleShortcut={() => openNewRuleFromCounterparty(r.counterparty_name ?? '')}
                        showQuickAssignLabel
                        quickAssignDisabled={labelsLoading || labels.length === 0}
                        onQuickAssignLabel={() => {
                          setQuickAssignMode('assign')
                          setQuickAssignTxId(r.id)
                        }}
                        labelPersonName={personLine.unassigned ? null : personLine.text}
                        onAddPersonToLabel={() => {
                          setQuickAssignMode('person-only')
                          setQuickAssignTxId(r.id)
                        }}
                      />
                      {showDragSortBankNoteBand && !editorOpen ? (
                        <BankingMercuryDragSortLedgerNotesPreviewRow
                          row={r}
                          orgNoteBody={orgNoteBody}
                          bankDescriptionText={bankDescriptionText}
                          dragSortPipeAriaLabel={dragSortPipeAriaLabel}
                          showDragHandle={ledgerShowDrag}
                          showRuleShortcutColumn
                        />
                      ) : null}
                      {editorOpen ? (
                        <BankingMercuryDragSortLedgerNotesEditorRow
                          row={r}
                          orgNoteBody={orgNoteBody}
                          onOrgNoteUpdated={onOrgNoteUpdated}
                          onSaveSuccess={() => setNotesExpandedTxId(null)}
                          onCloseRequest={() => setNotesExpandedTxId(null)}
                          bankDescriptionText={bankDescriptionText}
                          showDragHandle={ledgerShowDrag}
                          showRuleShortcutColumn
                        />
                      ) : null}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
            {filteredTransactions.length === 0 ? (
              <EmptyState {...bankingTableEmptyWords({ clearBankingFilters: onClearBankingFilters ?? null, unlabeledOnly: hideLabeledTransactions })} />
            ) : afterAccountingSearch.length === 0 ? (
              <EmptyState {...emptyWordsWithPress(emptyWords({ kind: 'filter', noun: 'transactions', query: accountingSearchText }), { onPress: () => setAccountingSearchText('') })} />
            ) : afterLedgerFilters.length === 0 ? (
              <EmptyState main="No transactions match More filters." next={{ label: 'Clear the filters', onPress: clearLedgerFiltersAndClose }} tail="resets every ledger filter." />
            ) : hideLabeledTransactions && displayTransactions.length === 0 ? (
              <div style={{ padding: '1.5rem', color: 'var(--text-muted)' }}>
                All matching transactions have an Accounting Label. Turn off <strong>Hide labeled transactions</strong> to see them.
              </div>
            ) : null}
            {labeledHasMore ? (
              <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                {labeledLoadingMore ? 'Loading more transactions…' : 'Scroll down to load more'}
              </div>
            ) : null}
          </div>
        )}
      </section>

      {ledgerFilterModalOpen ? (
        <BankingMercuryAccountingLedgerFilterModal
          open={ledgerFilterModalOpen}
          draft={ledgerFilterDraft}
          kindOptions={accountingKindOptions}
          onDraftChange={setLedgerFilterDraft}
          onApply={applyLedgerFilterModal}
          onCancel={cancelLedgerFilterModal}
          onClearAll={clearLedgerFiltersAndClose}
        />
      ) : null}

      <MercuryCounterpartyFrequencyModal
        open={counterpartyFrequencyModalOpen}
        onClose={() => setCounterpartyFrequencyModalOpen(false)}
        rows={counterpartyFrequencyRows}
        scopeDescription={
          <>
            Counterparties with more than two transactions in the current table (after <strong>Search</strong>,{' '}
            <strong>More filters</strong>, and <strong>Hide labeled transactions</strong> when that option is on). Click
            a row to load that name into <strong>Search</strong>.
          </>
        }
        onRowClick={(row) => {
          setAccountingSearchText(row.label)
          setCounterpartyFrequencyModalOpen(false)
        }}
      />

      <AccountingLabelQuickAssignModal
        open={quickAssignTxId !== null}
        txId={quickAssignTxId}
        transactionSummary={quickAssignTransactionSummary}
        labels={labels}
        labelAssignmentCountById={labelAssignmentCountById}
        busy={quickAssignBusy}
        mode={quickAssignMode}
        personOptions={attributionOptions}
        onCreatePerson={createPersonFromRuleForm}
        onAssign={(labelId, personValue) => void handleQuickAssignLabel(labelId, personValue)}
        onAssignPerson={(personValue) => void handleQuickAssignPerson(personValue)}
        onClose={closeQuickAssign}
      />

      {backfillPrompt ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tag prior transactions"
          style={{ position: 'fixed', inset: 0, zIndex: 1300, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem' }}
        >
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, width: 'min(460px, 100%)', padding: '1.1rem 1.3rem' }}>
            <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.05rem' }}>Tag prior transactions?</h3>
            <p style={{ margin: '0 0 1rem', fontSize: '0.875rem', color: 'var(--text-slate-600)' }}>
              “{backfillPrompt.ruleName}” has sorted{' '}
              <strong>{backfillPrompt.candidateTxIds.length.toLocaleString()}</strong> transaction
              {backfillPrompt.candidateTxIds.length === 1 ? '' : 's'}. Tag the ones without a person as{' '}
              <strong>{backfillPrompt.personName}</strong>? A person set by hand is never changed.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => setBackfillPrompt(null)}
                disabled={backfillBusy}
                style={{ padding: '0.45rem 0.9rem', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-slate-600)', fontWeight: 600, cursor: 'pointer' }}
              >
                Skip for now
              </button>
              <button
                type="button"
                onClick={() => void runAttributionBackfill()}
                disabled={backfillBusy}
                style={{ padding: '0.45rem 1rem', borderRadius: 6, border: 'none', background: backfillBusy ? '#94a3b8' : '#2563eb', color: '#fff', fontWeight: 600, cursor: backfillBusy ? 'not-allowed' : 'pointer' }}
              >
                {backfillBusy ? 'Tagging…' : 'Tag transactions'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {ruleModalOpen ? (
        <AccountingRuleFormModal
          key={ruleModalMountKey}
          editingRuleId={editingRuleId}
          initialForm={ruleModalInitial}
          labels={labels}
          labelsLoading={labelsLoading}
          labelAssignmentCountById={labelAssignmentCountById}
          tags={categoryTags.tags}
          tagLookups={categoryTags.lookups}
          onClose={closeRuleModal}
          onRunTest={runTestFromCriteria}
          onSave={saveRuleDraft}
          onSaveAndApply={saveRuleDraftAndApply}
          attributionOptions={attributionOptions}
          onCreatePerson={createPersonFromRuleForm}
          applyRulesBusy={applyRulesBusy}
          onDelete={
            editingRuleId
              ? async () => {
                  const rule = ruleById.get(editingRuleId)
                  if (!rule) {
                    showToast('Could not find that rule. Try reloading the page.', 'error')
                    return
                  }
                  await deleteRuleCore(rule)
                  setRuleModalOpen(false)
                }
              : undefined
          }
        />
      ) : null}

      {testModalOpen ? (
        <div
          role="presentation"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1250,
            padding: 'calc(1rem + var(--app-top-chrome, 0px)) 1rem 1rem',
            boxSizing: 'border-box',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setTestModalOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              background: 'var(--surface)',
              borderRadius: 8,
              maxWidth: 640,
              width: '100%',
              padding: '1.25rem',
              maxHeight: 'min(85vh, 100%)',
              overflowY: 'auto',
              border: '1px solid var(--border)',
            }}
          >
            <h3 style={{ margin: '0 0 0.75rem' }}>Test results</h3>
            <p style={{ margin: '0 0 1rem', fontSize: '0.875rem', color: 'var(--text-slate-500)' }}>
              {testTotal} transaction(s) match on the current Banking-loaded list (showing first {testRows.length}).
            </p>
            <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.875rem' }}>
              {testRows.map((tx) => {
                const otherIds = testOtherMatchingRulesByTxId.get(tx.id) ?? []
                return (
                  <li key={tx.id} style={{ marginBottom: 6 }}>
                    <MoneyText text={formatUsd(Number(tx.amount))} /> · {tx.counterparty_name ?? '—'} · {formatBankingDate(tx.posted_at)}
                    {otherIds.length > 0 ? (
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-slate-500)', marginTop: 2 }}>
                        Also matched by:{' '}
                        {otherIds.map((id) => ruleById.get(id)?.name ?? id.slice(0, 8)).join(', ')}
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
            <button
              type="button"
              onClick={() => setTestModalOpen(false)}
              style={{ marginTop: '1rem', padding: '0.4rem 0.85rem' }}
            >
              Close
            </button>
          </div>
        </div>
      ) : null}

      <BankingMercuryAccountingOverlapsModal
        open={overlapsModalOpen}
        onClose={() => {
          auditPendingReopenAfterRuleModalRef.current = false
          setOverlapsModalOpen(false)
        }}
        report={overlapReport}
        labelById={labelById}
        ruleById={ruleById}
        txById={overlapTxByIdMap}
        onEditRule={openEditRuleByIdFromOverlaps}
      />

      <BankingMercuryAccountingApplyRulesConfirmModal
        open={applyRulesConfirm != null}
        totalMatches={applyRulesConfirm?.totalMatches ?? 0}
        capPerClick={APPLY_RULES_PER_CLICK_CAP}
        busy={applyRulesBusy}
        onCancel={cancelApplyRulesConfirm}
        onConfirm={() => void confirmApplyRulesAfterModal()}
      />

      <BankingMercuryAccountingRulesModal
        ruleAttributionNameById={ruleAttributionNameById}
        open={rulesModalOpen}
        onClose={() => setRulesModalOpen(false)}
        rulesLoading={rulesLoading}
        rules={rules}
        rulesFilteredForTable={rulesFilteredForTable}
        rulesSortedForTable={rulesSortedForTable}
        rulesSearchNorm={rulesSearchNorm}
        rulesTableSearchText={rulesTableSearchText}
        setRulesTableSearchText={setRulesTableSearchText}
        rulesTableSort={rulesTableSort}
        onRulesSortHeaderClick={onRulesSortHeaderClick}
        labelById={labelById}
        ruleUsageApproved={ruleUsageApproved}
        labelsLoading={labelsLoading}
        labelCount={labels.length}
        applyRulesBusy={applyRulesBusy}
        applyMatches={rulesWindowApplyMatches}
        applyCap={APPLY_RULES_PER_CLICK_CAP}
        onNewRule={openNewRuleModal}
        onAuditOverlaps={() => setOverlapsModalOpen(true)}
        onApplyRules={() => void applyRules()}
        onEditRule={openEditRuleModal}
        onDeleteRule={(r) => void deleteRule(r)}
        tagLookups={categoryTags.lookups}
        onOpenTags={() => setTagsModalOpen(true)}
      />
      <BankingMercuryCategoryTagsModal
        open={tagsModalOpen}
        onClose={() => setTagsModalOpen(false)}
        tags={categoryTags.tags}
        members={categoryTags.members}
        lookups={categoryTags.lookups}
        labels={labels}
        rules={rules}
        loading={categoryTags.loading}
        onChanged={categoryTags.reload}
        zIndex={1150}
      />
    </>
  )
}
