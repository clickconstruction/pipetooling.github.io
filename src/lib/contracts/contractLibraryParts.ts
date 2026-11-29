/**
 * The Contract library's Packets and Scope tabs each have two parts: a list to pick from, and what is picked. At a
 * desk they stand side by side. Under 640 px they stack (`.contractLibraryTwoParts` in `index.css`, punch list #376,
 * findings 436, 437, 456 and 457): side by side at 375 px the second part was 47 px wide.
 *
 * Stacked, a pick from the list changes a part that is under the list and may be out of sight. This brings it into
 * view. At a desk it does nothing: the part is beside the list.
 */
export const LIBRARY_PARTS_STACK_AT = '(max-width: 640px)'

export function libraryPartsStacked(win: Pick<Window, 'matchMedia'> | undefined = typeof window === 'undefined' ? undefined : window): boolean {
  return typeof win?.matchMedia === 'function' && win.matchMedia(LIBRARY_PARTS_STACK_AT).matches
}

export function showStackedPart(part: Pick<HTMLElement, 'scrollIntoView'> | null, win?: Pick<Window, 'matchMedia'>): boolean {
  if (!part || !libraryPartsStacked(win) || typeof part.scrollIntoView !== 'function') return false
  part.scrollIntoView({ block: 'start', behavior: 'smooth' })
  return true
}
