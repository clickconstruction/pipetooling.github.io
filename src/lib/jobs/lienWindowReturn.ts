/**
 * Back to the Lien window after Edit Job (finding 873, the owner's fourth call of 2026-12-03). A door on the Lien
 * window's Retainage tab closes the window and opens Edit Job on the row that holds a missing fact. Once the person
 * saves there and closes Edit Job, the Lien window opens again on the Retainage tab, now counting from what was saved.
 * A person who closes Edit Job without saving stays on the page behind it.
 *
 * Edit Job saves a row in place and stays open, so its saved word alone is not the moment: the moment is Edit Job
 * closing after a save. Pure: one step a change of whether Edit Job is open.
 *
 * A box saves when it is left, and the close press is what leaves it, so that save's word lands a moment after Edit Job
 * has closed (finding 977). A wait that closed with nothing saved is therefore kept, marked closed, for a save still on
 * its way: `lienWindowReturnLateSave` opens the window then. The opener ends that wait after
 * `LIEN_WINDOW_RETURN_LATE_SAVE_MS`, and Edit Job opening again ends it too.
 */
/** How long a wait that closed with nothing saved still listens for a save on its way. */
export const LIEN_WINDOW_RETURN_LATE_SAVE_MS = 10_000

export type LienWindowReturn<T> = {
  /** What to open again: the opener's own word for the window it closed. */
  what: T
  /** Edit Job has been seen open since the door was pressed. Until then a closed Edit Job is only not open yet. */
  seenOpen: boolean
  /** Edit Job said it saved. */
  saved: boolean
  /** Edit Job closed with nothing saved yet: only a save on its way still opens the window. */
  closed?: boolean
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
 * A save's word, whenever it lands. While Edit Job is open it is `lienWindowReturnSaved`. After Edit Job closed with
 * nothing saved it is the save the close press itself started: the window opens now and the wait is over.
 */
export function lienWindowReturnLateSave<T>(pending: LienWindowReturn<T> | null): { pending: LienWindowReturn<T> | null; reopen: T | null } {
  if (pending?.closed) return { pending: null, reopen: pending.what }
  return { pending: lienWindowReturnSaved(pending), reopen: null }
}

/**
 * Edit Job is open or closed now. `reopen` is the window to open again, on the one step where Edit Job has closed
 * after a save. A close with nothing saved keeps the wait, marked closed, for a save on its way; Edit Job opening again
 * ends a closed wait.
 */
export function lienWindowReturnStep<T>(pending: LienWindowReturn<T> | null, editJobOpen: boolean): { pending: LienWindowReturn<T> | null; reopen: T | null } {
  if (!pending) return { pending: null, reopen: null }
  if (editJobOpen) {
    if (pending.closed) return { pending: null, reopen: null }
    return { pending: pending.seenOpen ? pending : { ...pending, seenOpen: true }, reopen: null }
  }
  if (!pending.seenOpen || pending.closed) return { pending, reopen: null }
  if (pending.saved) return { pending: null, reopen: pending.what }
  return { pending: { ...pending, closed: true }, reopen: null }
}
