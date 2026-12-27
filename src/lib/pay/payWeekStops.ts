/**
 * The pay week as four stops (punch list #524, way 2): Hours, Pay reports, Pay, Bank. On a phone People → Pay →
 * Payroll opens on them. Each stop says where the week stands and offers its one next press, and every press opens
 * a window or a screen the app already has: the approvals queue, the *Generate pay reports?* confirm, the Record
 * payment window, Tally. Nothing here writes, and nothing here prices: the people still owed a report are
 * `peopleMissingPayReports`' own answer, the one the Draft Payroll window's **Generate N reports** counts, so the
 * stop and the window can never name two numbers. Pure.
 *
 * The stops are an order, never a lock (`CLAUDE.md` → *Do what is ready, never all or nothing*). Hours that wait
 * on approval hold only the people they belong to: the rest still get their reports, the held are named with the
 * reason, and their door is the Hours stop's own press.
 */
import { countedLabel, pluralNoun } from '../batchWords'
import { formatPayWeekLabel, type PayWeek } from '../payWeekAnchor'
import { formatCurrency } from '../format'
import { val } from '../valuesInPlace'
import { bulkPayReportWords, type PayReportFailure } from './bulkPayReports'
import { rowHasPayDue } from './draftPayrollBars'
import { payWeekNumberWord } from './payPeriodShortLabel'
import { payRunRowStateWords, type PayRunReportFigures, type PayRunState } from './payRunReport'

export type PayWeekStopKey = 'hours' | 'reports' | 'pay' | 'bank'

/**
 * How a stop stands: `done` wears the tick, `now` is the first stop with something left, `held` is that stop when
 * what is left waits on someone, `later` comes after it, and `reading` is a stop whose rows are not read yet.
 */
export type PayWeekStopState = 'done' | 'now' | 'held' | 'later' | 'reading'

/** The presses a stop can offer. Each opens something that exists: nothing new records pay. */
export type PayWeekPressKey = 'approvals' | 'generate' | 'draft' | 'tally'

export type PayWeekPress = {
  key: PayWeekPressKey
  label: string
  /** The press cannot be pressed now. The stop's lines say why. */
  dead: boolean
  /** `main` is the stop's one next press, `quiet` a second door beside it. */
  weight: 'main' | 'quiet'
}

export type PayWeekStop = {
  key: PayWeekStopKey
  /** 1 to 4, the order of the week. */
  number: number
  title: string
  state: PayWeekStopState
  /** Where the stop stands, its values marked with `val`. */
  line: string
  /** A second line under it: the reason for a hold, or what the stop waits on. */
  note: string | null
  presses: PayWeekPress[]
}

/** One person of the roster for the week, priced the way the Draft Payroll window prices its rows. */
export type PayWeekPerson = {
  person: string
  hours: number
  /** The live estimate from the hours. Zero for someone with nothing due. */
  estGross: number
}

/** One pay report whose period touches the week, with the figures the Pay run reads. */
export type PayWeekReport = {
  id: string
  person: string
  hours: number
  figures: Pick<PayRunReportFigures, 'net' | 'paid' | 'remaining' | 'state' | 'delay'>
}

export type PayWeekStopsInput = {
  week: PayWeek
  /** The pay roster in display order. */
  people: ReadonlyArray<PayWeekPerson>
  /** The people with pay due and no report: `peopleMissingPayReports`' answer for the week. */
  missing: ReadonlyArray<string>
  reports: ReadonlyArray<PayWeekReport>
  /** The week's hours are read. Until then nobody can be counted. */
  hoursRead: boolean
  /** The sessions that wait on approval, by pay name. Null while they are being counted, or when the count failed. */
  pending: { count: number; byPerson: Readonly<Record<string, number>> } | null
  /** Why the count failed, in the reader's words, or null. */
  pendingError: string | null
  /** A run of **Generate N reports** is under way. */
  generating: boolean
  /** The last run's reports that did not generate for this week, each with its reason. */
  failures: ReadonlyArray<PayReportFailure>
  /** The login may open Hours. Everyone with Payroll may today. */
  canOpenHours: boolean
}

/** One person on the Pay stop: who, what is left and the press the row needs. */
export type PayWeekPayRow = {
  id: string
  person: string
  hours: number
  /** What is left on an open report, the net on a paid one. */
  amount: number
  state: PayRunState
  /** *Unpaid · 5d*, *Partial*, *Paid*: the Pay run row's own word. */
  stateWords: string
  /** **Record payment** opens for this row. A paid report has nothing left to record. */
  canRecord: boolean
}

export type PayWeekStops = {
  head: {
    /** *Pay week Dec 20–26*. */
    title: string
    /** *w52*, or '' when the day cannot be read. */
    weekWord: string
    /** People with pay due this week: a report, hours or an estimate. */
    people: number
    /** Every report's net, and the estimate of those with no report yet. */
    total: number
    /** Part of the total is an estimate, since someone has no report yet. */
    estimated: boolean
  }
  stops: PayWeekStop[]
  /** Who **Generate N reports** makes a report for: the missing people whose hours are all approved. */
  ready: string[]
  /** Who it leaves, in roster order: their hours wait on approval. */
  held: string[]
  /** The held people's line under the press, or null when nobody is held. */
  heldLine: string | null
  /** The head over the reports that did not generate, or null when every one took. */
  failuresHead: string | null
  payRows: PayWeekPayRow[]
}

export const PAY_WEEK_STOP_TITLE: Record<PayWeekStopKey, string> = { hours: 'Hours', reports: 'Pay reports', pay: 'Pay', bank: 'Bank' }

/** The press that leaves the stops for the Pay run's whole list, and the one that comes back. */
export const PAY_WEEK_WORDS = {
  allReports: 'All pay reports',
  back: 'Pay week',
  record: 'Record payment',
  tally: 'Open Tally',
  tryAgain: 'Try again',
  trying: 'Trying…',
  earlier: 'The week before',
  later: 'The week after',
} as const

const round2 = (n: number): number => Math.round(n * 100) / 100
const count = (n: number): string => val('count', String(n))
const people = (n: number): string => `${count(n)} ${n === 1 ? 'person' : 'people'}`

/** *Ana Sample*, *Ana Sample and Ben Sample*, *Ana Sample, Ben Sample and Cruz Sample*, each a value. */
function nameList(names: ReadonlyArray<string>): string {
  const marked = names.map((n) => val('person', n))
  if (marked.length <= 1) return marked.join('')
  return `${marked.slice(0, -1).join(', ')} and ${marked[marked.length - 1]}`
}

/** *Draft payroll Dec 20–26*: the Pay run's own press, on the week the stops show. */
export function payWeekDraftPressWords(week: PayWeek): string {
  return `Draft payroll ${formatPayWeekLabel(week)}`
}

/** The held people's line: who stays, and why. Their door is the Hours stop's press. */
export function payWeekHeldLine(held: ReadonlyArray<string>): string | null {
  if (held.length === 0) return null
  return `Held: ${nameList(held)}. Hours wait on approval.`
}

function hoursStop(input: PayWeekStopsInput, totalHours: number): Omit<PayWeekStop, 'state' | 'number'> & { left: boolean; waits: boolean } {
  const base = { key: 'hours' as const, title: PAY_WEEK_STOP_TITLE.hours }
  const door = (label: string, weight: PayWeekPress['weight']): PayWeekPress[] => (input.canOpenHours ? [{ key: 'approvals', label, dead: false, weight }] : [])
  if (input.pendingError) {
    return { ...base, line: 'The hours that wait could not be counted.', note: input.pendingError, presses: door('Open approvals', 'main'), left: true, waits: true }
  }
  if (!input.pending) return { ...base, line: 'Counting the hours that wait.', note: null, presses: [], left: false, waits: false }
  const n = input.pending.count
  if (n > 0) {
    const who = Object.values(input.pending.byPerson).filter((c) => c > 0).length
    const line = who > 0 ? `${count(n)} ${pluralNoun('session', n)} ${n === 1 ? 'waits' : 'wait'} on approval for ${people(who)}.` : `${count(n)} ${pluralNoun('session', n)} ${n === 1 ? 'waits' : 'wait'} on approval.`
    return { ...base, line, note: 'Unapproved time is not paid.', presses: door(countedLabel('Open', n, 'approval'), 'main'), left: true, waits: true }
  }
  if (totalHours > 0.004) return { ...base, line: `${val('hours', `${totalHours.toFixed(2)} h`)} approved.`, note: null, presses: [], left: false, waits: false }
  return { ...base, line: 'Nothing waiting on approval.', note: null, presses: [], left: false, waits: false }
}

/**
 * The four stops for one pay week. `ready` is the list the Generate press hands to the confirm that exists, and
 * `payRows` the people of the Pay stop, open reports first in the order given.
 */
export function payWeekStops(input: PayWeekStopsInput): PayWeekStops {
  const { week, reports, missing } = input
  // People with pay due this week, the Draft Payroll window's own rule: a report, hours or an estimate.
  const dueNames = new Set(reports.map((r) => r.person))
  for (const p of input.people) if (rowHasPayDue({ report: null, hours: p.hours, estGross: p.estGross })) dueNames.add(p.person)
  const totalHours = round2(input.people.reduce((s, p) => s + p.hours, 0))
  const estOf = new Map(input.people.map((p) => [p.person, p.estGross] as const))
  const estimate = missing.reduce((s, name) => s + (estOf.get(name) ?? 0), 0)
  const total = round2(reports.reduce((s, r) => s + r.figures.net, 0) + estimate)

  // Who the Generate press takes and who it leaves. With the count unknown nobody can be called ready.
  const byPerson = input.pending?.byPerson ?? {}
  const held = input.pending ? missing.filter((name) => (byPerson[name] ?? 0) > 0) : []
  const ready = input.pending ? missing.filter((name) => !((byPerson[name] ?? 0) > 0)) : []

  const hours = hoursStop(input, totalHours)

  // ---- Pay reports
  const draft: PayWeekPress = { key: 'draft', label: payWeekDraftPressWords(week), dead: false, weight: 'quiet' }
  let reportsStop: Omit<PayWeekStop, 'state' | 'number'> & { left: boolean }
  const reportsBase = { key: 'reports' as const, title: PAY_WEEK_STOP_TITLE.reports }
  if (!input.hoursRead) {
    reportsStop = { ...reportsBase, line: 'Reading the hours of the week.', note: null, presses: [], left: false }
  } else if (input.generating) {
    reportsStop = { ...reportsBase, line: 'Making the reports.', note: 'This takes a moment for each person.', presses: [{ key: 'generate', label: countedLabel('Generate', 0, 'report'), dead: true, weight: 'main' }], left: true }
  } else if (missing.length > 0) {
    const line = `${people(missing.length)} ${missing.length === 1 ? 'has' : 'have'} hours and no report.`
    if (!input.pending) {
      // The hours that wait are not counted, so the stop cannot say who is ready. The window that can is one press away.
      reportsStop = { ...reportsBase, line, note: null, presses: [{ ...draft, weight: 'main' }], left: true }
    } else {
      const generate: PayWeekPress = { key: 'generate', label: countedLabel('Generate', ready.length, 'report'), dead: ready.length === 0, weight: 'main' }
      const note = ready.length === 0 ? 'Nothing is ready to generate. Approve the hours first.' : held.length > 0 ? `${people(ready.length)} ${ready.length === 1 ? 'is' : 'are'} ready now.` : null
      reportsStop = { ...reportsBase, line, note, presses: [generate, draft], left: true }
    }
  } else if (reports.length > 0) {
    reportsStop = { ...reportsBase, line: `${count(reports.length)} ${pluralNoun('report', reports.length)} made.`, note: null, presses: [draft], left: false }
  } else {
    reportsStop = { ...reportsBase, line: 'Nothing waiting on a report.', note: null, presses: [draft], left: false }
  }

  // ---- Pay
  const open = reports.filter((r) => r.figures.state !== 'paid')
  const paidCount = reports.length - open.length
  const toSend = round2(open.reduce((s, r) => s + r.figures.remaining, 0))
  const payBase = { key: 'pay' as const, title: PAY_WEEK_STOP_TITLE.pay, presses: [] as PayWeekPress[] }
  let payStop: Omit<PayWeekStop, 'state' | 'number'> & { left: boolean }
  if (reports.length === 0) {
    payStop = { ...payBase, line: missing.length > 0 ? 'The reports come first.' : 'Nothing waiting on payment.', note: null, left: false }
  } else if (open.length === 0) {
    payStop = { ...payBase, line: `${count(paidCount)} of ${count(reports.length)} paid.`, note: null, left: false }
  } else {
    payStop = { ...payBase, line: `${count(paidCount)} of ${count(reports.length)} paid.`, note: `${val('money', `$${formatCurrency(toSend)}`)} to send.`, left: true }
  }
  const payRows: PayWeekPayRow[] = [...open, ...reports.filter((r) => r.figures.state === 'paid')].map((r) => ({
    id: r.id,
    person: r.person,
    hours: r.hours,
    amount: r.figures.state === 'paid' ? r.figures.net : r.figures.remaining,
    state: r.figures.state,
    stateWords: payRunRowStateWords(r.figures),
    canRecord: r.figures.state !== 'paid',
  }))

  // ---- Bank. The app does not count bank lines here: Tally does, and they come in after the money is sent.
  const anySent = reports.some((r) => r.figures.paid > 0)
  const bankStop: Omit<PayWeekStop, 'state' | 'number'> & { left: boolean } = {
    key: 'bank',
    title: PAY_WEEK_STOP_TITLE.bank,
    line: 'Mark the payroll lines on Tally.',
    note: anySent ? 'A bank line comes in a day or two after the money is sent.' : 'This comes after the money is sent.',
    presses: anySent ? [{ key: 'tally', label: PAY_WEEK_WORDS.tally, dead: false, weight: 'main' }] : [],
    left: anySent,
  }

  // The first stop with something left is the one the week is on. A stop past it keeps its press all the same.
  const drafts = [hours, reportsStop, payStop, bankStop]
  const nowIndex = drafts.findIndex((s) => s.left)
  const reading = [!input.pending && !input.pendingError, !input.hoursRead, false, false]
  // A stop with nothing left wears the tick once the week has something behind it: hours, or a report.
  const behind = [totalHours > 0.004 || reports.length > 0, reports.length > 0, reports.length > 0, false]
  const stops: PayWeekStop[] = drafts.map((d, i) => {
    let state: PayWeekStopState = 'later'
    if (reading[i]) state = 'reading'
    else if (d.left && i === nowIndex) state = i === 0 && hours.waits ? 'held' : 'now'
    else if (!d.left && behind[i]) state = 'done'
    // The door to Tally is the week's main press only once the week is on Bank. Before that it is a second door.
    const presses = d.presses.map((press) => (press.key === 'tally' && state !== 'now' ? { ...press, weight: 'quiet' as const } : press))
    return { key: d.key, number: i + 1, title: d.title, state, line: d.line, note: d.note, presses }
  })

  return {
    head: {
      title: `Pay week ${formatPayWeekLabel(week)}`,
      weekWord: payWeekNumberWord(week.start),
      people: dueNames.size,
      total,
      estimated: missing.length > 0 && estimate > 0.004,
    },
    stops,
    ready,
    held,
    heldLine: payWeekHeldLine(held),
    failuresHead: input.failures.length > 0 ? bulkPayReportWords(0, input.failures.length).head : null,
    payRows,
  }
}
