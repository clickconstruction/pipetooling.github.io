/**
 * The builder's last step, **Fill in and read** (punch list #451, the person's yes of 2026-11-29 to note 1): the paper
 * as the other side will read it, with each blank drawn as a value where it sits. Pure: no React, no supabase.
 *
 * A built paper's clauses hold blanks, `{party}`. A level's choice fills some. The office types the rest for the site.
 * Until now the walk showed the finished words only behind **Read the words**, as one block: a person could not see
 * which words were theirs to set. Here each clause is cut into pieces: plain words, a value the office typed (it can
 * be changed in place), a value the level filled (it is worked out, and changes with the level), and a blank that
 * still has no value.
 *
 * The words are put together by the kernel a kept paper is kept by (`assemblePaper`), so what is read here is what
 * **Keep these words as a paper** keeps.
 */
import { assemblePaper, type Clause, type ContractPaper } from './assemble'
import { blanksToType } from './jobPaperFlow'
import { resolvedFields, type PaperPicks } from './paperSettings'

/** One piece of a clause as the step draws it. */
export type ReadPiece =
  | { kind: 'words'; text: string }
  /** A blank the office typed for the site: a value it can change where it sits. */
  | { kind: 'typed'; key: string; label: string; value: string }
  /** A blank the level's own choice filled: worked out, never typed here. */
  | { kind: 'filled'; key: string; label: string; value: string }
  /** A blank with no value yet. */
  | { kind: 'empty'; key: string; label: string }

export interface ReadClause {
  id: string
  n: number
  pieces: ReadPiece[]
  /** The clause's words as they stand, in plain text: what **Change the words** opens on. */
  words: string
  /** Its words were changed by hand in the final pass: they are drawn as written, with no value to press. */
  changed: boolean
}

/** The paper as it will be read: its heading and its clauses in order, the exhibit's after the base. */
export interface PaperToRead {
  title: string
  clauses: ReadClause[]
}

export const FILL_IN_AND_READ_WORDS = {
  /** Over the paper. */
  heading: 'The paper as they will read it',
  /** Under the heading: how to change a value. */
  lead: 'An underlined value is yours to set. Press it to change it where it sits.',
  /** In the words, where a blank has no value yet. */
  empty: (label: string): string => `Type ${label}`,
  /** A filled blank's title, for a pointer and a screen reader. */
  fromLevel: 'Filled in by the level picked',
  /** The final pass (part 2): the press on a clause, its field's name, the mark on a changed clause, and the way back. */
  change: 'Change the words',
  clauseField: (n: number): string => `The words of clause ${n}`,
  changedMark: 'Changed by hand',
  back: 'Put the built words back',
  /** Under the lead, once a clause was changed: what a change does to the attorney's read. */
  changedNote: 'An attorney read the built words. A clause you change is kept as you wrote it, and the paper says so.',
} as const

// A blank is marked while the words are put together, then cut back out. No clause is written with these marks.
const OPEN = '@@blank:'
const CLOSE = '@@'
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The paper for these picks, each clause cut into its pieces. Null for a paper that is not built from settings, and
 * while no level is picked: there is nothing to read yet.
 */
export function paperToRead(args: { paper: ContractPaper; clauses: ReadonlyArray<Clause>; picks: PaperPicks | null; typed?: Record<string, string> | null; lang?: 'en' | 'es'; /** A clause's words as changed by hand, by its id. */ changed?: Readonly<Record<string, string>> | null }): PaperToRead | null {
  const def = args.paper.settingsDef ?? null
  if (!def || !args.picks) return null
  const lang = args.lang ?? 'en'
  const values = resolvedFields(def, args.picks, args.typed ?? null, lang)
  const byHand = new Set(blanksToType(def, args.picks).map((f) => f.key))
  const labels = new Map(def.fields.map((f) => [f.key, (lang === 'es' && f.labelEs.trim() ? f.labelEs : f.label).trim() || f.key]))
  // Every blank is filled with its own mark, so the kernel's own words come back with each blank's place kept.
  const marks: Record<string, string> = {}
  for (const f of def.fields) marks[f.key] = `${OPEN}${f.key}${CLOSE}`
  const assembled = assemblePaper(args.paper, args.clauses, { company: '', trades: [], job: null, lang, picks: args.picks, fields: marks })
  const keys = def.fields.map((f) => escapeRe(f.key)).join('|')
  // A mark, or a blank left as written: the kernel leaves `{key}` when it fills nothing.
  const cut = keys ? new RegExp(`${escapeRe(OPEN)}(${keys})${escapeRe(CLOSE)}|\\{(${keys})\\}`, 'g') : null
  const piecesOf = (text: string): ReadPiece[] => {
    if (!cut) return text ? [{ kind: 'words', text }] : []
    const out: ReadPiece[] = []
    let at = 0
    for (const m of text.matchAll(cut)) {
      const key = m[1] ?? m[2] ?? ''
      const start = m.index ?? 0
      if (start > at) out.push({ kind: 'words', text: text.slice(at, start) })
      const label = labels.get(key) ?? key
      const value = values[key]
      if (value === undefined) out.push({ kind: 'empty', key, label })
      else out.push({ kind: byHand.has(key) ? 'typed' : 'filled', key, label, value })
      at = start + m[0].length
    }
    if (at < text.length) out.push({ kind: 'words', text: text.slice(at) })
    return out
  }
  const plain = (pieces: ReadPiece[]): string => pieces.map((p) => (p.kind === 'words' ? p.text : p.kind === 'empty' ? `{${p.key}}` : p.value)).join('')
  return {
    title: assembled.title.trim(),
    clauses: [...assembled.clauses, ...assembled.exhibit].map((c) => {
      const pieces = piecesOf(c.text.trim())
      const built = plain(pieces)
      const by = (args.changed?.[c.id] ?? '').trim()
      // Words that read as built are no change: the built words stand, with their values to press.
      if (!by || by === built.trim()) return { id: c.id, n: c.n, pieces, words: built, changed: false }
      return { id: c.id, n: c.n, pieces: [{ kind: 'words', text: by }], words: by, changed: true }
    }),
  }
}

/** A read paper's words as plain text, one clause a line: what a test and a screen reader's summary hold it to. */
export function readPaperPlain(paper: PaperToRead): string[] {
  return paper.clauses.map((c) => `${c.n}. ${c.pieces.map((p) => (p.kind === 'words' ? p.text : p.kind === 'empty' ? FILL_IN_AND_READ_WORDS.empty(p.label) : p.value)).join('')}`)
}
