/**
 * The Board folded to its four tiles (punch list #483 step 2, finding 863). The live Board stood 727 px after the
 * third column, so on a laptop the list still started under the screen. One press at the right end of the line that
 * names the columns folds the bins away. One line under the tiles then says the flow is folded and counts what it
 * holds, with the press that opens it again. The Board starts open until a person folds it, and the fold is kept for
 * that person's login on the device (the owner's picks of 2026-12-03). A phone's Board is not changed.
 *
 * Pure: the words, the count and the store's key. The component owns the press.
 */
import { pluralNoun } from '../batchWords'
import { val } from '../valuesInPlace'

/** The press at the right end of the column heads' line. */
export const LIEN_BOARD_FOLD_PRESS = 'Fold ▴'
/** The press on the folded Board's one line. */
export const LIEN_BOARD_UNFOLD_PRESS = 'Show the flow ▾'
export const LIEN_BOARD_FOLD_HINT = 'Fold the Board to its tiles, so the list starts higher'
export const LIEN_BOARD_UNFOLD_HINT = 'Show the Board’s bins again'

/** Where a device keeps the fold, one entry a login. */
export const LIEN_BOARD_FOLD_STORAGE_KEY = 'pipetooling_lien_board_folded'

type FoldStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const keyFor = (userId: string): string => `${LIEN_BOARD_FOLD_STORAGE_KEY}:${userId}`

/** True when this login folded the Board on this device. No login, no store or a store that throws reads as open. */
export function readLienBoardFolded(store: FoldStore | null | undefined, userId: string | null | undefined): boolean {
  if (!store || !userId) return false
  try {
    return store.getItem(keyFor(userId)) === '1'
  } catch {
    return false
  }
}

/** Keeps the fold for the login's next visit. An open Board keeps no entry. A store that throws is left alone: the Board still folds on the screen. */
export function writeLienBoardFolded(store: FoldStore | null | undefined, userId: string | null | undefined, folded: boolean): void {
  if (!store || !userId) return
  try {
    if (folded) store.setItem(keyFor(userId), '1')
    else store.removeItem(keyFor(userId))
  } catch {
    /* the fold still works for this visit */
  }
}

/** What the folded flow holds: every paper on the Board, and the bins that hold one. */
export function lienBoardFoldCount(bins: ReadonlyArray<{ chips: ReadonlyArray<unknown> }>): { papers: number; bins: number } {
  let papers = 0
  let holding = 0
  for (const b of bins) {
    papers += b.chips.length
    if (b.chips.length > 0) holding += 1
  }
  return { papers, bins: holding }
}

/** The folded Board's one line, its two counts marked as values: *The flow is folded · 31 papers in 12 bins*. */
export function lienBoardFoldedLine(bins: ReadonlyArray<{ chips: ReadonlyArray<unknown> }>): string {
  const count = lienBoardFoldCount(bins)
  if (count.papers === 0) return 'The flow is folded · no paper is in it'
  return `The flow is folded · ${val('papers', String(count.papers))} ${pluralNoun('paper', count.papers)} in ${val('bins', String(count.bins))} ${pluralNoun('bin', count.bins)}`
}
