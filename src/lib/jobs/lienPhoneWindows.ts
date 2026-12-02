/**
 * The Lien window and the run window on a phone (punch list #352, PR 7).
 *
 * Both were drawn for a computer and shrunk: a window inset from the screen's edges with a header that stays put.
 * On a phone the Lien window's header was 377 px of a 662 px card and its footer 120, so the paper showed through
 * 168 px, and through nothing at 320 wide. The run window's six steps took 175 px in two rows of three.
 *
 * Here: the Lien window's header folds to its title line once the paper is scrolled, and comes back at the top
 * (on a computer too since v2.9088, where the folded header keeps the next step and its press under the title);
 * the run's steps (three since v2.7477) are one line that unfolds. Pure: when the header folds and what the one line says.
 */
import type { LienRunNode } from './lienRunParts'

/** How far the paper is scrolled before the header folds, in px. */
export const LIEN_WINDOW_FOLD_AT_PX = 48

/**
 * Whether the Lien window's header is folded after a scroll of the paper under it.
 *
 * It folds once the paper is `LIEN_WINDOW_FOLD_AT_PX` down, and only when the paper would still scroll that far
 * with the header gone: folding gives the paper the header's height, and a paper that then fit whole would snap to
 * its top and unfold the header again, back and forth. It unfolds only at the very top.
 */
export function lienWindowHeadFolded(i: { folded: boolean; scrollTop: number; scrollHeight: number; clientHeight: number; foldable: number; /** The header was folded because the screen is too small for it (`lienWindowHeadStartsFolded`): a scroll never brings it back, only its own press. */ held?: boolean }): boolean {
  if (i.folded) return i.held ? true : i.scrollTop > 2
  if (i.scrollTop <= LIEN_WINDOW_FOLD_AT_PX) return false
  return i.scrollHeight - i.clientHeight - Math.max(0, i.foldable) >= LIEN_WINDOW_FOLD_AT_PX
}

/**
 * Whether a scroll of the paper folds the header and brings it back (finding 803): on a phone alone since v2.9177.
 *
 * On a computer the fold gave the paper the header's height in one draw, so the words under the pointer leapt by
 * that much as the paper passed 48 px, and leapt back at its top. A computer's
 * header now folds and returns by its own press alone (*Hide the steps*, *Show the steps*), and keeps its fold from
 * one paper's tab to the next. A phone keeps the fold on scroll: its header leaves the paper 168 px of the screen.
 */
export function lienWindowScrollFoldsHead(isMobile: boolean): boolean {
  return isMobile
}

/**
 * Whether the steps' band and the papers' bar are drawn inside the paper's own scroll (Way 2 of finding 803, the
 * person's pick of 2026-12-02): on a computer. The band then slides away with the paper like the top of any page and
 * comes back at its top, with no fold and no press, and the papers' bar stays at the top of the pane. A phone keeps
 * its header above the paper, where a scroll folds it.
 */
export function lienWindowBandInPaper(isMobile: boolean): boolean {
  return !isMobile
}

/** The least room the paper should open with, in px: under this the header starts folded. */
export const LIEN_WINDOW_PAPER_MIN_PX = 140

/**
 * Whether the window opens with its header folded: on a phone so small that the header would leave the paper under
 * `LIEN_WINDOW_PAPER_MIN_PX` (at 320 × 520 it left 24). Heights the page could not read yet fold nothing.
 */
export function lienWindowHeadStartsFolded(px: { card: number; paper: number }): boolean {
  return px.card > 0 && px.paper < LIEN_WINDOW_PAPER_MIN_PX
}

/** The press on the title line that folds the header and brings it back. `short` is what a computer writes on it, where a phone draws the mark alone. */
export function lienWindowHeadFoldWords(folded: boolean): { label: string; mark: string; short: string } {
  return folded ? { label: 'Show the next step and the job’s details', mark: '▾', short: 'Show the steps' } : { label: 'Hide the next step and the job’s details', mark: '▴', short: 'Hide the steps' }
}

/** The least height of a computer's fold press, in px. */
export const LIEN_WINDOW_FOLD_PRESS_MIN_PX = 28

/**
 * The box a computer's fold press takes on the title line (v2.9117, finding 733). It was as tall as its words, 16 px,
 * a small thing to hit beside the window's ×. It is `LIEN_WINDOW_FOLD_PRESS_MIN_PX` tall now, with room either side of
 * the words. The margin gives that height back to the line, so the title line stands exactly as tall as it did.
 */
export function lienWindowFoldPressBox(): { minHeight: number; padding: string; margin: string; borderRadius: number } {
  return { minHeight: LIEN_WINDOW_FOLD_PRESS_MIN_PX, padding: '0 8px', margin: '-6px 0', borderRadius: 6 }
}

/** Whether a scroll the card heard is the paper's: up and down, in something that scrolls that way. A tab strip sliding sideways is not. */
export function lienWindowScrollIsPaper(i: { scrollHeight: number; clientHeight: number; insideHead: boolean }): boolean {
  return !i.insideHead && i.scrollHeight > i.clientHeight + 2
}

export type LienRunJourneyLine = {
  /** *Step 1 of 3 · Get them right*. */
  head: string
  /** The step's own count: *8 of 15 are ready*. */
  count: string
  /** The run stands on what stops a notice, so the line is amber. */
  warn: boolean
  /** Nothing is left in the run. */
  done: boolean
}

/**
 * The run's three steps as one line: the step the run is on, with its count (v2.7477; six envelope stages until then).
 * An empty run has no step, and the line says so.
 */
export function lienRunJourneyLine(nodes: ReadonlyArray<Pick<LienRunNode, 'step' | 'label' | 'count' | 'state'>>): LienRunJourneyLine {
  const now = nodes.find((n) => n.state === 'now')
  if (!now) return { head: 'Nothing is in this run', count: '', warn: false, done: true }
  return { head: `Step ${now.step} of ${nodes.length} · ${now.label}`, count: now.count, warn: now.step === 1, done: false }
}

/** The fold's words for a screen reader, beside the line. */
export function lienRunJourneyFoldWords(open: boolean): string {
  return open ? 'Hide the three steps' : 'Show the three steps'
}
