/**
 * A signing link shown to the person who signs (punch list #458, step 1). The office makes a link for a paper that
 * waits and turns the screen round: the link is drawn as a code to scan, and the window that shows it says where the
 * paper stands without a press. This file is what that window says: *Waiting*, *Opened* or *Signed by …*, read from
 * the paper's own row every few seconds while the window shows.
 *
 * *Opened* is the stamp `get-contract-for-signer` writes each time the signing page loads. A paper that was opened
 * on an earlier link carries an old stamp, so the window compares against the stamp the row had before the new link
 * was made (`before`): only a change since then reads as opened.
 *
 * Pure: no React, no supabase. The read is `personPaperSendIo.ts`; the window is
 * `components/contracts/SigningLinkWindow.tsx`.
 */
import { APP_CALENDAR_TZ, formatDenverTimeOnly } from '../../utils/dateUtils'
import { val } from '../valuesInPlace'
import { PERSON_PAPER_LINK_DAYS } from './personPaperSend'

/** How often the window reads the paper's row while it shows, in ms. */
export const SIGNING_LINK_READ_MS = 4000

/** A paper's row as far as the window reads it. */
export type SigningLinkRow = {
  status: string | null
  signer_last_viewed_at: string | null
  signer_consented_at: string | null
  signed_at: string | null
  signer_printed_name: string | null
}

/**
 * Where the paper stands. `gone` is a paper that is no longer out: taken back, or replaced. `notReady` is a paper
 * that is out and cannot be signed now, because a blank in it has no value (finding 707): the signer's page turns
 * the signer away, so the window says so and why, where it would have said *Waiting* or *Opened*.
 */
export type SigningLinkState =
  | { kind: 'waiting' }
  | { kind: 'opened'; at: string }
  | { kind: 'notReady'; why: string; openedAt: string | null }
  | { kind: 'signed'; by: string; at: string | null; day: string | null }
  | { kind: 'gone' }

/**
 * Where the paper stands, from its row. `before` is the opened stamp the row had before this link was made; left
 * out (undefined) the window has no such stamp yet and nothing reads as opened. `hold` is why the paper cannot be
 * signed now, the empty blanks and where each is set, or nothing: it stands over *Waiting* and *Opened*, and never
 * over a paper that is signed or no longer out.
 */
export function signingLinkState(before: string | null | undefined, row: SigningLinkRow | null, hold?: string | null): SigningLinkState {
  if (!row) return { kind: 'gone' }
  if (row.status === 'signed') {
    return { kind: 'signed', by: (row.signer_printed_name ?? '').trim(), at: (row.signer_consented_at ?? '').trim() || null, day: (row.signed_at ?? '').trim() || null }
  }
  if (row.status !== 'sent') return { kind: 'gone' }
  const viewed = (row.signer_last_viewed_at ?? '').trim()
  const opened = before !== undefined && viewed && viewed !== (before ?? '').trim() ? viewed : null
  const why = (hold ?? '').trim()
  if (why) return { kind: 'notReady', why, openedAt: opened }
  if (opened) return { kind: 'opened', at: opened }
  return { kind: 'waiting' }
}

/** True when the window has nothing more to wait for: the paper is signed, or it is no longer out. */
export function signingLinkSettled(state: SigningLinkState): boolean {
  return state.kind === 'signed' || state.kind === 'gone'
}

const MONTH_DAY = new Intl.DateTimeFormat('en-US', { timeZone: APP_CALENDAR_TZ, month: 'short', day: 'numeric' })
const MONTH_DAY_PLAIN = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })

function msOf(iso: string | null | undefined): number | null {
  const ms = iso ? Date.parse(iso) : NaN
  return Number.isNaN(ms) ? null : ms
}

/** *Nov 30*, from a `YYYY-MM-DD` day as it is written, with no zone to move it. */
function dayLabelOfYmd(ymd: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd ?? '')
  if (!m) return ''
  return MONTH_DAY_PLAIN.format(new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))))
}

/** Who a paper is with, for a sentence; a paper with no name reads *They*. */
function who(withName: string | null | undefined): string {
  return (withName ?? '').trim() || 'They'
}

/** What the window says: the chip, its tone, and the line beside it with each value marked. */
export type SigningLinkWords = { chip: string; tone: 'waiting' | 'opened' | 'signed' | 'gone' | 'held'; line: string }

/**
 * The words for a state. The signed line says the day and the time in the company's zone; a row with no moment of
 * consent says the day alone.
 */
export function signingLinkWords(state: SigningLinkState, withName: string | null | undefined): SigningLinkWords {
  if (state.kind === 'waiting') return { chip: 'Waiting', tone: 'waiting', line: 'Nobody has opened it yet.' }
  if (state.kind === 'opened') {
    const ms = msOf(state.at)
    const chip = ms == null ? 'Opened' : `Opened ${formatDenverTimeOnly(ms)}`
    return { chip, tone: 'opened', line: `${who(withName)} opened the paper. It is not signed yet.` }
  }
  if (state.kind === 'notReady') {
    // The signer's page shows nothing to sign while a blank is empty. Someone who opened the link was turned away.
    const lead = state.openedAt ? `${who(withName)} opened the link and cannot sign yet.` : 'Nobody can sign it yet.'
    return { chip: 'Not ready to sign', tone: 'held', line: `${lead} ${state.why}` }
  }
  if (state.kind === 'signed') {
    const ms = msOf(state.at)
    const day = ms == null ? dayLabelOfYmd(state.day) : MONTH_DAY.format(new Date(ms))
    const when = ms == null ? (day ? `Signed ${val('day', day)}.` : 'It is signed.') : `Signed ${val('day', day)} at ${val('time', formatDenverTimeOnly(ms))}.`
    return { chip: state.by ? `Signed by ${state.by}` : 'Signed', tone: 'signed', line: when }
  }
  return { chip: 'No longer out', tone: 'gone', line: 'This paper was taken back or replaced. Its link does not work.' }
}

/** *Dec 14*: the last day a link made now works, in the company's zone. */
export function signingLinkLastDayLabel(nowMs: number): string {
  return MONTH_DAY.format(new Date(nowMs + PERSON_PAPER_LINK_DAYS * 86400000))
}

/** The window's own words. */
export const SIGNING_LINK_WINDOW_WORDS = {
  title: 'Signing link',
  made: 'A new link was made. The link made before has stopped working.',
  /** The same link shown again: nothing was made (finding 691). */
  again: 'This is the link you made before. No new link was made.',
  /** A paper made a moment ago has no link before this one. */
  madeFirst: 'The paper is made. Nothing was emailed.',
  copy: 'Copy the link',
  copied: 'Link copied.',
  byHand: 'The app could not reach the clipboard. Select the link and copy it.',
  linkLabel: 'The signing link',
  close: 'Close',
  closeX: 'Close the signing link',
  notLive: 'This line is not reading right now. The code still works.',
} as const

/** What the person holding the screen is told to do with the code. */
export function signingCodeHint(withName: string | null | undefined): string {
  const name = (withName ?? '').trim()
  return name ? `${name} points a phone camera at the code.` : 'They point a phone camera at the code.'
}

/**
 * The foot of the window: how long the link works and how to get the code back. A tab that keeps the link (finding
 * 691) says the code can be shown again; `againLabel` is that press, left out where the tab keeps none. The foot
 * says the line is in Agreements, since the Send window opens this window from other pages too (finding 716).
 */
export function signingLinkFootWords(nowMs: number, pressLabel: string, againLabel?: string | null): string {
  const until = `The link works until ${val('day', signingLinkLastDayLabel(nowMs))}.`
  if (againLabel) return `${until} Close this window and press ${againLabel} on the paper’s line in Agreements to see it again. ${pressLabel} makes a new link and ends this one.`
  return `${until} Close this window and the code is gone. Press ${pressLabel} for a new one.`
}
