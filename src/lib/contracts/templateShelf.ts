/**
 * The template shelf of the Contract library (punch list #459, step 6). Pure: no React, no supabase.
 *
 * A paper is a template when **Keep it on the template shelf** is ticked in its facts. A template is not sent from
 * the library: its row offers **Start a paper from this** where a paper offers **Send to…**. The library lists
 * **Templates** above **Papers in use**, and a new paper's form offers the shelf in its **Start from** row.
 *
 * The tick is one tag on the entry, `shelf:template`, in the `tags` the entry has always had, as the Secrecy
 * agreement tick and a copy's *Copy of …* are. So nothing is new in the database. The tag is the app's, never the
 * office's: the Tags box does not show it, a tag of its shape typed into the box is dropped, and the tick is its
 * only door.
 *
 * A paper started from a template is a copy of it by the road **Make a copy** already takes, so it carries the
 * copy's own tag, `copy-of:<the template's id>`. Its row says *Started from …* while that paper is on the shelf, and
 * the template's row counts the papers that name it. The shelf holds what the office ticks: the app ships none.
 */
import { copiedFromId, copyOfWords } from './copyOfTag'

/** The tag that means it. It holds a colon, so nobody types it as a tag of their own. */
export const TEMPLATE_TAG = 'shelf:template'

export const TEMPLATE_WORDS = {
  /** The tick in the paper's facts, and the name of the box in a list of changes. */
  tick: 'Keep it on the template shelf',
  hint: 'A template is not sent from the library. A new paper is started from it.',
  /** The chip on a template's row. */
  chip: 'Template',
  /** The press a template's row has where a paper has **Send to…**. */
  start: 'Start a paper from this',
  startHint: 'Start a new paper with these words. The template stays as it is.',
  /** The two halves of the list. */
  templates: 'Templates',
  inUse: 'Papers in use',
  /** The presses that pick which half shows. */
  filterName: 'Which papers show',
  all: 'All',
  /** The **Start from** row above a new paper's empty page. */
  startFrom: 'Start from',
  blankPage: 'A blank page',
  fromTemplate: 'A template',
  fromPaper: 'A copy of a paper',
  startFromHint: 'Pick a template or a paper to start with its words. This row goes when you type.',
  emptyShelf: 'The template shelf is empty. Tick Keep it on the template shelf in a paper’s facts to put one there.',
  /** Said when the half that was picked holds none of the papers on the screen. */
  halfEmpty: 'This half holds none of these papers. Press All to see every paper.',
} as const

const isTheTag = (tag: unknown): boolean => typeof tag === 'string' && tag.trim().toLowerCase() === TEMPLATE_TAG

/** True when the entry is kept on the template shelf. */
export function isTemplatePaper(tags: ReadonlyArray<string> | null | undefined): boolean {
  return (tags ?? []).some(isTheTag)
}

/** The entry's other tags: what the Tags box, the row's chips and the find box read. */
export function tagsWithoutTemplate(tags: ReadonlyArray<string> | null | undefined): string[] {
  return (tags ?? []).filter((t) => typeof t === 'string' && !isTheTag(t))
}

/** The tags to save: what the form made, without the tag typed by hand, and the tag last when the tick is on. */
export function withTemplateTag(saved: ReadonlyArray<string>, ticked: boolean): string[] {
  const rest = tagsWithoutTemplate(saved)
  return ticked ? [...rest, TEMPLATE_TAG] : rest
}

type ShelfRow = { id: string; tags: ReadonlyArray<string> | null }

/** How many papers in the library were started from this one. */
export function startedCount(templateId: string, papers: ReadonlyArray<ShelfRow>): number {
  return papers.filter((p) => p.id !== templateId && copiedFromId(p.tags) === templateId).length
}

/**
 * What a template's row says of the papers it started. The count stands apart from its words, so the screen draws
 * it alone: `lead` then `count` then `tail`. With none, `lead` is the whole sentence and `count` is null.
 */
export function startedWords(count: number): { lead: string; count: number | null; tail: string } {
  if (count <= 0) return { lead: 'It has started no paper yet.', count: null, tail: '' }
  return { lead: 'Started', count, tail: count === 1 ? 'paper' : 'papers' }
}

/**
 * The line a row shows for the paper it was made from. *Started from …* while that paper is on the shelf, and
 * *Copy of …* otherwise. `source` is null once the first paper has left the library.
 */
export function madeFromWords(source: { document_name: string; tags: ReadonlyArray<string> | null } | null | undefined): string {
  const name = (source?.document_name ?? '').trim()
  if (source && name && isTemplatePaper(source.tags)) return `Started from ${name}`
  return copyOfWords(source ? name : null)
}

/** The form's heading and its one line, for a paper started from a template. */
export function startFormWords(templateName: string): { title: string; lead: string } {
  const name = templateName.trim() || 'this template'
  return { title: `A paper started from ${name}`, lead: `It starts with the template’s words. Change them and save. ${templateName.trim() || 'The template'} stays as it is.` }
}

export type ShelfFilter = 'all' | 'templates' | 'inUse'

/** One row of the list in its half. `first` marks the row its half's heading stands above. */
export type ShelfListed<T> = { row: T; half: 'templates' | 'inUse'; first: boolean }

/**
 * The list as the library draws it: the templates, then the papers in use, each half in the order it came. The
 * filter keeps one half. `keepId` is the paper whose form is open: it stays whatever the filter says, so a form
 * never leaves the screen under the person typing in it.
 */
export function shelfList<T extends ShelfRow>(rows: ReadonlyArray<T>, filter: ShelfFilter, keepId?: string | null): ShelfListed<T>[] {
  const listed: ShelfListed<T>[] = []
  for (const half of ['templates', 'inUse'] as const) {
    const mine = rows.filter((r) => isTemplatePaper(r.tags) === (half === 'templates') && (filter === 'all' || filter === half || r.id === keepId))
    mine.forEach((row, i) => listed.push({ row, half, first: i === 0 }))
  }
  return listed
}

/** How many rows each half holds, for the filter's presses. */
export function shelfCounts(rows: ReadonlyArray<ShelfRow>): { templates: number; inUse: number } {
  const templates = rows.filter((r) => isTemplatePaper(r.tags)).length
  return { templates, inUse: rows.length - templates }
}

/**
 * The boxes a **Start from** pick leaves as the person set them: the name and the packet. The pick fills every other
 * box from the picked paper, so once one of those is changed the form takes the pick away and nothing is replaced unseen.
 */
export const KEPT_THROUGH_A_START = ['name', 'packet', 'newPacket'] as const
