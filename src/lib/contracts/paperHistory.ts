/**
 * A Contract library paper's own page: **Every version** it has had and **Every copy sent** (the contract editor's
 * design of 2026-11-29, change 5, the owner's "Build all of it"). Pure: no React, no supabase.
 *
 * What it reads, and nothing else:
 *   - `contract_text_versions`, one row per save of a paper's words, name, format or version date (v2.8968).
 *   - `person_contract_documents`, one row per copy made for a person, a company or an outside party.
 *   - `person_contract_documents_removed`, a copy that was out and was then taken back or deleted (v2.8981), once
 *     that table is on prod.
 *
 * A copy says which wording it carries by its own pointer (`applied_text_version_id`, v2.8981) when it has one, and
 * by its words when it has none: the newest version whose words and format equal the copy's. A copy whose words are
 * no version of the paper was changed for that send, and the page says so.
 */
import { endOfYmdInAppTzMs } from '../../utils/dateUtils'
import { formatAppliedVersionPlainDate, isoToPlainDateInAppTz } from '../personContractAppliedDate'
import type { ContractTextVersion } from './contractTextHistory'
import { paperNameKey } from './libraryPressName'

export const PAPER_HISTORY_PRESS = 'History'

export const PAPER_HISTORY_WORDS = {
  versions: 'Every version',
  copies: 'Every copy sent',
  standsToday: 'stands today',
  openWords: 'Open the words',
  openPdf: 'Open the PDF',
  closeWords: 'Close the words',
  back: 'Back to the library',
  /** A copy whose words are no version of the paper. */
  changedForSend: 'words changed for this send',
  /** A copy with no words of its own: a form, or a link alone. */
  noWords: 'no words of its own',
  /** Said over Every copy sent when the kept records of removed copies did not read. */
  removedUnread: 'The copies taken back or deleted did not read, so they are not listed here.',
  /** Said under Every version while the paper's words today are in no row of its history. */
  todayNotKept: 'What the paper says today is not in its history yet. Its next save is kept.',
  /** Under a version: opens who signed it, by name, with the day. */
  whoSigned: 'Who signed',
  closeWhoSigned: 'Close who signed',
} as const

/** The paper as the library holds it today. */
export interface PaperToday {
  id: string
  document_name: string
  book_body_html: string | null
  book_body_format: string
}

const sameWords = (a: string | null | undefined, b: string | null | undefined): boolean => (a ?? '').trim() === (b ?? '').trim()

/** A day in words, from a plain date or a timestamp: *Nov 3, 2026*. Empty when there is none. */
export function paperDayWords(value: string | null | undefined): string {
  const v = (value ?? '').trim()
  if (!v) return ''
  return formatAppliedVersionPlainDate(v) ?? formatAppliedVersionPlainDate(isoToPlainDateInAppTz(v)) ?? ''
}

export interface PaperVersionLine {
  id: string
  /** 1 for the first wording kept, counting up. The row a delete wrote has none. */
  number: number | null
  /** *Version 3*, or *Deleted* for the row a delete wrote. */
  title: string
  kind: 'first' | 'changed' | 'deleted'
  /** The day it was saved, in words. */
  savedOn: string
  /** The moment it was saved, as the history holds it: what a copy's own day is weighed against. */
  savedAt: string
  savedBy: string | null
  /** True for the one version whose words are what the paper says today. */
  standsToday: boolean
  name: string | null
  body: string
  format: string
  /** What this save changed from the one before it, each a sentence. One line for the first. */
  changed: string[]
  /** The wording before this save, when this save changed the words: what **See what changed** compares with. */
  before: { title: string; body: string; format: string } | null
  /** How many copies sent carry this wording. */
  copies: number
}

const FORMAT_WORDS: Record<string, string> = { html: 'HTML', plain: 'plain text', markdown: 'Markdown' }
const formatWord = (f: string): string => FORMAT_WORDS[f] ?? f

/**
 * A paper's versions, newest first. `rows` are the paper's own rows of `contract_text_versions`, in any order.
 * `nameOf` answers who saved one. `today` is the paper as it stands, or null once it is deleted.
 */
export function paperVersionLines(
  rows: ReadonlyArray<ContractTextVersion>,
  today: PaperToday | null,
  nameOf: (userId: string | null) => string | null = () => null,
): PaperVersionLine[] {
  const oldestFirst = [...rows].sort((a, b) => a.changed_at.localeCompare(b.changed_at) || (a.change_kind === 'baseline' ? -1 : b.change_kind === 'baseline' ? 1 : a.id.localeCompare(b.id)))
  const lines: PaperVersionLine[] = []
  let number = 0
  let before: ContractTextVersion | null = null
  for (const row of oldestFirst) {
    if (row.change_kind === 'removed') {
      lines.push({ id: row.id, number: null, title: 'Deleted', kind: 'deleted', savedOn: paperDayWords(row.changed_at), savedAt: row.changed_at, savedBy: nameOf(row.changed_by), standsToday: false, name: row.name, body: '', format: row.body_format, changed: ['The paper was deleted from the library. Its words are the version before this.'], before: null, copies: 0 })
      continue
    }
    number += 1
    const changed: string[] = []
    if (!before) changed.push(row.change_kind === 'baseline' ? 'The paper as it stood when its history began.' : 'The paper as it was first saved.')
    else {
      if (!sameWords(before.body, row.body)) changed.push('The words changed.')
      if ((before.name ?? '').trim() !== (row.name ?? '').trim() && (before.name ?? '').trim()) changed.push(`The name changed from ${(before.name ?? '').trim()}.`)
      if (before.body_format !== row.body_format) changed.push(`The format changed from ${formatWord(before.body_format)} to ${formatWord(row.body_format)}.`)
      if ((before.version_date ?? '') !== (row.version_date ?? '')) changed.push(row.version_date ? `The version date was set to ${paperDayWords(row.version_date)}.` : 'The version date went back to the day of the last save.')
    }
    const wordsBefore = before && !sameWords(before.body, row.body) ? { title: `Version ${number - 1}`, body: before.body, format: before.body_format } : null
    lines.push({ id: row.id, number, title: `Version ${number}`, kind: before ? 'changed' : 'first', savedOn: paperDayWords(row.changed_at), savedAt: row.changed_at, savedBy: nameOf(row.changed_by), standsToday: false, name: row.name, body: row.body, format: row.body_format, changed, before: wordsBefore, copies: 0 })
    before = row
  }
  // The version that stands: the newest whose words and format are the paper's own today.
  if (today) {
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const l = lines[i]!
      if (l.kind === 'deleted') continue
      if (sameWords(l.body, today.book_body_html) && l.format === today.book_body_format) l.standsToday = true
      break
    }
  }
  return lines.reverse()
}

/** Whether to say the paper's words today are in no row yet: it has words, and no version stands. */
export function paperTodayNotKept(lines: ReadonlyArray<PaperVersionLine>, today: PaperToday | null): boolean {
  if (!today || !(today.book_body_html ?? '').trim()) return false
  return !lines.some((l) => l.standsToday)
}

/** A copy as the page reads it, from the copies' table or from the kept records of removed ones. */
export interface PaperCopySource {
  id: string
  person_name: string
  party_name?: string | null
  signer_name?: string | null
  company_name?: string | null
  document_name: string
  status: string
  sent_at: string | null
  signed_at: string | null
  signing_body_html: string | null
  signing_body_format?: string | null
  applied_contract_template_document_id: string | null
  applied_text_version_id?: string | null
  /** Set on a kept record: the day the copy was taken back or deleted. */
  removed_at?: string | null
}

export interface PaperCopyLine {
  id: string
  /** Who it went to: the company or the party when it has one, the person otherwise. */
  who: string
  /** Who signs for a company or a party, when the copy names them. */
  signer: string | null
  state: 'waiting' | 'signed' | 'received'
  stateWords: string
  sentOn: string
  signedOn: string
  /** True for a copy that was taken back or deleted: the page reads its kept record. */
  removed: boolean
  /** The day a removed copy was taken back or deleted, in words. Empty for a copy that stands. */
  removedOn: string
  /** The version it carries, or null. */
  versionId: string | null
  /** *Version 2*, or the words that say why it names none. */
  wording: string
  /**
   * Who it went to, in words no other listed copy has: the name alone, then with its day, then with its place among
   * the copies of that day. A press on a copy is named with it, so no two read alike (a walk of 2026-11-29).
   */
  pressWho: string
  /** The copy's own words as it went, and their format. Empty for a form or a link alone. */
  body: string
  format: string
  /** Whether the copy has a PDF to ask for: it stands, and it has words of its own. A form's PDF is its own press. */
  hasPdf: boolean
}

const PREFIXED = /^[a-z-]+:[0-9a-f-]{36}$/i

function copyWho(c: PaperCopySource): { who: string; signer: string | null } {
  const party = (c.party_name ?? '').trim() || (c.company_name ?? '').trim()
  const signer = (c.signer_name ?? '').trim() || null
  if (party) return { who: party, signer }
  const person = c.person_name.trim()
  // A company's or a party's own paper holds a key in the name column, never a name to print.
  if (PREFIXED.test(person)) return { who: signer ?? 'An outside company', signer: null }
  return { who: person, signer: null }
}

/**
 * The version a copy's words are, when the copy holds no pointer of its own. A paper's words can come back: version
 * 5 may say what version 1 said. The copy then carries the one that stood when it went, the newest of them saved on
 * or before the copy's own day. A copy older than every one of them carries the oldest, and a copy with no day the
 * newest (a walk of 2026-11-29 read two old copies as the newest version).
 */
export function versionOfWords(versions: ReadonlyArray<PaperVersionLine>, words: string, format: string, at: string | null | undefined): PaperVersionLine | null {
  // `versions` are newest first.
  const same = versions.filter((v) => v.kind !== 'deleted' && v.format === format && sameWords(v.body, words))
  if (same.length <= 1 || !at) return same[0] ?? null
  // A plain day (a signed day) is weighed as the end of that day, in the company's own calendar.
  const day = at.trim()
  const when = /^\d{4}-\d{2}-\d{2}$/.test(day) ? endOfYmdInAppTzMs(day) : Date.parse(at)
  if (Number.isNaN(when)) return same[0] ?? null
  return same.find((v) => Date.parse(v.savedAt) <= when) ?? same[same.length - 1] ?? null
}

/** Whether a copy was ever out: sent, signed or received, or with a sent or a signed day. */
export function copyWasOut(c: Pick<PaperCopySource, 'status' | 'sent_at' | 'signed_at'>): boolean {
  return c.status === 'sent' || c.status === 'signed' || c.status === 'received' || !!c.sent_at || !!c.signed_at
}

/** Whether a copy is this paper's: it names the paper, or it names none and has the paper's name. */
export function copyIsOfPaper(c: Pick<PaperCopySource, 'applied_contract_template_document_id' | 'document_name'>, paper: Pick<PaperToday, 'id' | 'document_name'>): boolean {
  if (c.applied_contract_template_document_id) return c.applied_contract_template_document_id === paper.id
  return paperNameKey(c.document_name) !== '' && paperNameKey(c.document_name) === paperNameKey(paper.document_name)
}

/**
 * The paper's copies that were out, newest first, each with the wording it carries, and the versions with their
 * copies counted. `removed` are the kept records of copies taken back or deleted: one whose id is a standing copy's
 * is left out, since that copy was put back.
 */
export function paperCopyLines(input: {
  paper: Pick<PaperToday, 'id' | 'document_name'>
  versions: ReadonlyArray<PaperVersionLine>
  copies: ReadonlyArray<PaperCopySource>
  removed?: ReadonlyArray<PaperCopySource>
}): { copies: PaperCopyLine[]; versions: PaperVersionLine[] } {
  const standing = input.copies.filter((c) => copyIsOfPaper(c, input.paper) && copyWasOut(c))
  const standingIds = new Set(standing.map((c) => c.id))
  const gone = (input.removed ?? []).filter((c) => copyIsOfPaper(c, input.paper) && !standingIds.has(c.id))
  const byId = new Map(input.versions.map((v) => [v.id, v]))
  const counts = new Map<string, number>()
  const lines = [...standing.map((c) => ({ c, removed: false })), ...gone.map((c) => ({ c, removed: true }))].map(({ c, removed }): PaperCopyLine & { at: string } => {
    const words = (c.signing_body_html ?? '').trim()
    const format = c.signing_body_format ?? 'html'
    let version = c.applied_text_version_id ? (byId.get(c.applied_text_version_id) ?? null) : null
    // No pointer, or one this page cannot see: the newest version whose words and format are the copy's.
    if (!version && words) version = versionOfWords(input.versions, words, format, c.sent_at ?? c.signed_at ?? null)
    if (version) counts.set(version.id, (counts.get(version.id) ?? 0) + 1)
    const state: PaperCopyLine['state'] = c.status === 'signed' ? 'signed' : c.status === 'received' ? 'received' : 'waiting'
    const removedOn = removed ? paperDayWords(c.removed_at) : ''
    const stateWords = removed
      ? state === 'signed' ? 'Signed, then deleted' : state === 'received' ? 'Received, then deleted' : 'Taken back'
      : state === 'signed' ? 'Signed' : state === 'received' ? 'Received' : 'Waiting to be signed'
    return {
      id: c.id,
      ...copyWho(c),
      state,
      stateWords,
      sentOn: paperDayWords(c.sent_at),
      signedOn: paperDayWords(c.signed_at),
      removed,
      removedOn,
      versionId: version?.id ?? null,
      wording: version ? version.title : words ? PAPER_HISTORY_WORDS.changedForSend : PAPER_HISTORY_WORDS.noWords,
      pressWho: '',
      body: words,
      format,
      hasPdf: !removed && words !== '',
      at: c.sent_at ?? c.signed_at ?? c.removed_at ?? '',
    }
  })
  lines.sort((a, b) => b.at.localeCompare(a.at) || a.who.localeCompare(b.who))
  // Each copy's name for its presses: no two alike. The name alone, then with its day, then with its place in that day.
  const count = (keys: ReadonlyArray<string>): Map<string, number> => {
    const m = new Map<string, number>()
    for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1)
    return m
  }
  const perWho = count(lines.map((l) => l.who))
  const dated = lines.map((l) => ((perWho.get(l.who) ?? 0) > 1 && l.sentOn ? `${l.who}, sent ${l.sentOn}` : l.who))
  const perDated = count(dated)
  const nth = new Map<string, number>()
  lines.forEach((l, at) => {
    const name = dated[at]!
    if ((perDated.get(name) ?? 0) <= 1) {
      l.pressWho = name
      return
    }
    const n = (nth.get(name) ?? 0) + 1
    nth.set(name, n)
    l.pressWho = `${name}, copy ${n}`
  })
  return {
    copies: lines.map(({ at: _at, ...line }) => line),
    versions: input.versions.map((v) => ({ ...v, copies: counts.get(v.id) ?? 0 })),
  }
}

/**
 * Said under **Every version** when a listed copy carries no words of its own (finding 611). A form's copy is its
 * boxes, and a link's is its link, so no version counts it. A form's page then read *0 copies sent carry it* on its
 * one version beside *1 copy, 1 signed*, as if nobody held the paper. Null when every copy carries words.
 */
export function paperNoWordsNote(copies: ReadonlyArray<Pick<PaperCopyLine, 'wording'>>): string | null {
  const n = copies.filter((c) => c.wording === PAPER_HISTORY_WORDS.noWords).length
  if (n === 0) return null
  return n === 1 ? '1 copy sent carries no words of its own. No version counts it.' : `${n} copies sent carry no words of their own. No version counts them.`
}

/** The page's counts line, as its values: copies sent, and of them signed or received, waiting, and removed. */
export function paperCopyCounts(copies: ReadonlyArray<PaperCopyLine>): { sent: number; signed: number; waiting: number; removed: number } {
  let signed = 0
  let waiting = 0
  let removed = 0
  for (const c of copies) {
    if (c.removed) removed += 1
    else if (c.state === 'waiting') waiting += 1
    else signed += 1
  }
  return { sent: copies.length, signed, waiting, removed }
}

/** A version's copies as its own line says them: who signed it, who has yet to, and what was taken back. */
export interface PaperVersionSigning {
  /** Standing copies that are signed or received. */
  signed: number
  /** Standing copies that are out and not signed. */
  waiting: number
  /** Copies taken back or deleted, signed or not. */
  removed: number
  /** The standing copies that are signed or received, newest first: who, the day, and the copy whose PDF opens. */
  signers: PaperCopyLine[]
}

/**
 * Who signed one version (punch list #459, step 1; the owner's question of 2026-11-30, *for every version should we
 * see who has signed it?*). Read from the lines the page already holds: a copy is tied to its version above, so this
 * groups and counts, and reads nothing new. A copy that was taken back or deleted is counted apart, and names nobody:
 * its paper is gone.
 */
export function paperVersionSigning(copies: ReadonlyArray<PaperCopyLine>, versionId: string): PaperVersionSigning {
  const out: PaperVersionSigning = { signed: 0, waiting: 0, removed: 0, signers: [] }
  for (const c of copies) {
    if (c.versionId !== versionId) continue
    if (c.removed) out.removed += 1
    else if (c.state === 'waiting') out.waiting += 1
    else {
      out.signed += 1
      out.signers.push(c)
    }
  }
  return out
}

/** One signer whose signed copy carries a version that no longer stands. */
export interface PaperEarlierSigner {
  /** The copy that holds their signature. */
  copyId: string
  who: string
  signer: string | null
  /** *Version 2*: the wording they signed. */
  version: string
  signedOn: string
  received: boolean
}

/** What the head of the page says when the wording is newer than what some people signed. */
export interface PaperEarlierSigners {
  /** *Version 4*: the wording that stands today. */
  stands: string
  /** How many signers hold a signed copy of the wording that stands. */
  current: number
  /** The signers whose newest signed copy carries an earlier wording, newest first. */
  earlier: PaperEarlierSigner[]
}

const signerKey = (c: Pick<PaperCopyLine, 'who' | 'signer'>): string => `${c.who.trim().toLowerCase()}|${(c.signer ?? '').trim().toLowerCase()}`

/**
 * The signers of earlier wordings, for the note at the head of the page (punch list #459, step 1). A signer is who
 * the copy went to, with who signs for them. One who signed an earlier version and then the one that stands is not
 * listed: their newest signature is today's words. A copy changed for its send carries no version and is in neither
 * count, since the page cannot say its words are older or newer. Null when no version stands or nobody is behind.
 */
export function paperEarlierSigners(versions: ReadonlyArray<PaperVersionLine>, copies: ReadonlyArray<PaperCopyLine>): PaperEarlierSigners | null {
  const stands = versions.find((v) => v.standsToday)
  if (!stands) return null
  const titleOf = new Map(versions.map((v) => [v.id, v.title]))
  const signed = copies.filter((c) => !c.removed && c.state !== 'waiting' && c.versionId != null && titleOf.has(c.versionId))
  const current = new Set(signed.filter((c) => c.versionId === stands.id).map(signerKey))
  const seen = new Set<string>()
  const earlier: PaperEarlierSigner[] = []
  // `copies` are newest first, so the first copy met for a signer is their newest.
  for (const c of signed) {
    const key = signerKey(c)
    if (current.has(key) || seen.has(key)) continue
    seen.add(key)
    earlier.push({ copyId: c.id, who: c.who, signer: c.signer, version: titleOf.get(c.versionId!)!, signedOn: c.signedOn, received: c.state === 'received' })
  }
  return earlier.length === 0 ? null : { stands: stands.title, current: current.size, earlier }
}

/**
 * Everyone who holds a signed copy of the paper, each once, by their newest signature (punch list #459, step 4). The
 * Edit form reads it before a save: these are the people who signed the words a save is about to change. A copy
 * changed for its send names its own words in place of a version.
 */
export function paperSigners(versions: ReadonlyArray<PaperVersionLine>, copies: ReadonlyArray<PaperCopyLine>): PaperEarlierSigner[] {
  const titleOf = new Map(versions.map((v) => [v.id, v.title]))
  const seen = new Set<string>()
  const out: PaperEarlierSigner[] = []
  for (const c of copies) {
    if (c.removed || c.state === 'waiting') continue
    const key = signerKey(c)
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ copyId: c.id, who: c.who, signer: c.signer, version: (c.versionId ? titleOf.get(c.versionId) : null) ?? c.wording, signedOn: c.signedOn, received: c.state === 'received' })
  }
  return out
}
