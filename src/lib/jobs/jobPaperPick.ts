/**
 * Finding the right paper in a job's list (punch list #439, the person's call of 2026-11-29: "When we have a bunch
 * of projects in that documents tab, it's gonna be hard to find the right one", and to the drawing of the answer,
 * "I like your renderings, build it as well").
 *
 * The list was every paper by name, each with the same small words. Here it gets a find box, groups with the
 * secrecy agreements first, and one line of facts a row: the paper's packet, a built paper's revision, and what a kept
 * paper was made from with its own line about a read. A paper built from settings says nothing of an attorney since
 * punch list #456. A short list stays one list with no box, so a small library looks as it did. Pure.
 */
import { tagsWithoutBuilder } from '../contracts/builderTag'
import { tagsWithoutCopyOf } from '../contracts/copyOfTag'
import { keptPaperOf, tagsWithoutKept } from '../contracts/keptPaper'
import { isSecrecyPaper, SECRECY_TICK_WORDS, tagsWithoutSecrecy } from '../contracts/secrecyTag'
import { FROM_LIBRARY, FROM_LIBRARY_FORM, type BookPaperRow, type PickablePaper } from './jobPapers'

/** A list longer than this gets the find box, a folded group of forms and a short group of other papers. */
export const JOB_PICK_LONG = 6
/** How many of the other papers a long list shows before **Show more**. */
export const JOB_PICK_OTHER_SHOWN = 4

export const JOB_PICK_WORDS = {
  find: 'Find a paper by its name, its packet or a tag',
  /** Inside the box, short enough for a phone. The long words are the box's name. */
  findShort: 'Find by name, packet or tag',
  clear: 'Clear the find box',
  /** After the name of the forms group, while it is folded. */
  formsHint: 'A GC’s own form is ticked on its row.',
  form: 'A form',
} as const

export type JobPickGroupKey = 'secrecy' | 'built' | 'other' | 'forms'

const TITLES: Record<JobPickGroupKey, string> = {
  secrecy: 'Secrecy agreements',
  built: 'Built from settings',
  other: 'Other papers',
  forms: 'Forms',
}
const ORDER: readonly JobPickGroupKey[] = ['secrecy', 'built', 'other', 'forms']

export interface JobPickRow {
  paper: PickablePaper
  /** The small words under the name. */
  facts: string
  /** A kept paper's line alone is toned, green or amber by its own words. A paper built from settings has no tone (#456). */
  tone: 'read' | 'unread' | null
  /** The entry carries the tick **Secrecy agreement**. */
  secrecy: boolean
}

export interface JobPickGroup {
  key: JobPickGroupKey
  title: string
  /** Every paper of the group that the find box keeps. */
  total: number
  /** The rows drawn now. */
  rows: JobPickRow[]
  /** The press that shows the rest, or null when every row is drawn. */
  more: string | null
}

export interface JobPick {
  /** The box is drawn for a long list. */
  findBox: boolean
  /** Heads are drawn when the papers fall in more than one group. */
  heads: boolean
  groups: JobPickGroup[]
  /** How many papers the typed words keep, of how many. */
  kept: number
  total: number
}

/** A tag the office typed: not the tick's own tag, and not a line a kept paper wrote about where it came from. */
const officeTags = (tags: readonly string[] | null | undefined): string[] => tagsWithoutBuilder(tagsWithoutCopyOf(tagsWithoutKept(tagsWithoutSecrecy(tags))))

function groupOf(p: PickablePaper, secrecy: boolean): JobPickGroupKey {
  if (p.built) return 'built'
  if (secrecy) return 'secrecy'
  return p.isForm ? 'forms' : 'other'
}

/** One row's line of facts. `book` is the whole library: a kept paper names the built paper it was made from. */
export function jobPickFacts(p: PickablePaper, row: BookPaperRow | undefined, book: ReadonlyArray<BookPaperRow>): Pick<JobPickRow, 'facts' | 'tone'> {
  const packet = row?.packet?.trim() || null
  const line = (rest: string | null) => [packet, rest].filter(Boolean).join(' · ')
  if (!p.hasWords) return { facts: line(p.from), tone: null }
  if (p.built) {
    const revision = row?.revision ?? null
    if (revision == null) return { facts: line(p.from), tone: null }
    // A paper built from settings says its revision and nothing of an attorney's read (punch list #456, answer 15).
    return { facts: line(`${p.from} Revision ${revision}.`), tone: null }
  }
  const kept = row ? keptPaperOf(row, book) : null
  if (kept) return { facts: line(kept.line), tone: kept.read === 'read' ? 'read' : 'unread' }
  if (p.isForm) return { facts: packet ? line(JOB_PICK_WORDS.form) : FROM_LIBRARY_FORM, tone: null }
  return { facts: packet ?? FROM_LIBRARY, tone: null }
}

/** `Show 4 more`, `Show 1 form`, `Show 3 forms`. */
function moreWords(key: JobPickGroupKey, hidden: number): string {
  if (key === 'forms') return `Show ${hidden} ${hidden === 1 ? 'form' : 'forms'}`
  return `Show ${hidden} more`
}

/**
 * The list as the job draws it. `typed` is the find box, every word of it found in the paper's name, its packet, a
 * tag the office typed or its line of facts, without case. `opened` names the groups whose **Show** press was used.
 * While words are typed nothing is folded: a paper that matches is on the screen.
 */
export function jobPaperPick(args: { pickable: ReadonlyArray<PickablePaper>; book: ReadonlyArray<BookPaperRow>; typed?: string; opened?: ReadonlyArray<JobPickGroupKey> }): JobPick {
  const { pickable, book } = args
  const byId = new Map(book.map((d) => [d.id, d]))
  const words = (args.typed ?? '').toLowerCase().split(/\s+/).filter(Boolean)
  const long = pickable.length > JOB_PICK_LONG
  const finding = words.length > 0
  const opened = new Set(args.opened ?? [])

  const all = pickable.map((paper) => {
    const row = byId.get(paper.bookDocumentId)
    const secrecy = isSecrecyPaper(row?.tags)
    const { facts, tone } = jobPickFacts(paper, row, book)
    const hay = [paper.paperName, row?.packet ?? '', ...officeTags(row?.tags), facts, secrecy ? SECRECY_TICK_WORDS.chip : ''].join(' ').toLowerCase()
    return { key: groupOf(paper, secrecy), row: { paper, facts, tone, secrecy } satisfies JobPickRow, hay }
  })
  // A short list is one list by name, as it always was.
  if (!long) return { findBox: false, heads: false, groups: all.length > 0 ? [{ key: 'other', title: TITLES.other, total: all.length, rows: all.map((r) => r.row), more: null }] : [], kept: all.length, total: all.length }
  const keptRows = finding ? all.filter((r) => words.every((w) => r.hay.includes(w))) : all

  const groups: JobPickGroup[] = []
  for (const key of ORDER) {
    const rows = keptRows.filter((r) => r.key === key).map((r) => r.row)
    if (rows.length === 0) continue
    const shown = finding || opened.has(key) ? rows.length : key === 'forms' ? 0 : key === 'other' ? Math.min(rows.length, JOB_PICK_OTHER_SHOWN) : rows.length
    // One paper left behind a press is drawn instead: the press would take its line.
    const drawn = key !== 'forms' && rows.length - shown === 1 ? rows.length : shown
    groups.push({ key, title: TITLES[key], total: rows.length, rows: rows.slice(0, drawn), more: drawn < rows.length ? moreWords(key, rows.length - drawn) : null })
  }
  return { findBox: true, heads: new Set(all.map((r) => r.key)).size > 1, groups, kept: keptRows.length, total: pickable.length }
}
