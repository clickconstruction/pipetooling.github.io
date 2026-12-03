/**
 * The steps behind the Lien desk's To do rows (v2.4631, the owner's ask): each kind of paper
 * walks a ladder of four, and a row stands on one rung of it. `lienStepOfRow` says which;
 * `lienStepCard` writes one row's ladder out for the card that opens on its dots — what is
 * done, what is being done now, what is still to come, the deadline and what blocks it. The
 * rail's counts and the brief a pressed rung opened left with the rail (v2.7451). Pure: every
 * word comes from the row and the facts the desk already holds. Nothing here reads or writes.
 */
import { formatYmdMonthDay } from './billedExpectedPay'
import type { LienNextUpKind, LienNextUpRow } from './lienNextUp'
import { lienOfferApprovedWords, type LienPayOffer } from './lienPayOffer'
import { LIEN_REMINDER_SHORT, LIEN_REMINDER_STEPS, lienReminderLadderItems } from './lienReminders'
import { LIEN_RUN_ACT } from './lienRunWords'
import { LIEN_SERVE_STAGE_WORDS } from './lienServeStage'

/** The three kinds of paper, and the REMINDERS ladder a sent notice walks (punch list #262). */
export type LienStepLadder = Exclude<LienNextUpKind, 'release' | 'suit'> | 'reminder'

/** The ladder a kind of row is drawn in. A release (v2.9163) is past the affidavit's ladder, so it keeps the affidavit's colour and has no rung. */
export const lienKindLadder = (kind: LienNextUpKind): LienStepLadder => (kind === 'release' || kind === 'suit' ? 'affidavit' : kind)
export type LienStepN = 1 | 2 | 3 | 4

export const LIEN_STEP_LADDERS: ReadonlyArray<{ key: LienStepLadder; label: string; steps: readonly [string, string, string, string] }> = [
  { key: 'notice', label: 'Notices', steps: ['Find the owner', 'Open the notice', 'Approve', LIEN_RUN_ACT.print] },
  { key: 'reminder', label: 'Reminders', steps: LIEN_REMINDER_STEPS },
  { key: 'affidavit', label: 'Affidavits', steps: ['Fix the property', 'Open the affidavit', 'Approve', 'File it'] },
  { key: 'retainage', label: 'Retainage', steps: ['Find the owner', 'Open the notice', 'Approve', LIEN_RUN_ACT.print] },
]

export type LienStepAt = { ladder: LienStepLadder; step: LienStepN }

/** The rung a row stands on; null for a row past the ladder or beside it (in the mail, held, missed, to serve). A courtesy or letter-two row stands on the REMINDERS ladder when the desk read its rung (punch list #262). */
export function lienStepOfRow(row: Pick<LienNextUpRow, 'kind' | 'action' | 'reminder'>): LienStepAt | null {
  if (row.kind === 'release' || row.kind === 'suit') return null
  const ladder = row.kind
  switch (row.action) {
    case 'courtesy':
    case 'letter_two':
    case 'promise':
      return row.reminder ? { ladder: 'reminder', step: row.reminder.step } : null
    case 'find_owner':
    case 'fix_property':
      return { ladder, step: 1 }
    case 'draft':
      return { ladder, step: 2 }
    case 'approve':
    case 'sign':
      return { ladder, step: 3 }
    case 'send':
    case 'send_run':
    case 'record_mailing':
    case 'file_affidavit':
      return { ladder, step: 4 }
    default:
      return null
  }
}

/** What the desk already knows about the row's job, for the card. Every field is optional: the card says less, never wrong. */
export type LienStepFacts = {
  ownerName?: string | null
  /** "June and July 2026" — the months the notice names. */
  months?: string | null
  draftedOn?: string | null
  approvedOn?: string | null
  coverNote?: boolean
  /** The affidavit's gates not yet passed, by their labels. */
  gatesMissing?: ReadonlyArray<string>
  /** Notices approved and waiting for the run. */
  readyToSend?: number
  viewerIsLeader?: boolean
  /** The pay offer on an approved notice (v2.4713); null or absent = none. */
  offer?: LienPayOffer | null
}

export type LienStepCardItem = { state: 'done' | 'now' | 'todo'; title: string; detail: string }

export type LienStepCard = {
  ladder: LienStepLadder
  kindWords: string
  title: string
  deadline: string
  tone: 'red' | 'amber' | 'quiet'
  items: LienStepCardItem[]
  /** What stands in the way of the current rung, or null. */
  blocked: string | null
  /** "Step 2 of 4 · 1 done · 3 to go", or the state word for a row beside the ladder. */
  foot: string
  button: string | null
}

const KIND_WORDS: Record<LienNextUpKind, string> = { notice: 'Notice', affidavit: 'Affidavit', retainage: 'Retainage notice', release: 'Release of a lien', suit: 'Lien in place' }

/** "In the mail by Oct 15 · 10 days left", "File by Oct 1 · 4 days late"; the paper preview's banner reads it too (v2.4632). */
export function lienStepDueWords(row: Pick<LienNextUpRow, 'kind' | 'dueOn' | 'daysLeft'>): string {
  if (!row.dueOn || row.daysLeft == null) return 'No day of its own'
  const verb = row.kind === 'release' ? 'Release due' : row.kind === 'suit' ? 'File suit by' : row.kind === 'affidavit' ? 'File by' : 'In the mail by'
  const day = formatYmdMonthDay(row.dueOn)
  if (row.daysLeft < 0) return `${verb} ${day} · ${-row.daysLeft} ${row.daysLeft === -1 ? 'day' : 'days'} late`
  if (row.daysLeft === 0) return `${verb} ${day} · today`
  return `${verb} ${day} · ${row.daysLeft} ${row.daysLeft === 1 ? 'day' : 'days'} left`
}

function dayWords(ymd: string | null | undefined): string {
  return ymd ? formatYmdMonthDay(ymd.slice(0, 10)) : ''
}

function state(step: LienStepN, at: LienStepN): LienStepCardItem['state'] {
  return step < at ? 'done' : step === at ? 'now' : 'todo'
}

function ladderItems(ladder: LienStepLadder, at: LienStepN, f: LienStepFacts): LienStepCardItem[] {
  const leaderNow = f.viewerIsLeader ? 'Waiting on you. One press, or hold it.' : 'Waiting on the leader.'
  const ready = f.readyToSend && f.readyToSend > 0 ? ` with the ${f.readyToSend} that are ready` : ''
  if (ladder === 'affidavit') {
    const s = (n: LienStepN) => state(n, at)
    return [
      {
        state: s(1),
        title: s(1) === 'done' ? 'Property record complete' : 'Fix the property',
        detail: s(1) === 'done' ? 'The record names the owner and the legal description.' : f.gatesMissing && f.gatesMissing.length ? `Missing: ${f.gatesMissing.join(', ')}. The affidavit cannot be drafted without them.` : 'The property record is not complete. The affidavit cannot be drafted until it is.',
      },
      { state: s(2), title: s(2) === 'done' ? 'Drafted' : 'Open the affidavit', detail: s(2) === 'done' ? `Drafted${f.draftedOn ? ` ${dayWords(f.draftedOn)}` : ''}.` : 'The paper is drawn from the record. The office opens it and sends it on.' },
      { state: s(3), title: s(3) === 'done' ? 'Approved' : 'Approve', detail: s(3) === 'done' ? `Approved${f.approvedOn ? ` ${dayWords(f.approvedOn)}` : ''}.` : s(3) === 'now' ? leaderNow : 'The leader signs it before a notary.' },
      { state: s(4), title: 'File it', detail: 'Filed with the county clerk, then served on the owner within five days.' },
    ]
  }
  const s = (n: LienStepN) => state(n, at)
  const paper = ladder === 'retainage' ? 'retainage notice' : 'notice'
  return [
    {
      state: s(1),
      title: s(1) === 'done' ? 'Owner found' : 'Find the owner',
      detail: s(1) === 'done' ? `${f.ownerName ? `${f.ownerName}, from` : 'From'} the property record.` : "Nobody is named as the owner of record yet. The property record or the GC's contract names them.",
    },
    {
      state: s(2),
      title: s(2) === 'done' ? 'Drafted' : `Draft ${paper}`,
      detail: s(2) === 'done' ? `Drafted${f.draftedOn ? ` ${dayWords(f.draftedOn)}` : ''}${f.coverNote ? ', with a cover note' : ''}.` : s(2) === 'now' ? `The office drafts it.${f.months ? ` It names ${f.months}.` : ''}` : 'The office drafts it once the owner is named.',
    },
    {
      state: s(3),
      title: s(3) === 'done' ? 'Approved' : 'Approve',
      detail: s(3) === 'done' ? `Approved${f.approvedOn ? ` ${dayWords(f.approvedOn)}` : ''}${f.offer ? ` ${lienOfferApprovedWords(f.offer)}` : ''}.` : s(3) === 'now' ? leaderNow : 'The leader approves it, once per notice or once per GC.',
    },
    { state: s(4), title: LIEN_RUN_ACT.print, detail: `Goes out in the next packet${ready}. Certified mail, one tracking number per envelope.` },
  ]
}

/** A row beside the ladder: its state, written as two rungs so the card keeps its shape. */
function besideItems(row: Pick<LienNextUpRow, 'action' | 'sub' | 'serveStage'>): { items: LienStepCardItem[]; foot: string } {
  switch (row.action) {
    case 'make_release':
      return {
        items: [
          { state: 'done', title: 'Paid', detail: 'The lien is paid and the money is good.' },
          { state: 'now', title: 'Make the release', detail: 'Payoffs makes it on the lien’s own row. A written request gives ten days.' },
          { state: 'todo', title: 'Record it with the county', detail: 'The county stamps the release, and a copy goes back to whoever paid.' },
        ],
        foot: 'After the filing · the release is owed',
      }
    case 'mail_release_copy':
      return {
        items: [
          { state: 'done', title: 'Released', detail: 'The county recorded the release.' },
          { state: 'now', title: 'Mail the copy', detail: 'Send the stamped copy, then record the day it went on Payoffs.' },
        ],
        foot: 'After the filing · the stamped copy is owed',
      }
    case 'call_counsel':
      return {
        items: [
          { state: 'done', title: 'Filed', detail: 'The lien is on record and still owed.' },
          { state: 'now', title: 'Call counsel', detail: 'Counsel files the suit. Record the day counsel was called.' },
          { state: 'todo', title: 'File suit by the suit day', detail: 'A lien nobody sued on by its suit day lapses.' },
        ],
        foot: 'After the filing · counsel is due',
      }
    case 'await_bank':
      return {
        items: [
          { state: 'done', title: 'Paid', detail: 'A payment is on the job.' },
          { state: 'now', title: 'Waiting on the bank', detail: 'The bank has not cleared the money. The release waits until it does.' },
          { state: 'todo', title: 'Make the release', detail: 'Payoffs makes it once the money is good.' },
        ],
        foot: 'After the filing · waiting on the bank',
      }
    case 'note_missed':
      return {
        items: [
          { state: 'done', title: 'The window closed', detail: 'A notice for a month was never sent. The claim for that month is lost unless a later month covers it.' },
          { state: 'now', title: 'Record it closed', detail: 'Record it as missed, so the desk stops asking and the record says why.' },
        ],
        foot: 'Missed',
      }
    case 'add_tracking':
      return {
        items: [
          { state: 'done', title: 'Printed and mailed', detail: 'The packet printed and went to the post office.' },
          { state: 'now', title: 'Add tracking', detail: 'Type the tracking number from the receipt. The record is not complete without it.' },
        ],
        foot: 'After step 4 · tracking owed',
      }
    case 'letter_two':
      return {
        items: [
          { state: 'done', title: 'Notice sent', detail: 'The first letter went out and nothing has happened since.' },
          { state: 'now', title: 'Send the attorney’s letter', detail: row.sub },
        ],
        foot: 'After step 4 · the attorney’s letter',
      }
    case 'courtesy':
      return {
        items: [
          { state: 'done', title: 'Notice sent', detail: 'The packet went out and nothing has come since.' },
          { state: 'now', title: 'Send a courtesy notice', detail: `${row.sub}. A plain reminder by email and text: the notice stands, the day the lien goes on unless it is paid, the pay link, your number.` },
        ],
        foot: 'After step 4 · courtesy notice',
      }
    case 'promise':
      return {
        items: [
          { state: 'done', title: 'Notice sent', detail: 'The packet went out and a payment came in after it.' },
          { state: 'now', title: 'Record what they promised', detail: `${row.sub}. The date and the amount they gave for the rest; the desk asks again on that date. The lien’s day does not move.` },
        ],
        foot: 'After step 4 · paying it down',
      }
    case 'record_service':
      return {
        items: [
          { state: 'done', title: 'Filed', detail: 'The affidavit is on record with the county clerk.' },
          // The step's two halves by their names on the desk (`lienServeStage.ts`): the print, then the mail numbers.
          { state: row.serveStage === 'record' ? 'done' : 'now', title: LIEN_SERVE_STAGE_WORDS.print, detail: 'A copy goes to the owner, and to the GC on a job under one, within five days of filing.' },
          { state: row.serveStage === 'record' ? 'now' : 'todo', title: LIEN_SERVE_STAGE_WORDS.record, detail: 'After the post office: the day mailed, each certified mail number and its receipt.' },
        ],
        foot: 'After step 4 · service owed',
      }
    default:
      return {
        items: [
          { state: 'now', title: 'Held', detail: row.sub || 'Someone asked the desk to wait. Review the hold to let it go on.' },
        ],
        foot: 'Held',
      }
  }
}

export function lienStepCard(row: LienNextUpRow, facts: LienStepFacts = {}): LienStepCard {
  const at = lienStepOfRow(row)
  const tone: LienStepCard['tone'] = row.daysLeft != null && row.daysLeft < 0 ? 'red' : row.severity === 'red' ? 'red' : row.severity === 'amber' ? 'amber' : 'quiet'
  const base = { ladder: at?.ladder ?? lienKindLadder(row.kind), kindWords: KIND_WORDS[row.kind], title: row.title, deadline: lienStepDueWords(row), tone, button: row.button }
  if (!at) {
    const beside = besideItems(row)
    return { ...base, items: beside.items, blocked: null, foot: beside.foot }
  }
  // The REMINDERS ladder's words come from its own kernel (punch list #262): the rung, the courtesy's words, letter two's, the closer's.
  const items = at.ladder === 'reminder' && row.reminder ? lienReminderLadderItems(row.reminder) : ladderItems(at.ladder, at.step, facts)
  // The printed run (punch list #101): step 4 is half done — it printed — and the app cannot tell whether it was mailed.
  if (row.action === 'record_mailing') items[3] = { state: 'now', title: LIEN_RUN_ACT.record, detail: `${row.title.replace(/^\d+ notices printed/, 'Printed')}. Mailed? Type each envelope’s number in. Not mailing them? Take the print back.` }
  const done = items.filter((i) => i.state === 'done').length
  const blocked = at.step === 1 && at.ladder !== 'reminder' ? (at.ladder === 'affidavit' ? 'the property record' : 'the owner of record') : null
  return { ...base, items, blocked, foot: `Step ${at.step} of 4 · ${done} done · ${4 - done} to go` }
}

/** The short names of the four steps, for a phone's row of tiles (v2.4881). */
export const LIEN_STEP_SHORT: Record<LienStepLadder, readonly [string, string, string, string]> = {
  notice: ['Owner', 'Drafted', 'Approve', 'Mail'],
  reminder: LIEN_REMINDER_SHORT,
  affidavit: ['Property', 'Drafted', 'Approve', 'File'],
  retainage: ['Owner', 'Drafted', 'Approve', 'Mail'],
}

export type LienStepTile = { n: LienStepN; label: string; state: 'done' | 'now' | 'todo'; who: 'you' | 'office' | 'leader' | null }

/**
 * The four dots as four named tiles (v2.4881): done steps ticked, the one the row stands on lit and
 * naming whose it is — "you" when it is the viewer's, else the other side. Step 3 is the leader's;
 * the rest are the office's. A row past the ladder (in the mail, held, letter two) gets no tiles.
 */
export function lienStepTiles(at: LienStepAt | null, ladder: LienStepLadder, viewerIsLeader: boolean): LienStepTile[] | null {
  if (!at) return null
  const names = LIEN_STEP_SHORT[ladder]
  return ([1, 2, 3, 4] as const).map((n) => {
    const state: LienStepTile['state'] = n < at.step ? 'done' : n === at.step ? 'now' : 'todo'
    const leaders = n === 3
    const who: LienStepTile['who'] = state !== 'now' ? null : leaders === viewerIsLeader ? 'you' : leaders ? 'leader' : 'office'
    return { n, label: names[n - 1]!, state, who }
  })
}
