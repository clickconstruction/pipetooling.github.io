/**
 * The Lien desk's notice pane as values in place (punch list #399, the Lien desk's third screen). The rule is
 * `src/lib/valuesInPlace.ts`: a date, a count, a name or an amount is drawn apart from the words around it, and a
 * kernel marks it with `val` so the screen can draw it with `ValueSentence`.
 *
 * The sentences the pane prints are written by the lien kernels, and they have other readers that want plain
 * words: a page label, a tooltip, the claim box, an email. So, as `lienDayValues.ts` does for the days, nothing
 * here rewrites a sentence or works out a figure. Each function takes the sentence its kernel already wrote and
 * hands back the same words with the values marked. `plainSentence` of the answer is the sentence that went in,
 * and the tests hold that for every one.
 *
 * Every value marked here is one the app works out or one changed behind a door the pane already has, so the pane
 * draws them bold with no press.
 */
import { val } from '../valuesInPlace'
import { lienDayValues, type LienDayValueKind } from './lienDayValues'
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { type LienClaimCorrection } from './lienClaimCorrection'
import { propertyKindLine, sharedWithWords } from './lienDeskGates'
import { wordingLineText, type LienNoticeFieldKey } from './lienNoticePreview'

/** What a marked value on the notice pane is. The first three are `lienDayValues`' own. */
export type LienNoticeValueKind = LienDayValueKind | 'amount' | 'count' | 'who' | 'when' | 'kind' | 'county' | 'job'

/** A dollar figure as the lien kernels write one: `$33,500`, `$1,250.00`, and `$-1,400` for a figure below zero. */
const AMOUNT = /\$-?\d[\d,]*(?:\.\d{2})?(?!\d)/g
/** A plain space, or the no-break space `keepDatesWhole` puts inside a count. */
const SP = '[ \\u00a0]'
/**
 * A count with the thing it counts, in the shapes the pane's kernels write: `82.6 approved hours`, `1 person`,
 * `3 people`, `2 values`. A count of days is `lienDayValues`' to mark, and a number with no noun stays words.
 */
const COUNT = new RegExp(`\\b\\d[\\d,]*(?:\\.\\d+)?${SP}(?:approved${SP}hours?|people|person|values?)\\b`, 'g')

/**
 * A sentence a lien kernel wrote, with every amount, count and day in it marked: `$1,500 under the $33,500 unpaid
 * in the app` becomes `⟪amount|$1,500⟫ under the ⟪amount|$33,500⟫ unpaid in the app`. The words, their order and
 * their spaces are untouched. A sentence with no value in it comes back as it went in.
 */
export function lienNoticeValues(sentence: string | null | undefined): string {
  const text = sentence ?? ''
  if (!text) return ''
  return lienDayValues(text.replace(AMOUNT, (whole) => val('amount', whole)).replace(COUNT, (whole) => val('count', whole)))
}

/**
 * Who set a claim by hand and when, marked: `⟪who|Dana⟫ · ⟪when|Sep 10⟫ · “the reason”`. The plain words are
 * `correctionSetWords`', piece for piece. The reason is the person's own sentence and stays words.
 */
export function correctionSetValues(c: Pick<LienClaimCorrection, 'setByName' | 'setAt' | 'reason'>, formatDay: (ymd: string) => string): string {
  const when = c.setAt ? formatDay(calendarYmdInAppTzFromIso(c.setAt)) : ''
  return [c.setByName ? val('who', c.setByName) : '', when ? val('when', when) : '', `“${c.reason}”`].filter(Boolean).join(' · ')
}

/**
 * How many typed values differ from the job's wording, and who typed them, marked: `⟪count|2 values⟫ changed by
 * ⟪who|Dana⟫`. The plain words are `wordingLineText`'s.
 */
export function wordingLineValues(diff: ReadonlyArray<LienNoticeFieldKey>, editedBy: string | null): string {
  const plain = wordingLineText(diff, editedBy)
  const who = (editedBy ?? '').trim()
  const tail = who ? ` by ${who}` : ''
  if (!tail || !plain.endsWith(tail)) return lienNoticeValues(plain)
  return `${lienNoticeValues(plain.slice(0, -tail.length))} by ${val('who', who)}`
}

/**
 * Gate 3's one line with the kind and the county marked: `⟪kind|Residential⟫ · ⟪county|Bexar County⟫`. A kind
 * nobody set reads `⟪kind|Not set⟫`, since that is the value's state. The plain words are `propertyKindLine`'s.
 */
export function propertyKindLineValues(propertyKind: string | null | undefined, county: string): string {
  return propertyKindLine(propertyKind, county)
    .split(' · ')
    .map((piece, i) => val(i === 0 ? 'kind' : 'county', piece))
    .join(' · ')
}

/** The jobs on the same property record, each number marked: `shared with ⟪job|273⟫, ⟪job|866⟫`. '' when none. */
export function sharedWithValues(labels: ReadonlyArray<string>): string {
  const plain = sharedWithWords(labels)
  if (!plain) return ''
  const list = labels.join(', ')
  const at = plain.lastIndexOf(list)
  return at < 0 ? plain : `${plain.slice(0, at)}${labels.map((l) => val('job', l)).join(', ')}${plain.slice(at + list.length)}`
}
