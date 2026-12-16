/**
 * The Document builder tab's registry (punch list #404): every builder the tab lists, in the order it lists them. A
 * builder makes one kind of paper. There are two kinds. A **walked** builder is one someone walks, page by page,
 * picking a level. A **filled** builder is one page with blanks that each job fills.
 *
 * A new builder is added here, in code: the tab has no New builder press. Today the list is one, the Sub NDA. A
 * builder's contents live in the database (`document_builders`, read through `documentBuildersIo.ts`), and where a
 * builder stands is `standing.ts`.
 *
 * Pure: no React, no supabase.
 */

export type DocumentBuilderKind = 'walked' | 'filled'

export type DocumentBuilderEntry = {
  /** The builder's name in the address: `?tab=builder&builder=sub-nda`. */
  id: string
  kind: DocumentBuilderKind
  /** The owner's name for it, as the row and the open bar say it. */
  name: string
  /** One line under the name: what the builder makes. */
  says: string
  /**
   * Who reads a revision before it goes out, with the chip and the press that mark it: an insurance agent for the
   * insurance builder. Null for a builder that draws no read mark. The Sub NDA draws none since the owner's word of
   * 2026-11-30: its chip *Not read by an attorney* and its press *Mark it read* are gone from the builder. The
   * columns that kept a mark stay, and nothing is written to them from here.
   */
  reader: BuilderReader | null
  /**
   * True for a builder that opens on the job (punch list #456): **Which job?** first, and its own words behind one
   * quiet press. The rules are `jobFirst.ts`.
   */
  jobFirst?: true
}

/** The words of the read mark: its chip while unread and once read, the press beside it, and the form's label and press. */
export type BuilderReader = {
  unread: string
  readBy: string
  markIt: string
  who: string
  markPress: (revision: number) => string
}

export const DOCUMENT_BUILDERS: readonly DocumentBuilderEntry[] = [
  {
    id: 'sub-nda',
    kind: 'walked',
    name: 'Sub NDA',
    says: "A job's secrecy paper for the people you bring onto it. Four levels, seven topics.",
    reader: null,
    jobFirst: true,
  },
  {
    id: 'insurance',
    kind: 'filled',
    name: 'Insurance requirements for subs',
    says: 'What each sub must carry on a job you run as the GC. One sheet a job.',
    reader: {
      unread: 'Not checked by your insurance agent',
      readBy: 'Checked by',
      markIt: 'Mark it checked',
      who: 'The agent who checked your usual sheet',
      markPress: (revision) => `Mark your usual, revision ${revision}, as checked`,
    },
  },
]

/** The words the tab itself says. */
export const DOCUMENT_BUILDER_WORDS = {
  title: 'Document builder',
  devOnly: 'Dev only',
  lead: 'A builder makes one kind of paper from a few settings.',
  open: 'Open',
  back: 'Document builder',
  load: 'Load the first draft',
  loading: 'Loading the first draft',
  reading: 'Reading the builders',
  /** Under a builder with no contents yet. */
  notLoaded: 'This builder has no contents yet. The first draft is placeholder words, for you to change.',
} as const

export function documentBuilderById(id: string | null | undefined): DocumentBuilderEntry | null {
  return DOCUMENT_BUILDERS.find((b) => b.id === id) ?? null
}

/** The address's name for the open builder. */
export const BUILDER_PARAM = 'builder'

/** The builder the address opens, or null for the list. A name the registry does not know opens the list. */
export function openBuilderFromSearch(search: string): DocumentBuilderEntry | null {
  const p = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  return documentBuilderById(p.get(BUILDER_PARAM))
}

export type BuilderChipTone = 'ok' | 'wait' | 'warn'
export type BuilderChip = { tone: BuilderChipTone; words: string }
