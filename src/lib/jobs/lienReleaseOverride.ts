/**
 * The office's override on a lien release, and the prompt that guards it (punch list #477).
 *
 * The owner's words of 2026-12-02: the office keeps a press that overrides the wait, the override covers anything,
 * and "there should be a prompt telling the user to wait until things land unless there is a legal situation and
 * then that person should make a note and give a reason on the button press to be saved with the job". The prompt
 * has to be strong enough for a person who is only clicking. Its condition is three boxes, in the owner's words:
 * no way to lien again and all rights lost, the money actually cleared, and everyone in the chain of command
 * agrees and was spoken to. The drawing is `to-dos/lien-release-opens-when-funds-land/mockup.html`.
 *
 * This file is the prompt's own rules and words, pure:
 *
 *   - **Release it anyway** is dead until all three boxes are ticked and the reason and the note hold words;
 *   - one line over the presses counts what is left (`releaseOverrideLeft`);
 *   - what the job keeps (`releaseOverrideNow`, read back by `readReleaseOverride`): who, when, the three boxes,
 *     the reason and the note, under `fields.releaseOverride` of the release's row;
 *   - the one line that says it afterwards (`releaseOverrideKeptWords`).
 *
 * The database asks for the same record before it lets the office save an early release
 * (`job_lien_filings_early_on_check_guard`). The app counts the days and does not judge the law.
 */

import { val } from '../valuesInPlace'
import { formatYmdMonthDay } from './billedExpectedPay'
import { paymentCheckAnswer, bankCheckForPayment, type BankCheck } from './checkCleared'
import { isCheckPayment } from './checkClearing'
import { lastPayment, payWayWords, type LienPayoffPayment } from './lienPayoff'

/** The three boxes, in the order they are drawn. */
export type ReleaseOverrideBoxes = { noReLien: boolean; fundsCleared: boolean; chainAgrees: boolean }

export const RELEASE_OVERRIDE_NO_BOXES: ReleaseOverrideBoxes = { noReLien: false, fundsCleared: false, chainAgrees: false }

/** What the prompt holds while it is open. */
export type ReleaseOverrideDraft = { boxes: ReleaseOverrideBoxes; reason: string; note: string }

export const RELEASE_OVERRIDE_EMPTY: ReleaseOverrideDraft = { boxes: RELEASE_OVERRIDE_NO_BOXES, reason: '', note: '' }

/** What the job keeps, under `fields.releaseOverride` on the release's row. */
export type ReleaseOverrideRecord = { by: string; name: string; role: string; at: string; boxes: ReleaseOverrideBoxes; reason: string; note: string }

export const RELEASE_OVERRIDE_FIELD = 'releaseOverride'

/** The prompt's words, as the drawing has them. */
export const RELEASE_OVERRIDE_WORDS = {
  title: 'Release this lien before the funds land?',
  waitHead: 'Wait until the funds land.',
  wait: 'Release early only when there is a legal reason. A released lien cannot be put back.',
  boxNoReLien: 'I know that once this lien is released there is no way to lien again. All legal rights are lost.',
  boxFundsCleared: 'I checked that the money actually cleared the account.',
  boxChainAgrees: 'Everyone in my chain of command agrees to this override, and I have spoken with all of them. That is the leader, the dev, the controller or counsel.',
  reasonLabel: 'The legal reason',
  reasonHint: 'It cannot be blank.',
  reasonPlaceholder: 'Why this release cannot wait for the funds',
  noteLabel: 'Your note',
  noteHint: 'It cannot be blank. Say what you checked and who you spoke with.',
  notePlaceholder: 'What you checked, and who agreed',
  keep: 'Keep waiting',
  act: 'Release it anyway',
  saved: 'Saved with the job: your name, the day and time, the three boxes, the reason and the note.',
} as const

/**
 * The second box. On a job paid by check it also names the check's confirmation date, the day its wait ends, since
 * checks bounce. `confirmationDay` is that day already written out, or '' when the bank has shown no deposit.
 */
export function releaseOverrideBoxTwo(paidByCheck: boolean, confirmationDay: string): string {
  if (!paidByCheck) return RELEASE_OVERRIDE_WORDS.boxFundsCleared
  return `${RELEASE_OVERRIDE_WORDS.boxFundsCleared} For a check, today is past its confirmation date${confirmationDay ? `, ${confirmationDay},` : ''} because checks bounce.`
}

/** How many of the three boxes are still to tick. */
export function releaseOverrideBoxesLeft(boxes: ReleaseOverrideBoxes): number {
  return [boxes.noReLien, boxes.fundsCleared, boxes.chainAgrees].filter((b) => !b).length
}

/** True once every box is ticked and both fields hold words: only then is **Release it anyway** live. */
export function releaseOverrideReady(draft: ReleaseOverrideDraft): boolean {
  return releaseOverrideBoxesLeft(draft.boxes) === 0 && draft.reason.trim() !== '' && draft.note.trim() !== ''
}

/** The line over the presses: *Still to do: 3 boxes, the reason and the note.* down to *Still to do: nothing.* */
export function releaseOverrideLeft(draft: ReleaseOverrideDraft): string {
  const boxes = releaseOverrideBoxesLeft(draft.boxes)
  const parts = [boxes > 0 ? `${boxes} ${boxes === 1 ? 'box' : 'boxes'}` : '', draft.reason.trim() ? '' : 'the reason', draft.note.trim() ? '' : 'the note'].filter(Boolean)
  if (parts.length === 0) return 'Still to do: nothing.'
  const list = parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]!}`
  return `Still to do: ${list}.`
}

/** The record the job keeps, or null while the prompt is not ready. The reason and the note are kept trimmed. */
export function releaseOverrideNow(who: { id: string; name: string; role: string }, draft: ReleaseOverrideDraft, atIso: string): ReleaseOverrideRecord | null {
  if (!releaseOverrideReady(draft) || !who.id) return null
  return { by: who.id, name: who.name.trim(), role: who.role, at: atIso, boxes: { noReLien: true, fundsCleared: true, chainAgrees: true }, reason: draft.reason.trim(), note: draft.note.trim() }
}

/** The kept record read back from a release's `fields`, or null when it holds none or a broken one. */
export function readReleaseOverride(fields: unknown): ReleaseOverrideRecord | null {
  if (!fields || typeof fields !== 'object') return null
  const o = (fields as Record<string, unknown>)[RELEASE_OVERRIDE_FIELD]
  if (!o || typeof o !== 'object') return null
  const r = o as Record<string, unknown>
  const text = (v: unknown) => (typeof v === 'string' ? v : '')
  const b = (r.boxes && typeof r.boxes === 'object' ? r.boxes : {}) as Record<string, unknown>
  const by = text(r.by)
  const reason = text(r.reason)
  if (!by || !reason) return null
  return { by, name: text(r.name), role: text(r.role), at: text(r.at), boxes: { noReLien: b.noReLien === true, fundsCleared: b.fundsCleared === true, chainAgrees: b.chainAgrees === true }, reason, note: text(r.note) }
}

/**
 * The one line that says what the job keeps: *R. Castellan, assistant, released this lien early on Dec 4, 2026 at
 * 2:16 PM. All three boxes were ticked. Reason: … Note: …* `when` writes the kept moment and `roleWords` the role.
 */
export function releaseOverrideKeptWords(o: ReleaseOverrideRecord, when: (iso: string) => string, roleWords: (role: string) => string): string {
  const who = [o.name || 'Someone', roleWords(o.role)].filter(Boolean).join(', ')
  const boxes = releaseOverrideBoxesLeft(o.boxes) === 0 ? 'All three boxes were ticked.' : 'Not every box was ticked.'
  return `${who}${roleWords(o.role) ? ',' : ''} released this lien early on ${when(o.at)}. ${boxes} Reason: ${o.reason} Note: ${o.note}`
}

/**
 * The same, as the saved release draws it: the first line with its values marked, then the reason and the note, each
 * on a line of its own as the drawing has them.
 */
export function releaseOverrideKeptLines(o: ReleaseOverrideRecord, when: (iso: string) => string, roleWords: (role: string) => string): { who: string; reason: string; note: string } {
  const role = roleWords(o.role)
  const boxes = releaseOverrideBoxesLeft(o.boxes) === 0 ? 'All three boxes were ticked.' : 'Not every box was ticked.'
  return { who: `${val('who', o.name || 'Someone')}${role ? `, ${role},` : ''} released this lien early on ${val('day', when(o.at))}. ${boxes}`, reason: o.reason, note: o.note }
}

/** One fact on top of the prompt: a label, and its value as words, as an amount, or as words before an amount. */
export type ReleaseOverrideFact = { key: 'job' | 'owed' | 'paid' | 'bank' | 'open'; label: string; text?: string; money?: number }

/** What the prompt reads off the job before it draws: the facts on top, and the second box's words. */
export type ReleaseOverrideRead = { facts: ReleaseOverrideFact[]; boxTwo: string }

/**
 * The facts on top of the prompt and the second box's words, read off the job. The prompt opens with money still
 * open and no check waiting at the bank, or with nothing open and no payment on the job (`releaseMoneyGate`). The
 * last line is what is still open, and it is left out when nothing is.
 * *The bank shows it* is drawn only for a check, the one way of paying the bank is asked about. The second box
 * names a check's confirmation date only when the job was last paid by check (sheet 2, call 3).
 */
export function releaseOverrideRead(input: { job: string; owed: number | null; open: number; payments: ReadonlyArray<LienPayoffPayment>; bank: ReadonlyArray<BankCheck> | null | undefined; todayYmd: string }): ReleaseOverrideRead {
  const facts: ReleaseOverrideFact[] = []
  const job = input.job.trim()
  if (job) facts.push({ key: 'job', label: 'Job', text: job })
  if (input.owed != null && input.owed > 0.004) facts.push({ key: 'owed', label: 'Owed to us', money: input.owed })
  const paid = lastPayment(input.payments)
  const byCheck = Boolean(paid && isCheckPayment(paid))
  let confirmationDay = ''
  if (!paid) {
    facts.push({ key: 'paid', label: 'Paid by', text: 'No payment is recorded.' })
  } else {
    const checks = input.bank ?? []
    const way = payWayWords(paid, bankCheckForPayment(paid, checks))
    facts.push({ key: 'paid', label: 'Paid by', text: way ? `${way.charAt(0).toUpperCase()}${way.slice(1)}, ` : '', money: Number(paid.amount) || 0 })
    if (byCheck) {
      const answer = paymentCheckAnswer(paid, checks, input.todayYmd)
      const day = answer.clearsYmd ? formatYmdMonthDay(answer.clearsYmd) : ''
      confirmationDay = day
      facts.push({ key: 'bank', label: 'The bank shows it', text: answer.check ? (answer.cleared && day ? `Cleared ${day}` : 'Deposited. Not cleared.') : 'No deposit found for this check.' })
    }
  }
  // A job with nothing open and no payment (finding 810): the line above says it, and no sum is still open.
  if (input.open > 0.004) facts.push({ key: 'open', label: 'Still open', money: input.open })
  return { facts, boxTwo: releaseOverrideBoxTwo(byCheck, confirmationDay) }
}
