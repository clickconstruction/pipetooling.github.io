/**
 * A county's name, said once (finding 877). A county is typed as `Hays` in one place and as `Hays County` in another:
 * the Record filing box takes either, and a property record can hold either. Every lien screen and paper added the
 * word itself, so a county typed with it read *Hays County County*, on the Lien window and on a printed paper.
 *
 * These two are the one place the word is added. Pure.
 */

/** `Hays` from `Hays`, `Hays County` or ` hays county `; '' when none. The name as typed, never recased. */
export function countyBare(county: string | null | undefined): string {
  return (county ?? '').trim().replace(/\s+county$/i, '').trim()
}

/** `Hays County`, whichever way the county was typed; '' when none. */
export function countyWords(county: string | null | undefined): string {
  const c = countyBare(county)
  return c ? `${c} County` : ''
}
