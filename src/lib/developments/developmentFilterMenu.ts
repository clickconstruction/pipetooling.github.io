/**
 * The development filter's press and its menu (the house beside a board's search): the rows and
 * their counts, their order, the words the closed press reads, the arrows' step, the side the menu
 * hangs from and the pick's place in the address. One kernel for the Bid Board and the Pipeline, so
 * the two boards draw the filter the same way. Pure: no DOM, no React, no reads.
 *
 * The design is `to-dos/development-filter/mockup.html`, option A (the owner's pick, 2026-11-28):
 * a grey house when nothing is picked, a blue chip with the name and an × when one is, a hollow
 * house for the bids or jobs with no development, and a drawn menu with a count on every row.
 */
import { emptyWords, type EmptyWords } from '../emptyWords'
import { isZzTestName } from '../jobs/zzTestJobSweep'

/** The filter's value for "only the records with no development". Both boards' sentinels hold this value. */
export const DEVELOPMENT_FILTER_NONE = 'no-development'
/** The menu grows a search box from this many developments. Under it the whole list is in view. */
export const DEVELOPMENT_FILTER_SEARCH_FROM = 8
/** The pick's name in the address: `?development=<id>` or `?development=no-development`. */
export const DEVELOPMENT_FILTER_PARAM = 'development'
/** The drawn menu's width at a desk, in px. A phone's menu is as wide as the screen less its gutters. */
export const DEVELOPMENT_FILTER_MENU_WIDTH = 304
/** The room the menu keeps from a screen's edge, in px. */
export const DEVELOPMENT_FILTER_MENU_GUTTER = 12

/** Every word the press and the menu draw. */
export const DEVELOPMENT_FILTER_WORDS = {
  all: 'All developments',
  none: 'No development set',
  /** The chip's words on a phone line it shares, where the long form does not fit beside its hollow house. */
  noneShort: 'None set',
  /** The grey house's name, for a hover and a screen reader. */
  press: 'Filter by development',
  /** The ×'s name. */
  clear: 'Show all developments',
  find: 'Find a development…',
  manage: 'Manage developments',
  /** The tag beside a development whose name follows the ZZ convention. */
  test: 'test',
  /** What a pick reads when its development is not among the board's rows. */
  unknown: 'Development',
} as const

/** The slice of a bid or a job these helpers read: the embedded `development:development_id(id, name)` join. */
export type DevelopmentFilterRecord = { development?: { id: string; name: string | null } | null }

export type DevelopmentFilterOption = { id: string; name: string }

export type DevelopmentFilterRow = {
  kind: 'all' | 'development' | 'none'
  /** What picking the row sets the filter to: '' for all, the sentinel for none, else the development's id. */
  value: string
  label: string
  /** How many of the board's records the row would leave on the board. */
  count: number
  picked: boolean
  /** The development's name follows the ZZ convention: it sorts last and wears the test tag. */
  test: boolean
}

export type DevelopmentFilterMenu = {
  all: DevelopmentFilterRow
  /** The developments the search leaves, in the menu's order. */
  developments: DevelopmentFilterRow[]
  none: DevelopmentFilterRow
  /** Whether the menu draws its search box: the board holds enough developments to need one. */
  searchBox: boolean
  /** What the list says when the search leaves no development; null while it leaves one, or with no search. */
  noMatch: EmptyWords | null
  /** The foot's door to the picked development, null when none is picked: the development, and the row's words. */
  open: { id: string; name: string; label: string } | null
  /** Whether the foot offers the door to Settings, where the list is kept. */
  manage: boolean
}

const nameOf = (name: string | null | undefined): string => (name ?? '').trim() || '—'

/**
 * The distinct developments among a board's records, in the menu's order: by name, with the ZZ
 * test developments after the rest. A list that holds still, so a row is where it was last time.
 */
export function developmentFilterOptions(records: readonly DevelopmentFilterRecord[]): DevelopmentFilterOption[] {
  const byId = new Map<string, string>()
  for (const r of records) {
    const d = r.development
    if (d?.id && !byId.has(d.id)) byId.set(d.id, nameOf(d.name))
  }
  return [...byId.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => Number(isZzTestName(a.name)) - Number(isZzTestName(b.name)) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

/**
 * The menu. `records` are the board's rows before its search and its other filters, so a count
 * holds still while a person types. `query` is the menu's own search and hides developments alone:
 * All developments and No development set stay, since they are how a person leaves the list.
 */
export function developmentFilterMenu({
  records,
  filter,
  query = '',
  canManage = false,
}: {
  records: readonly DevelopmentFilterRecord[]
  filter: string
  query?: string
  canManage?: boolean
}): DevelopmentFilterMenu {
  const options = developmentFilterOptions(records)
  const counts = new Map<string, number>()
  let none = 0
  for (const r of records) {
    const id = r.development?.id
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1)
    else none += 1
  }
  const searchBox = options.length >= DEVELOPMENT_FILTER_SEARCH_FROM
  const q = searchBox ? query.trim().toLowerCase() : ''
  const developments = options
    .filter((o) => !q || o.name.toLowerCase().includes(q))
    .map((o): DevelopmentFilterRow => ({ kind: 'development', value: o.id, label: o.name, count: counts.get(o.id) ?? 0, picked: filter === o.id, test: isZzTestName(o.name) }))
  const picked = options.find((o) => o.id === filter)
  return {
    all: { kind: 'all', value: '', label: DEVELOPMENT_FILTER_WORDS.all, count: records.length, picked: !filter, test: false },
    developments,
    none: { kind: 'none', value: DEVELOPMENT_FILTER_NONE, label: DEVELOPMENT_FILTER_WORDS.none, count: none, picked: filter === DEVELOPMENT_FILTER_NONE, test: false },
    searchBox,
    noMatch: q && developments.length === 0 ? emptyWords({ kind: 'filter', noun: 'developments', query: query.trim() }) : null,
    open: picked ? { id: picked.id, name: picked.name, label: `Open ${picked.name}` } : null,
    manage: canManage,
  }
}

/** What a board's records are called, for a row's count: one bid, 11 bids. */
export type DevelopmentFilterNoun = { one: string; many: string }

/** A row's whole name, for a screen reader and a hover: *Harlow Ranch, 11 bids*. */
export function developmentFilterRowName(row: DevelopmentFilterRow, noun: DevelopmentFilterNoun): string {
  return `${row.label}, ${row.count} ${row.count === 1 ? noun.one : noun.many}`
}

/** The menu's rows in the order the arrows walk them: All developments, each development, No development set. */
export function developmentFilterMenuRows(menu: DevelopmentFilterMenu): DevelopmentFilterRow[] {
  return [menu.all, ...menu.developments, menu.none]
}

/** The row the menu opens on: the picked one, or the first when the search hides it. */
export function developmentFilterStartIndex(rows: readonly DevelopmentFilterRow[]): number {
  return Math.max(0, rows.findIndex((r) => r.picked))
}

/**
 * Where a key moves the lit row among `count` rows: the arrows one step and never past an end,
 * Home and End to the ends. Null for any other key, and for an empty list.
 */
export function developmentFilterStep(index: number, key: string, count: number): number | null {
  if (count <= 0) return null
  switch (key) {
    case 'ArrowDown':
      return Math.min(count - 1, index + 1)
    case 'ArrowUp':
      return Math.max(0, index - 1)
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return null
  }
}

export type DevelopmentFilterPress = {
  /** A filter is on: the press is the blue chip, with its ×. Off, it is the grey house alone. */
  on: boolean
  /** The house is drawn as its outline: the filter is the records with no development. */
  hollow: boolean
  /** The chip's words, empty when the filter is off. */
  label: string
  /** The press's name for a screen reader, and its hover. A long name cut on the chip reads whole here. */
  name: string
  /** The ×'s name, null when there is no ×. */
  clearName: string | null
}

/**
 * What the closed press reads. `narrow` is a phone line the chip shares with another press, where
 * No development set is its short form beside the hollow house. A pick whose development is not
 * among the options still reads as a filter, so a person can see it and clear it.
 */
export function developmentFilterPress(filter: string, options: readonly DevelopmentFilterOption[], { narrow = false }: { narrow?: boolean } = {}): DevelopmentFilterPress {
  if (!filter) return { on: false, hollow: false, label: '', name: DEVELOPMENT_FILTER_WORDS.press, clearName: null }
  if (filter === DEVELOPMENT_FILTER_NONE) {
    return { on: true, hollow: true, label: narrow ? DEVELOPMENT_FILTER_WORDS.noneShort : DEVELOPMENT_FILTER_WORDS.none, name: `${DEVELOPMENT_FILTER_WORDS.press}: ${DEVELOPMENT_FILTER_WORDS.none}`, clearName: DEVELOPMENT_FILTER_WORDS.clear }
  }
  const label = options.find((o) => o.id === filter)?.name ?? DEVELOPMENT_FILTER_WORDS.unknown
  return { on: true, hollow: false, label, name: `${DEVELOPMENT_FILTER_WORDS.press}: ${label}`, clearName: DEVELOPMENT_FILTER_WORDS.clear }
}

/**
 * True when the pick names a development the board's records do not hold: it was archived off the
 * board, or the address carries an old id. The caller asks only once its records have loaded, since
 * an empty board holds no development at all.
 */
export function developmentFilterIsStale(filter: string, options: readonly DevelopmentFilterOption[]): boolean {
  return Boolean(filter) && filter !== DEVELOPMENT_FILTER_NONE && !options.some((o) => o.id === filter)
}

/** Where the menu sits against its press: `left` or `right` is its offset from that edge of the press, in px. */
export type DevelopmentFilterMenuPlace = { left: number; width: number } | { right: number; width: number }

/**
 * Where the menu hangs. At a desk its left edge sits under the press's left edge. When that would
 * run past the screen it hangs from the press's right edge, and when neither fits it is slid onto
 * the screen. On a phone it is as wide as the screen less its gutters, wherever the press sits on
 * its line, so it cannot run off either edge.
 */
export function developmentFilterMenuPlace({ pressLeft, pressRight, viewportWidth, phone }: { pressLeft: number; pressRight: number; viewportWidth: number; phone: boolean }): DevelopmentFilterMenuPlace {
  const gutter = DEVELOPMENT_FILTER_MENU_GUTTER
  if (phone) return { left: gutter - pressLeft, width: Math.max(0, viewportWidth - gutter * 2) }
  const width = Math.min(DEVELOPMENT_FILTER_MENU_WIDTH, Math.max(0, viewportWidth - gutter * 2))
  if (pressLeft + width <= viewportWidth - gutter) return { left: 0, width }
  if (pressRight - width >= gutter) return { right: 0, width }
  return { left: viewportWidth - gutter - width - pressLeft, width }
}

/** The pick the address carries: '' when it carries none. */
export function readDevelopmentFilterParam(params: URLSearchParams): string {
  return (params.get(DEVELOPMENT_FILTER_PARAM) ?? '').trim()
}

/** The address with the pick written in, or taken out when the filter is off. A new object: the one passed in is left alone. */
export function writeDevelopmentFilterParam(params: URLSearchParams, filter: string): URLSearchParams {
  const next = new URLSearchParams(params)
  if (filter) next.set(DEVELOPMENT_FILTER_PARAM, filter)
  else next.delete(DEVELOPMENT_FILTER_PARAM)
  return next
}
