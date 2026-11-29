import { isAssistantLike } from './subcontractorLikeRole'

/**
 * Who may ask for the count of unallocated bank deposits, and who sees each line that shows it.
 * Their home is here, under `src/lib`, so the lowest layer can name them without reading the hook
 * (punch list #434: a lower layer reads nothing from one above it, `npm run check:layers`).
 * `src/hooks/useArBankUnallocatedCount.ts` exports them again.
 */

/**
 * Who may ask for the count: dev, master_technician, assistant and controller, the four roles
 * `count_mercury_transactions_for_bank_payments` answers. A primary came out of that list in the database
 * (v2.7931) and out of this one (v2.8030), so their page never fires a call that can only be refused.
 */
export function canRoleUseArBankCount(role: string | null): boolean {
  return role === 'dev' || role === 'master_technician' || isAssistantLike(role)
}

/** Dashboard / Quickfill unallocated-deposits banner, `/accounts-receivable` — the same office roles as {@link canRoleUseArBankCount}. */
export function canRoleSeeArBankUnallocatedOrgNudge(role: string | null): boolean {
  return role === 'dev' || role === 'master_technician' || isAssistantLike(role)
}

/** Dashboard tally-row Unallocated bank deposits banner only. Quickfill, `/accounts-receivable`, and Jobs deep links use {@link canRoleSeeArBankUnallocatedOrgNudge}. */
export function canRoleSeeArBankUnallocatedDashboardBanner(role: string | null): boolean {
  return role === 'dev' || isAssistantLike(role)
}
