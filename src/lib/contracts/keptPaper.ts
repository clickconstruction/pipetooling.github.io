/**
 * A built paper's words, kept as a paper of plain words (punch list #451). Pure: no React, no supabase, no clock.
 *
 * A paper built from settings is put together from clauses for one job's picks, and a site's secrecy cannot take one:
 * its Turn on panel asks for a paper whose words do not move under the people who signed it. So the builder's words
 * for one set of picks are kept as a new Contract library entry, in plain words, and the site picks that.
 *
 * The kept entry remembers where it came from, in its tags: the built paper, the revision its words were read at, and
 * the level they were built at. From those and the built paper's own read mark, every screen can say, before a person
 * keeps or picks it, *Made from … revision 3, at Elevated. Read by an attorney.* or *Not yet read by an attorney.*
 * The read mark is the built paper's: marked later, a paper kept from that revision reads as read from then on.
 *
 * No table is new and no column: the entry is a row of `contract_template_documents` like any written by hand.
 *
 * The Contract library's **Edit** can change a kept paper's words afterwards. A save that does marks the entry
 * (`kept-edited:`), so the paper stops reading as read by an attorney: what was read is the built words, and never
 * the ones typed over them (`tagsAfterLibraryEdit`).
 */
import { assemblePaper, type AssembledPaper, type Clause, type ContractPaper } from './assemble'
import { levelWords } from './paperSummary'
import type { PaperPicks } from './paperSettings'
import { isSecrecyPaper, SECRECY_TAG } from './secrecyTag'
import { wordingForCompare } from '../contractsSendWording'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Where a kept paper came from: the built paper, the revision its words were read at, the level, the language. */
export interface KeptFrom {
  sourceId: string
  revision: number
  /** The level's name as the builder showed it, or *A mix of its own*. */
  level: string
  lang: 'en' | 'es'
  /** How many clauses were changed by hand before the keep (the final pass, punch list #451). Absent or 0: none. */
  changed?: number
  /** Its words were changed in the Contract library after the keep. Absent: they stand as kept. */
  edited?: boolean
}

/** Whether the revision a paper was kept from carries the attorney's read mark. `gone`: the built paper left the library. */
export type KeptRead = 'read' | 'unread' | 'gone'

const TAG = { from: 'kept-from:', revision: 'kept-revision:', level: 'kept-level:', lang: 'kept-lang:', changed: 'kept-changed:', edited: 'kept-edited:' } as const
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A tag's value holds no comma: the library's own form writes tags as one line, a comma between two. */
const tagValue = (s: string): string => s.replace(/,/g, ' ').replace(/\s+/g, ' ').trim()

/** The tags a kept entry carries, beside any the office adds. Spanish is said; English is the rule and is not. */
export function keptTags(from: KeptFrom): string[] {
  // A kept paper is a secrecy agreement by itself: it carries the tick's own tag, so a site's panel lists it (#439).
  const tags = [SECRECY_TAG, `${TAG.from}${from.sourceId}`, `${TAG.revision}${from.revision}`, `${TAG.level}${tagValue(from.level)}`]
  if (from.lang === 'es') tags.push(`${TAG.lang}es`)
  // A clause changed by hand is said on the paper itself, so every screen that reads it can say so.
  if ((from.changed ?? 0) > 0) tags.push(`${TAG.changed}${from.changed}`)
  if (from.edited) tags.push(KEPT_EDITED_TAG)
  return tags
}

/** The tag a kept paper carries once the library's Edit changed its words. */
const KEPT_EDITED_TAG = `${TAG.edited}1`

/** A tag a kept paper wrote about where it came from: `kept-from:`, `kept-revision:`, `kept-level:`, `kept-lang:`. */
const isKeptTag = (tag: string): boolean => /^kept-[a-z]+:/i.test(tag.trim())

/** The tags that say where a kept paper came from, as the entry holds them. Empty for a paper written by hand. */
export function keptTagsOf(tags: ReadonlyArray<string> | null | undefined): string[] {
  return (tags ?? []).filter((t) => typeof t === 'string' && isKeptTag(t))
}

/**
 * The entry's other tags, for the library's Tags box, its row's chips and a list's find box (row 16 of the sheet of
 * 2026-11-29). A kept paper's row drew its three tags as bare chips, one of them a long id, and its Tags box held
 * them as words anyone could type over. The row now says them in words (`keptRowWords`) and the box never shows them.
 */
export function tagsWithoutKept(tags: ReadonlyArray<string> | null | undefined): string[] {
  return (tags ?? []).filter((t) => typeof t !== 'string' || !isKeptTag(t))
}

/**
 * The tags to save from the library's Edit window: what the window made of its Tags box and its tick, then the kept
 * tags the entry had before the edit. A kept tag typed into the box by hand is dropped: the box is not its door.
 */
export function withKeptTags(saved: ReadonlyArray<string>, before: ReadonlyArray<string> | null | undefined): string[] {
  return [...tagsWithoutKept(saved), ...keptTagsOf(before)]
}

/** A library entry's words, as far as the mark reads them. */
export type KeptWords = { html: string | null | undefined; format: string | null | undefined }

/**
 * The tags the library's Edit saves, with the mark put on a kept paper whose words the save changes. The words are
 * compared as a send compares them (`wordingForCompare`), so a save that changes a name, a tag or a date alone marks
 * nothing, and neither does a space. A paper written by hand is never marked, and a marked one is not marked twice.
 * The mark is never taken off here: words typed back to what they were are still words nobody read as typed.
 */
export function tagsAfterLibraryEdit(tags: ReadonlyArray<string>, before: KeptWords, after: KeptWords): string[] {
  const from = keptFromTags(tags)
  if (!from || from.edited) return [...tags]
  const same = wordingForCompare(before.html) === wordingForCompare(after.html) && (before.format ?? '').trim() === (after.format ?? '').trim()
  return same ? [...tags] : [...tags, KEPT_EDITED_TAG]
}

/** Where an entry came from, read back from its tags. Null for a paper written by hand, and for tags that do not hold. */
export function keptFromTags(tags: ReadonlyArray<string> | null | undefined): KeptFrom | null {
  const value = (prefix: string): string | null => {
    const hit = (tags ?? []).find((t) => typeof t === 'string' && t.trim().toLowerCase().startsWith(prefix))
    return hit ? hit.trim().slice(prefix.length).trim() : null
  }
  const sourceId = value(TAG.from)
  const revision = Number(value(TAG.revision))
  const level = value(TAG.level)
  if (!sourceId || !UUID_RE.test(sourceId) || !Number.isInteger(revision) || revision < 1 || !level) return null
  const changed = Number(value(TAG.changed))
  return {
    sourceId: sourceId.toLowerCase(),
    revision,
    level,
    lang: value(TAG.lang) === 'es' ? 'es' : 'en',
    ...(Number.isInteger(changed) && changed > 0 ? { changed } : {}),
    ...(value(TAG.edited) != null ? { edited: true } : {}),
  }
}

/** The built paper as the read mark is asked of it. */
export interface KeptSource {
  id: string
  name: string
  revision: number
  /** The revision an attorney's read is marked on, or null when none is. */
  readRevision: number | null
}

/**
 * Read, when the built paper's read mark is on the very revision the words were kept from, no clause was changed by
 * hand before the keep, and the library's Edit has not changed the words since: an attorney read the built words, and
 * never the changed ones.
 */
export function keptReadState(from: Pick<KeptFrom, 'revision' | 'changed' | 'edited'>, source: Pick<KeptSource, 'readRevision'> | null | undefined): KeptRead {
  if (!source) return 'gone'
  if ((from.changed ?? 0) > 0 || from.edited) return 'unread'
  return source.readRevision != null && source.readRevision === from.revision ? 'read' : 'unread'
}

/** `1 clause was changed by hand.` / `3 clauses were changed by hand.` '' with none. */
export function keptChangedWords(changed: number | null | undefined): string {
  const n = changed ?? 0
  if (n <= 0) return ''
  return n === 1 ? '1 clause was changed by hand.' : `${n} clauses were changed by hand.`
}

/** What a kept paper says once the library's Edit changed its words. '' when they stand as kept. */
export function keptEditedWords(edited: boolean | null | undefined): string {
  return edited ? KEPT_EDITED_WORDS : ''
}

export const KEPT_EDITED_WORDS = 'Its words were changed in the Contract library.'

export const KEPT_WORDS = {
  read: 'Read by an attorney.',
  unread: 'Not yet read by an attorney.',
  gone: 'The paper it was made from is no longer in the library.',
  /** The press that keeps the words, in the builder's window. */
  keep: 'Keep these words as a paper',
  /** Over the kept papers that already stand at the level picked. */
  already: 'A paper is already kept at this level.',
} as const

/**
 * How a kept paper's line is coloured: green for words an attorney read, amber where the line warns, none where it
 * says nothing of a read.
 */
export type KeptTone = 'read' | 'unread' | null

/**
 * A paper ticked **Secrecy agreement** never says *Not yet read by an attorney* (punch list #457, call 8: no lawyer
 * reads the company's secrecy papers, so the line would stand for good). A read that was marked is still said, and
 * so is a built paper that left the library. Every other paper says it as before.
 */
export function keptSaysUnread(read: KeptRead, secrecy: boolean): boolean {
  return read === 'unread' && !secrecy
}

export function keptTone(read: KeptRead, secrecy: boolean): KeptTone {
  if (read === 'read') return 'read'
  return read === 'unread' && secrecy ? null : 'unread'
}

/**
 * A kept paper's line: `Made from Job Secrecy Agreement, revision 3, at Elevated. Read by an attorney.` With the
 * built paper gone from the library it still says the revision and the level, and that the paper is gone. `secrecy`
 * is the paper's own tick: with it, an unread paper's line ends on where the words came from.
 */
export function keptLine(from: KeptFrom, sourceName: string | null | undefined, read: KeptRead, secrecy = false): string {
  const tail = read === 'unread' && !keptSaysUnread(read, secrecy) ? '' : KEPT_WORDS[read]
  return [keptMadeFrom(from, sourceName), keptChangedWords(from.changed), keptEditedWords(from.edited), tail].filter(Boolean).join(' ')
}

/** The first sentence of that line: `Made from Job Secrecy Agreement, revision 3, at Elevated.` */
export function keptMadeFrom(from: KeptFrom, sourceName: string | null | undefined): string {
  const name = (sourceName ?? '').trim()
  return name ? `Made from ${name}, revision ${from.revision}, at ${from.level}.` : `Made from revision ${from.revision}, at ${from.level}.`
}

/** `2026-11-28` to `Nov 28`. Empty for anything that is not a day. */
function shortDay(ymd: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd ?? '')
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined
  return m && month ? `${month} ${Number(m[3])}` : ''
}

/**
 * The name a kept paper starts with: `Job Secrecy Agreement, Elevated, kept Nov 28`. The office can type over it. A
 * name the library already holds gets a number, so two papers kept on one day at one level are told apart.
 */
export function keptPaperName(sourceName: string, level: string, todayYmd: string | null | undefined, taken: ReadonlyArray<string> = [], lang: 'en' | 'es' = 'en'): string {
  const day = shortDay(todayYmd)
  const base = [sourceName.trim(), tagValue(level), lang === 'es' ? 'Spanish' : '', day ? `kept ${day}` : 'kept'].filter(Boolean).join(', ')
  const has = new Set(taken.map((n) => n.trim().toLowerCase()))
  if (!has.has(base.toLowerCase())) return base
  for (let n = 2; n < 1000; n += 1) if (!has.has(`${base} (${n})`.toLowerCase())) return `${base} (${n})`
  return base
}

const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * The kept paper's body: its heading, then each clause under its number, in the order the builder put them. Every
 * word of a clause is escaped, and a line break inside one is kept. The between line is left out: it names one
 * company, and a kept paper is the same words for everyone who signs it.
 */
export function keptBodyHtml(paper: Pick<AssembledPaper, 'title' | 'clauses' | 'exhibit'>): string {
  const clauses = [...paper.clauses, ...paper.exhibit]
  const lines = clauses.map((c) => `<p><strong>${c.n}.</strong> ${escapeHtml(c.text.trim()).replace(/\r?\n/g, '<br>')}</p>`)
  return [`<h2>${escapeHtml(paper.title.trim())}</h2>`, ...lines].join('\n')
}

/** A Contract library entry as it is written: the columns the library's own Add Contract writes. */
export interface KeptEntry {
  document_name: string
  book_body_html: string
  book_body_format: 'html'
  audience: 'staff'
  tags: string[]
}

export interface KeepPlan {
  /** The entry to write, or null while something holds it. */
  entry: KeptEntry | null
  /** The level these picks are, in the builder's own words, and the kind of place it sits beside. */
  level: string
  aligned: string
  read: KeptRead
  /** The line's colour. A kept paper is ticked **Secrecy agreement** by itself, so an unread one has none (#457). */
  tone: KeptTone
  /** The line a person reads before keeping: where the words come from, and an attorney's read where one was marked. */
  line: string
  /** How many clauses the kept paper holds. */
  clauses: number
  /** Why it cannot be kept yet, in words for the office. Null when it can. */
  problem: string | null
}

/**
 * The plan to keep a built paper's words for one set of picks. It is the builder's own paper for those picks, put
 * together by the kernel a job's paper is put together by, with no company and no trade: the clauses for everyone.
 * A draft, a setting unpicked, a place with no wording and a blank with no value each hold it, in the builder's own
 * words. A paper no attorney has read is not held: its line says so, and the person decides.
 */
export function keepPlan(args: {
  paper: ContractPaper
  clauses: ReadonlyArray<Clause>
  picks: PaperPicks | null
  /** What was typed for the paper's blanks. */
  fields?: Record<string, string> | null
  /** The revision the built paper's read mark is on, or null. */
  readRevision: number | null
  /** The name to keep it under. Left out or blank, the name it starts with. */
  name?: string | null
  todayYmd?: string | null
  /** The names the library already holds, so a new one is told apart. */
  taken?: ReadonlyArray<string>
  lang?: 'en' | 'es'
  /** A clause's words as changed by hand in the final pass, by the clause's id. One that reads as built is no change. */
  changed?: Readonly<Record<string, string>> | null
}): KeepPlan {
  const lang = args.lang ?? 'en'
  const def = args.paper.settingsDef ?? null
  const words = def && args.picks ? levelWords(def, args.picks, lang) : { name: '', aligned: '' }
  const from: KeptFrom = { sourceId: args.paper.id, revision: args.paper.revision, level: words.name, lang }
  if (!def) return { entry: null, level: '', aligned: '', read: keptReadState(from, { readRevision: args.readRevision }), tone: keptTone(keptReadState(from, { readRevision: args.readRevision }), true), line: '', clauses: 0, problem: `${args.paper.title} is not built from settings. It is a paper of plain words already.` }
  const built = assemblePaper(args.paper, args.clauses, { company: '', trades: [], job: null, lang, picks: args.picks, fields: args.fields ?? null })
  // The final pass: a clause whose words were changed by hand is kept as changed, and counted.
  const pass = withChangedClauses(built, args.changed)
  const assembled = pass.paper
  if (pass.changed > 0) from.changed = pass.changed
  const read = keptReadState(from, { readRevision: args.readRevision })
  // The paper kept here carries the tick's own tag (`keptTags`), so its line says nothing of a read not given.
  const tone = keptTone(read, true)
  const line = words.name ? keptLine(from, args.paper.title, read, true) : ''
  const count = assembled.clauses.length + assembled.exhibit.length
  const problem = assembled.problem ?? (count === 0 ? `${args.paper.title} has no clause for these settings.` : null)
  if (problem) return { entry: null, level: words.name, aligned: words.aligned, read, tone, line, clauses: count, problem }
  const typed = (args.name ?? '').trim()
  const document_name = typed || keptPaperName(args.paper.title, words.name, args.todayYmd, args.taken, lang)
  return {
    entry: { document_name, book_body_html: keptBodyHtml(assembled), book_body_format: 'html', audience: 'staff', tags: keptTags(from) },
    level: words.name,
    aligned: words.aligned,
    read,
    tone,
    line,
    clauses: count,
    problem: null,
  }
}

/**
 * A paper with the clauses changed by hand put in place of the built ones, and how many truly differ. Words that are
 * empty, or the same as the built words once the space around them is cut, are no change: the built words stand.
 */
export function withChangedClauses<T extends Pick<AssembledPaper, 'clauses' | 'exhibit'>>(paper: T, changed: Readonly<Record<string, string>> | null | undefined): { paper: T; changed: number } {
  let n = 0
  const put = (list: AssembledPaper['clauses']): AssembledPaper['clauses'] =>
    list.map((c) => {
      const words = (changed?.[c.id] ?? '').trim()
      if (!words || words === c.text.trim()) return c
      n += 1
      return { ...c, text: words }
    })
  const clauses = put(paper.clauses)
  const exhibit = put(paper.exhibit)
  return { paper: n > 0 ? { ...paper, clauses, exhibit } : paper, changed: n }
}

/** A library row as the kept-paper reads look at it. */
export interface KeptBookRow {
  id: string
  document_name: string
  tags?: ReadonlyArray<string> | null
  revision?: number | null
  read_revision?: number | null
}

/** A kept paper as a list shows it: its entry, where it came from, and its line. */
export interface KeptPaper {
  id: string
  name: string
  from: KeptFrom
  read: KeptRead
  /** The line's colour: none for an unread paper ticked **Secrecy agreement** (punch list #457, call 8). */
  tone: KeptTone
  line: string
}

/** What a library row is, as a kept paper, or null for a paper written by hand. The built paper is found in the same rows. */
export function keptPaperOf(row: KeptBookRow, book: ReadonlyArray<KeptBookRow>): KeptPaper | null {
  const from = keptFromTags(row.tags)
  if (!from) return null
  const source = book.find((b) => b.id.toLowerCase() === from.sourceId) ?? null
  const read = keptReadState(from, source ? { readRevision: source.read_revision ?? null } : null)
  const secrecy = isSecrecyPaper(row.tags)
  return { id: row.id, name: row.document_name, from, read, tone: keptTone(read, secrecy), line: keptLine(from, source?.document_name ?? null, read, secrecy) }
}

/**
 * The papers already kept from one built paper at one level, for the builder's window to offer before a new one is
 * made: the ones an attorney read first, then the newest revision first.
 */
export function keptPapersAtLevel(book: ReadonlyArray<KeptBookRow>, sourceId: string, level: string, lang: 'en' | 'es' = 'en'): KeptPaper[] {
  const want = tagValue(level).toLowerCase()
  const rank = (r: KeptRead): number => (r === 'read' ? 0 : r === 'unread' ? 1 : 2)
  return book
    .map((row) => keptPaperOf(row, book))
    .filter((k): k is KeptPaper => k != null && k.from.sourceId === sourceId.toLowerCase() && k.from.level.toLowerCase() === want && k.from.lang === lang)
    .sort((a, b) => rank(a.read) - rank(b.read) || b.from.revision - a.from.revision || a.name.localeCompare(b.name))
}

/**
 * What a kept paper's row in the Contract library says in place of its three tags: where its words came from, and
 * that the built paper is gone when it is. Null for a paper written by hand. The library's rows do not carry the
 * attorney's read mark, so the row says nothing of it: the lists that ask for a paper do (`keptPaperOf`).
 */
export function keptRowWords(row: Pick<KeptBookRow, 'tags'>, book: ReadonlyArray<Pick<KeptBookRow, 'id' | 'document_name'>>): string | null {
  const from = keptFromTags(row.tags)
  if (!from) return null
  const source = book.find((b) => b.id.toLowerCase() === from.sourceId) ?? null
  // A clause changed by hand in the final pass is part of where the words came from, so the row says it too.
  // So are words changed here in the library after the keep.
  return [keptMadeFrom(from, source?.document_name ?? null), keptChangedWords(from.changed), keptEditedWords(from.edited), source ? '' : KEPT_WORDS.gone].filter(Boolean).join(' ')
}
