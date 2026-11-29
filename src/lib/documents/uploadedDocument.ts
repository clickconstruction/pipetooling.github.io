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
