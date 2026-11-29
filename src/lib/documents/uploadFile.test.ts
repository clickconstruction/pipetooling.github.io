/**
 * Upload a document (punch list #453): which files the upload takes, how big, the words a refusal says, the name a
 * document starts with, and the page a photo is made into. Every file name here is made up.
 */
import { describe, expect, it } from 'vitest'
import {
  UPLOAD_HINT,
  UPLOAD_MAX_BYTES,
  UPLOAD_MAX_PAGES,
  UPLOAD_PHOTO_MAX_BYTES,
  UPLOAD_REFUSALS,
  canUploadDocuments,
  keepFailureWords,
  checkUploadFile,
  documentNameFromFile,
  megabytes,
  ownFieldsLabel,
  pagesRefusal,
  photoDrawSize,
  photoPage,
  sizeRefusal,
  unreadablePdfWords,
  uploadFileKind,
  uploadReadWords,
} from './uploadFile'
import { PLAIN_WORDS_GLUE, PLAIN_WORDS_MAX_SENTENCE_WORDS } from '../plainWords'

const MB = 1024 * 1024

describe('uploadFileKind', () => {
  it('reads a file by its type, and by its name where the browser gives no type', () => {
    expect(uploadFileKind({ name: 'Site access agreement.pdf', type: 'application/pdf' })).toBe('pdf')
    expect(uploadFileKind({ name: 'SITE ACCESS.PDF', type: '' })).toBe('pdf')
    expect(uploadFileKind({ name: 'IMG_2291.jpg', type: 'image/jpeg' })).toBe('photo')
    expect(uploadFileKind({ name: 'page.PNG', type: '' })).toBe('photo')
    expect(uploadFileKind({ name: 'IMG_2291.HEIC', type: '' })).toBe('heic')
    expect(uploadFileKind({ name: 'photo', type: 'image/heif' })).toBe('heic')
    expect(uploadFileKind({ name: 'Site access agreement.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })).toBe('word')
    expect(uploadFileKind({ name: 'old.doc', type: '' })).toBe('word')
    expect(uploadFileKind({ name: 'numbers.xlsx', type: '' })).toBe('other')
  })
})

describe('checkUploadFile', () => {
  it('takes a PDF and a photo', () => {
    expect(checkUploadFile({ name: 'a.pdf', type: 'application/pdf', size: 400_000 })).toEqual({ ok: true, kind: 'pdf' })
    expect(checkUploadFile({ name: 'a.jpg', type: 'image/jpeg', size: 4 * MB })).toEqual({ ok: true, kind: 'photo' })
  })

  it('turns a Word file away with the three presses that make it a PDF', () => {
    expect(checkUploadFile({ name: 'a.docx', type: '', size: 9_000 })).toEqual({ ok: false, words: 'A Word file cannot be marked. In Word press File, then Save as, then PDF. Upload that file.' })
  })

  it('turns away a HEIC photo, another kind of file and an empty one, each in its own words', () => {
    expect(checkUploadFile({ name: 'a.heic', type: '', size: 9_000 })).toEqual({ ok: false, words: UPLOAD_REFUSALS.heic })
    expect(checkUploadFile({ name: 'a.zip', type: 'application/zip', size: 9_000 })).toEqual({ ok: false, words: UPLOAD_REFUSALS.other })
    expect(checkUploadFile({ name: 'a.pdf', type: 'application/pdf', size: 0 })).toEqual({ ok: false, words: 'That file is empty.' })
  })

  it('holds a PDF to the limit and says its size, the limit and what to do', () => {
    expect(checkUploadFile({ name: 'a.pdf', type: 'application/pdf', size: UPLOAD_MAX_BYTES })).toEqual({ ok: true, kind: 'pdf' })
    expect(checkUploadFile({ name: 'a.pdf', type: 'application/pdf', size: 31 * MB })).toEqual({ ok: false, words: 'That file is 31 MB. The limit is 10 MB. Scan it in grey at 150 dpi, or split it in two.' })
  })

  it('lets a photo be bigger than a PDF, since it is drawn again smaller, and holds it to its own limit', () => {
    expect(checkUploadFile({ name: 'a.jpg', type: 'image/jpeg', size: 14 * MB })).toEqual({ ok: true, kind: 'photo' })
    const big = checkUploadFile({ name: 'a.jpg', type: 'image/jpeg', size: UPLOAD_PHOTO_MAX_BYTES + 1 })
    expect(big).toEqual({ ok: false, words: 'That photo is a little over 30 MB. The limit for a photo is 30 MB. Take it again at normal quality.' })
  })
})

describe('the limits in words', () => {
  it('names the limits under the drop zone from the constants', () => {
    expect(UPLOAD_HINT).toBe('A PDF, or a photo of a page as JPG or PNG. Up to 10 MB and 25 pages.')
  })

  it('says a size as a person reads it', () => {
    expect(megabytes(400_000)).toBe('0.4 MB')
    expect(megabytes(2.14 * MB)).toBe('2.1 MB')
    expect(megabytes(31.4 * MB)).toBe('31 MB')
    expect(megabytes(10)).toBe('0.1 MB')
  })

  it('refuses a file past the page limit, and no file at it', () => {
    expect(pagesRefusal(UPLOAD_MAX_PAGES)).toBeNull()
    expect(pagesRefusal(31)).toBe('That file has 31 pages. The limit is 25. Split it in two and upload each part.')
    expect(sizeRefusal(UPLOAD_MAX_BYTES)).toBeNull()
  })

  it('says a locked PDF is locked, and never shows the parser’s own words', () => {
    expect(unreadablePdfWords('Input document to `PDFDocument.load` is encrypted.')).toBe(UPLOAD_REFUSALS.locked)
    expect(unreadablePdfWords('Expected instance of PDFDict, but got instance of undefined')).toBe(UPLOAD_REFUSALS.unreadable)
  })
})

describe('documentNameFromFile', () => {
  it('names the document from the file', () => {
    expect(documentNameFromFile('Site access agreement.pdf')).toBe('Site access agreement')
    expect(documentNameFromFile('vendor_information-sheet.PDF')).toBe('vendor information sheet')
    expect(documentNameFromFile('C:\\papers\\Rental terms v2.pdf')).toBe('Rental terms v2')
  })

  it('gives no name from a camera’s or a scanner’s file name, so the window asks for one', () => {
    expect(documentNameFromFile('IMG_2291.jpg')).toBe('')
    expect(documentNameFromFile('Scan 0041.pdf')).toBe('')
    expect(documentNameFromFile('20261129_101500.jpg')).toBe('')
  })

  it('stops at eighty letters', () => {
    expect(documentNameFromFile(`${'A long name '.repeat(12)}.pdf`)).toHaveLength(80)
  })
})

describe('uploadReadWords', () => {
  it('says what was read', () => {
    expect(uploadReadWords({ kind: 'pdf', pages: 2, fields: 0 })).toBe('Read. 2 pages.')
    expect(uploadReadWords({ kind: 'pdf', pages: 1, fields: 0 })).toBe('Read. 1 page.')
    expect(uploadReadWords({ kind: 'pdf', pages: 1, fields: 6 })).toBe('Read. 1 page. This PDF has 6 fields of its own.')
    expect(uploadReadWords({ kind: 'pdf', pages: 3, fields: 1 })).toBe('Read. 3 pages. This PDF has 1 field of its own.')
    expect(uploadReadWords({ kind: 'photo', pages: 1, fields: 0 })).toBe('Made into 1 page. A photo is a picture of the page. They can read it. Nothing in it can be searched.')
    expect(ownFieldsLabel(6)).toBe('Use its 6 fields as places to fill in')
    expect(ownFieldsLabel(1)).toBe('Use its 1 field as places to fill in')
  })

  it('keeps every word a person reads plain: no sentence over twenty words, none glued', () => {
    const words = [...Object.values(UPLOAD_REFUSALS), UPLOAD_HINT, pagesRefusal(31)!, sizeRefusal(31 * MB)!, uploadReadWords({ kind: 'photo', pages: 1, fields: 0 }), uploadReadWords({ kind: 'pdf', pages: 2, fields: 6 })]
    for (const w of words) {
      expect(PLAIN_WORDS_GLUE.test(w), w).toBe(false)
      for (const sentence of w.split(/(?<=\.)\s+/)) expect(sentence.split(/\s+/).length, sentence).toBeLessThanOrEqual(PLAIN_WORDS_MAX_SENTENCE_WORDS)
    }
  })
})

describe('photoPage', () => {
  it('turns the paper the way the photo is and fits the picture whole, centred', () => {
    const tall = photoPage({ width: 3000, height: 4000 })
    expect(tall.page).toEqual({ width: 612, height: 792 })
    expect(tall.image).toEqual({ x: 9, y: 0, width: 594, height: 792 })
    const wide = photoPage({ width: 4000, height: 3000 })
    expect(wide.page).toEqual({ width: 792, height: 612 })
    expect(wide.image.height).toBe(594)
    expect(wide.image.width).toBe(792)
    const square = photoPage({ width: 1000, height: 1000 })
    expect(square.page).toEqual({ width: 612, height: 792 })
    expect(square.image).toEqual({ x: 0, y: 90, width: 612, height: 612 })
  })

  it('never puts the picture off the page', () => {
    for (const p of [{ width: 1, height: 9000 }, { width: 9000, height: 1 }, { width: 0, height: 0 }]) {
      const { page, image } = photoPage(p)
      expect(image.x).toBeGreaterThanOrEqual(0)
      expect(image.y).toBeGreaterThanOrEqual(0)
      expect(image.x + image.width).toBeLessThanOrEqual(page.width + 0.01)
      expect(image.y + image.height).toBeLessThanOrEqual(page.height + 0.01)
    }
  })
})

describe('photoDrawSize', () => {
  it('brings a big photo’s long side down to the limit and never makes a small one bigger', () => {
    expect(photoDrawSize({ width: 4032, height: 3024 })).toEqual({ width: 2200, height: 1650 })
    expect(photoDrawSize({ width: 3024, height: 4032 })).toEqual({ width: 1650, height: 2200 })
    expect(photoDrawSize({ width: 800, height: 600 })).toEqual({ width: 800, height: 600 })
  })
})

describe('canUploadDocuments', () => {
  it('is the office’s four roles, and no other', () => {
    for (const role of ['dev', 'master_technician', 'assistant', 'controller']) expect(canUploadDocuments(role), role).toBe(true)
    for (const role of ['estimator', 'subcontractor', 'helpers', 'primary', 'superintendent', null, undefined]) expect(canUploadDocuments(role), String(role)).toBe(false)
  })

  it('tells a role the database turns away so in plain words, and passes any other reason on', () => {
    expect(keepFailureWords('Could not store the PDF: new row violates row-level security policy')).toBe('Your account may not keep a document here yet. The app kept nothing.')
    expect(keepFailureWords('permission denied for table contract_form_templates')).toBe('Your account may not keep a document here yet. The app kept nothing.')
    expect(keepFailureWords('The network went away.')).toBe('The network went away.')
  })
})
