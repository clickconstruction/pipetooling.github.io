/**
 * Permits, one press for the last band (punch list #464, step 3). The deck's *Likely not a fit* band
 * is mostly permits nobody would pursue, and a person still answered each. One press passes what is
 * plainly in the band and holds back what a second line of the sheet argues for: a builder we won
 * with or marked Good, and a size the sheet reads as *We want it*. A held permit stays on the deck
 * with its reason, for a look. Every pass is a person's, written one row a permit with the line that
 * put it in the band, and one press puts them all back.
 *
 * The batch rule holds (do what is ready, never all or nothing): the press says its count, a row
 * that fails is named afterwards with its reason, and the rest still pass.
 * Pure: no React, no Supabase.
 */
import { BAND_WORDS, TODAYS_SHEET, sheetReadings, type FitSheet, type SheetLine } from './permitBand'
import { pluralNoun } from '../batchWords'
import type { SkimCard, SkimContext } from './permitSkim'

/** The code a pass of the whole band writes, so the answers can be counted apart from a pass a person gave one card. */
export const BAND_PASS_CODE = 'likely_not_a_fit'

/** The words every pass of the band opens on. The lines that put the permit in the band follow. */
export const BAND_PASS_WORDS = `Passed on the skim: ${BAND_WORDS.not_fit.toLowerCase()}.`

/** The lines of the sheet that hold a permit of the last band back when they read *We want it*. */
const HOLD_LINES: readonly SheetLine[] = ['builder', 'size']

export type BandPassRow = { card: SkimCard; reason: string }
export type BandHeldRow = { card: SkimCard; name: string; why: string }
export type BandPass = { pass: BandPassRow[]; held: BandHeldRow[] }

/** A fact as it follows *Held:* in a line. A word loses its capital, and a figure stands as it is. */
function afterColon(fact: string): string {
  return /^[A-Z][a-z ]/.test(fact) ? fact.charAt(0).toLowerCase() + fact.slice(1) : fact
}

/** Who a held line names: the name on the permit, or its address, or its number. */
function heldName(card: SkimCard): string {
  return (card.row.contact ?? '').trim() || (card.row.address ?? '').trim() || card.row.permit_number
}

/**
 * The last band, split in two: what the one press passes, each with the reason it writes, and what it
 * holds back, each with why. A card of another band is in neither. The order is the deck's.
 */
export function lastBandPass(cards: readonly SkimCard[], ctx: SkimContext, sheet: FitSheet = TODAYS_SHEET): BandPass {
  const out: BandPass = { pass: [], held: [] }
  for (const card of cards) {
    const readings = sheetReadings(card, ctx, sheet)
    if (!readings.some((r) => r.band === 'not_fit')) continue
    const lines = readings.filter((r) => r.band === 'not_fit').flatMap((r) => r.words)
    const argues = readings.filter((r) => HOLD_LINES.includes(r.line) && r.band === 'want').flatMap((r) => r.words)
    if (argues.length > 0) out.held.push({ card, name: heldName(card), why: argues.map(afterColon).join(' ') })
    else out.pass.push({ card, reason: [BAND_PASS_WORDS, ...lines].join(' ') })
  }
  return out
}

/** The line over the press: how many the band holds. */
export function bandPassHeadWords(total: number): string {
  return `${total} ${pluralNoun('permit', total)} ${total === 1 ? 'is' : 'are'} ${BAND_WORDS.not_fit.toLowerCase()}.`
}

/** The press: *Pass 11 of 13* when some are held back, *Pass 13* when none is. With nothing ready it is *Pass* and dead. */
export function bandPassLabel(ready: number, held: number): { label: string; dead: boolean } {
  if (ready <= 0) return { label: 'Pass', dead: true }
  return { label: held > 0 ? `Pass ${ready} of ${ready + held}` : `Pass ${ready}`, dead: false }
}

/** The line over the held permits, or over nothing ready at all. Null when none is held. */
export function bandHeldHeadWords(ready: number, held: number): string | null {
  if (held <= 0) return null
  return ready <= 0 ? `Nothing here is ready to pass. Held back for a look, ${held}:` : `Held back for a look, ${held}:`
}

/** One held permit as its line says it: *Ridgeway Builders. Held: a builder we won with.* */
export function bandHeldLineWords(row: Pick<BandHeldRow, 'name' | 'why'>): string {
  return `${row.name}. Held: ${row.why}`
}
