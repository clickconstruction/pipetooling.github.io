/**
 * Documents → Agreements, **Upload a document** (punch list #453): the file a person brings to be marked. Someone in
 * the office uploads a document of their own, marks the places a recipient fills in, and sends it to be filled and
 * signed. Under it the document is a form, a `contract_form_templates` row the Form Studio's editor opens.
 *
 * This file is the upload's rules and its words: which files are taken, how big, what the window says it read, and
 * why a file is turned away with what to do next. A photo of a page is made into a one-page PDF, and `photoPage` says
 * the page and where the picture sits on it. Pure: no React, no supabase, no pdf-lib. The reads are `uploadFileIo.ts`.
 */

/** The press on Agreements, and the window's title. */
export const UPLOAD_A_DOCUMENT_LABEL = 'Upload a document'

/** The largest file a signing can fill on our server in time, and the most pages. The owner's pick, 2026-11-29. */
export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024
export const UPLOAD_MAX_PAGES = 25
/** A photo is drawn again smaller before it is kept, so the file a phone hands over may be bigger than the limit. */
export const UPLOAD_PHOTO_MAX_BYTES = 30 * 1024 * 1024
/** The long side a photo is drawn at, in pixels: letter paper at about 200 dots an inch. */
export const UPLOAD_PHOTO_LONG_SIDE = 2200

/** What the file picker offers. */
export const UPLOAD_ACCEPT = 'application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png'

/** The line under the drop zone. */
export const UPLOAD_HINT = `A PDF, or a photo of a page as JPG or PNG. Up to ${megabytes(UPLOAD_MAX_BYTES)} and ${UPLOAD_MAX_PAGES} pages.`

/** The paperwork type an uploaded document is kept under: an agreement, so the signer is emailed the filled copy. */
export const UPLOADED_DOC_TYPE = 'agreement'

/**
 * Who has the press, and the list under it: the office, who act on Agreements. The person's pick of 2026-11-29, let in
 * by migration `20261129164317`: the owner and an assistant write an agreement form beside the controller and a dev,
 * and the four store its file. An estimator reads the tab and uploads nothing.
 */
export function canUploadDocuments(role: string | null | undefined): boolean {
  return role === 'dev' || role === 'master_technician' || role === 'assistant' || role === 'controller'
}

/**
 * Why a document was not kept, in the office's words. A role the database turns away is told so plainly: that is what
 * a person meets if the app is ahead of the migration that lets the office in.
 */
export function keepFailureWords(reason: string): string {
  if (/row-level security|permission denied|not authorized|unauthorized|access denied/i.test(reason)) return 'Your account may not keep a document here yet. The app kept nothing.'
  return reason
}

export type UploadFileKind = 'pdf' | 'photo' | 'word' | 'heic' | 'other'
/** A file the upload takes. */
export type UploadKind = 'pdf' | 'photo'

type FileFacts = { name: string; type: string; size: number }

/** What a file is, from its type and, where a browser gives none, its name. */
export function uploadFileKind(file: Pick<FileFacts, 'name' | 'type'>): UploadFileKind {
  const type = (file.type ?? '').toLowerCase()
  const name = (file.name ?? '').toLowerCase()
  if (type === 'application/pdf' || /\.pdf$/.test(name)) return 'pdf'
  if (type === 'image/jpeg' || type === 'image/png' || /\.(jpe?g|png)$/.test(name)) return 'photo'
  if (type === 'image/heic' || type === 'image/heif' || /\.hei[cf]$/.test(name)) return 'heic'
  if (type.includes('wordprocessingml') || type === 'application/msword' || /\.(docx?|rtf|odt|pages)$/.test(name)) return 'word'
  return 'other'
}

/** A size as a person reads it: `0.4 MB`, `31 MB`. */
export function megabytes(bytes: number): string {
  const mb = bytes / 1024 / 1024
  return `${mb >= 10 ? Math.round(mb) : Math.max(0.1, Math.round(mb * 10) / 10)} MB`
}

/** A size past a limit: its own figure, or *a little over* the limit when the two round to the same figure. */
function overWords(bytes: number, limit: number): string {
  return megabytes(bytes) === megabytes(limit) ? `a little over ${megabytes(limit)}` : megabytes(bytes)
}

export const UPLOAD_REFUSALS = {
  word: 'A Word file cannot be marked. In Word press File, then Save as, then PDF. Upload that file.',
  heic: 'The app cannot read a HEIC photo. Save it as a JPG and upload that.',
  other: 'The app cannot mark that kind of file. Upload a PDF, or a photo as JPG or PNG.',
  empty: 'That file is empty.',
  locked: 'That PDF is locked with a password. Open it, print it to a PDF, and upload that copy.',
  unreadable: 'The app could not read that PDF. Open it, print it to a PDF, and upload that copy.',
  photo: 'The app could not read that photo. Take it again, or save it as a JPG and upload that.',
} as const

export type UploadCheck = { ok: true; kind: UploadKind } | { ok: false; words: string }

/** May this file be read at all? Its kind first, then its size. A refusal says what to do next. */
export function checkUploadFile(file: FileFacts): UploadCheck {
  const kind = uploadFileKind(file)
  if (kind === 'word' || kind === 'heic' || kind === 'other') return { ok: false, words: UPLOAD_REFUSALS[kind] }
  if (!(file.size > 0)) return { ok: false, words: UPLOAD_REFUSALS.empty }
  if (kind === 'photo') {
    if (file.size > UPLOAD_PHOTO_MAX_BYTES) return { ok: false, words: `That photo is ${overWords(file.size, UPLOAD_PHOTO_MAX_BYTES)}. The limit for a photo is ${megabytes(UPLOAD_PHOTO_MAX_BYTES)}. Take it again at normal quality.` }
    return { ok: true, kind }
  }
  const tooBig = sizeRefusal(file.size)
  return tooBig ? { ok: false, words: tooBig } : { ok: true, kind }
}

/** A PDF past the size limit, in words, or null. */
export function sizeRefusal(bytes: number): string | null {
  if (bytes <= UPLOAD_MAX_BYTES) return null
  return `That file is ${overWords(bytes, UPLOAD_MAX_BYTES)}. The limit is ${megabytes(UPLOAD_MAX_BYTES)}. Scan it in grey at 150 dpi, or split it in two.`
}

/** A PDF past the page limit, in words, or null. */
export function pagesRefusal(pages: number): string | null {
  if (pages <= UPLOAD_MAX_PAGES) return null
  return `That file has ${pages} pages. The limit is ${UPLOAD_MAX_PAGES}. Split it in two and upload each part.`
}

/** Why a PDF would not load, in the office's words. The parser's own words never reach the screen. */
export function unreadablePdfWords(reason: string): string {
  return /encrypt|password/i.test(reason) ? UPLOAD_REFUSALS.locked : UPLOAD_REFUSALS.unreadable
}

/** The document's name, from the file's: no ending, no underscores, at most eighty letters. A camera's name gives none. */
export function documentNameFromFile(fileName: string): string {
  const base = (fileName ?? '')
    .replace(/^.*[\\/]/, '')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (/^(img|dsc|pxl|image|scan|photo|doc)?\s*\d[\d\s]*$/i.test(base)) return ''
  return base.slice(0, 80)
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** What the window says once a file is read. `val` marks stay out: each value has its own line under these words. */
export function uploadReadWords(read: { kind: UploadKind; pages: number; fields: number }): string {
  if (read.kind === 'photo') return 'Made into 1 page. A photo is a picture of the page. They can read it. Nothing in it can be searched.'
  const pages = `Read. ${count(read.pages, 'page', 'pages')}.`
  return read.fields > 0 ? `${pages} This PDF has ${count(read.fields, 'field', 'fields')} of its own.` : pages
}

/** The tick that offers a PDF's own fields as places to fill in. */
export function ownFieldsLabel(fields: number): string {
  return `Use its ${count(fields, 'field', 'fields')} as places to fill in`
}

/** Letter paper in PDF points. */
const LETTER = { short: 612, long: 792 }

/**
 * The page a photo is made into, and where the picture sits on it: letter paper turned the way the photo is, the
 * picture as large as fits and centred. PDF points, origin bottom-left, as pdf-lib draws.
 */
export function photoPage(photo: { width: number; height: number }): { page: { width: number; height: number }; image: { x: number; y: number; width: number; height: number } } {
  const w = Math.max(1, photo.width)
  const h = Math.max(1, photo.height)
  const page = w > h ? { width: LETTER.long, height: LETTER.short } : { width: LETTER.short, height: LETTER.long }
  const scale = Math.min(page.width / w, page.height / h)
  const width = Math.round(w * scale * 100) / 100
  const height = Math.round(h * scale * 100) / 100
  return { page, image: { x: Math.round(((page.width - width) / 2) * 100) / 100, y: Math.round(((page.height - height) / 2) * 100) / 100, width, height } }
}

/** The size a photo is drawn at before it is kept: its long side brought down to the limit, never up. */
export function photoDrawSize(photo: { width: number; height: number }, longSide = UPLOAD_PHOTO_LONG_SIDE): { width: number; height: number } {
  const long = Math.max(photo.width, photo.height, 1)
  const scale = Math.min(1, longSide / long)
  return { width: Math.max(1, Math.round(photo.width * scale)), height: Math.max(1, Math.round(photo.height * scale)) }
}
