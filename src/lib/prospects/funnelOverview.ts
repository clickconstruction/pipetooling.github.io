/**
 * Prospects → Overview (punch list #450): the page a person lands on, drawn as three funnels. Jobs is work we could
 * win, and People holds Hires and Subs. Each funnel is the same four steps in the owner's words, Identify, Decide,
 * Contact and Ours, each with its count, what it is for, and the press that opens it.
 *
 * Pure. `funnelOverviewIo.ts` reads the rows and this says what the page draws: what a step counts, the words when a
 * step is empty or closed to the viewer, the ratio on the slope between two steps, and the one step that most needs a
 * person. A value inside a sentence is marked with `val`, so the screen draws it apart from its words.
 */
import { emptyWords, type EmptyWords } from '../emptyWords'
import { BANDS, BAND_WORDS, type BandCounts } from '../research/permitBand'
import { isZzTestName } from '../jobs/zzTestJobSweep'
import { val } from '../valuesInPlace'
import { STEP_HOMES } from './funnelPlace'
import { waitingOnUs } from './threadDoor'
import { calendarYmdInAppTzFromIso, formatWorkDateYmdMonthDayShort } from '../../utils/dateUtils'

export type FunnelKey = 'jobs' | 'hires' | 'subs'
export type StepKey = 'identify' | 'decide' | 'contact' | 'ours'

/** The steps in order, in the owner's words. */
export const OVERVIEW_STEPS: readonly StepKey[] = ['identify', 'decide', 'contact', 'ours']
export const STEP_NAMES: Record<StepKey, string> = { identify: 'Identify', decide: 'Decide', contact: 'Contact', ours: 'Ours' }

/** The page's one line under its tabs. */
export const OVERVIEW_INTRO = 'Prospects turns work we could win and people we could bring on into ours. Each row narrows. Press a box to work that step.'

/** Which doors of Prospects the viewer holds. A step behind a closed door is drawn as words, never as a dead press. */
export type OverviewDoors = {
  /** The calling deck's three lanes (`canAccessFollowUp`). */
  deck: boolean
  /** The Permits tab (`canResearch`). */
  permits: boolean
  /** The Hiring board, by the switch or by a shared column (`canOpenHiring`). */
  hiring: boolean
  /** The Hiring switch itself: a shared column opens Screen, Interview and Try-out, never Hire. */
  hiringWhole: boolean
  /** The State roll (`canReadRoll`). */
  roll: boolean
  /** The calling report (`canAccessActivityTab`). */
  report: boolean
}

// ---------- What was read ----------

export type PermitCounts = { onFile: number; waiting: number; oldestWaitingYmd: string | null; skimmed: number; investigating: number; pursuing: number }
/** `onMessages` is how many of the lane's people wait on us on their Messages thread; null when the threads could not be read. */
export type DeckCounts = { toCall: number; answeredBefore: number; landed: number; lastCallIso: string | null; onMessages: number | null }
export type SubsCounts = { listed: number; ranked: number; called: number; answered: number; landed: number; bench: number | null; lastCallIso: string | null; onMessages: number | null }
export type WeekCounts = { calls: number; answered: number; landed: number }
export type RollCounts = { licensed: number; journeymen: number }
export type HiringCounts = { screen: number; interview: number; tryout: number; hired: number; byRole: Array<{ name: string; n: number }>; lastAddedIso: string | null }

/** Everything the page read. A part is null when the viewer's doors do not open it. */
export type OverviewCounts = {
  permits: PermitCounts | null
  /** The skim's wait by band, every city summed (punch list #464). Null or absent until it is read, and when it cannot be. */
  bands?: BandCounts | null
  deck: DeckCounts | null
  subs: SubsCounts | null
  week: WeekCounts | null
  roll: RollCounts | null
  hiring: HiringCounts | null
}

// ---------- The folds ----------

export type ProspectLite = { id: string; kind: string; prospect_fit_status: string | null; company_name: string | null; priority: number | null }
export type CallLite = { prospect_id: string; interaction_type: string; created_at: string | null }
export type ThreadLite = { prospect_id: string | null; state: string }

const LEFT_THE_DECK = new Set(['not_a_fit', 'cant_reach', 'converted'])
const newest = (a: string | null, b: string | null): string | null => (a && b ? (a > b ? a : b) : (a ?? b))

/**
 * The deck's rows and its calls as the Jobs and Subs counts and the week's line. `hideZz` leaves a dev's ZZ rows
 * out, as the deck does for every role but dev. `rankedIds` are the companies pinned on the Subs Board.
 */
export function foldDeckCounts(
  prospects: readonly ProspectLite[],
  calls: readonly CallLite[],
  rankedIds: ReadonlySet<string>,
  bench: number | null,
  opts: { hideZz: boolean; weekStartMs: number; threads?: readonly ThreadLite[] | null },
): { deck: DeckCounts; subs: SubsCounts; week: WeekCounts } {
  const rows = opts.hideZz ? prospects.filter((p) => !isZzTestName(p.company_name)) : prospects
  const kindOf = new Map(rows.map((p) => [p.id, p.kind]))
  const called = new Set<string>()
  const answered = new Set<string>()
  let lastJobsCall: string | null = null
  let lastSubsCall: string | null = null
  const week: WeekCounts = { calls: 0, answered: 0, landed: 0 }
  for (const c of calls) {
    const kind = kindOf.get(c.prospect_id)
    if (!kind) continue
    const inWeek = !!c.created_at && Date.parse(c.created_at) >= opts.weekStartMs
    if (c.interaction_type === 'converted') {
      if (inWeek) week.landed += 1
      continue
    }
    if (c.interaction_type !== 'answered' && c.interaction_type !== 'didnt_answer') continue
    called.add(c.prospect_id)
    if (c.interaction_type === 'answered') answered.add(c.prospect_id)
    if (inWeek) {
      week.calls += 1
      if (c.interaction_type === 'answered') week.answered += 1
    }
    if (kind === 'sub') lastSubsCall = newest(lastSubsCall, c.created_at)
    else lastJobsCall = newest(lastJobsCall, c.created_at)
  }
  const jobs = rows.filter((p) => p.kind !== 'sub')
  const onDeck = jobs.filter((p) => !LEFT_THE_DECK.has(p.prospect_fit_status ?? ''))
  const subs = rows.filter((p) => p.kind === 'sub')
  const subsLive = subs.filter((p) => !LEFT_THE_DECK.has(p.prospect_fit_status ?? ''))
  const threads = opts.threads ?? null
  const onMessages = (wantSubs: boolean): number | null => (threads ? waitingOnUs(threads, (id) => kindOf.has(id) && (kindOf.get(id) === 'sub') === wantSubs) : null)
  return {
    deck: {
      toCall: onDeck.length,
      answeredBefore: onDeck.filter((p) => answered.has(p.id)).length,
      landed: jobs.filter((p) => p.prospect_fit_status === 'converted').length,
      lastCallIso: lastJobsCall,
      onMessages: onMessages(false),
    },
    subs: {
      listed: subsLive.length,
      ranked: subsLive.filter((p) => rankedIds.has(p.id) || p.priority != null).length,
      called: subsLive.filter((p) => called.has(p.id)).length,
      answered: subsLive.filter((p) => answered.has(p.id)).length,
      landed: subs.filter((p) => p.prospect_fit_status === 'converted').length,
      bench,
      lastCallIso: lastSubsCall,
      onMessages: onMessages(true),
    },
    week,
  }
}

export type CandidateLite = { status: string; role_id: string | null; created_at: string | null }

/** The Hiring board's rows as its four counts, with the three roles that hold the most candidates on Screen. */
export function foldHiringCounts(candidates: readonly CandidateLite[], roles: ReadonlyArray<{ id: string; name: string }>): HiringCounts {
  const nameOf = new Map(roles.map((r) => [r.id, r.name]))
  const perRole = new Map<string, number>()
  let screen = 0
  let interview = 0
  let tryout = 0
  let hired = 0
  let lastAddedIso: string | null = null
  for (const c of candidates) {
    lastAddedIso = newest(lastAddedIso, c.created_at)
    if (c.status === 'calling') interview += 1
    else if (c.status === 'trial') tryout += 1
    else if (c.status === 'hired') hired += 1
    else if (c.status !== 'passed') {
      screen += 1
      const name = (c.role_id && nameOf.get(c.role_id)) || 'Unsorted'
      perRole.set(name, (perRole.get(name) ?? 0) + 1)
    }
  }
  const byRole = [...perRole.entries()]
    .map(([name, n]) => ({ name, n }))
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
    .slice(0, 3)
  return { screen, interview, tryout, hired, byRole, lastAddedIso }
}

/** The per-city reads of the permit count and the skim's wait, summed. */
export function sumPermitCounts(
  cities: ReadonlyArray<{ arrived: number; skimmed: number; kept: number; pursuing: number; waiting: number; oldestOn: string | null }>,
): PermitCounts {
  const out: PermitCounts = { onFile: 0, waiting: 0, oldestWaitingYmd: null, skimmed: 0, investigating: 0, pursuing: 0 }
  for (const c of cities) {
    out.onFile += c.arrived
    out.skimmed += c.skimmed
    out.investigating += c.kept
    out.pursuing += c.pursuing
    out.waiting += c.waiting
    if (c.waiting > 0 && c.oldestOn && (!out.oldestWaitingYmd || c.oldestOn < out.oldestWaitingYmd)) out.oldestWaitingYmd = c.oldestOn
  }
  return out
}

// ---------- The ratio and the band ----------

const whole = (n: number): string => Math.round(n).toLocaleString('en-US')

export type ThroughRatio = { kind: 'ratio'; text: string } | { kind: 'none'; text: string }

/**
 * How many go in for each one that comes through, for the slope between two steps: 5,000 and 20 read `250:1`
 * (the owner, 2026-11-28). *none yet* where the next step holds nothing. Null where this step holds nothing, or
 * where the next one holds more, since those rows did not come through this step.
 */
export function throughRatio(from: number, to: number): ThroughRatio | null {
  if (from <= 0 || to > from) return null
  if (to <= 0) return { kind: 'none', text: 'none yet' }
  const r = from / to
  return { kind: 'ratio', text: `${r >= 10 ? whole(r) : String(Math.round(r * 10) / 10)}:1` }
}

/** How tall a step's block of the band is, 0 to 1. A log scale, so thousands and one can sit in one band. */
export function bandShare(count: number, max: number): number {
  if (count <= 0 || max <= 0) return 0
  return Math.log(count + 1) / Math.log(max + 1)
}

// ---------- What the page draws ----------

export type OverviewPress = { label: string; to: string }

/** Which read a step's count comes from, so the screen can say that part is still being read. */
export type OverviewPart = 'permits' | 'deck' | 'roll' | 'hiring'

export type OverviewStep = {
  key: StepKey
  part: OverviewPart
  /** False when the viewer's doors do not open this step: `closedWords` is drawn, with no count and no press. */
  open: boolean
  closedWords: string
  count: number
  /** The words after the count. */
  unit: string
  /** What the step is for. */
  line: string
  /** The words when the step holds nothing, in place of `line`. */
  empty: EmptyWords | null
  facts: Array<{ value: string; words: string }>
  press: OverviewPress | null
  /** Quieter presses under the facts: the Identify box opens the sheet the three counts are read against, and Builders, who is building (punch list #465). */
  also?: readonly OverviewPress[]
  /** The step's own address, which the step row over a funnel's tabs opens. */
  home: string
  /** What carries a row to the next step. */
  then: string | null
  /** True when no press carries a row on yet. */
  thenGap: boolean
}

export type OverviewFunnel = {
  key: FunnelKey
  name: string
  sub: string
  steps: OverviewStep[]
  /** The one step that most needs a person, as a marked sentence, with the step it names. */
  next: { step: StepKey; words: string } | null
  /** When the funnel was last worked. Stale after 30 days. */
  alive: { words: string; day: string; stale: boolean } | null
}

export type OverviewPage = {
  buckets: Array<{ heading: string; funnels: OverviewFunnel[] }>
  week: WeekCounts | null
  report: OverviewPress | null
  /** A line for a viewer who holds only part of the page. */
  hint: string | null
}

const n = (count: number): string => count.toLocaleString('en-US')
const s = (count: number, one: string, many: string): string => (count === 1 ? one : many)
const STALE_AFTER_MS = 30 * 86_400_000

function aliveLine(words: string, iso: string | null, nowMs: number): OverviewFunnel['alive'] {
  if (!iso) return null
  const ymd = calendarYmdInAppTzFromIso(iso)
  if (!ymd) return null
  return { words, day: formatWorkDateYmdMonthDayShort(ymd), stale: nowMs - Date.parse(iso) > STALE_AFTER_MS }
}

/** A Contact step's line for the people who wait on us on their Messages thread. Nothing when the threads were not read. */
const onMessagesFact = (count: number | null): OverviewStep['facts'] => (count == null ? [] : [{ value: n(count), words: s(count, 'waits on us in Messages', 'wait on us in Messages') }])

type StepDraft = Partial<OverviewStep> & Pick<OverviewStep, 'key' | 'count' | 'unit' | 'line'>
const step = (funnel: FunnelKey, part: OverviewPart, open: boolean, closedWords: string, d: StepDraft): OverviewStep => ({
  part,
  home: STEP_HOMES[funnel][d.key],
  open,
  closedWords,
  empty: null,
  facts: [],
  press: null,
  then: null,
  thenGap: false,
  ...d,
})

/** The addresses the presses open. They are today's tabs, so each is an address the page already serves. */
export const OVERVIEW_DOORS = {
  skim: '/prospects?tab=permits',
  /** The skim with the sheet of what we want open over it (punch list #464, step 2). */
  sheet: '/prospects?tab=permits&sheet=1',
  /** Builders: every company on the permits, each a press from its page (punch list #465, step 2). */
  builders: '/prospects?tab=permits&view=builders',
  deck: '/prospects?tab=follow-up',
  convert: '/prospects?tab=convert',
  roll: '/prospects?tab=roll&roll=everyone',
  screen: '/prospects?tab=team&stage=screen',
  interview: '/prospects?tab=team&stage=interview',
  hire: '/prospects?tab=team&stage=hire',
  subsList: '/prospects?tab=prospect-list&kind=subs',
  subsBoard: '/prospects?tab=board&kind=subs',
  subsDeck: '/prospects?tab=follow-up&kind=subs',
  bench: '/gc?view=partners',
  report: '/prospects?tab=activity',
} as const

/**
 * What the Identify box says under its count (punch list #464, step 1): the three bands of what waits on the
 * skim, in the skim's own names, where it said one count. The three are drawn only when they add up to the
 * count that waits. Until the bands are read, and when the two reads were taken a moment apart and disagree,
 * the box says the one count it always said.
 */
export function identifyFacts(waiting: number, bands: BandCounts | null): OverviewStep['facts'] {
  if (bands && waiting > 0 && bands.want + bands.acceptable + bands.not_fit === waiting) return BANDS.map((b) => ({ value: n(bands[b]), words: BAND_WORDS[b] }))
  return [{ value: n(waiting), words: s(waiting, 'waits on the skim', 'wait on the skim') }]
}

function jobsFunnel(c: OverviewCounts, doors: OverviewDoors, nowMs: number): OverviewFunnel {
  const p = c.permits
  const d = c.deck
  const steps: OverviewStep[] = [
    step('jobs', 'permits', doors.permits, 'The office and the estimators skim the permits.', {
      key: 'identify',
      count: p?.onFile ?? 0,
      unit: s(p?.onFile ?? 0, 'permit on file', 'permits on file'),
      line: 'The cities send their building permits. Pick the ones worth a look.',
      empty: p && p.onFile === 0 ? emptyWords({ kind: 'data', noun: 'permits on file', page: { label: 'Permits', tail: 'reads the cities each morning.' } }) : null,
      facts: p ? identifyFacts(p.waiting, c.bands ?? null) : [],
      press: { label: 'Skim permits', to: OVERVIEW_DOORS.skim },
      also: [
        { label: 'What we want', to: OVERVIEW_DOORS.sheet },
        { label: 'See who is building', to: OVERVIEW_DOORS.builders },
      ],
      then: `Then: Investigate keeps one. ${val('n', n(p?.skimmed ?? 0))} skimmed so far.`,
    }),
    step('jobs', 'permits', doors.permits, 'The office and the estimators decide on the permits kept.', {
      key: 'decide',
      count: p?.investigating ?? 0,
      unit: 'being looked at',
      line: 'The permits we kept. Go after the builder, or pass.',
      empty: p && p.investigating === 0 ? emptyWords({ kind: 'data', noun: 'permits under Investigating', page: { label: 'The skim', tail: 'keeps one with Investigate.' } }) : null,
      facts: p ? [{ value: n(p.pursuing), words: 'marked Pursue' }] : [],
      press: p && p.investigating > 0 ? { label: 'Open Investigating', to: STEP_HOMES.jobs.decide } : { label: 'Skim permits', to: OVERVIEW_DOORS.skim },
      then: 'Then: Pursue puts the builder on the calling deck.',
    }),
    step('jobs', 'deck', doors.deck, 'The office calls the builders you pursue.', {
      key: 'contact',
      count: d?.toCall ?? 0,
      unit: 'to call',
      line: 'Call them. Log how it went. Call again.',
      empty: d && d.toCall === 0 ? emptyWords({ kind: 'make', noun: 'prospects on the deck', control: 'New Prospect' }) : null,
      facts: d ? [{ value: n(d.answeredBefore), words: 'answered before' }, ...onMessagesFact(d.onMessages)] : [],
      press: { label: 'Call the deck', to: OVERVIEW_DOORS.deck },
      then: 'Then: Converted makes the customer.',
    }),
    step('jobs', 'deck', doors.deck, 'A builder who sends plans becomes a customer.', {
      key: 'ours',
      count: d?.landed ?? 0,
      unit: s(d?.landed ?? 0, 'customer from here', 'customers from here'),
      line: 'They send us plans. They are a customer with a bid.',
      press: { label: 'Make a customer', to: OVERVIEW_DOORS.convert },
    }),
  ]
  let next: OverviewFunnel['next'] = null
  if (p && p.waiting > 0) {
    const since = p.oldestWaitingYmd ? `, the oldest since ${val('day', formatWorkDateYmdMonthDayShort(p.oldestWaitingYmd))}` : ''
    next = { step: 'identify', words: `Next: skim. ${val('n', n(p.waiting))} ${s(p.waiting, 'permit waits', 'permits wait')}${since}.` }
  } else if (p && p.investigating > 0) {
    next = { step: 'decide', words: `Next: decide. ${val('n', n(p.investigating))} ${s(p.investigating, 'permit waits', 'permits wait')} under Investigating.` }
  } else if (d && d.toCall > 0) {
    next = { step: 'contact', words: `Next: call. ${val('n', n(d.toCall))} ${s(d.toCall, 'waits', 'wait')} on the deck.` }
  }
  return { key: 'jobs', name: 'Jobs', sub: 'Work we could win', steps, next, alive: doors.deck ? aliveLine('Last call', d?.lastCallIso ?? null, nowMs) : null }
}

function hiresFunnel(c: OverviewCounts, doors: OverviewDoors, nowMs: number): OverviewFunnel {
  const r = c.roll
  const h = c.hiring
  const talking = (h?.interview ?? 0) + (h?.tryout ?? 0)
  const steps: OverviewStep[] = [
    step('hires', 'roll', doors.roll, 'The State roll opens with the Hiring switch.', {
      key: 'identify',
      count: r?.licensed ?? 0,
      unit: s(r?.licensed ?? 0, 'licensed plumber', 'licensed plumbers'),
      line: 'The state roll for our counties. Find the ones worth a call.',
      facts: r ? [{ value: n(r.journeymen), words: s(r.journeymen, 'journeyman', 'journeymen') }] : [],
      press: { label: 'Open the State roll', to: OVERVIEW_DOORS.roll },
      then: 'Then: Add to Screen puts one on the Hiring board.',
    }),
    step('hires', 'hiring', doors.hiring, 'The Hiring board opens with the Hiring switch.', {
      key: 'decide',
      count: h?.screen ?? 0,
      unit: 'on Screen',
      line: 'Candidates by role. Rank them, advance one, or pass.',
      empty: h && h.screen === 0 ? emptyWords({ kind: 'make', noun: 'candidates on Screen', control: 'Add candidate' }) : null,
      facts: (h?.byRole ?? []).map((role) => ({ value: n(role.n), words: role.name })),
      press: { label: 'Open Screen', to: OVERVIEW_DOORS.screen },
      then: 'Then: Advance moves one to Interview.',
    }),
    step('hires', 'hiring', doors.hiring, 'The Hiring board opens with the Hiring switch.', {
      key: 'contact',
      count: talking,
      unit: 'in Interview or on a Try-out',
      line: 'Call them. Hear them out. Try a helper on a job.',
      empty: h && talking === 0 ? emptyWords({ kind: 'data', noun: 'candidates in Interview', page: { label: 'Screen', tail: 'is where one is advanced.' } }) : null,
      facts: h && talking > 0 ? [{ value: n(h.interview), words: 'in Interview' }, { value: n(h.tryout), words: 'on a Try-out' }] : [],
      press: h && talking === 0 ? { label: 'Open Screen', to: OVERVIEW_DOORS.screen } : { label: 'Open Interview', to: OVERVIEW_DOORS.interview },
      then: 'Then: Hire puts them on the roster.',
    }),
    step('hires', 'hiring', doors.hiring && doors.hiringWhole, 'The office hires from the board.', {
      key: 'ours',
      count: h?.hired ?? 0,
      unit: 'hired',
      line: 'On the roster, with their first-day list.',
      press: { label: 'Open Hire', to: OVERVIEW_DOORS.hire },
    }),
  ]
  let next: OverviewFunnel['next'] = null
  if (h && talking > 0) {
    next = { step: 'contact', words: `Next: talk to them. ${val('n', n(talking))} ${s(talking, 'is', 'are')} in Interview or on a Try-out.` }
  } else if (h && h.screen > 0) {
    next = { step: 'decide', words: `Next: advance a candidate. ${val('n', n(h.screen))} ${s(h.screen, 'waits', 'wait')} on Screen and nobody is in Interview.` }
  } else if (r && r.licensed > 0) {
    next = { step: 'identify', words: 'Next: find people. Screen is empty.' }
  }
  return { key: 'hires', name: 'Hires', sub: 'People we could bring on', steps, next, alive: aliveLine('Last candidate added', h?.lastAddedIso ?? null, nowMs) }
}

function subsFunnel(c: OverviewCounts, nowMs: number): OverviewFunnel {
  const b = c.subs
  const steps: OverviewStep[] = [
    step('subs', 'deck', true, '', {
      key: 'identify',
      count: b?.listed ?? 0,
      unit: s(b?.listed ?? 0, 'trade company', 'trade companies'),
      line: 'Companies by trade. What GC mode needs comes first.',
      empty: b && b.listed === 0 ? emptyWords({ kind: 'data', noun: 'trade companies', page: { label: 'The list by trade', tail: 'adds the first.' } }) : null,
      press: { label: 'Open the list by trade', to: OVERVIEW_DOORS.subsList },
      then: 'Then: a drag on the Board ranks one.',
    }),
    step('subs', 'deck', true, '', {
      key: 'decide',
      count: b?.ranked ?? 0,
      unit: 'ranked',
      line: 'Drag the best of a trade to the top. Pass the rest.',
      empty: b && b.ranked === 0 ? emptyWords({ kind: 'data', noun: 'companies ranked', page: { label: 'The Board', tail: 'ranks one with a drag.' } }) : null,
      press: { label: 'Open the Board', to: OVERVIEW_DOORS.subsBoard },
      then: 'Then: Call the top 3 starts a run.',
    }),
    step('subs', 'deck', true, '', {
      key: 'contact',
      count: b?.called ?? 0,
      unit: 'called',
      line: 'Call them. Ask if we may text. Send the first text.',
      facts: b ? [{ value: n(b.answered), words: 'answered' }, ...onMessagesFact(b.onMessages)] : [],
      press: { label: 'Call the deck', to: OVERVIEW_DOORS.subsDeck },
      then: 'Then: Add to the bench lands them.',
    }),
    step('subs', 'deck', true, '', {
      key: 'ours',
      count: b?.landed ?? 0,
      unit: 'on the bench from here',
      line: 'On Trade partners, ready to quote.',
      facts: b && b.bench != null ? [{ value: n(b.bench), words: 'on the bench in all' }] : [],
      press: b && b.bench != null ? { label: 'Open Trade partners', to: OVERVIEW_DOORS.bench } : null,
    }),
  ]
  let next: OverviewFunnel['next'] = null
  if (b && b.listed === 0) next = { step: 'identify', words: 'Next: add a trade company. The list is empty.' }
  else if (b && b.ranked === 0) next = { step: 'decide', words: `Next: rank. ${val('n', n(b.listed))} ${s(b.listed, 'company waits', 'companies wait')} and none is ranked.` }
  else if (b && b.listed > b.called) next = { step: 'contact', words: `Next: call. ${val('n', n(b.listed - b.called))} ${s(b.listed - b.called, 'company has', 'companies have')} never been called.` }
  return { key: 'subs', name: 'Subs', sub: 'Trade companies for the bench', steps, next, alive: aliveLine('Last call', b?.lastCallIso ?? null, nowMs) }
}

/** The page: the funnels the viewer's doors open, in their buckets, with the week's line and the hint. */
export function buildOverview(counts: OverviewCounts, doors: OverviewDoors, nowMs: number): OverviewPage {
  const buckets: OverviewPage['buckets'] = []
  if (doors.deck || doors.permits) buckets.push({ heading: 'Jobs', funnels: [jobsFunnel(counts, doors, nowMs)] })
  const people: OverviewFunnel[] = []
  if (doors.hiring || doors.roll) people.push(hiresFunnel(counts, doors, nowMs))
  if (doors.deck) people.push(subsFunnel(counts, nowMs))
  if (people.length) buckets.push({ heading: 'People', funnels: people })
  const holdsAll = doors.deck && doors.permits && doors.hiringWhole && doors.roll
  return {
    buckets,
    week: doors.deck ? counts.week : null,
    report: doors.deck && doors.report ? { label: 'Calling report', to: OVERVIEW_DOORS.report } : null,
    hint: holdsAll ? null : 'You see the doors you hold. A dev can open more of Prospects on your desk in People.',
  }
}

/** The press drawn as the main one: the step the Next line names. */
export const isNextStep = (funnel: OverviewFunnel, key: StepKey): boolean => funnel.next?.step === key

/** The week's line as marked words: *0 calls*, *0 answered*, *0 landed*. */
export function weekParts(week: WeekCounts): string[] {
  return [
    `${val('n', n(week.calls))} ${s(week.calls, 'call', 'calls')}`,
    `${val('n', n(week.answered))} answered`,
    `${val('n', n(week.landed))} landed`,
  ]
}
