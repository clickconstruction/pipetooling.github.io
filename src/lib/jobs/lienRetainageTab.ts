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
 * A door lands where its words say (finding 873, the owner's answers of 2026-12-03). The desk's Retainage list holds
 * only some jobs, and a desk door on any other led in a circle: the desk said the job was not on its list and offered
 * the Lien window back. So the desk door is drawn only while the desk's list holds the job, which the window asks the
 * database for one job (`lien_retainage_standing`) or knows from the desk's own row. Every other door goes to Edit
 * Job, on the row that holds the missing fact, for the office alone.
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
/** The same row of Edit Job, once the last day has passed and the desk has let the job go: a day typed wrong has a way out. */
export const LIEN_RETAINAGE_TAB_CHANGE_DAY_DOOR = 'Change the day our contract ended ›'
export const LIEN_RETAINAGE_TAB_HELD_DOOR = 'Set the retainage held ›'
export const LIEN_RETAINAGE_TAB_GC_DOOR = 'Add the general contractor ›'
/** A job with no GC over it: why no retainage notice is counted, in the tab's Next line. */
export const LIEN_RETAINAGE_TAB_NO_GC = 'A retainage notice goes to the owner and the general contractor. This job has no general contractor over it.'
/** A day is set and no retainage held is recorded: why the desk does not list the job yet. */
export const LIEN_RETAINAGE_TAB_NO_HELD = 'Next: record the retainage held. The Lien desk lists this job once it is recorded.'
export const LIEN_RETAINAGE_TAB_UNCOLLECTIBLE = 'This job is marked uncollectible. The Lien desk does not list it.'
/** Under the doors of a notice still to send: why the tab has no press of its own. */
export const LIEN_RETAINAGE_TAB_NOTE = 'The notice is drafted, approved and mailed on the Lien desk, under Retainage. This tab reads it.'
export const LIEN_RETAINAGE_TAB_NONE = 'No retainage is recorded on this job.'
export const LIEN_RETAINAGE_TAB_NONE_NEXT = 'A retainage notice is due 30 days after our contract ends. Set that day and the tab counts the days.'
export const LIEN_RETAINAGE_TAB_DONE = 'Nothing waiting on this notice.'

export type LienRetainageTabState = 'none' | 'to_send' | 'closed' | 'mailed'
/** `contract_end` and `held` open Edit Job on *Our contract on this job*; `gc` opens it on the general contractor's row. */
export type LienRetainageTabDoorKey = 'desk' | 'page' | 'contract_end' | 'held' | 'gc'
/** Where a door lands: the desk's Retainage list, the mailed page in this window, or a row of Edit Job. */
export type LienRetainageTabLanding = 'desk' | 'page' | 'lien-contract' | 'gc'
export const LIEN_RETAINAGE_TAB_LANDING: Record<LienRetainageTabDoorKey, LienRetainageTabLanding> = { desk: 'desk', page: 'page', contract_end: 'lien-contract', held: 'lien-contract', gc: 'gc' }
/** Why the desk's Retainage list does not hold a job, as `lien_retainage_standing` says it. */
export type LienRetainageWhyOff = 'no_gc' | 'no_retainage' | 'uncollectible' | 'past_window' | 'not_listed'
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
  /** The job has a general contractor over it. Edit Job draws *Our contract on this job* only on such a job. */
  hasGc: boolean
  /** The opener can take the person to the Lien desk. */
  canOpenDesk: boolean
  /**
   * The desk's Retainage list holds this job: true only when the database said so, or the window was opened from the
   * desk's own row. False while the read has not landed, when it failed and when it answered no row.
   */
  onDesk: boolean
  /** Why the list does not hold the job, when the database said. */
  whyOff?: LienRetainageWhyOff | null
  /** The window was opened from the desk's own Retainage row. A mailed notice keeps its desk door only then. */
  fromDeskRow: boolean
  /** The person may change the job's contract facts (the office) and the opener can open Edit Job. */
  canEditJob: boolean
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
  const deskDoor: LienRetainageTabDoor = { key: 'desk', label: LIEN_RETAINAGE_TAB_DESK_DOOR, primary: true }
  // The desk door is drawn only while the desk's list holds the job: on any other job it led in a circle (finding 873).
  const desk: LienRetainageTabDoor[] = input.canOpenDesk && input.onDesk ? [deskDoor] : []
  const editJob = (key: 'contract_end' | 'held' | 'gc', label: string): LienRetainageTabDoor[] => (input.canEditJob ? [{ key, label, primary: true }] : [])
  // With no GC over the job Edit Job has no row for the day or the retainage, so the one door adds the GC first.
  const gcDoor = editJob('gc', LIEN_RETAINAGE_TAB_GC_DOOR)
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
      // A mailed notice leaves the desk's list after its 30 days, so the desk door stands only from the desk's own row.
      doors: [...(mailed.hasPage ? [{ key: 'page' as const, label: LIEN_RETAINAGE_TAB_PAGE_DOOR, primary: true }] : []), ...(input.canOpenDesk && input.fromDeskRow ? [{ ...deskDoor, primary: !mailed.hasPage }] : [])],
      note: '',
    }
  }
  if (!ended || !deadline) {
    return {
      state: 'none',
      standing: LIEN_RETAINAGE_TAB_NONE,
      lines: [],
      next: input.hasGc ? LIEN_RETAINAGE_TAB_NONE_NEXT : LIEN_RETAINAGE_TAB_NO_GC,
      doors: input.hasGc ? editJob('contract_end', LIEN_RETAINAGE_TAB_DAY_DOOR) : gcDoor,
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
      // The desk keeps the job 7 days past its last day. After that the day itself is the one fact left to mend.
      doors: desk.length > 0 ? desk : input.hasGc ? editJob('contract_end', LIEN_RETAINAGE_TAB_CHANGE_DAY_DOOR) : gcDoor,
      note: '',
    }
  }
  const words = (input.pile && PILE_WORDS[input.pile]) || TO_SEND
  // Still to send, and the desk does not list the job: say the fact that keeps it off, with the door that mends it.
  const off: { next: string; doors: LienRetainageTabDoor[] } | null =
    desk.length > 0
      ? null
      : !input.hasGc
        ? { next: LIEN_RETAINAGE_TAB_NO_GC, doors: gcDoor }
        : !(input.held != null && input.held > 0)
          ? { next: LIEN_RETAINAGE_TAB_NO_HELD, doors: editJob('held', LIEN_RETAINAGE_TAB_HELD_DOOR) }
          : input.whyOff === 'uncollectible'
            ? { next: LIEN_RETAINAGE_TAB_UNCOLLECTIBLE, doors: [] }
            : { next: words.next, doors: [] }
  return {
    state: 'to_send',
    standing: words.standing,
    lines: [
      ...dayLines,
      ...(left != null ? [{ key: 'left', label: 'Days left', value: left === 0 ? 'today is the last day' : daysCount(left) }] : []),
      ...heldLine,
      ...(input.goesTo ? [{ key: 'to', label: 'Goes to', value: input.goesTo }] : []),
    ],
    next: off ? off.next : words.next,
    doors: off ? off.doors : desk,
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

/** One row of `lien_retainage_standing`, as the read answers it. */
type StandingRow = { on_desk?: boolean | null; why_off?: string | null }
const WHY_OFF: ReadonlyArray<LienRetainageWhyOff> = ['no_gc', 'no_retainage', 'uncollectible', 'past_window', 'not_listed']

/**
 * Whether the desk's Retainage list holds the job, for the tab's desk door (finding 873). Opened from the desk's own
 * row the window knows without asking. Otherwise the answer is the database's for this one job, and anything short of
 * a row that says yes is no: the read not landed, a read that failed, no row for a person outside the office.
 */
export function retainageDeskStanding(
  fromDeskRow: boolean,
  row: StandingRow | null | undefined,
  /**
   * The desk leaves this job out for this viewer whatever the database says of it (finding 1002): a ZZ test job, for
   * everyone but a dev who switched them on. The database's yes knows nothing of that switch, so the door it drew led
   * to a desk that sent the viewer back to the window.
   */
  deskHidesJob = false,
): { onDesk: boolean; whyOff: LienRetainageWhyOff | null } {
  if (fromDeskRow) return { onDesk: true, whyOff: null }
  if (deskHidesJob) return { onDesk: false, whyOff: null }
  if (!row) return { onDesk: false, whyOff: null }
  if (row.on_desk === true) return { onDesk: true, whyOff: null }
  const why = WHY_OFF.find((w) => w === row.why_off) ?? null
  return { onDesk: false, whyOff: why }
}
