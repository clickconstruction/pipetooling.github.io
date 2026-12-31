import { it, expect } from 'vitest'
import { PDFDocument, PDFName } from 'pdf-lib'
import { sheetParts, printedSheet, citedPage } from './citedSheet'
import { oneSheetPdf } from './questionSheetPdf'

it('keeps whole sheet numbers and the exact wording of repeated references', () => {
  const q = 'On sheet P1, compare p1.3, P10 and 2/FP-202A.\nSee P1?'
  const parts = sheetParts(q)
  expect(parts.map((p) => p.text).join('')).toBe(q)
  expect(parts.flatMap((p) => (p.sheet ? [p.sheet] : []))).toEqual([
    'P1',
    'P1.3',
    'P10',
    'FP-202A',
    'P1',
  ])
})
it('leaves fixture, room, detail, mail and URL text alone', () => {
  const q =
    'Room A2, detail P2, fixture P1, WC-3, https://example.invalid/P1 and P2@example.invalid'
  expect(sheetParts(q)).toEqual([{ text: q }])
})
const label = (text: string, x = 930, y = 545, height = 15) => ({
  text,
  x,
  y,
  width: 40,
  height,
})
function title(...labels: ReturnType<typeof label>[]) {
  return printedSheet({ labels, width: 1000, height: 600 })
}
it('ranks the printed title above cross-references and repeated detail numbers', () => {
  const keys = [
    title(label('P1'), label('P1.3', 500), label('2')),
    title(label('P10')),
    title(label('Sheet P1.3'), label('2', 930, 550, 8)),
  ]
  expect(citedPage('P1.3', keys)).toBe(3)
  expect(citedPage('P1', keys)).toBe(1)
  expect(citedPage('P10', keys)).toBe(2)
})
it('does not guess from a scan, a duplicate, punctuation or conflicting labels', () => {
  expect(title()).toBeNull()
  expect(title(label('P1'), label('P2'))).toBeNull()
  expect(title(label('P1', 130))).toBeNull()
  expect(citedPage('P1', ['P1', null, 'P1'])).toBeUndefined()
  expect(citedPage('P1', ['P1.3', 'P10', 'P-1'])).toBeUndefined()
})
it('copies just the requested sheet without source metadata or annotation links', async () => {
  const pdf = await PDFDocument.create()
  pdf.setTitle('Private multi-sheet title')
  pdf.addPage([500, 500])
  const second = pdf.addPage([720, 360])
  second.node.set(PDFName.of('Annots'), pdf.context.obj([]))
  const original = new Uint8Array(await pdf.save()).buffer
  const result = await PDFDocument.load(await oneSheetPdf(original, 2))
  expect(result.getPageCount()).toBe(1)
  expect(result.getPage(0).getWidth()).toBe(720)
  expect(result.getTitle()).toBeUndefined()
  expect(result.getPage(0).node.Annots()).toBeUndefined()
})

it('focuses a vector copy in displayed coordinates even with rotation and an offset crop', async () => {
  const { degrees } = await import('pdf-lib')
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([1100, 1100])
  page.setCropBox(50, 40, 1000, 1000)
  for (const [angle, x, y] of [
    [0, 250, 740],
    [90, 350, 240],
    [180, 850, 340],
    [270, 750, 840],
  ] as const) {
    page.setRotation(degrees(angle))
    const bytes = new Uint8Array(await pdf.save()).buffer
    const result = await PDFDocument.load(
      await oneSheetPdf(bytes, 1, {
        boxes: [{ x: 0.19, y: 0.29, w: 0.02, h: 0.02 }],
        note: false,
        phrase: 'room',
        suggested: true,
      }),
    )
    const box = result.getPage(0).getCropBox()
    expect(box.x + box.width / 2).toBeCloseTo(x)
    expect(box.y + box.height / 2).toBeCloseTo(y)
    expect(box.width).toBeLessThan(500)
  }
})
