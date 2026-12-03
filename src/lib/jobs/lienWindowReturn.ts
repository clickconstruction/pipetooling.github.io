/**
 * Back to the Lien window after Edit Job (finding 873, the owner's fourth call of 2026-12-03). A door on the Lien
 * window's Retainage tab closes the window and opens Edit Job on the row that holds a missing fact. Once the person
 * saves there and closes Edit Job, the Lien window opens again on the Retainage tab, now counting from what was saved.
 * A person who closes Edit Job without saving stays on the page behind it.
 *
 * Edit Job saves a row in place and stays open, so its saved word alone is not the moment: the moment is Edit Job
 * closing after a save. Pure: one step a change of whether Edit Job is open.
 */
export type LienWindowReturn<T> = {
  /** What to open again: the opener's own word for the window it closed. */
  what: T
  /** Edit Job has been seen open since the door was pressed. Until then a closed Edit Job is only not open yet. */
  seenOpen: boolean
  /** Edit Job said it saved. */
  saved: boolean
}

/** The door was pressed: the window to come back to, with nothing seen yet. */
export function lienWindowReturnArmed<T>(what: T): LienWindowReturn<T> {
  return { what, seenOpen: false, saved: false }
}

/** Edit Job saved something. */
export function lienWindowReturnSaved<T>(pending: LienWindowReturn<T> | null): LienWindowReturn<T> | null {
  return pending ? { ...pending, saved: true } : null
}

/**
 * Edit Job is open or closed now. `reopen` is the window to open again, on the one step where Edit Job has closed
 * after a save. The wait ends when Edit Job closes, saved or not.
 */
export function lienWindowReturnStep<T>(pending: LienWindowReturn<T> | null, editJobOpen: boolean): { pending: LienWindowReturn<T> | null; reopen: T | null } {
  if (!pending) return { pending: null, reopen: null }
  if (editJobOpen) return { pending: pending.seenOpen ? pending : { ...pending, seenOpen: true }, reopen: null }
  if (!pending.seenOpen) return { pending, reopen: null }
  return { pending: null, reopen: pending.saved ? pending.what : null }
}
