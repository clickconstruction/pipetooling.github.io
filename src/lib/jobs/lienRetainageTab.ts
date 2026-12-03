/**
 * The Lien window's Retainage tab (punch list #486, finding 848; the owner's picks of 2026-12-03). A retainage row on
 * the Lien desk ends with **Lien window ›**, and the window had no tab for that paper, so the door landed on the
 * Demand letter. This tab reads the § 53.057 retainage notice: where it stands, the days it runs on and who a mailed
 * one went to. It writes nothing. The notice is still drafted, approved and mailed on the Lien desk, under Retainage,
 * and one door goes there.
 *
 * The tab stands third, after Notice, on every job, and says so on a job with no retainage on record. A mailed notice
 * has a door to the page as it was mailed.
 *
 * Pure: what the window holds in, the tab's lines out. The days are `retainageDeadlineFor`'s, never worked out here.
 */
import { val } from '../valuesInPlace'
import { daysBetweenYmd, formatYmdMonthDay } from './billedExpectedPay'
import { retainageDeadlineFor } from './lienDeadlines'
import type { LienRetainagePile } from './lienDeskRetainage'

/** The tab's name, and its key among the window's tabs. */
export const LIEN_RETAINAGE_TAB = 'retainage'
export const LIEN_RETAINAGE_TAB_LABEL = 'Retainage'

export const LIEN_RETAINAGE_TAB_DESK_DOOR = 'Open it on the Lien desk ›'
export const LIEN_RETAINAGE_TAB_PAGE_DOOR = 'See the page as it was mailed ›'
export const LIEN_RETAINAGE_TAB_DAY_DOOR = 'Set the day our contract ended ›'
/** Under the doors of a notice still to send: why the tab has no press of its own. */
export const LIEN_RETAINAGE_TAB_NOTE = 'The notice is drafted, approved and mailed on the Lien desk, under Retainage. This tab reads it.'
export const LIEN_RETAINAGE_TAB_NONE = 'No retainage is recorded on this job.'
export const LIEN_RETAINAGE_TAB_NONE_NEXT = 'A retainage notice is due 30 days after our contract ends. Set that day and the tab counts the days.'
export const LIEN_RETAINAGE_TAB_DONE = 'Nothing waiting on this notice.'

export type LienRetainageTabState = 'none' | 'to_send' | 'closed' | 'mailed'
export type LienRetainageTabDoorKey = 'desk' | 'page' | 'contract_end'
export type LienRetainageTabDoor = { key: LienRetainageTabDoorKey; label: string; primary: boolean }
/** One fact a line: the label, then its value. A red value is a day that has passed. `amount` is money the screen draws itself, with `value` empty. */
export type LienRetainageTabLine = { key: string; label: string; value: string; tone?: 'red'; amount?: number }

export type LienRetainageTabInput = {
  todayYmd: string
  /** The day our contract on the job ended (YYYY-MM-DD); empty or null while it is not set. */
  contractEndedOn: string | null | undefined
  /** Retainage the GC holds, as the job has it; null when the window does not hold it. */
  held: number | null | undefined
  /** Who a notice still to send goes to, when the window can say; absent, the line is left out. */
  goesTo?: string | null
  /** Where the notice stands on the Lien desk, when the opener knows; absent, the tab says only that it is still to send. */
  pile?: LienRetainagePile | null
  /** The mailed notice on record: its day, each copy as the mail proof reads it, and whether the page as mailed can be drawn. */
  mailed?: { ymd: string; copies: ReadonlyArray<{ who: string; line: string }>; hasPage: boolean } | null
  /** The opener can take the person to the Lien desk. */
  canOpenDesk: boolean
  /** The person may set the day our contract ended (the office). */
  canSetDay: boolean
}

export type LienRetainageTab = {
  state: LienRetainageTabState
  /** Where the notice stands, its values marked (`valuesInPlace.ts`). */
  standing: string
  lines: LienRetainageTabLine[]
  /** What happens next, or that nothing does. */
  next: string
  doors: LienRetainageTabDoor[]
  /** A grey line under the doors; '' for none. */
  note: string
}

const dayWithYear = (ymd: string, todayYmd: string): string => {
  const year = ymd.slice(0, 4)
  return year && year !== todayYmd.slice(0, 4) ? `${formatYmdMonthDay(ymd)}, ${year}` : formatYmdMonthDay(ymd)
}
const daysCount = (n: number): string => `${n} ${n === 1 ? 'day' : 'days'}`

/** Where a notice still to send stands on the desk, and what comes next, by its pile there. */
const PILE_WORDS: Partial<Record<LienRetainagePile, { standing: string; next: string }>> = {
  needs_owner: { standing: 'The retainage notice needs the owner of the property first.', next: 'Next: the office adds the owner on the Lien desk. Then the notice is drafted.' },
  to_draft: { standing: 'The retainage notice is not drafted yet.', next: 'Next: the office drafts it on the Lien desk.' },
  awaiting: { standing: 'The retainage notice is drafted. It waits for approval.', next: 'Next: the leader approves it on the Lien desk. Then the office mails it.' },
  ready: { standing: 'The retainage notice is approved. It is ready to mail.', next: 'Next: the office prints and mails it from the Lien desk.' },
  held: { standing: 'The retainage notice is held on the Lien desk.', next: 'Next: the office puts it back on the Lien desk.' },
}
const TO_SEND = { standing: 'The retainage notice is still to send.', next: 'Next: it is drafted, approved and mailed on the Lien desk.' }

/** How a mailed day stands against the last day to send: *12 days early*, *on the last day*, *3 days late*. */
export function retainageMailedAgainst(mailedYmd: string, deadlineYmd: string): string {
  const left = daysBetweenYmd(mailedYmd, deadlineYmd)
  if (left == null) return ''
  return left > 0 ? `${daysCount(left)} early` : left === 0 ? 'on the last day' : `${daysCount(-left)} late`
}

export function buildLienRetainageTab(input: LienRetainageTabInput): LienRetainageTab {
  const today = input.todayYmd
  const ended = (input.contractEndedOn ?? '').slice(0, 10)
  const deadline = ended ? retainageDeadlineFor(ended) : ''
  const desk: LienRetainageTabDoor[] = input.canOpenDesk ? [{ key: 'desk', label: LIEN_RETAINAGE_TAB_DESK_DOOR, primary: true }] : []
  const dayLines: LienRetainageTabLine[] = [
    ...(ended ? [{ key: 'ended', label: 'Our contract ended', value: dayWithYear(ended, today) }] : []),
    ...(deadline ? [{ key: 'deadline', label: 'Last day to send', value: dayWithYear(deadline, today) }] : []),
  ]
  const mailed = input.mailed?.ymd ? input.mailed : null
  if (mailed) {
    const day = mailed.ymd.slice(0, 10)
    const against = deadline ? retainageMailedAgainst(day, deadline) : ''
    return {
      state: 'mailed',
      standing: `The retainage notice was mailed ${val('day', dayWithYear(day, today))}.`,
      lines: [
        ...dayLines,
        { key: 'mailed', label: 'Mailed', value: against ? `${dayWithYear(day, today)}, ${against}` : dayWithYear(day, today), ...(against.endsWith('late') ? { tone: 'red' as const } : {}) },
        ...mailed.copies.map((c, i) => ({ key: `copy:${i}`, label: `To the ${c.who.charAt(0).toLowerCase()}${c.who.slice(1)}`, value: c.line })),
      ],
      next: LIEN_RETAINAGE_TAB_DONE,
      doors: [...(mailed.hasPage ? [{ key: 'page' as const, label: LIEN_RETAINAGE_TAB_PAGE_DOOR, primary: true }] : []), ...desk.map((d) => ({ ...d, primary: !mailed.hasPage }))],
      note: '',
    }
  }
  if (!ended || !deadline) {
    return {
      state: 'none',
      standing: LIEN_RETAINAGE_TAB_NONE,
      lines: [],
      next: LIEN_RETAINAGE_TAB_NONE_NEXT,
      doors: input.canSetDay ? [{ key: 'contract_end', label: LIEN_RETAINAGE_TAB_DAY_DOOR, primary: true }] : [],
      note: '',
    }
  }
  const left = daysBetweenYmd(today, deadline)
  const heldLine: LienRetainageTabLine[] = input.held == null ? [] : input.held > 0 ? [{ key: 'held', label: 'Retainage held', value: '', amount: input.held }] : [{ key: 'held', label: 'Retainage held', value: 'none recorded' }]
  if (left != null && left < 0) {
    return {
      state: 'closed',
      standing: `The last day to send the retainage notice was ${val('day', dayWithYear(deadline, today))}. No mailed notice is on record.`,
      lines: [...dayLines, { key: 'left', label: 'Days left', value: `${daysCount(-left)} past`, tone: 'red' }, ...heldLine],
      next: 'The app counts days. It does not give legal advice. Ask counsel what is left.',
      doors: desk,
      note: '',
    }
  }
  const words = (input.pile && PILE_WORDS[input.pile]) || TO_SEND
  return {
    state: 'to_send',
    standing: words.standing,
    lines: [
      ...dayLines,
      ...(left != null ? [{ key: 'left', label: 'Days left', value: left === 0 ? 'today is the last day' : daysCount(left) }] : []),
      ...heldLine,
      ...(input.goesTo ? [{ key: 'to', label: 'Goes to', value: input.goesTo }] : []),
    ],
    next: words.next,
    doors: desk,
    // With no pile from the desk the Next line already says where the notice is made, so the note would say it twice.
    note: words === TO_SEND ? '' : LIEN_RETAINAGE_TAB_NOTE,
  }
}

/** The two facts of *Our contract on this job* the tab and the path's § 53.057 stop count from. */
export type RetainageContractFacts = { contractEndedOn: string | null; held: number | null }
type ContractFactsRow = { lien_contract_ended_on?: string | null; lien_retainage_held?: number | string | null }

/**
 * The contract facts as they are now (finding 874). Edit Job writes them straight to the job, so the row an opener
 * holds can be a save behind: the window opened right after read *No retainage is recorded on this job.* until a page
 * load. The window reads the job itself when it opens, and that read wins once it has landed. Until then, and when it
 * fails, the opener's row stands.
 */
export function retainageContractFacts(fresh: ContractFactsRow | null | undefined, opener: ContractFactsRow | null | undefined): RetainageContractFacts {
  const from = fresh && 'lien_contract_ended_on' in fresh ? fresh : opener
  const day = (from?.lien_contract_ended_on ?? '').slice(0, 10)
  const held = from?.lien_retainage_held
  const n = held == null || held === '' ? null : Number(held)
  return { contractEndedOn: day || null, held: n != null && Number.isFinite(n) ? n : null }
}

/**
 * Who a retainage notice goes to, for the tab's line: the owner and the original contractor, the two the desk's gates
 * ask for (`retainageGates`). A job with no GC over it gets no line. The desk addresses the real paper.
 */
export function retainageGoesTo(isSub: boolean, gcName: string | null | undefined): string {
  if (!isSub) return ''
  const gc = (gcName ?? '').trim()
  return gc ? `The owner and ${gc}` : 'The owner and the general contractor'
}
