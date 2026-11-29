/**
 * **Upload a document** (punch list #453): the two things done to an uploaded file with pdf-lib. A photo of a page is
 * made into a one-page PDF, and a PDF is read for its pages and the fields it already has. pdf-lib is passed in, as
 * `fillFormPdf.ts` takes it, so the browser loads it only when a file is picked and vitest runs the real one.
 */
import { readPdfFields, type FormPdfLibLike, type PdfFieldInfo } from '../forms/fillFormPdf'
import type { FormPage } from '../forms/formSchema'
import { formatErrorMessage } from '../../utils/errorHandling'
import { pagesRefusal, photoPage, sizeRefusal, unreadablePdfWords, UPLOAD_REFUSALS } from './uploadFile'

type PhotoPage = { drawImage(image: unknown, at: { x: number; y: number; width: number; height: number }): void }
type PhotoDoc = { embedJpg(bytes: Uint8Array): Promise<{ width: number; height: number }>; addPage(size: [number, number]): PhotoPage; save(): Promise<Uint8Array> }
/** The part of pdf-lib a photo's page needs. */
export type PhotoPdfLib = { PDFDocument: { create(): Promise<unknown> } }

/** A JPEG made into a one-page PDF: letter paper turned the way the photo is, the picture as large as fits. */
export async function photoToPdf(lib: PhotoPdfLib, jpeg: Uint8Array): Promise<Uint8Array> {
  const doc = (await lib.PDFDocument.create()) as PhotoDoc
  const image = await doc.embedJpg(jpeg)
  const { page, image: at } = photoPage(image)
  doc.addPage([page.width, page.height]).drawImage(image, at)
  return doc.save()
}

export type UploadedPdfRead = { ok: true; pages: FormPage[]; fields: PdfFieldInfo[] } | { ok: false; words: string }

/**
 * Read an uploaded PDF: its pages, and the fillable fields it already has. A file past the size or the page limit, one
 * locked with a password and one pdf-lib cannot parse are each turned away in words that say what to do.
 */
export async function readUploadedPdf(lib: FormPdfLibLike, bytes: Uint8Array | ArrayBuffer): Promise<UploadedPdfRead> {
  const tooBig = sizeRefusal(bytes.byteLength)
  if (tooBig) return { ok: false, words: tooBig }
  try {
    const doc = (await lib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })) as { isEncrypted?: boolean }
    if (doc.isEncrypted) return { ok: false, words: UPLOAD_REFUSALS.locked }
    const info = await readPdfFields(lib, bytes)
    if (info.pages.length === 0) return { ok: false, words: UPLOAD_REFUSALS.unreadable }
    const tooLong = pagesRefusal(info.pages.length)
    if (tooLong) return { ok: false, words: tooLong }
    return { ok: true, pages: info.pages, fields: info.fields }
  } catch (e) {
    return { ok: false, words: unreadablePdfWords(formatErrorMessage(e)) }
  }
}
