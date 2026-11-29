/**
 * A Contract library row's press, named with its paper for a screen reader (finding 419, a walk of 2026-11-29):
 * *Edit Sample handbook*. The press shows its act alone and the paper's name stands beside it, so a library of
 * eighteen papers read *Edit* eighteen times with nothing to tell them apart. Finding 345's rule on another list:
 * the name begins with the words on the press, so saying what is seen still finds it. A paper with no name keeps the
 * act alone.
 */
export function libraryPressName(press: string, paperName: string | null | undefined): string {
  const paper = (paperName ?? '').trim()
  return paper ? `${press} ${paper}` : press
}

/** The press that opens the delete's own confirm. It ends on three dots: one press deletes nothing (finding 420). */
export const LIBRARY_DELETE_PRESS = 'Delete…'
