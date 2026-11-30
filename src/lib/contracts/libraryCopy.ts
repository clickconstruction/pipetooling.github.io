/**
 * The Contract library's **Make a copy**, **Save and send…** and its find box: the rules and the words (the contract
 * editor's design of 2026-11-29, changes 1 and 2, the owner's "Yes, every pick"). Pure: no React, no supabase.
 *
 * Until now nothing copied a paper. A new paper from an old one was eight presses and a copy and paste by hand, with
 * two rules the screen never said: the format had to match the first paper's, and a paper had to be put in a packet.
 * The road most people took was **Edit** on the first paper, which changed it for everyone.
 *
 * What a copy carries: the words, their format, the audience, the packet and the link. What it leaves behind, each
 * for a reason:
 *   - **The kept tags** (`kept-from:` and its kin). They say an attorney read the words a builder made. A copy is made
 *     to be changed, so it must never read *Read by an attorney* for words no one read.
 *   - **The Secrecy agreement tick.** It lists a paper in a site's panel and in the ask window. A copy that kept it
 *     would be a second secrecy agreement nobody chose. The form offers the tick, unticked.
 *   - **The version date.** It is the first paper's own. The copy's is the day it is saved.
 *
 * What is never copied here: a form, whose entry is one per form template and whose boxes live on its pages, and a
 * paper built from settings, which has clauses and no words of its own.
 */
import { tagsWithoutBuilder } from './builderTag'
import { tagsWithoutCopyOf } from './copyOfTag'
import { tagsWithoutKept } from './keptPaper'
import { paperNameKey } from './libraryPressName'
import { isSecrecyPaper, tagsWithoutSecrecy } from './secrecyTag'

export const MAKE_A_COPY_PRESS = 'Make a copy'
/** On a version's row of the paper's own page: the same copy, started on that version's words. */
export const COPY_FROM_VERSION_PRESS = 'Make a copy from this version'
export const SAVE_AND_SEND_PRESS = 'Save and send…'
export const FIND_A_PAPER_HINT = 'Find a paper'

/** What the kernel reads of a library row. `settings_def` and `form_template_id` say what kind of paper it is. */
export interface LibraryCopySource {
  id: string
  template_id: string
  document_name: string
  book_body_html: string | null
  book_body_format: string
  tags: ReadonlyArray<string> | null
  audience?: string | null
  canonical_document_url?: string | null
  form_template_id?: string | null
  settings_def?: unknown
}

/** Why a row has no **Make a copy**, in words for its title, or null when it has one. */
export function copyRefusal(row: Pick<LibraryCopySource, 'form_template_id' | 'settings_def'>): string | null {
  if (row.settings_def != null) return 'This paper is built from settings. Keep its words as a paper first, then copy that.'
  if ((row.form_template_id ?? '').trim()) return 'This paper is a form. Its boxes are drawn on its pages in the Forms tab, so it is not copied here.'
  return null
}

/**
 * The name a copy starts with: `Vendor secrecy agreement (copy)`. The office types over it. A name the packet already
 * holds gets a number, since two papers of one name cannot share a packet.
 */
export function copyName(sourceName: string, namesInPacket: ReadonlyArray<string | null | undefined>): string {
  const base = sourceName.trim() || 'Paper'
  const has = new Set(namesInPacket.map(paperNameKey))
  const first = `${base} (copy)`
  if (!has.has(paperNameKey(first))) return first
  for (let n = 2; n < 1000; n += 1) {
    const next = `${base} (copy ${n})`
    if (!has.has(paperNameKey(next))) return next
  }
  return first
}

/** What the new-paper form opens on for a copy. Nothing is saved until the form's own Save. */
export interface LibraryCopyDraft {
  templateId: string
  documentName: string
  body: string
  format: string
  audience: 'staff' | 'customer' | 'sub'
  /** The tags for the Tags box: no kept tag and no secrecy tag is ever in it. */
  tags: string[]
  /** Always off: the tick is the office's to give the copy. */
  secrecy: false
  canonicalUrl: string
  /** Empty: the copy's version date is the day it is saved. */
  versionDate: ''
  copiedFrom: { id: string; name: string }
  /** What the first paper had that the copy does not, each a sentence for the form. Empty when nothing was left. */
  leftBehind: string[]
}

export const COPY_LEFT_WORDS = {
  secrecy: 'The copy does not carry the Secrecy agreement tick. Tick it if this copy is one too.',
  kept: 'The copy is not marked as read by an attorney. Its words are yours to change.',
} as const

const audienceOf = (a: string | null | undefined): 'staff' | 'customer' | 'sub' => (a === 'customer' ? 'customer' : a === 'sub' ? 'sub' : 'staff')

/** The draft **Make a copy** opens. `namesInPacket` are the papers of the first paper's own packet. */
export function copyDraft(row: LibraryCopySource, namesInPacket: ReadonlyArray<string | null | undefined>): LibraryCopyDraft {
  const all = [...(row.tags ?? [])]
  const withoutKept = tagsWithoutKept(all)
  const leftBehind: string[] = []
  if (isSecrecyPaper(all)) leftBehind.push(COPY_LEFT_WORDS.secrecy)
  if (withoutKept.length !== all.length) leftBehind.push(COPY_LEFT_WORDS.kept)
  return {
    templateId: row.template_id,
    documentName: copyName(row.document_name, namesInPacket),
    body: row.book_body_html ?? '',
    format: row.book_body_format,
    audience: audienceOf(row.audience),
    // The tag that says where the first paper was itself copied from stays behind: a copy names the paper it was made from.
    // So does the tag that names the builder a paper is fed by: one builder feeds one paper, never its copy too.
    tags: tagsWithoutBuilder(tagsWithoutCopyOf(tagsWithoutSecrecy(withoutKept))),
    secrecy: false,
    canonicalUrl: (row.canonical_document_url ?? '').trim(),
    versionDate: '',
    copiedFrom: { id: row.id, name: row.document_name.trim() },
    leftBehind,
  }
}

/** An earlier wording a copy can start from: its name on the paper's page, its words and their format. */
export interface CopyFromVersion {
  /** *Version 2*, as the paper's own page names it. */
  title: string
  body: string
  format: string
}

/**
 * The draft **Make a copy from this version** opens: the paper's copy in every way but its words and their format,
 * which are that version's. The paper today is not changed, and neither is its history.
 */
export function copyDraftFromVersion(row: LibraryCopySource, namesInPacket: ReadonlyArray<string | null | undefined>, version: CopyFromVersion): LibraryCopyDraft & { fromVersion: string } {
  return { ...copyDraft(row, namesInPacket), body: version.body, format: version.format, fromVersion: version.title.trim() }
}

/** The form's heading and its one line, for a copy. `versionTitle` is set for a copy started from an earlier wording. */
export function copyFormWords(sourceName: string, versionTitle?: string | null): { title: string; lead: string } {
  const name = sourceName.trim() || 'this paper'
  const stays = `${sourceName.trim() || 'The first paper'} stays as it is.`
  const version = (versionTitle ?? '').trim()
  if (version) return { title: `A copy of ${name}, from ${version}`, lead: `It starts with the words of ${version}. Change them and save. ${stays}` }
  return { title: `A copy of ${name}`, lead: `It starts with the same words. Change them and save. ${stays}` }
}

/**
 * The papers the find box keeps: every word typed is found in the paper's name, one of its own tags or its packet's
 * name, without case. Nothing typed keeps all, in the order given. A kept tag and the secrecy tag are not searched:
 * the row says both in words of its own. `rowSaysOf` hands in what else a row reads in words: a copy's *Copy of …*
 * line, so typing what the row says finds the row (finding 638). The tag behind that line is still not searched.
 */
export function libraryPapersMatching<T extends Pick<LibraryCopySource, 'document_name' | 'tags' | 'template_id'>>(
  rows: ReadonlyArray<T>,
  typed: string,
  packetNameOf: (templateId: string) => string | null | undefined = () => null,
  rowSaysOf: (row: T) => string | null | undefined = () => null,
): T[] {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return [...rows]
  return rows.filter((r) => {
    const hay = [r.document_name, ...tagsWithoutBuilder(tagsWithoutCopyOf(tagsWithoutSecrecy(tagsWithoutKept(r.tags)))), packetNameOf(r.template_id) ?? '', rowSaysOf(r) ?? ''].join(' ').toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

/**
 * Why **Save and send…** cannot go, or null when it can. Send a paper sends a paper's words or its link, so a paper
 * with neither is saved by **Save** and sent once it has one.
 */
export function saveAndSendRefusal(input: { body: string; canonicalUrl: string }): string | null {
  if (input.body.trim() || input.canonicalUrl.trim()) return null
  return 'Write the paper’s words or give its link first. A paper with neither cannot be sent.'
}

/** The find box's count, as its two values: how many papers it keeps, of how many. */
export function libraryFindCount(kept: number, all: number): { kept: string; all: string; noun: string } {
  return { kept: String(kept), all: String(all), noun: all === 1 ? 'paper' : 'papers' }
}

/** Whether the library draws its find box: a short list is read at a glance and needs none. */
export function libraryShowsFind(paperCount: number): boolean {
  return paperCount > 6
}
