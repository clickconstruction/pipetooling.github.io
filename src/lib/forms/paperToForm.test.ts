/**
 * A paper of words made into a form (punch list #452): the PDF and its boxes are drawn together, every box sits on a
 * line of its own page, the signer is asked in a set order, and the form that comes out fills as any form does.
 * Every name here is made up, and the clauses are placeholder words.
 */
import * as pdfLib from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import type { PdfLibLike } from '../../../supabase/functions/_shared/jobContractPdf'
import { fillFormPdf, readPdfFields, type FormPdfLibLike } from './fillFormPdf'
import { askedBoxes, buildFillPlan, validateFormSchema, validateFormValues } from './formSchema'
import { detailOf } from './formDetails'
import { PAPER_FORM_ASKS, buildPaperForm, paperFormRefusal, paperWordsOf, withoutPaperWords, type PaperFormAsk } from './paperToForm'
import { emptyFormSchema, schemaForParty } from './formSchema'
import { updateBox } from './formStudioState'

const lib = pdfLib as unknown as PdfLibLike
const fillLib = pdfLib as unknown as FormPdfLibLike

const WORDS = ['1. What is kept secret. Placeholder words for this clause.', '2. How long it lasts. Placeholder words for this clause.', '3. Notices. Placeholder words for this clause.']
const ALL: PaperFormAsk[] = PAPER_FORM_ASKS.map((a) => a.id)

describe('buildPaperForm', () => {
  it('draws one page for a short paper and records a box on each line, in asking order', async () => {
    const { bytes, schema } = await buildPaperForm(lib, { title: 'Secrecy agreement (sample)', company: 'Tall Pine Plumbing (sample)', paragraphs: WORDS, asks: ALL })
    expect(validateFormSchema(schema)).toEqual([])
    const info = await readPdfFields(fillLib, bytes)
    expect(info.pages).toHaveLength(1)
    expect(schema.pages).toEqual([{ width: 612, height: 792 }])
    expect(schema.boxes.map((b) => b.key)).toEqual(['legal_name', 'address', 'signer_name', 'title', 'phone', 'email', 'signature', 'date_signed'])
    expect([...schema.boxes].sort((a, b) => a.order - b.order).map((b) => b.key)).toEqual(schema.boxes.map((b) => b.key))
    expect(schema.boxes.map((b) => detailOf(b))).toEqual(['legal_name', 'address', 'signer_name', 'title', 'phone', 'email', null, null])
    for (const b of schema.boxes) {
      expect(b.rect.x, b.key).toBeGreaterThanOrEqual(54)
      expect(b.rect.x + b.rect.w, b.key).toBeLessThanOrEqual(612 - 54)
      expect(b.rect.y, b.key).toBeGreaterThan(54)
      expect(b.rect.y + b.rect.h, b.key).toBeLessThan(792 - 54)
    }
    // Their name and address are asked above the words, and the signer's block below them.
    const top = (k: string) => schema.boxes.find((b) => b.key === k)!.rect.y
    expect(top('legal_name')).toBeGreaterThan(top('address'))
    expect(top('address')).toBeGreaterThan(top('signature'))
    expect(top('signature')).toBeGreaterThan(top('signer_name'))
    // Two boxes on one row do not touch.
    const sig = schema.boxes.find((b) => b.key === 'signature')!.rect
    const date = schema.boxes.find((b) => b.key === 'date_signed')!.rect
    expect(sig.x + sig.w).toBeLessThan(date.x)
  })

  it('asks only what was ticked, and a signature and its date whatever was', async () => {
    const { schema } = await buildPaperForm(lib, { title: 'Secrecy agreement (sample)', company: 'Tall Pine Plumbing (sample)', paragraphs: WORDS, asks: ['signer_name'] })
    expect(schema.boxes.map((b) => b.key)).toEqual(['signer_name', 'signature', 'date_signed'])
    expect(askedBoxes(schema).map((b) => b.key)).toEqual(['signer_name', 'signature'])
    const none = await buildPaperForm(lib, { title: 'A paper', company: 'Us', paragraphs: WORDS, asks: [] })
    expect(none.schema.boxes.map((b) => b.key)).toEqual(['signature', 'date_signed'])
  })

  it('a long paper runs onto more pages, and the signer’s block stays whole on the last', async () => {
    const long = Array.from({ length: 90 }, (_, i) => `${i + 1}. Placeholder words for this clause, long enough to wrap onto a second line of the page so the paper fills quickly and has to turn the page more than once.`)
    const { bytes, schema } = await buildPaperForm(lib, { title: 'Secrecy agreement (sample)', company: 'Tall Pine Plumbing (sample)', paragraphs: long, asks: ALL })
    const info = await readPdfFields(fillLib, bytes)
    expect(info.pages.length).toBeGreaterThan(2)
    expect(schema.pages).toHaveLength(info.pages.length)
    expect(validateFormSchema(schema)).toEqual([])
    const last = info.pages.length
    expect(schema.boxes.find((b) => b.key === 'legal_name')!.page).toBe(1)
    for (const k of ['signature', 'date_signed', 'signer_name', 'title', 'phone', 'email']) expect(schema.boxes.find((b) => b.key === k)!.page, k).toBe(last)
  })

  it('what it makes fills as any form does', async () => {
    const { bytes, schema } = await buildPaperForm(lib, { title: 'Secrecy agreement (sample)', company: 'Tall Pine Plumbing (sample)', paragraphs: WORDS, asks: ALL })
    const values = { legal_name: 'Harbor Line Supply Company, LLC', address: '410 Quarry Road, Suite 2, Cedar Bend, TX 70012', signer_name: 'Dana Whitlow', title: 'Branch manager', email: 'dana@harborline.example' }
    expect(validateFormValues(schema, values)).toEqual([])
    const plan = buildFillPlan(schema, values, { todayLabel: 'Nov 30, 2026', signature: { mode: 'type', text: 'Dana Whitlow' } })
    const out = await fillFormPdf(fillLib, bytes, plan, { cursiveFontBytes: null })
    expect(out.skipped).toEqual([])
    expect(out.bytes.length).toBeGreaterThan(bytes.length / 2)
  })

  it('draws words the standard fonts cannot hold without throwing', async () => {
    const { schema } = await buildPaperForm(lib, { title: 'Acuerdo — “secreto” ✓', company: 'Tall Pine → Plumbing', paragraphs: ['Cláusula 1. Año, niño, señal. → ✓ 你好', ''], asks: ['legal_name'] })
    expect(schema.boxes.map((b) => b.key)).toEqual(['legal_name', 'signature', 'date_signed'])
  })
})

describe('the words a form carries', () => {
  it('keeps the words it was drawn from through the studio’s edits and the signer’s half, for the page to show as text', async () => {
    const { schema } = await buildPaperForm(lib, { title: ' Secrecy agreement (sample) ', company: 'Tall Pine Plumbing (sample)', paragraphs: [...WORDS, '  '], asks: ['legal_name'] })
    const words = { title: 'Secrecy agreement (sample)', company: 'Tall Pine Plumbing (sample)', paragraphs: WORDS }
    expect(paperWordsOf(schema)).toEqual(words)
    expect(validateFormSchema(schema)).toEqual([])
    expect(paperWordsOf(updateBox(schema, 'legal_name', { label: 'Their legal name' }))).toEqual(words)
    expect(paperWordsOf(schemaForParty(schema, 'signer'))).toEqual(words)
    expect(paperWordsOf(JSON.parse(JSON.stringify(schema)))).toEqual(words)
  })

  it('a form that is somebody’s PDF carries none, and a replaced PDF drops them', async () => {
    expect(paperWordsOf(emptyFormSchema([{ width: 612, height: 792 }]))).toBeNull()
    const { schema } = await buildPaperForm(lib, { title: 'A paper', company: 'Us', paragraphs: WORDS, asks: [] })
    const dropped = withoutPaperWords(schema)
    expect(paperWordsOf(dropped)).toBeNull()
    expect(dropped.boxes).toEqual(schema.boxes)
  })
})

describe('paperFormRefusal', () => {
  it('asks for a name, our name and words, in that order', () => {
    expect(paperFormRefusal({ title: ' ', company: 'Us', paragraphs: WORDS })).toBe('Give the form a name.')
    expect(paperFormRefusal({ title: 'A paper', company: '', paragraphs: WORDS })).toBe('Type our name as the paper should say it.')
    expect(paperFormRefusal({ title: 'A paper', company: 'Us', paragraphs: ['', '  '] })).toMatch(/no words of its own/)
    expect(paperFormRefusal({ title: 'A paper', company: 'Us', paragraphs: WORDS })).toBeNull()
  })

  it('ticks the four a paper between two companies wants, and leaves phone and email to the office', () => {
    expect(PAPER_FORM_ASKS.filter((a) => a.on).map((a) => a.id)).toEqual(['legal_name', 'address', 'signer_name', 'title'])
  })
})
