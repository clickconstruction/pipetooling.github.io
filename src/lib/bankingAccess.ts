import type { UserRole } from '../types/userRole'

/**
 * Who opens Banking (v2.3305): controller and above — dev, master_technician,
 * controller. Plain assistants are out: the bank feed, the accounting labels
 * and the reconcile receipts are bookkeeping, not office work. Mirror of the
 * DB's `is_banking_staff()`; the two Banking edge functions carry the same set
 * in `ALLOWED_ROLES`.
 *
 * Every Banking door reads this — the gear-menu link, the route allow-list,
 * the page, the label-approvals Needs You cards (Dashboard + Quickfill) and
 * the Quickfill Banking sorting snapshot — so widening or narrowing the
 * audience is one edit.
 */
export const BANKING_ROLES: readonly UserRole[] = ['dev', 'master_technician', 'controller']

export function canAccessBanking(role: UserRole | string | null | undefined): boolean {
  return role === 'dev' || role === 'master_technician' || role === 'controller'
}

/**
 * The non-dev Banking view (Mercury staff tabs, default User Sort slice, no
 * Ledger / Configuration / Stripe): master_technician and controller.
 */
export function isStaffBankingRole(role: UserRole | string | null | undefined): boolean {
  return role === 'master_technician' || role === 'controller'
}

/**
 * Who may press **Refresh from Mercury** (punch list #188, row 111). The press asks the bank through the edge function
 * `sync-mercury-transactions`, which admits a dev alone: a double run makes duplicates. The page offered it to the
 * controller too, in four places, after v2.6761 widened the page's own gate, and each press came back refused
 * (finding 471). A press the server refuses is offered to nobody.
 */
export function canRefreshFromMercury(role: UserRole | string | null | undefined): boolean {
  return role === 'dev'
}

/**
 * What an empty Ledger says. Whoever may refresh is offered the press. Anyone else is told what fills the list: the
 * bank's rows arrive by themselves, by Mercury's own call to the app and by an unattended sweep.
 */
export function emptyLedgerWords(canRefresh: boolean): { main: string; next: string; tail: string } {
  return canRefresh
    ? { main: 'No rows yet.', next: 'Refresh from Mercury', tail: 'pulls them in.' }
    : { main: 'No rows yet. Mercury’s rows come in by themselves as the bank posts them.', next: '', tail: '' }
}

/** The account names window's empty list, where no press is handed in. It names no press. */
export const NO_ACCOUNT_IDS_WORDS = 'No account IDs yet. They come in with Mercury’s rows.'
