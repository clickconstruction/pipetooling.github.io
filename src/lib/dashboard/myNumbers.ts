import type { UserRole } from '../../types/userRole'
import { canOpenBids } from '../bids/bidsTabAccess'
import { canOpenGcProjects, canOpenMessages, isOwnerOrDev } from '../gc/access'
import { isStagesOfficeRole } from '../jobs/stagesRoleGates'
import { emptyWords } from '../emptyWords'
import { isSubcontractorLikeRole } from '../subcontractorLikeRole'

/**
 * My numbers (punch list #506): the list. A person puts up to six readings on their Dashboard, under Needs you,
 * each one a number a page of the app already works out. This file is the fixed list and its rules, and it draws
 * nothing: every reading names the page it comes from, the door that page keeps, which way is good and the roles
 * it is suggested for. There is no builder. A reading joins the list here, in a PR, with the page that owns it.
 *
 * The rules, from the card's decisions:
 * - A number a seat may not open is never listed for that seat (`myNumbersFor`). Each `door` is the page's own.
 * - A helper and a sub get no tiles (`canHaveMyNumbers`): the Job Mode card's squares are a crew's numbers.
 * - A person who has never chosen starts on the three suggested for their role (`suggestedMyNumbers`).
 * - Six tiles at most (`MY_NUMBERS_LIMIT`), and a seventh is refused with its reason (`picksAfterAdd`).
 * - A tile is a reading with a direction (`myNumberMove`). A count that needs a press stays in Needs you.
 * - A pile has no earlier value kept, so it draws its size and one grey fact, in neither colour (`kind: 'pile'`).
 *
 * A person's picks need no table of their own: they are rows of `user_dashboard_buttons`, the Dashboard's own
 * picks, under the key `my_number:<key>`. Every other reader of that table skips a key it does not know.
 */

/** Who is looking: the role, and the one per-person flag a door on this list reads. */
export type MyNumbersViewer = {
  role: UserRole | null | undefined
  /** The owner's account is on the pay approval list (`pay_approved_masters`), which opens People's Hours to it. */
  payApproved?: boolean
}

export type MyNumberKey = 'ready-to-bill' | 'jobs-working' | 'answered-within-hour' | 'bids-sent' | 'crew-in-use' | 'field-contribution' | 'milestones-made' | 'done-as-planned'

type MyNumberBase = {
  key: MyNumberKey
  /** The tile's name, and its row on the Change sheet. */
  name: string
  /** One plain sentence for the Change sheet: what the number counts. */
  what: string
  /** The link the tile opens: the page the number comes from, where the same number is drawn. */
  page: string
  /** That page's name, as the app prints it. */
  pageName: string
  /** The page's own door. A viewer it refuses never sees the reading listed. */
  door: (viewer: MyNumbersViewer) => boolean
  /** The roles whose first three this reading is one of, where the role's door opens it. */
  suggestedFor: readonly UserRole[]
}

/** A reading its page works out for a span, set against the span before it. */
export type MyNumberSpan = MyNumberBase & {
  kind: 'span'
  /** The span before, as the tile's second line ends: *down from 48 min last week*. */
  before: string
  /** Which way is the good way, so the tile can say it in green or red. */
  good: 'up' | 'down'
}

/**
 * A pile as it stands now. The app keeps no earlier value for it, so the tile says its size and one grey fact, and
 * never a direction it would have to make up.
 */
export type MyNumberPile = MyNumberBase & { kind: 'pile' }

export type MyNumber = MyNumberSpan | MyNumberPile

/** People's Hours and Utilization, as `usePeopleAccess` opens them: by role, and for the owner by the pay approval list. */
export function opensPeopleHours(viewer: MyNumbersViewer): boolean {
  const { role } = viewer
  if (role === 'dev' || role === 'controller' || role === 'assistant') return true
  return role === 'master_technician' && viewer.payApproved === true
}

/** The Bid Board's Health section, which `Bids.tsx` leaves out for a primary and a superintendent. *Bids sent* is its card *Last 4 weeks*. */
export function opensBidBoardHealth(viewer: MyNumbersViewer): boolean {
  const { role } = viewer
  return role != null && canOpenBids(role) && role !== 'primary' && role !== 'superintendent'
}

/** The list, in the order the tiles and the Change sheet draw it. */
export const MY_NUMBERS: readonly MyNumber[] = [
  {
    key: 'ready-to-bill',
    kind: 'pile',
    name: 'Ready to bill',
    what: 'The dollars of finished work that wait for a bill.',
    page: '/jobs?tab=stages&stagesSection=readyToBill',
    pageName: 'Pipeline',
    door: (v) => isStagesOfficeRole(v.role),
    suggestedFor: ['master_technician', 'dev', 'assistant', 'controller'],
  },
  {
    key: 'jobs-working',
    kind: 'pile',
    name: 'Jobs working',
    what: 'The jobs a crew is working now.',
    page: '/jobs?tab=stages&stagesSection=working',
    pageName: 'Pipeline',
    door: (v) => isStagesOfficeRole(v.role),
    suggestedFor: ['assistant', 'controller'],
  },
  {
    key: 'answered-within-hour',
    kind: 'span',
    name: 'Answered within the hour',
    what: 'The share of messages to the office that one of us answered inside an hour.',
    before: 'last week',
    good: 'up',
    page: '/messages',
    pageName: 'Messages',
    door: (v) => canOpenMessages(v.role),
    suggestedFor: ['assistant', 'controller', 'estimator'],
  },
  // The Bid Board's reading is *Bids sent*, by the person's word (2026-12-10). *Bids won* by send week always reads
  // down, since a bid sent last week has had no time to be won.
  {
    key: 'bids-sent',
    kind: 'span',
    name: 'Bids sent',
    what: 'The bids we sent in the last four weeks, in the trade the Bid Board opens on.',
    before: 'four weeks earlier',
    good: 'up',
    page: '/bids?tab=bid-board',
    pageName: 'Bid Board',
    door: opensBidBoardHealth,
    suggestedFor: ['estimator'],
  },
  {
    key: 'crew-in-use',
    kind: 'span',
    name: 'Crew in use',
    what: 'The share of the field crew’s open hours that were worked last week.',
    before: 'the week before',
    good: 'up',
    page: '/people?tab=utilization',
    pageName: 'Utilization',
    door: opensPeopleHours,
    suggestedFor: ['master_technician', 'dev'],
  },
  {
    key: 'field-contribution',
    kind: 'span',
    name: 'Field contribution',
    what: 'What the field earned over its wages a week, averaged over the last four pay weeks.',
    before: 'the four pay weeks before',
    good: 'up',
    page: '/bridge',
    pageName: 'The Bridge',
    door: (v) => isOwnerOrDev(v.role),
    suggestedFor: ['master_technician', 'dev'],
  },
  {
    key: 'milestones-made',
    kind: 'span',
    name: 'Milestones made',
    what: 'The milestones due this quarter that our projects met on time.',
    before: 'last quarter',
    good: 'up',
    page: '/gc',
    pageName: 'GC projects',
    door: (v) => canOpenGcProjects(v.role),
    suggestedFor: ['estimator'],
  },
  {
    key: 'done-as-planned',
    kind: 'span',
    name: 'Done as planned',
    what: 'The work planned on a look-ahead this quarter that was done as planned.',
    before: 'last quarter',
    good: 'up',
    page: '/gc',
    pageName: 'GC projects',
    door: (v) => canOpenGcProjects(v.role),
    suggestedFor: [],
  },
]

const BY_KEY: ReadonlyMap<string, MyNumber> = new Map(MY_NUMBERS.map((n) => [n.key, n]))

/** The reading for a key, or null for a key the list no longer holds. */
export function myNumberByKey(key: string): MyNumber | null {
  return BY_KEY.get(key) ?? null
}

/** The most tiles a person keeps. */
export const MY_NUMBERS_LIMIT = 6

/** How many a person who has never chosen starts with. */
export const MY_NUMBERS_SUGGESTED = 3

/** The list the card sits under on the full Dashboard. The short page hands the card its own list's name. */
export const MY_NUMBERS_UNDER = 'Needs you'

/** Whether this role takes tiles at all. A helper and a sub do not: the Job Mode card's squares are theirs. */
export function canHaveMyNumbers(role: UserRole | null | undefined): boolean {
  return role != null && !isSubcontractorLikeRole(role)
}

/** Every reading this viewer may open, in the list's order. Empty for a seat that takes no tiles. */
export function myNumbersFor(viewer: MyNumbersViewer): MyNumber[] {
  if (!canHaveMyNumbers(viewer.role)) return []
  return MY_NUMBERS.filter((n) => n.door(viewer))
}

/**
 * The role's own short list: the readings suggested for the viewer's role, then the rest the viewer may open, up to
 * three. A role with fewer than three suggestions still starts with three where its doors open three. They come
 * back in the list's order, so the tiles do not change places the first time a person adds one.
 */
export function suggestedMyNumbers(viewer: MyNumbersViewer): MyNumber[] {
  const open = myNumbersFor(viewer)
  const { role } = viewer
  const first = open.filter((n) => role != null && n.suggestedFor.includes(role))
  const rest = open.filter((n) => !first.includes(n))
  const three = [...first, ...rest].slice(0, MY_NUMBERS_SUGGESTED)
  return open.filter((n) => three.includes(n))
}

/** The readings on the Change sheet's first group: the ones suggested for the viewer's role, on or off. */
export function suggestedForRole(viewer: MyNumbersViewer): MyNumber[] {
  const { role } = viewer
  return myNumbersFor(viewer).filter((n) => role != null && n.suggestedFor.includes(role))
}

// ---------- a person's picks, as the Dashboard's own picks table keeps them ----------

/** A stored pick: one row of `user_dashboard_buttons`. */
export type MyNumberPickRow = { button_key: string; visible: boolean }

export const MY_NUMBER_PICK_PREFIX = 'my_number:'

export function myNumberPickKey(key: MyNumberKey): string {
  return `${MY_NUMBER_PICK_PREFIX}${key}`
}

/** The rows that are picks, read safely: a row of another kind and a key the list dropped are left out. */
function picksOf(rows: ReadonlyArray<MyNumberPickRow>): Map<MyNumberKey, boolean> {
  const out = new Map<MyNumberKey, boolean>()
  for (const r of rows) {
    if (typeof r?.button_key !== 'string' || !r.button_key.startsWith(MY_NUMBER_PICK_PREFIX)) continue
    const n = myNumberByKey(r.button_key.slice(MY_NUMBER_PICK_PREFIX.length))
    if (n) out.set(n.key, r.visible === true)
  }
  return out
}

/** Whether the person has ever chosen. Until they have, the tiles are the three suggested for their role. */
export function hasChosenMyNumbers(rows: ReadonlyArray<MyNumberPickRow>): boolean {
  return picksOf(rows).size > 0
}

/**
 * The tiles to draw, in the list's order. Never chosen: the suggested three. Chosen: what is on, less any reading the
 * viewer's seat no longer opens, and never more than six. A person who took every tile off has none.
 */
export function myNumbersShown(viewer: MyNumbersViewer, rows: ReadonlyArray<MyNumberPickRow>): MyNumber[] {
  const picks = picksOf(rows)
  if (picks.size === 0) return suggestedMyNumbers(viewer)
  return myNumbersFor(viewer)
    .filter((n) => picks.get(n.key) === true)
    .slice(0, MY_NUMBERS_LIMIT)
}

export type MyNumberPicksChange = { ok: true; write: MyNumberPickRow[] } | { ok: false; reason: string }

export const MY_NUMBERS_WORDS = {
  title: 'My numbers',
  change: 'Change',
  add: 'Add',
  takeOff: 'Take off',
  on: 'On',
  done: 'Done',
  /** The Change sheet's two groups. */
  suggested: 'Suggested for your role',
  rest: 'Everything else you may open',
  /** The one group's name for a role with no short list of its own. */
  everything: 'Everything you may open',
  /** The sheet's first line. */
  /** The window's first line. It names the list the card sits under on the page it opened over: Needs you, or the short page's Waiting on you. */
  hint: (under: string = MY_NUMBERS_UNDER): string => `Keep up to ${MY_NUMBERS_LIMIT} numbers under ${under}. Each one opens the page it comes from.`,
  saveFailed: 'That change was not saved.',
  full: `My numbers holds ${MY_NUMBERS_LIMIT}. Take one off, then add this one.`,
  notYours: 'Your seat does not open the page this number comes from.',
  alreadyOn: 'This number is already on.',
  count: (on: number) => `${on} of ${MY_NUMBERS_LIMIT}`,
} as const

/** The card, for a person who took every number off: it stays, so the way back to Change stays. */
export const MY_NUMBERS_EMPTY = emptyWords({ kind: 'make', noun: 'numbers', control: MY_NUMBERS_WORDS.change })

/**
 * The rows to keep when the viewer adds a reading. The first change a person makes writes the suggested tiles too, so
 * adding a fourth keeps the three they started with. A seventh is refused with its reason, and so is a reading the
 * viewer's seat does not open.
 */
export function picksAfterAdd(viewer: MyNumbersViewer, rows: ReadonlyArray<MyNumberPickRow>, key: MyNumberKey): MyNumberPicksChange {
  const open = myNumbersFor(viewer)
  if (!open.some((n) => n.key === key)) return { ok: false, reason: MY_NUMBERS_WORDS.notYours }
  const shown = myNumbersShown(viewer, rows)
  if (shown.some((n) => n.key === key)) return { ok: false, reason: MY_NUMBERS_WORDS.alreadyOn }
  if (shown.length >= MY_NUMBERS_LIMIT) return { ok: false, reason: MY_NUMBERS_WORDS.full }
  return { ok: true, write: [...shown.map((n) => n.key), key].map((k) => ({ button_key: myNumberPickKey(k), visible: true })) }
}

/** The rows to keep when the viewer takes a reading off: what stays on, and the one that goes, marked off. */
export function picksAfterTakeOff(viewer: MyNumbersViewer, rows: ReadonlyArray<MyNumberPickRow>, key: MyNumberKey): MyNumberPicksChange {
  const shown = myNumbersShown(viewer, rows)
  return {
    ok: true,
    write: [...shown.filter((n) => n.key !== key).map((n) => ({ button_key: myNumberPickKey(n.key), visible: true })), { button_key: myNumberPickKey(key), visible: false }],
  }
}

// ---------- the Change sheet ----------

export type MyNumberSheetRow = {
  number: MyNumber
  on: boolean
  /** Why this one cannot be added now, for a row that is off. Null when Add would take it. */
  held: string | null
}

export type MyNumberSheet = {
  /** How many are on, for *4 of 6*. */
  on: number
  /** The readings suggested for the viewer's role, on or off, in the list's order. */
  suggested: MyNumberSheetRow[]
  /** Every other reading the viewer's seat opens. */
  rest: MyNumberSheetRow[]
}

/**
 * The Change sheet: every reading the viewer may open, the role's own short list first, each marked on or off. With
 * six on, a row that is off says why Add will not take it. A reading the seat does not open is on neither list.
 */
export function myNumbersSheet(viewer: MyNumbersViewer, rows: ReadonlyArray<MyNumberPickRow>): MyNumberSheet {
  const shown = new Set(myNumbersShown(viewer, rows).map((n) => n.key))
  const full = shown.size >= MY_NUMBERS_LIMIT
  const suggested = new Set(suggestedForRole(viewer).map((n) => n.key))
  const row = (number: MyNumber): MyNumberSheetRow => {
    const on = shown.has(number.key)
    return { number, on, held: !on && full ? MY_NUMBERS_WORDS.full : null }
  }
  const open = myNumbersFor(viewer)
  return { on: shown.size, suggested: open.filter((n) => suggested.has(n.key)).map(row), rest: open.filter((n) => !suggested.has(n.key)).map(row) }
}

/** The rows a person holds after a change is saved: what they had, with each written row laid over its own key. */
export function picksWithWrite(rows: ReadonlyArray<MyNumberPickRow>, write: ReadonlyArray<MyNumberPickRow>): MyNumberPickRow[] {
  const written = new Map(write.map((r) => [r.button_key, r]))
  return [...rows.filter((r) => !written.has(r.button_key)), ...write]
}

// ---------- which way it moved ----------

export type MyNumberMove = {
  /** The number against the span before it. Null when either span has nothing to read. */
  way: 'up' | 'down' | 'same' | null
  /** Whether that is the good way for this reading: the tile's green, its red, or neither. */
  tone: 'good' | 'bad' | 'flat'
}

/**
 * Which way a reading moved, and whether that is good. Both numbers are compared as the tile prints them, so the
 * caller rounds first: 71.4% against 71.2% is *the same*, never a green arrow over two numbers that read alike.
 */
export function myNumberMove(now: number | null | undefined, before: number | null | undefined, good: MyNumberSpan['good']): MyNumberMove {
  if (now == null || before == null || !Number.isFinite(now) || !Number.isFinite(before)) return { way: null, tone: 'flat' }
  if (now === before) return { way: 'same', tone: 'flat' }
  const way = now > before ? 'up' : 'down'
  return { way, tone: way === good ? 'good' : 'bad' }
}
