/**
 * When the skim deck may draw (finding 853). The deck's order, its three band counts and each
 * card's band read two things that land after the permits do: our bid history with the names on
 * them, and the office point the miles are measured from. A deck drawn before both had ended
 * said one count and took it back a moment later. So the deck waits for both, once: a name whose
 * history was asked for stays asked for, and an answer or an undo never sends the deck back to
 * waiting.
 */
import type { ContactHistory } from './permitResearch'

/** The names the history has been asked about, with the ones this read ended on. The same set comes back when nothing is new. */
export function withAskedKeys(asked: ReadonlySet<string>, keys: readonly string[]): ReadonlySet<string> {
  if (keys.every((k) => asked.has(k))) return asked
  return new Set([...asked, ...keys])
}

/** What the history holds after one more read: the newer answer wins for a name, and a name the read left out keeps what it had. */
export function withHistoryRead(held: ReadonlyMap<string, ContactHistory>, read: ReadonlyMap<string, ContactHistory>): Map<string, ContactHistory> {
  return new Map([...held, ...read])
}

/**
 * True once the office read has ended, the history has been asked about every name that waits, and the
 * sheet of what we want has been read (punch list #464, step 2: a sheet somebody changed moves a band,
 * so a deck drawn before it would say today's rules and take them back). A failed read counts as ended:
 * the deck stands without it.
 */
export function skimInputsSettled(waitingKeys: readonly string[], asked: ReadonlySet<string>, officeSettled: boolean, sheetSettled = true): boolean {
  return officeSettled && sheetSettled && waitingKeys.every((k) => asked.has(k))
}

/** The sheet's read has ended for the deck: it answered, or it failed and the sheet stays today's rules. */
export function sheetReadEnded(sheet: { ready: boolean; failure: string | null }): boolean {
  return sheet.ready || sheet.failure != null
}
