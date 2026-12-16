/**
 * Documents → Agreements, **Upload a document** (punch list #453): the window's four steps, and the check that reads a
 * marked document back before it can go out. An uploaded document is a form; keeping it publishes it as one entry of
 * the Contract Book in the packet named here, so **Send a paper** finds it by name as it finds any paper.
 *
 * The check is words: how many pages were read, how many places are marked and how many of them the other side must
 * fill, whether a signature is placed, and each thing that holds the send with what to do about it. Pure: no React,
 * no supabase. The writes are `uploadedDocumentIo.ts`.
 */
import { askedBoxes, schemaForParty, validateFormSchema, type FormSchema } from '../forms/formSchema'
import { isRequiredBox } from '../forms/formFillState'
import { ownerCounts } from '../forms/formDetails'
import { val } from '../valuesInPlace'

/** The packet every uploaded document is kept in. It is made the first time one is kept. */
export const UPLOADED_PACKET_NAME = 'Uploaded documents'
/** Who a kept document's Book entry is for. Not the customer's: Send a paper leaves those out. */
export const UPLOADED_AUDIENCE = 'sub'

export const UPLOAD_STEPS = ['Upload', 'Mark the places', 'Check', 'Send'] as const
export type UploadStep = 'mark' | 'check' | 'look'
/** Where a step stands on the strip: the upload is done by the time the strip is drawn. */
export function uploadStepIndex(step: UploadStep): number {
  return step === 'mark' ? 1 : 2
}

export const CHECK_IT_LABEL = 'Check it'
export const KEEP_AND_SEND_LABEL = 'Keep it and send…'
export const SEE_AS_THEY_WILL_LABEL = 'See it as they will'
export const BACK_TO_MARKING_LABEL = 'Back to the marking'
export const LOOK_NOTE = 'This is what they will see. The app sends nothing and keeps nothing you type here.'

/** `ok` is read and right, `warn` is said and does not hold the send, `hold` stops it. */
export type CheckLine = { tone: 'ok' | 'warn' | 'hold'; text: string }
export type DocumentCheck = { lines: CheckLine[]; canSend: boolean; places: number; asked: number }

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/**
 * Read a marked document back. `bookNames` are the names of the Contract Book's other papers: a paper is found by its
 * name, so two of one name would send the wrong one.
 */
export function documentCheck(input: { schema: FormSchema; name: string; photo?: boolean; bookNames?: readonly string[] }): DocumentCheck {
  const { schema } = input
  const lines: CheckLine[] = []
  const theirs = schemaForParty(schema, 'signer')
  const asked = askedBoxes(theirs)
  const must = asked.filter((b) => isRequiredBox(theirs, b)).length
  const owners = ownerCounts(schema)
  const places = owners.signer + owners.office
  const pages = schema.pages.length

  lines.push({ tone: 'ok', text: `${val('pages', count(pages, 'page', 'pages'))} read, and ${pages === 1 ? 'it draws' : 'each one draws'}.` })
  if (input.photo) lines.push({ tone: 'ok', text: 'This page is a photo. They read it as a picture, and can open it larger.' })

  if (places === 0) lines.push({ tone: 'hold', text: 'You have marked no place. There is nothing for them to fill in.' })
  else if (owners.signer === 0) lines.push({ tone: 'hold', text: 'Every place you marked is ours. Mark at least one for them.' })
  else {
    const ours = owners.office > 0 ? ` ${val('ours', String(owners.office))} ${owners.office === 1 ? 'is' : 'are'} ours, after they sign.` : ''
    lines.push({ tone: 'ok', text: `${val('places', count(places, 'place', 'places'))} marked. They must fill ${val('must', String(must))} and can skip ${val('skip', String(asked.length - must))}.${ours}` })
  }

  const signed = schema.boxes.some((b) => b.type === 'signature' && (b.party ?? 'signer') === 'signer')
  if (places > 0) {
    lines.push(signed ? { tone: 'ok', text: 'A signature is placed on the page.' } : { tone: 'warn', text: 'You placed no signature on the page. They still sign at the end, and the record keeps it.' })
  }

  if (validateFormSchema(schema).length > 0) lines.push({ tone: 'hold', text: 'A field is not right yet. Go back to the marking and read the red lines.' })

  const name = input.name.trim()
  if (!name) lines.push({ tone: 'hold', text: 'This document has no name. Go back to the marking and type one.' })
  else if ((input.bookNames ?? []).some((n) => n.trim().toLowerCase() === name.toLowerCase())) {
    lines.push({ tone: 'hold', text: `A paper named ${val('name', name)} is already in the Contract library. Go back and change this document's name.` })
  }

  return { lines, canSend: !lines.some((l) => l.tone === 'hold'), places, asked: asked.length }
}

/** The names of the Book's other papers: every entry but this form's own. */
export function otherBookNames(bookEntries: ReadonlyArray<{ document_name: string; form_template_id?: string | null }>, formTemplateId: string): string[] {
  return bookEntries.filter((d) => d.form_template_id !== formTemplateId).map((d) => d.document_name)
}

/** Where a new packet sorts: after every packet there is. */
export function nextPacketOrder(packets: ReadonlyArray<{ sequence_order: number }>): number {
  return packets.reduce((m, p) => Math.max(m, p.sequence_order), -1) + 1
}

// ── What was uploaded, and where each one stands (PR 3) ─────────────────────────────────────────────────────────────

/**
 * The mark an uploaded document carries on its schema, as one more top-level property beside `pages` and `boxes`, the
 * way a form drawn from a paper's words carries `words`. It says the form came through Documents → Agreements' Upload
 * a document, so the tab's list holds it and the Form Studio's own forms stay out, and whether its page is a photo.
 * The functions read a schema by the properties they know, so nothing on prod reads or loses it.
 */
export type UploadMark = { file: string; kind: 'pdf' | 'photo' }

export function withUploadMark(schema: FormSchema, mark: UploadMark): FormSchema {
  return { ...schema, upload: { file: mark.file.slice(0, 120), kind: mark.kind } } as FormSchema
}

export function uploadMarkOf(schema: FormSchema | null | undefined): UploadMark | null {
  const raw = (schema as { upload?: unknown } | null | undefined)?.upload
  if (!raw || typeof raw !== 'object') return null
  const o = raw as { file?: unknown; kind?: unknown }
  if (typeof o.file !== 'string') return null
  return { file: o.file, kind: o.kind === 'photo' ? 'photo' : 'pdf' }
}

export const UPLOADED_LIST_TITLE = 'Uploaded documents'
export const SEND_TO_LABEL = 'Send to…'
export const DELETE_DRAFT_LABEL = 'Delete…'

/** A form as the list reads it. */
export type UploadedRow = { id: string; name: string; status: string; schema: FormSchema; page_count: number; created_at: string }
/** A copy of a form sent to someone, as far as the list counts it. */
export type UploadedCopy = { form_template_id: string | null; status: string }

export type UploadedChip = { tone: 'green' | 'amber' | 'grey'; text: string }
export type UploadedLine = {
  id: string
  name: string
  /** The facts under the name, each value marked: pages, places, the day it was uploaded. */
  facts: string
  chips: UploadedChip[]
  /** Kept as a paper in the Contract Book: Send to… starts Send a paper on its name. */
  kept: boolean
  /** May it go out now? A draft that passes the check is kept on the way. */
  canSend: boolean
  /** Why Send to… is dead, in the check's own words. */
  sendHold: string | null
  /** A draft nobody was sent and the Book does not hold can be deleted from the list. */
  canDelete: boolean
}

/**
 * The list on Agreements: every form that carries the upload mark and is not retired, newest first, with where each
 * stands. A draft reads *Draft* with what holds it, or *Ready to send* once the check passes. A kept document counts
 * its copies: *Out with 2*, *Signed by 3*, and what was made and never sent.
 */
export function uploadedLines(input: {
  rows: readonly UploadedRow[]
  copies: readonly UploadedCopy[]
  bookEntries: ReadonlyArray<{ document_name: string; form_template_id?: string | null }>
  /** A stored instant as the day a person reads, in the company's time zone. */
  dayOf: (iso: string) => string
}): UploadedLine[] {
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  return input.rows
    .filter((r) => r.status !== 'retired' && uploadMarkOf(r.schema) !== null)
    .slice()
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((r) => {
      const mark = uploadMarkOf(r.schema)!
      const kept = input.bookEntries.some((d) => d.form_template_id === r.id)
      const mine = input.copies.filter((c) => c.form_template_id === r.id)
      const signed = mine.filter((c) => c.status === 'signed').length
      const out = mine.filter((c) => c.status === 'sent').length
      const unsent = mine.length - signed - out
      const check = documentCheck({ schema: r.schema, name: r.name, photo: mark.kind === 'photo', bookNames: otherBookNames(input.bookEntries, r.id) })
      const hold = check.lines.find((l) => l.tone === 'hold')?.text ?? null
      const chips: UploadedChip[] = []
      if (signed > 0) chips.push({ tone: 'green', text: `Signed by ${signed}` })
      if (out > 0) chips.push({ tone: 'amber', text: `Out with ${out}` })
      if (unsent > 0) chips.push({ tone: 'grey', text: `${unsent} not sent` })
      if (chips.length === 0) chips.push(check.canSend ? { tone: 'green', text: 'Ready to send' } : { tone: 'grey', text: 'Draft' })
      const pages = Math.max(1, r.schema.pages.length || r.page_count)
      const facts = `${val('pages', count(pages, 'page', 'pages'))}${mark.kind === 'photo' ? ', a photo' : ''}, ${val('places', count(check.places, 'place', 'places'))} to fill in, uploaded ${val('day', input.dayOf(r.created_at))}`
      return { id: r.id, name: r.name, facts, chips, kept, canSend: check.canSend, sendHold: check.canSend ? null : hold, canDelete: !kept && mine.length === 0 }
    })
}

/** The list opens by itself while something on it still needs the office: a draft, or a document ready and never sent. */
export function uploadedListOpens(lines: readonly UploadedLine[]): boolean {
  return lines.some((l) => l.chips.some((c) => c.text === 'Draft' || c.text === 'Ready to send'))
}

/** The words that ask before a draft is deleted. */
export function deleteDraftConfirm(name: string): { title: string; message: string; confirmLabel: string } {
  return { title: `Delete ${name}?`, message: 'The uploaded file and its marked places are removed. Nobody was sent this document. This cannot be undone.', confirmLabel: 'Delete document' }
}

/**
 * The ask when ‹ Close is pressed on the marking page with marks that are not saved (card #453's question of run 24).
 * The page once closed without a word and the list then read *0 places*.
 */
export const CLOSE_UNSAVED_MARKS = {
  title: 'Close and lose your marks?',
  message: 'This document holds marks that are not saved. Closing drops them. Save for later keeps them.',
  confirmLabel: 'Close and lose the marks',
  cancelLabel: 'Keep marking',
} as const

