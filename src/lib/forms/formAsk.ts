/**
 * What a form will ask its signer, as the send window says it before the paper goes (punch list #452).
 *
 * The office sees the whole ask: one line a question, which must be answered, and what is filled in ahead. A value
 * comes from what the office knows of the party and the signer (`knownDetails`), or from words the office types on the
 * line. The signer can change every one of them. A sensitive box is never filled in ahead: we do not keep its answer.
 *
 * Pure: no React, no supabase. The reads and the write are `formSeedIo.ts`; the list is `PaperAskList.tsx`.
 */
import { askedBoxes, isFilled, schemaForParty, type FormBox, type FormSchema, type FormValues } from './formSchema'
import { aheadOf, detailOf, formatPhone, knownDetails, type PartyFacts } from './formDetails'

export type AskLine = {
  /** The box a typed value is kept under. A set of boxes is named by its first. */
  key: string
  label: string
  must: boolean
  /** The value the paper opens with, or null when the signer starts from nothing. */
  ahead: string | null
  /** What the line says when nothing is filled in ahead. */
  words: string
  /** Whether the office may type a value on this line. */
  canFill: boolean
}

/**
 * How a door reads a form. `roster` is a roster person's own paper: the signing page fills a box set to the roster's
 * name, email or phone when it opens, so that box is the roster's and never the office's to fill here.
 */
export type AskDoor = { roster?: boolean; holds?: RosterHolds }

/**
 * What the person's own roster row holds, by the box's fill (`person_name`, `person_email`, `person_phone`), once it
 * is read (finding 997). The signing page fills from that row alone. A fill with no word here is not known yet, and
 * reads as held.
 */
export type RosterHolds = Readonly<Partial<Record<string, boolean>>>

/** Whether the roster fills this box when the page opens, at a door that sends to a roster person. */
function rosterFills(box: FormBox, door: AskDoor): boolean {
  return door.roster === true && Boolean(box.prefill)
}

/** A box the roster would fill, for a person whose row is read and holds nothing for it: the page opens it empty. */
function rosterLacks(box: FormBox, door: AskDoor): boolean {
  return rosterFills(box, door) && door.holds?.[String(box.prefill)] === false
}

/** Whether the office may fill a box in ahead by hand: a text box of the signer's whose answer we may keep. */
function fillable(box: FormBox, door: AskDoor = {}): boolean {
  return box.type === 'text' && !box.sensitive && detailOf(box) !== 'initials' && !rosterFills(box, door)
}

/**
 * The values a paper opens with. What we know fills each box set to be filled in ahead. What the office typed on a
 * line wins over that, and a line the office emptied stays empty, so the signer types it. Only boxes the office may
 * fill are ever written.
 */
export function askValues(schema: FormSchema, facts: PartyFacts, typed: Readonly<Record<string, string>> = {}, door: AskDoor = {}): FormValues {
  const signer = schemaForParty(schema, 'signer')
  const known = knownDetails(facts)
  const out: FormValues = {}
  for (const b of signer.boxes) {
    if (!fillable(b, door)) continue
    const own = typed[b.key]
    const detail = detailOf(b)
    const cut = (v: string) => (b.maxLength ? v.slice(0, b.maxLength) : v)
    if (own !== undefined) {
      const v = detail === 'phone' ? formatPhone(own) : own.replace(/\s+/g, ' ').trim()
      if (v) out[b.key] = cut(v)
      continue
    }
    const v = detail && aheadOf(b) === 'known' ? known[detail] : undefined
    if (v) out[b.key] = cut(v)
  }
  return out
}

/** Every line the office may fill: the boxes `askValues` decides. What the send writes sets each of them or empties it. */
export function askCovers(schema: FormSchema, door: AskDoor = {}): string[] {
  return schemaForParty(schema, 'signer')
    .boxes.filter((b) => fillable(b, door))
    .map((b) => b.key)
}

/** What a line says of a box the roster fills. */
export const ROSTER_FILLS_WORDS = 'The roster fills it in when they open it.'
/** What a line says of a box the roster would fill, when the person's row holds nothing for it. */
export const ROSTER_EMPTY_WORDS = 'Nothing on the roster. They type it.'

function emptyWords(box: FormBox, door: AskDoor = {}): string {
  if (rosterLacks(box, door)) return ROSTER_EMPTY_WORDS
  if (rosterFills(box, door)) return ROSTER_FILLS_WORDS
  if (box.type === 'signature') return 'They type or draw it.'
  if (box.type === 'checkbox') return 'They tick it.'
  if (box.sensitive) return 'Kept hidden. They type it.'
  if (box.type === 'text' && aheadOf(box) === 'known') return 'Nothing on their record. They type it.'
  return 'They type it.'
}

/** The lines of **What they will be asked**, in asking order. A set of tick boxes and a one-of set are one line each. */
export function askLines(schema: FormSchema, values: FormValues, door: AskDoor = {}): AskLine[] {
  const signer = schemaForParty(schema, 'signer')
  const lines: AskLine[] = []
  const seen = new Set<string>()
  for (const b of askedBoxes(signer)) {
    if (b.type === 'checkbox' && b.group) {
      if (seen.has(`g:${b.group}`)) continue
      seen.add(`g:${b.group}`)
      const g = signer.groups.find((x) => x.key === b.group)
      lines.push({ key: b.key, label: g?.label || b.label, must: Boolean(g?.required), ahead: null, words: 'They pick one.', canFill: false })
      continue
    }
    if (b.oneOf) {
      if (seen.has(`o:${b.oneOf}`)) continue
      seen.add(`o:${b.oneOf}`)
      const o = signer.oneOfs.find((x) => x.key === b.oneOf)
      lines.push({ key: b.key, label: o?.label || b.label, must: Boolean(o?.required), ahead: null, words: emptyWords(b), canFill: false })
      continue
    }
    if (b.advanced && !isFilled(values[b.key])) continue
    const v = values[b.key]
    const canFill = fillable(b, door)
    lines.push({ key: b.key, label: b.label || b.key, must: Boolean(b.required) || b.type === 'signature', ahead: canFill && typeof v === 'string' && v.trim() ? v : null, words: emptyWords(b, door), canFill })
  }
  return lines
}

/** The block's head: "What they will be asked · 7". */
export function askHead(lines: ReadonlyArray<AskLine>): string {
  return `What they will be asked · ${lines.length}`
}

/** The line under the list. With nothing filled in ahead it says so plainly. */
export function askFoot(lines: ReadonlyArray<AskLine>): string {
  const ahead = lines.filter((l) => l.ahead != null).length
  if (lines.length === 0) return 'This form asks them nothing.'
  if (ahead === 0) return 'Nothing is filled in ahead. An underlined line is yours to fill before it goes.'
  return `Filled in ahead: ${ahead} of ${lines.length}. They can change each one.`
}

/** Whether a form has anything worth showing the office before a send: a line it may fill, or a detail it asks for. */
export function formHasAsk(schema: FormSchema): boolean {
  return askLines(schema, {}).some((l) => l.canFill)
}

/**
 * Whether a form asks its signer about themselves on a line the office may fill: a legal name, a company, a title, an
 * address, a phone, an email. A roster person's door shows the ask for such a form alone, so a tax form or a policy
 * that only the roster fills opens the send window as it always did.
 */
export function formAsksAbout(schema: FormSchema, door: AskDoor = {}): boolean {
  return schemaForParty(schema, 'signer').boxes.some((b) => detailOf(b) != null && fillable(b, door))
}
