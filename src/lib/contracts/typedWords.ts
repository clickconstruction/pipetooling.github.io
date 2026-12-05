/**
 * Words typed into a library paper's Edit form, kept on this computer until they are saved (punch list #459, step 5).
 *
 * The window asks before it closes on unsaved words (finding 755), and a tab closed, a page read again, a browser
 * that stopped or a sign-in that ran out never reach that ask. So the form writes what it holds to this computer as
 * the words are typed, by person and by paper, and the next **Edit** on that paper opens on them.
 *
 * A paper holds up to two sets. `live` is what an open form held and never saved. `aside` is a set the person put
 * aside to see the saved paper again: it stays one press away for `TYPED_WORDS_ASIDE_DAYS` days and is then dropped.
 * A save drops the live set. So does **Close without saving**, which is the person's own word that they are done
 * with it.
 *
 * A paper with the Secrecy tick is never kept here: its words stay behind the library's own fence.
 *
 * These are the pure parts and the one read and write of the computer's own store. Nothing here reaches the server.
 */
import { parseContractBodyFormat } from '../contractBodyFormat'
import { tagsWithoutCopyOf } from './copyOfTag'
import type { ContractBookTemplateDocument } from './contractsLibraryIo'
import { tagsWithoutKept } from './keptPaper'
import { libraryFormMark, type LibraryFormFields } from './libraryUnsaved'
import { isSecrecyPaper, secrecyWho, tagsWithoutSecrecy } from './secrecyTag'
import { isTemplatePaper, tagsWithoutTemplate } from './templateShelf'

/** One set of kept words: the Edit form's boxes, when they were kept, and the paper's last save as the form read it. */
export type TypedWords = {
  fields: LibraryFormFields
  /** When the words were last written here, as an ISO time. */
  keptAt: string
  /** The paper's `updated_at` as the form opened. A different one later means the paper was saved in between. */
  paperStamp: string | null
}

/** A paper's kept words: what an open form held, and what the person put aside. */
export type TypedPaperWords = {
  live?: TypedWords
  aside?: TypedWords & { asideAt: string }
}

/** Every paper's kept words on this computer for one person, by the paper's id. */
export type TypedWordsStore = Record<string, TypedPaperWords>

/** How long a set put aside stays one press away. */
export const TYPED_WORDS_ASIDE_DAYS = 30
/** The longest typed words wait before they are written. A letter typed starts the wait: it is never pushed back. */
export const TYPED_WORDS_WAIT_MS = 1000

const DAY_MS = 24 * 60 * 60 * 1000

/** The store's name on this computer. One a person, so two people at one computer never read each other's words. */
export const typedWordsStorageKey = (userId: string): string => `contract_library_typed_words_${userId}`

/** The part of the computer's store this needs. A test hands in its own. */
export type TypedWordsStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/**
 * A paper's own words as its Edit form opens on them. The Tags box holds every tag but the tick's own, a kept
 * paper's own and a copy's own: each is said elsewhere on the row.
 */
export function paperFormFields(row: ContractBookTemplateDocument): LibraryFormFields {
  return {
    name: row.document_name,
    body: row.book_body_html ?? '',
    format: parseContractBodyFormat(row.book_body_format),
    tags: tagsWithoutTemplate(tagsWithoutCopyOf(tagsWithoutKept(tagsWithoutSecrecy(row.tags)))).join(', '),
    audience: row.audience === 'customer' ? 'customer' : row.audience === 'sub' ? 'sub' : 'staff',
    secrecy: isSecrecyPaper(row.tags),
    link: row.canonical_document_url?.trim() ?? '',
    versionDate: row.book_version_date ?? '',
    template: isTemplatePaper(row.tags),
    secrecyWho: secrecyWho(row.tags) ?? '',
  }
}

/** A secrecy paper's words are never kept on a computer: true when these may be. */
export function wordsMayBeKept(paperTags: readonly string[] | null | undefined, form: Pick<LibraryFormFields, 'secrecy'>): boolean {
  return !form.secrecy && !isSecrecyPaper(paperTags ?? [])
}

const isText = (v: unknown): v is string => typeof v === 'string'

function readFields(raw: unknown): LibraryFormFields | null {
  if (raw == null || typeof raw !== 'object') return null
  const f = raw as Record<string, unknown>
  if (!isText(f.name) || !isText(f.body) || !isText(f.format) || !isText(f.tags) || !isText(f.audience) || !isText(f.link) || !isText(f.versionDate)) return null
  if (typeof f.secrecy !== 'boolean') return null
  return { name: f.name, body: f.body, format: f.format, tags: f.tags, audience: f.audience, secrecy: f.secrecy, link: f.link, versionDate: f.versionDate, template: f.template === true, secrecyWho: isText(f.secrecyWho) ? f.secrecyWho : '' }
}

function readTyped(raw: unknown): TypedWords | null {
  if (raw == null || typeof raw !== 'object') return null
  const k = raw as Record<string, unknown>
  const fields = readFields(k.fields)
  if (!fields || !isText(k.keptAt) || Number.isNaN(Date.parse(k.keptAt))) return null
  return { fields, keptAt: k.keptAt, paperStamp: isText(k.paperStamp) ? k.paperStamp : null }
}

/**
 * The store as it was written, read back. Anything that does not read as kept words is left out, and a set put aside
 * longer ago than `TYPED_WORDS_ASIDE_DAYS` is dropped. Words that cannot be read are no reason to stop a form opening.
 */
export function parseTypedWords(raw: string | null | undefined, nowMs: number): TypedWordsStore {
  if (!raw) return {}
  let held: unknown
  try {
    held = JSON.parse(raw)
  } catch {
    return {}
  }
  if (held == null || typeof held !== 'object' || Array.isArray(held)) return {}
  const store: TypedWordsStore = {}
  for (const [paperId, value] of Object.entries(held as Record<string, unknown>)) {
    if (value == null || typeof value !== 'object') continue
    const v = value as Record<string, unknown>
    const paper: TypedPaperWords = {}
    const live = readTyped(v.live)
    if (live) paper.live = live
    const aside = readTyped(v.aside)
    const asideAt = (v.aside as Record<string, unknown> | undefined)?.asideAt
    if (aside && isText(asideAt)) {
      const at = Date.parse(asideAt)
      if (!Number.isNaN(at) && nowMs - at < TYPED_WORDS_ASIDE_DAYS * DAY_MS) paper.aside = { ...aside, asideAt }
    }
    if (paper.live || paper.aside) store[paperId] = paper
  }
  return store
}

/** One person's kept words on this computer. A computer with no store, or one that refuses the read, holds none. */
export function readTypedWordsStore(storage: TypedWordsStorage | null | undefined, userId: string, nowMs: number): TypedWordsStore {
  if (!storage) return {}
  try {
    return parseTypedWords(storage.getItem(typedWordsStorageKey(userId)), nowMs)
  } catch {
    return {}
  }
}

/** Writes the store. False when the computer refused it, a full store or a private window: the form goes on as it was. */
export function writeTypedWordsStore(storage: TypedWordsStorage | null | undefined, userId: string, store: TypedWordsStore): boolean {
  if (!storage) return false
  try {
    if (Object.keys(store).length === 0) storage.removeItem(typedWordsStorageKey(userId))
    else storage.setItem(typedWordsStorageKey(userId), JSON.stringify(store))
    return true
  } catch {
    return false
  }
}

function withPaper(store: TypedWordsStore, paperId: string, paper: TypedPaperWords): TypedWordsStore {
  const next = { ...store }
  if (paper.live || paper.aside) next[paperId] = paper
  else delete next[paperId]
  return next
}

const sameWords = (a: LibraryFormFields, b: LibraryFormFields): boolean => libraryFormMark(a) === libraryFormMark(b)

/**
 * Keeps what an open form holds. The same words again change nothing, so a form opened on kept words and left
 * alone keeps the time they were typed.
 */
export function keepLive(store: TypedWordsStore, paperId: string, words: TypedWords): TypedWordsStore {
  const held = store[paperId]?.live
  if (held && sameWords(held.fields, words.fields)) return store
  return withPaper(store, paperId, { ...store[paperId], live: words })
}

/** Drops what an open form held: it was saved, put back by hand, or closed without saving. A set put aside stays. */
export function forgetLive(store: TypedWordsStore, paperId: string): TypedWordsStore {
  if (!store[paperId]?.live) return store
  return withPaper(store, paperId, { aside: store[paperId]?.aside })
}

/** Drops everything kept for a paper: the paper is gone. */
export function forgetPaper(store: TypedWordsStore, paperId: string): TypedWordsStore {
  if (!store[paperId]) return store
  return withPaper(store, paperId, {})
}

/** **Put my words aside**: the form's words become the set put aside, and nothing is live. One set a paper is put aside. */
export function putAside(store: TypedWordsStore, paperId: string, words: TypedWords, nowIso: string): TypedWordsStore {
  return withPaper(store, paperId, { aside: { ...words, asideAt: nowIso } })
}

/**
 * **Bring my words back**: the set put aside goes to the form. A form that holds unsaved words of its own hands them
 * in as `formWords`, and they become the set put aside, so the press swaps the two and loses neither.
 */
export function bringBack(store: TypedWordsStore, paperId: string, formWords: TypedWords | null, nowIso: string): { store: TypedWordsStore; words: TypedWords | null } {
  const aside = store[paperId]?.aside
  if (!aside) return { store, words: null }
  const words: TypedWords = { fields: aside.fields, keptAt: aside.keptAt, paperStamp: aside.paperStamp }
  // Back in the form they are unsaved words again, kept from this press on and under the time they were typed.
  return { store: withPaper(store, paperId, formWords ? { live: words, aside: { ...formWords, asideAt: nowIso } } : { live: words }), words }
}

/**
 * What **Edit** opens on. Kept words that read as the paper does now are nothing to bring back: the paper was saved
 * with them somewhere else, and `stale` says to drop them. So it says of words kept for a paper that is a secrecy
 * paper now.
 */
export function wordsToOpenOn(store: TypedWordsStore, row: ContractBookTemplateDocument): { own: LibraryFormFields; kept: TypedWords | null; stale: boolean; paperSavedSince: boolean } {
  const own = paperFormFields(row)
  const live = store[row.id]?.live ?? null
  if (!live) return { own, kept: null, stale: false, paperSavedSince: false }
  // A paper ticked as a secrecy paper since: its words are not brought back from a computer either.
  if (sameWords(live.fields, own) || !wordsMayBeKept(row.tags, live.fields)) return { own, kept: null, stale: true, paperSavedSince: false }
  return { own, kept: live, stale: false, paperSavedSince: paperSavedSince(live, row) }
}

/** True when the paper was saved after these words were kept: its stamp is not the one the form opened on. */
export function paperSavedSince(words: Pick<TypedWords, 'paperStamp'>, row: Pick<ContractBookTemplateDocument, 'updated_at'>): boolean {
  return words.paperStamp != null && row.updated_at != null && words.paperStamp !== row.updated_at
}

/** The day a set put aside is dropped. */
export function asideEndsAt(asideAt: string): Date {
  return new Date(Date.parse(asideAt) + TYPED_WORDS_ASIDE_DAYS * DAY_MS)
}

export interface TypedWordsTimeFormat {
  locale?: string
  /** This computer's own zone when unset: kept words are this computer's moment. */
  timeZone?: string
}

/** "Dec 4 at 2:14 PM": when words were kept. */
export function formatTypedWordsWhen(iso: string, fmt: TypedWordsTimeFormat = {}): string {
  const at = new Date(iso)
  const day = at.toLocaleDateString(fmt.locale ?? 'en-US', { month: 'short', day: 'numeric', timeZone: fmt.timeZone })
  const time = at.toLocaleTimeString(fmt.locale ?? 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: fmt.timeZone })
  return `${day} at ${time}`
}

/** "2:14 PM": the quiet line's time. */
export function formatTypedWordsTime(iso: string, fmt: TypedWordsTimeFormat = {}): string {
  return new Date(iso).toLocaleTimeString(fmt.locale ?? 'en-US', { hour: 'numeric', minute: '2-digit', timeZone: fmt.timeZone })
}

/** "Jan 3": the day a set put aside is dropped. */
export function formatTypedWordsDay(at: Date, fmt: TypedWordsTimeFormat = {}): string {
  return at.toLocaleDateString(fmt.locale ?? 'en-US', { month: 'short', day: 'numeric', timeZone: fmt.timeZone })
}

/** Every word a person reads about kept words. A value stands apart from its sentence, so the screen draws it alone. */
export const TYPED_WORDS = {
  /** A row whose paper has unsaved words here. */
  rowLive: 'Unsaved words on this computer',
  /** A row whose paper has words put aside here. */
  rowAside: 'Words put aside on this computer',
  /** The panel that opens an Edit form on kept words: *Your words from* **Dec 4 at 2:14 PM** *are back.* */
  backLead: 'Your words from',
  backTail: 'are back.',
  backWhy: 'This form was left before they were saved. They were kept on this computer.',
  backSavedSince: 'This paper was saved again after these words were kept. See how they differ before you save.',
  carryOn: 'Carry on writing',
  seeDiffer: 'See how they differ',
  hideDiffer: 'Hide how they differ',
  differList: 'How your words differ from the saved paper',
  putAside: 'Put my words aside',
  putAsideHelp: `Put my words aside opens the saved paper. Your words stay one press away for ${TYPED_WORDS_ASIDE_DAYS} days.`,
  /** The line of a set put aside: *Words from* **Dec 4 at 2:14 PM** *are put aside on this computer until* **Jan 3**. */
  asideLead: 'Words from',
  asideMid: 'are put aside on this computer until',
  bringBack: 'Bring my words back',
  bringBackSwap: 'Bring my words back puts aside what this form holds now.',
  /** The quiet line under an unsaved form: *Your words are kept on this computer. Last kept at* **2:14 PM**. */
  quiet: 'Your words are kept on this computer.',
  quietAt: 'Last kept at',
  quietSecrecy: 'The words of a secrecy paper are not kept on this computer.',
  quietRefused: 'This computer could not keep your words. Save before you leave this form.',
} as const
