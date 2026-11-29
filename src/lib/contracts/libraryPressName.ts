/**
 * A Contract library row's press, named with its paper for a screen reader (finding 419, a walk of 2026-11-29):
 * *Edit Sample handbook*. The press shows its act alone and the paper's name stands beside it, so a library of
 * eighteen papers read *Edit* eighteen times with nothing to tell them apart. Finding 345's rule on another list:
 * the name begins with the words on the press, so saying what is seen still finds it. A paper with no name keeps the
 * act alone.
 *
 * A paper the list draws once a packet takes its packet too (finding 461): *Edit Sample handbook, in Onboarding*.
 * Without it two rows read the same name. The caller hands the packet only for a name the list repeats.
 */
export function libraryPressName(press: string, paperName: string | null | undefined, packet?: string | null): string {
  const paper = (paperName ?? '').trim()
  if (!paper) return press
  const where = (packet ?? '').trim()
  return where ? `${press} ${paper}, in ${where}` : `${press} ${paper}`
}

/** A paper's name as two rows are compared: trimmed, without case. */
export function paperNameKey(paperName: string | null | undefined): string {
  return (paperName ?? '').trim().toLowerCase()
}

/** The names a list draws more than once, as `paperNameKey` writes them. A row with no name is never one. */
export function repeatedPaperNames(names: ReadonlyArray<string | null | undefined>): ReadonlySet<string> {
  const seen = new Set<string>()
  const twice = new Set<string>()
  for (const n of names) {
    const key = paperNameKey(n)
    if (!key) continue
    if (seen.has(key)) twice.add(key)
    else seen.add(key)
  }
  return twice
}

/** The press that opens the delete's own confirm. It ends on three dots: one press deletes nothing (finding 420). */
export const LIBRARY_DELETE_PRESS = 'Delete…'
