/**
 * **Keep it, ready to send** (punch list #451, part 3 of the builder's last step; the person's yes of 2026-11-29).
 * Pure: no React, no supabase.
 *
 * A kept paper is plain words: an outside company can sign it, and it asks them nothing. The form made from its words
 * (card #452) asks their legal name, address, signer and title, and **Send a paper** fills in what their record holds.
 * Making that form was three windows found by hand, the middle one a dev's tab. Here it is one tick on the builder's
 * last step, **Make its form too**: the keep writes the paper, then makes and publishes its form in the same packet.
 *
 * The form carries the paper's own tags, so it is a secrecy agreement too and says where its words came from.
 */
import { PAPER_FORM_ASKS, paperFormRefusal } from '../forms/paperToForm'

export const KEPT_FORM_WORDS = {
  tick: 'Make its form too',
  hint: 'An outside company fills in the form and signs it. The form asks their legal name, mailing address, signer and title. Send a paper fills in what their record holds.',
  company: 'Our name on the paper',
  /** The press, with the tick on. */
  press: 'Keep it, ready to send',
} as const

/** What the form asks the other side about themselves: the asks the Form Studio's own window starts with. */
export const KEPT_FORM_ASKS = PAPER_FORM_ASKS.filter((a) => a.on).map((a) => a.id)

/** The form's name in the library: the paper's, marked as its form. A name already held gets a number. */
export function keptFormName(paperName: string, taken: ReadonlyArray<string> = []): string {
  const base = `${paperName.trim()} (form)`
  const has = new Set(taken.map((n) => n.trim().toLowerCase()))
  if (!has.has(base.toLowerCase())) return base
  for (let n = 2; n < 1000; n += 1) if (!has.has(`${paperName.trim()} (form ${n})`.toLowerCase())) return `${paperName.trim()} (form ${n})`
  return base
}

/** The tags the form's entry carries beside `form`: the kept paper's own. */
export function keptFormTags(paperTags: ReadonlyArray<string>): string[] {
  return paperTags.map((t) => t.trim()).filter((t) => t !== '' && t.toLowerCase() !== 'form')
}

/** Why the form cannot be made yet, in words for the office, or null. With the tick off there is nothing to hold. */
export function keptFormRefusal(args: { on: boolean; title: string; company: string; paragraphs: ReadonlyArray<string> }): string | null {
  if (!args.on) return null
  return paperFormRefusal({ title: args.title, company: args.company, paragraphs: args.paragraphs })
}

/** The toast once both are written. */
export function keptFormToast(paperName: string, formName: string): string {
  return `${paperName} is kept in the Contract library. Its form, ${formName}, is ready to send.`
}

/** The paper is kept and its form was not made: said, with the reason and the door that still makes one. */
export function keptFormFailedWords(paperName: string, reason: string): string {
  const why = reason.trim()
  const end = /[.!?]$/.test(why) ? '' : '.'
  return `${paperName} is kept. Its form was not made: ${why || 'no reason was given'}${end} A dev or the controller can make it from the Contract library’s Forms tab.`
}
