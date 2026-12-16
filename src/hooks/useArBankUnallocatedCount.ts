import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { BANKING_SORTING_CONFIG_VERSION, resolveBankPaymentsSortingConfigForAr } from '../lib/bankingSortingConfig'
import { withSupabaseRetry } from '../utils/errorHandling'
import { canRoleUseArBankCount, canRoleSeeArBankUnallocatedOrgNudge, canRoleSeeArBankUnallocatedDashboardBanner } from '../lib/arBankUnallocatedRoles'

/** Who may ask for the count and who sees each line. The three gates live in `src/lib/arBankUnallocatedRoles.ts`, so Needs you can read one without reading this hook (punch list #434). */
export { canRoleUseArBankCount, canRoleSeeArBankUnallocatedOrgNudge, canRoleSeeArBankUnallocatedDashboardBanner }

/**
 * The read behind the count: the reader's own bank filter, then the function's count. It throws when either cannot
 * be read, so a caller that draws a count can say the read failed. The Console reads through it too. Call it only
 * for a role `canRoleUseArBankCount` passes: the function refuses every other.
 */
export async function loadArBankUnallocatedCount(authUserId: string): Promise<number> {
  const cfg = await resolveBankPaymentsSortingConfigForAr(authUserId)
  const p_filter = {
    v: BANKING_SORTING_CONFIG_VERSION,
    kinds: cfg.kinds,
    accountIds: cfg.accountIds,
    debitCardIds: cfg.debitCardIds,
    startDateYmd: cfg.startDateYmd,
    excludeCounterpartyContains: cfg.excludeCounterpartyContains,
    excludeNoteContains: cfg.excludeNoteContains,
  }
  const n = await withSupabaseRetry(
    async () =>
      supabase.rpc('count_mercury_transactions_for_bank_payments', {
        p_filter,
      }),
    'count_mercury_transactions_for_bank_payments',
  )
  return typeof n === 'number' && Number.isFinite(n) ? n : 0
}

/**
 * Count of Mercury transactions with allocatable AR balance (same filter as Jobs Accounts Receivable modal).
 * Pass `bankPaymentsModalOpen` only from Jobs so count refetches when the modal closes.
 */
export function useArBankUnallocatedCount(options: {
  enabled: boolean
  authUserId: string | undefined
  authRole: string | null
  /** When set, refetches when transitioning from open to closed (Jobs AR modal). */
  bankPaymentsModalOpen?: boolean
}): { count: number | null; refetch: () => Promise<void> } {
  const { enabled, authUserId, authRole, bankPaymentsModalOpen } = options
  const [count, setCount] = useState<number | null>(null)
  const prevModalOpen = useRef(false)

  const refetch = useCallback(async () => {
    if (!enabled || !authUserId || !canRoleUseArBankCount(authRole)) {
      setCount(null)
      return
    }
    try {
      setCount(await loadArBankUnallocatedCount(authUserId))
    } catch {
      setCount(null)
    }
  }, [enabled, authUserId, authRole])

  useEffect(() => {
    if (!enabled) {
      setCount(null)
      return
    }
    void refetch()
  }, [enabled, authUserId, authRole, refetch])

  useEffect(() => {
    if (!enabled) return
    const onFocus = () => void refetch()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [enabled, refetch])

  useEffect(() => {
    if (bankPaymentsModalOpen === undefined) return
    if (!enabled) {
      prevModalOpen.current = bankPaymentsModalOpen
      return
    }
    if (prevModalOpen.current && !bankPaymentsModalOpen) {
      void refetch()
    }
    prevModalOpen.current = bankPaymentsModalOpen
  }, [bankPaymentsModalOpen, enabled, refetch])

  return { count, refetch }
}
