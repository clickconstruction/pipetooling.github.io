// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { checkPlanCopy, planCandidates, planSizeLimit } from './planSetCheck'
import { getPdfLoadingTask } from '../pdfjsDocument'
import { matchesPlan } from './astraSource'

vi.mock('../pdfjsDocument', () => ({ getPdfLoadingTask: vi.fn() }))
vi.mock('./astraSource', () => ({ matchesPlan: vi.fn() }))
const file = (path: string, size = 99, header = '%PDF-1.7') => ({
  name: path.split('/').pop(), webkitRelativePath: path, size,
  arrayBuffer: async () => new TextEncoder().encode(header).buffer,
}) as File
const open = (pages: number) => {
  const destroy = vi.fn(async () => {})
  const getPage = vi.fn(async () => ({ cleanup: vi.fn() }))
  vi.mocked(getPdfLoadingTask).mockResolvedValueOnce({
    destroy, promise: Promise.resolve({ numPages: pages, getPage }),
  } as unknown as Awaited<ReturnType<typeof getPdfLoadingTask>>)
  return { destroy, getPage }
}
const signal = new AbortController().signal

it('keeps each path and never combines same-named sheets', () => {
  const paths = ['plans/A/P1.pdf', 'plans/C/P1.PDF']
  const files = planCandidates([...paths.map(path => file(path)), file('notes.docx')])
  expect(files.map(item => item.path)).toEqual(paths)
  expect(files.every(item => item.duplicate)).toBe(true)
  expect(planCandidates([file('notes.docx')])).toEqual([])
})

it('checks exact limits, rejects invalid input and releases the PDF', async () => {
  expect(await checkPlanCopy(file('large.pdf', planSizeLimit + 1), null, signal)).toContain('Over 12 MB')
  expect(await checkPlanCopy(file('bad.pdf', 10, 'not a pdf'), null, signal)).toContain('header')
  const large = open(17)
  expect(await checkPlanCopy(file('large.pdf'), null, signal)).toContain('17 pages')
  expect(large.getPage).not.toHaveBeenCalled()
  expect(large.destroy).toHaveBeenCalledOnce()
  const allowed = open(16)
  vi.mocked(matchesPlan).mockResolvedValueOnce(false)
  expect(await checkPlanCopy(file('change.pdf', planSizeLimit), 'digest', signal)).toContain('Different file')
  expect(allowed.getPage).toHaveBeenCalledTimes(16)
  expect(allowed.destroy).toHaveBeenCalledOnce()
  const controller = new AbortController()
  controller.abort()
  await expect(checkPlanCopy(file('change.pdf'), null, controller.signal)).rejects.toThrow()
})
