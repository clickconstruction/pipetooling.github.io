import { isArchivedRosterRef, personIdByName, type ArchivedRoster } from './rosterPeople'

/**
 * People → Pay → Payroll → Balances: archived people stand apart, under a fold of their own (punch list #470).
 * The list over the fold is the people who work here. The owner's yes of 2026-12-02 is to every pick on the card:
 * the totals and the chips over the list count the people who work here, the fold carries the archived people's
 * own totals, it is shut when the page opens and the device remembers, and it opens by itself for a search or a
 * link that lands on an archived person.
 */

/**
 * Who is archived on Balances. The list is by name, so the one `person_id` a name's rows carry decides first, and
 * a name with no id on file falls back to the archived names, which already leave out a name a living person
 * also answers to. This is the rule the Offsets tab folds by.
 */
export function payLedgerArchivedRule(
  archived: ArchivedRoster,
  refs: ReadonlyArray<{ name: string; person_id?: string | null }>,
): (person: { name: string }) => boolean {
  const ids = personIdByName(refs)
  return (person) => isArchivedRosterRef(archived, { name: person.name, person_id: ids.get(person.name.trim().toLowerCase()) })
}

/** The rows of a list, the people who work here and the archived, each set in the order the list had. */
export function splitByArchived<T extends { archived: boolean }>(rows: readonly T[]): { working: T[]; archived: T[] } {
  return { working: rows.filter((r) => !r.archived), archived: rows.filter((r) => r.archived) }
}

/**
 * Whether the fold stands open. A press opens and shuts it. A search that finds someone inside opens it whatever
 * the press said, so nobody is hidden from a search.
 */
export function archivedFoldOpen(input: { pressedOpen: boolean; searching: boolean; matches: number }): boolean {
  return input.pressedOpen || (input.searching && input.matches > 0)
}

/** Where this device remembers whether the fold was left open. */
export const PAY_LEDGER_ARCHIVED_FOLD_KEY = 'people.payroll.balances.archivedOpen.v1'

type FoldStorage = Pick<Storage, 'getItem' | 'setItem'>

/** Shut unless this device left it open. A device that keeps nothing reads as shut. */
export function readArchivedFoldOpen(storage: FoldStorage | null | undefined): boolean {
  try {
    return storage?.getItem(PAY_LEDGER_ARCHIVED_FOLD_KEY) === '1'
  } catch {
    return false
  }
}

export function writeArchivedFoldOpen(storage: FoldStorage | null | undefined, open: boolean): void {
  try {
    storage?.setItem(PAY_LEDGER_ARCHIVED_FOLD_KEY, open ? '1' : '0')
  } catch {
    // a device that keeps nothing: the fold is shut on the next visit
  }
}
