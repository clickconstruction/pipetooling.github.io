/**
 * The two rows the Jobs page reads once and hands to its tabs and windows: an app account and a roster person.
 * They live here, under `src/lib`, so a component reads them without reading the page above it (punch list
 * #434, the split's step 6a). The page imports them from here as its tabs do: nothing read them from the page
 * but two components and a test.
 */

/** An active account as the Jobs page reads it (`users`: id, name, email, role, notes, phone). */
export type UserRow = { id: string; name: string; email: string | null; role: string; notes: string | null; phone?: string | null }

// Roster (for Labor / Sub Sheet Ledger)
/** v2.3618: `account_user_id` and `end_date` ride along so the sheet form can leave benched subs out (`lib/people/subBench.ts`). */
export type Person = { id: string; master_user_id: string; kind: string; name: string; email: string | null; phone: string | null; notes: string | null; account_user_id?: string | null; end_date?: string | null; /** v2.8467: the linked account is archived, so the sheet form leaves the row out (`lib/people/leftAccounts.ts`). */ account_archived?: boolean }
