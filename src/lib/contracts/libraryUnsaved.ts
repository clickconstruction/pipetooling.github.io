/**
 * Unsaved words in the Contract library's Add and Edit forms (finding 755). The window used to close on Escape or
 * **Close** with no look at the form, so a paper's words, typed and not yet saved, went with it. These are the pure
 * parts: what a form holds as one mark, whether it changed since it opened, and the words of the ask.
 *
 * A form counts as changed only when a box reads differently from how the form opened. A copy's form opens on the
 * first paper's words, and an Edit form on the paper's own, so neither asks until something in it is changed, and a
 * change put back by hand asks nothing.
 *
 * The ask also lists what would be lost (finding 793, the owner's words of 2026-12-02): one line a changed box, the
 * old words and then the new. `libraryFormChanges` reads the two marks back into those lines.
 */
import { formatAppliedVersionPlainDate } from '../personContractAppliedDate'
import { ADD_CONTRACT_WORDS, NEW_PACKET } from './libraryAddContract'
import { SECRECY_TICK_WORDS, SECRECY_WHO_WORDS, parseSecrecyWho } from './secrecyTag'
import { TEMPLATE_WORDS } from './templateShelf'

/** Every box of the Add or Edit form, as the form holds it. */
export type LibraryFormFields = {
  name: string
  body: string
  format: string
  tags: string
  audience: string
  secrecy: boolean
  link: string
  versionDate: string
  /** **Keep it on the template shelf** (punch list #459, step 6). A form that says nothing of it holds it not ticked. */
  template?: boolean
  /** The Add form's packet pick, and the name typed for a new packet. An Edit form has neither. */
  packet?: string
  newPacket?: string
  /** **Who signs it**, beside the tick (punch list #457): one of the three, or nothing while nobody has chosen or the tick is off. */
  secrecyWho?: string
}

/**
 * The boxes in the order the mark holds them. The mark names no box, so this one list is what writes it and what
 * reads it back: a box added here is in both.
 */
export const LIBRARY_FORM_FIELDS = ['name', 'body', 'format', 'tags', 'audience', 'secrecy', 'link', 'versionDate', 'packet', 'newPacket', 'template', 'secrecyWho'] as const satisfies ReadonlyArray<keyof LibraryFormFields>
export type LibraryFormField = (typeof LIBRARY_FORM_FIELDS)[number]

/** What a form holds, as one word that differs when any box does. */
export function libraryFormMark(f: LibraryFormFields): string {
  // A tick the form does not hold reads as not ticked, so words kept before the tick stood still match their paper.
  return JSON.stringify(LIBRARY_FORM_FIELDS.map((field) => f[field] ?? (field === 'template' ? false : '')))
}

/** The form that is open and what it held when it opened. `key` names the form and the time it was opened. */
export type LibraryFormStart = { key: string; mark: string }

/**
 * True when the open form holds something it did not open with. No form open, or a form whose opening mark is not
 * read yet, holds nothing unsaved.
 */
export function libraryFormUnsaved(start: LibraryFormStart | null, key: string | null, mark: string | null): boolean {
  if (key == null || mark == null || start == null || start.key !== key) return false
  return start.mark !== mark
}

/** The ask before the window closes on a changed form. The red press names the act. */
export const LIBRARY_CLOSE_ASK_WORDS = {
  title: 'Close without saving?',
  body: 'This form holds changes that are not saved. Closing drops them.',
  confirm: 'Close without saving',
  cancel: 'Keep editing',
} as const

/** Each box by the name a person reads on the form. */
export const LIBRARY_FORM_FIELD_LABELS: Record<LibraryFormField, string> = {
  name: 'Document name',
  body: 'Library body',
  format: 'Format',
  tags: 'Tags',
  audience: 'Audience',
  secrecy: SECRECY_TICK_WORDS.label,
  link: 'Canonical document URL',
  versionDate: 'Version date',
  packet: 'Packet',
  newPacket: ADD_CONTRACT_WORDS.newPacketName,
  template: TEMPLATE_WORDS.tick,
  secrecyWho: SECRECY_WHO_WORDS.label,
}

/** The words of the list under the ask. `was` and `now` are read aloud where the eye sees the arrow. */
export const LIBRARY_LOST_WORDS = {
  list: 'Changes that would be lost',
  was: 'was',
  now: 'now',
  empty: 'empty',
  ticked: 'Ticked',
  notTicked: 'Not ticked',
  /** A version date left empty follows the paper's last edit, as the form says. */
  fromLastEdit: 'From last edit',
  /** A packet whose name is not at hand. */
  aPacket: 'another packet',
  /** The words read the same on both sides: two sides that look alike would say nothing. */
  spacing: 'Only spacing or line breaks changed',
} as const

const FORMAT_WORDS: Record<string, string> = { html: 'HTML', plain: 'Plain text', markdown: 'Markdown' }
const AUDIENCE_WORDS: Record<string, string> = { staff: 'Staff', customer: 'Customer', sub: 'Subs' }

/** A value this short is shown whole. */
export const LOST_WHOLE_MAX = 80
/** The most letters kept each side of where a longer value changed. */
export const LOST_CONTEXT = 30
/** The most letters shown of the changed part itself. */
export const LOST_CHANGED_MAX = 120
/** The longest one side can read: the two contexts, the changed part, and a cut mark at each end. */
export const LOST_SIDE_MAX = LOST_CONTEXT + LOST_CHANGED_MAX + LOST_CONTEXT + 2

const CUT = '…'
/** Runs of spaces and line breaks read as one space: the list is a line of words, not the paper's layout. */
const oneLine = (words: string): string => words.replace(/\s+/g, ' ').trim()

/**
 * The two sides of a changed box of words, short enough to read in a small window. A short value shows whole. A long
 * one, a paper's whole body, shows only where the two differ: up to `LOST_CONTEXT` letters of the same words before,
 * up to `LOST_CHANGED_MAX` of the changed part, and up to `LOST_CONTEXT` after, with a cut mark where words were
 * left out. The same words before and after start and end on a whole word where one is near. Never the paper twice.
 */
export function lostExcerpts(fromRaw: string, toRaw: string): { from: string; to: string } {
  const from = oneLine(fromRaw)
  const to = oneLine(toRaw)
  if (from.length <= LOST_WHOLE_MAX && to.length <= LOST_WHOLE_MAX) return { from, to }
  const shorter = Math.min(from.length, to.length)
  let same = 0
  while (same < shorter && from[same] === to[same]) same++
  let sameEnd = 0
  while (sameEnd < shorter - same && from[from.length - 1 - sameEnd] === to[to.length - 1 - sameEnd]) sameEnd++
  // The same words before the change, from a word's start.
  let lead = Math.max(0, same - LOST_CONTEXT)
  if (lead > 0) {
    const space = from.indexOf(' ', lead)
    if (space !== -1 && space < same) lead = space + 1
  }
  const before = (lead > 0 ? CUT : '') + from.slice(lead, same)
  const side = (words: string): string => {
    const changedEnd = words.length - sameEnd
    const changed = words.slice(same, changedEnd)
    if (changed.length > LOST_CHANGED_MAX) return before + changed.slice(0, LOST_CHANGED_MAX) + CUT
    // The same words after the change, to a word's end.
    let tail = Math.min(words.length, changedEnd + LOST_CONTEXT)
    if (tail < words.length) {
      const space = words.lastIndexOf(' ', tail)
      if (space > changedEnd) tail = space
    }
    return before + changed + words.slice(changedEnd, tail) + (tail < words.length ? CUT : '')
  }
  return { from: side(from), to: side(to) }
}

/** One changed box, as the ask lists it. */
export type LibraryFormChange = {
  field: LibraryFormField
  /** The box's name on the form. */
  label: string
  /** What the box held as the form opened, and what it holds now, as a person reads them. */
  from: string
  to: string
  /** A side that held nothing reads *empty*: a word about the box, not a value from it. */
  fromEmpty: boolean
  toEmpty: boolean
  /** Said in place of the two sides when they would read alike. */
  note?: string
}

/** What the list needs that the mark does not hold. */
export type LibraryFormChangeNames = {
  /** A packet's name by its id: the mark holds the id. */
  packetName?: (id: string) => string | null | undefined
}

function readMark(mark: string): Array<string | boolean> | null {
  try {
    const held: unknown = JSON.parse(mark)
    return Array.isArray(held) && held.length === LIBRARY_FORM_FIELDS.length ? (held as Array<string | boolean>) : null
  } catch {
    return null
  }
}

/** A box that is a pick or a tick, by the words a person sees on it. Null for a box of typed words. */
function pickWords(field: LibraryFormField, held: string | boolean, names: LibraryFormChangeNames): string | null {
  if (field === 'secrecy' || field === 'template') return held === true ? LIBRARY_LOST_WORDS.ticked : LIBRARY_LOST_WORDS.notTicked
  const value = String(held)
  if (field === 'secrecyWho') {
    const who = parseSecrecyWho(value)
    return who ? SECRECY_WHO_WORDS.options[who] : SECRECY_WHO_WORDS.unsaid
  }
  if (field === 'format') return FORMAT_WORDS[value] ?? value
  if (field === 'audience') return AUDIENCE_WORDS[value] ?? value
  if (field === 'versionDate') return value.trim() === '' ? LIBRARY_LOST_WORDS.fromLastEdit : (formatAppliedVersionPlainDate(value) ?? value)
  if (field === 'packet') {
    if (value === '') return ''
    if (value === NEW_PACKET) return ADD_CONTRACT_WORDS.newPacket
    return names.packetName?.(value)?.trim() || LIBRARY_LOST_WORDS.aPacket
  }
  return null
}

/**
 * What a changed form would lose: one line a box that reads differently from how the form opened, in the form's own
 * order. `startMark` is the form as it opened and `nowMark` as it stands, both from `libraryFormMark`. A mark that
 * cannot be read lists nothing, and the ask still asks.
 */
/** Whether every box that differs between two marks is one of `fields`. Marks that cannot be read differ in nothing. */
export function libraryFormChangedOnly(startMark: string, nowMark: string, fields: ReadonlyArray<LibraryFormField>): boolean {
  return libraryFormChanges(startMark, nowMark).every((change) => fields.includes(change.field))
}

export function libraryFormChanges(startMark: string, nowMark: string, names: LibraryFormChangeNames = {}): LibraryFormChange[] {
  const start = readMark(startMark)
  const now = readMark(nowMark)
  if (!start || !now) return []
  const changes: LibraryFormChange[] = []
  LIBRARY_FORM_FIELDS.forEach((field, i) => {
    const was = start[i] as string | boolean
    const is = now[i] as string | boolean
    if (was === is) return
    const label = LIBRARY_FORM_FIELD_LABELS[field]
    const picked = pickWords(field, was, names)
    let from: string
    let to: string
    if (picked != null) {
      from = picked
      to = pickWords(field, is, names) ?? ''
    } else {
      const sides = lostExcerpts(String(was), String(is))
      from = sides.from
      to = sides.to
    }
    // Two boxes of typed words that read alike differ only in their spacing. A pick's two sides are said as they are.
    if (picked == null && from === to) {
      changes.push({ field, label, from: '', to: '', fromEmpty: false, toEmpty: false, note: LIBRARY_LOST_WORDS.spacing })
      return
    }
    changes.push({ field, label, from: from === '' ? LIBRARY_LOST_WORDS.empty : from, to: to === '' ? LIBRARY_LOST_WORDS.empty : to, fromEmpty: from === '', toEmpty: to === '' })
  })
  return changes
}
