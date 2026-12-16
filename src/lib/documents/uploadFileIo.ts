/**
 * **Upload a document** (punch list #453), the browser's part: a picked file read into a PDF the Form Studio can open,
 * and the packets and Book entries its editor is handed. The rules and the words are `uploadFile.ts`; what pdf-lib does
 * is `uploadPdf.ts`. Browser io, not pure.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import type { FormPdfLibLike } from '../forms/fillFormPdf'
import type { FormPage, PdfFieldInfo } from '../forms/formSchema'
import type { BookEntryLite } from '../forms/formTemplateRepo'
import type { ContractBookTemplate } from '../contracts/contractsLibraryIo'
import { UPLOAD_REFUSALS, checkUploadFile, photoDrawSize, type UploadKind } from './uploadFile'
import { photoToPdf, readUploadedPdf, type PhotoPdfLib } from './uploadPdf'

/** A file as the window holds it once read: the PDF to keep, its pages, and the fields it already has. */
export type UploadRead =
  | { ok: true; kind: UploadKind; fileName: string; pdf: ArrayBuffer; pages: FormPage[]; fields: PdfFieldInfo[] }
  | { ok: false; fileName: string; words: string }

/**
 * A photo drawn again as a JPEG the right way up: a phone keeps a portrait photo on its side with a note to turn it,
 * which a PDF does not read. The long side is brought down to `UPLOAD_PHOTO_LONG_SIDE`, on white so a PNG's clear
 * parts print as paper.
 */
export async function photoToJpeg(file: Blob): Promise<Uint8Array> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const size = photoDrawSize(bitmap)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, size.width, size.height)
    ctx.drawImage(bitmap, 0, 0, size.width, size.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    if (!blob) throw new Error('no picture')
    return new Uint8Array(await blob.arrayBuffer())
  } finally {
    bitmap.close()
  }
}

const ownBuffer = (bytes: Uint8Array): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

/** Read a picked file. It never throws: a file the upload cannot take comes back with the words that say why. */
export async function readUpload(file: File): Promise<UploadRead> {
  const fileName = file.name
  const check = checkUploadFile(file)
  if (!check.ok) return { ok: false, fileName, words: check.words }
  const lib = await import('pdf-lib')
  let pdf: ArrayBuffer
  if (check.kind === 'photo') {
    try {
      pdf = ownBuffer(await photoToPdf(lib as unknown as PhotoPdfLib, await photoToJpeg(file)))
    } catch {
      return { ok: false, fileName, words: UPLOAD_REFUSALS.photo }
    }
  } else {
    pdf = await file.arrayBuffer()
  }
  const read = await readUploadedPdf(lib as unknown as FormPdfLibLike, pdf)
  if (!read.ok) return { ok: false, fileName, words: read.words }
  return { ok: true, kind: check.kind, fileName, pdf, pages: read.pages, fields: check.kind === 'photo' ? [] : read.fields }
}

/** The packets and the Contract Book's entries, as far as the Form Studio's editor reads them. */
export async function readBookForForms(): Promise<{ packets: ContractBookTemplate[]; bookEntries: BookEntryLite[] }> {
  const [packets, bookEntries] = await Promise.all([
    withSupabaseRetry(async () => supabase.from('contract_templates').select('id, name, sequence_order').order('sequence_order'), 'read the packets'),
    withSupabaseRetry(async () => supabase.from('contract_template_documents').select('id, template_id, document_name, sequence_order, form_template_id, audience, book_version_date').order('template_id').order('sequence_order'), 'read the Contract Book'),
  ])
  return { packets: (packets ?? []) as unknown as ContractBookTemplate[], bookEntries: (bookEntries ?? []) as unknown as BookEntryLite[] }
}
