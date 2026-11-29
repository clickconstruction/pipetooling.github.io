/**
 * Upload a document (punch list #453), on real pdf-lib: a photo made into a page, and an uploaded PDF read for its
 * pages and its own fields. The W-9 fixture is a US government work. The JPEG is twelve grey pixels by eight.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as pdfLib from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import type { FormPdfLibLike } from '../forms/fillFormPdf'
import { emptyFormSchema, buildFillPlan } from '../forms/formSchema'
import { fillFormPdf } from '../forms/fillFormPdf'
import { placeKind } from '../forms/formKinds'
import { UPLOAD_MAX_BYTES, UPLOAD_REFUSALS } from './uploadFile'
import { photoToPdf, readUploadedPdf, type PhotoPdfLib } from './uploadPdf'

const lib = pdfLib as unknown as FormPdfLibLike
const photoLib = pdfLib as unknown as PhotoPdfLib
const JPEG = Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAADKADAAQAAAABAAAACAAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgACAAMAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMABAQEBAQEBgQEBgkGBgYJDAkJCQkMDwwMDAwMDxIPDw8PDw8SEhISEhISEhUVFRUVFRkZGRkZHBwcHBwcHBwcHP/bAEMBBAUFBwcHDAcHDB0UEBQdHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHf/dAAQAAf/aAAwDAQACEQMRAD8A+kKKKKAP/9k=', 'base64'))

describe('photoToPdf', () => {
  it('makes a wide photo into one letter page on its side, and the page reads back as a PDF', async () => {
    const bytes = await photoToPdf(photoLib, JPEG)
    const read = await readUploadedPdf(lib, bytes)
    expect(read).toEqual({ ok: true, pages: [{ width: 792, height: 612 }], fields: [] })
  })

  it('makes a page a field can be placed on and filled', async () => {
    const bytes = await photoToPdf(photoLib, JPEG)
    const placed = placeKind(emptyFormSchema([{ width: 792, height: 612 }]), 'signer_name', 1, 'signer', { x: 300, y: 300 })
    const plan = buildFillPlan(placed.schema, { [placed.keys[0]!]: 'Dana Whitfield' }, { todayLabel: 'Nov 29, 2026', signature: { mode: 'type', text: 'Dana Whitfield' } })
    const out = await fillFormPdf(lib, bytes, plan, { cursiveFontBytes: null })
    expect(out.skipped).toEqual([])
    expect(out.bytes.byteLength).toBeGreaterThan(bytes.byteLength)
  })
})

describe('readUploadedPdf', () => {
  it('reads a PDF’s pages and the fields it already has', async () => {
    const w9 = readFileSync(join(process.cwd(), 'src/test/fixtures/fw9-2024-03.pdf'))
    const read = await readUploadedPdf(lib, w9)
    expect(read.ok).toBe(true)
    if (!read.ok) return
    expect(read.pages).toHaveLength(6)
    expect(read.fields.length).toBeGreaterThan(20)
  })

  it('turns away a file that is no PDF, in the office’s words', async () => {
    expect(await readUploadedPdf(lib, new TextEncoder().encode('not a pdf at all'))).toEqual({ ok: false, words: UPLOAD_REFUSALS.unreadable })
  })

  it('turns away a PDF past the size limit before it is parsed', async () => {
    let loads = 0
    const counting = { ...lib, PDFDocument: { load: async () => (loads++, {}) } } as unknown as FormPdfLibLike
    const read = await readUploadedPdf(counting, new Uint8Array(UPLOAD_MAX_BYTES + 1))
    expect(read).toEqual({ ok: false, words: 'That file is a little over 10 MB. The limit is 10 MB. Scan it in grey at 150 dpi, or split it in two.' })
    expect(loads).toBe(0)
  })

  it('turns away a PDF locked with a password', async () => {
    const locked = { ...lib, PDFDocument: { load: async () => ({ isEncrypted: true }) } } as unknown as FormPdfLibLike
    expect(await readUploadedPdf(locked, new Uint8Array(10))).toEqual({ ok: false, words: UPLOAD_REFUSALS.locked })
  })

  it('turns away a PDF past the page limit', async () => {
    const doc = await pdfLib.PDFDocument.create()
    for (let i = 0; i < 26; i++) doc.addPage([612, 792])
    expect(await readUploadedPdf(lib, await doc.save())).toEqual({ ok: false, words: 'That file has 26 pages. The limit is 25. Split it in two and upload each part.' })
  })
})
