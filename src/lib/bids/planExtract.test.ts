import { expect, it } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import { prepareExtract, selectedPages, sourceLimit } from './planExtract'

it('preserves original order and rejects repeats, unsafe ranges and excess sheets', () => {
  expect(selectedPages('1, 3-5, 19')).toEqual([1, 3, 4, 5, 19])
  expect(selectedPages('1-16')).toHaveLength(16)
  for (const list of ['', '0', '-1', '1,1', '3,1', '2-1', '2-4,4', '1-17', '1,2.5', '1-999999']) {
    expect(selectedPages(list)).toEqual([])
  }
})

it('makes one smaller local file and an exact original page map', async () => {
  const doc = await PDFDocument.create()
  for (let i = 1; i <= 18; i++) doc.addPage([100 + i, 220])
  const bytes = (await doc.save()).slice().buffer
  const file = new File([bytes], 'original.pdf')
  const signal = new AbortController().signal
  const out = await prepareExtract(file, '1,4,18', signal)
  expect(out.map).toContain('3 of 18 pages · 15 omitted')
  expect(out.map).toContain('Copy page 2 → original PDF page 4')
  expect(out.map).toContain('Copy SHA-256')
  const parsed = await PDFDocument.load(out.bytes!)
  expect(parsed.getPages().map((p) => p.getWidth())).toEqual([101, 104, 118])
  expect((await PDFDocument.load(await file.arrayBuffer())).getPageCount()).toBe(18)
  expect((await prepareExtract(file, '20', signal)).problem).toContain('only 18')
  await expect(prepareExtract({ size: sourceLimit + 1 } as File, '1', signal)).rejects.toThrow()
  await expect(prepareExtract(file, '1', AbortSignal.abort())).rejects.toThrow()
})
