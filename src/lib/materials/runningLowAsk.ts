/**
 * Materials on site: the ask on a Running low row (punch list #503, PR 3).
 *
 * A low part's row on the Tally's On site tab ends in one press. Which press is the seat's:
 *
 *   * **Ask for 6 more** for a seat the table lets file a parts request: the office, or a primary. It is the part's
 *     own **Ask for more** (`shortRequest.ts`) with the count filled in to cover two more weeks. The sheet opens on
 *     that count, the person may change it, and the sheet's press files the request and drafts the order.
 *   * **Tell the office** for every other seat. A helper or a sub is the one at the box and cannot file a request,
 *     so their press writes one plain line on the job's thread. It pushes no phone and joins nothing on Needs you:
 *     the line is a plain thread note (`postJobThreadNoteBody`), which answers no tag.
 *
 * Pure: the seat, the labels and the words. The writes are `shortRequestIo.ts` and `jobs/postJobThreadNote.ts`.
 */
import { countedLabel } from '../batchWords'
import { isOfficeRole } from '../doorRoles'
import { plainSentence } from '../valuesInPlace'
import { ASK_MORE_PRESS } from './boxScreen'
import { askForWords, atMarkWords, daysLeftWords, onHandWords, type RunningLowRow } from './runningLow'

export const TELL_THE_OFFICE = 'Tell the office'
/** What the row reads in place of the press once the line is on the thread. */
export const TOLD_THE_OFFICE = 'The office was told on the job’s thread.'

/**
 * The seats `jobs_tally_parts` lets file a request: the office's roles, and a primary. Everyone else is refused by
 * the table, so their row never offers a press that would only be refused.
 */
export function canFilePartsRequest(role: string | null | undefined): boolean {
  return isOfficeRole(role) || role === 'primary'
}

/** The press on a low part's row: which one this seat gets, and what it reads. */
export type LowRowPress = { kind: 'ask'; label: string } | { kind: 'tell'; label: string }

/** *Ask for 6 more*, or **Ask for more** when the part has no pace to work a count from. */
export function askMoreLabel(askFor: number | null): string {
  return askFor == null || askFor <= 0 ? ASK_MORE_PRESS : `${countedLabel('Ask for', askFor)} more`
}

export function lowRowPress(row: Pick<RunningLowRow, 'askFor'>, role: string | null | undefined): LowRowPress {
  return canFilePartsRequest(role) ? { kind: 'ask', label: askMoreLabel(row.askFor) } : { kind: 'tell', label: TELL_THE_OFFICE }
}

/** A part's name as a request and a thread line write it: *PEX coupling · Acme*. */
export function lowPartName(row: Pick<RunningLowRow, 'name' | 'manufacturer'>): string {
  return row.manufacturer ? `${row.name} · ${row.manufacturer}` : row.name
}

/** The part a request is filed for, in the shape `shortRequestRow` takes a box's line. */
export function lowAskPart(row: Pick<RunningLowRow, 'name' | 'partId' | 'manufacturer'>): { partId: string | null; partName: string; manufacturer: string | null } {
  return { partId: row.partId, partName: row.name, manufacturer: row.manufacturer }
}

/** Under the ask sheet's button: what the job holds across its boxes, and what the ask is. */
export function lowAskAfterWords(onHand: number, n: number): string {
  const has = onHand <= 0 ? 'The job has none left.' : `The job has ${onHand.toLocaleString('en-US')} on hand.`
  return `${has} The office gets a request for ${n.toLocaleString('en-US')} more.`
}

/**
 * The one line Tell the office writes on the job's thread:
 * *Running low on site: PEX coupling. 2 on hand, about 4 days left. 6 covers two more weeks.*
 * A part listed by the office's mark alone says the mark where the days sit: *8 on hand, at the office’s mark of 10.*
 * The thread shows who wrote it and when, so the line names neither.
 */
export function tellOfficeLine(row: Pick<RunningLowRow, 'name' | 'manufacturer' | 'onHand' | 'daysLeft' | 'askFor'> & Partial<Pick<RunningLowRow, 'lowBy' | 'mark'>>): string {
  const byMark = row.lowBy === 'mark' && row.mark != null
  const why = byMark ? plainSentence(atMarkWords(row.mark!)) : row.daysLeft == null ? '' : plainSentence(daysLeftWords(row))
  const facts = row.onHand <= 0 ? 'None left' : why ? `${plainSentence(onHandWords(row))}, ${why}` : plainSentence(onHandWords(row))
  const ask = plainSentence(askForWords(row))
  return `Running low on site: ${lowPartName(row)}. ${facts}.${ask ? ` ${ask}.` : ''}`
}

/** The toast once the line is on the thread. */
export function toldOfficeToast(row: Pick<RunningLowRow, 'name'>): string {
  return `The office was told that ${row.name} is running low. The line is on the job’s thread.`
}

/** The toast when the thread refused the line: what to say to the office instead. */
export function tellRefusedWords(row: Pick<RunningLowRow, 'name' | 'askFor'>): string {
  const say = row.askFor == null ? `${row.name} is running low` : `${row.askFor.toLocaleString('en-US')} more ${row.name}`
  return `The line did not reach the job’s thread. Tell the office yourself: ${say}.`
}
