import { describe, expect, it, vi } from 'vitest'
import { storeReportPdf } from '../../../supabase/functions/send-test-report/storePdf'

const path = 'job/report-v1.pdf'
const conflict = { message: 'The resource already exists' }
const old = { id: 'first', created_at: '2020-01-01T00:00:00Z' }

function storage(existing: string[] = [path]) {
  const paths = new Set(existing)
  const upload = vi.fn(async (key: string): Promise<{ message: string } | null> => {
    if (paths.has(key)) return conflict
    paths.add(key)
    return null
  })
  const latest = vi.fn(async () => old)
  const checkBeforeRetry = vi.fn(async (): Promise<string | null> => null)
  return { paths, upload, latest, checkBeforeRetry }
}

describe('manual test report PDF storage', () => {
  it('uses the ordinary path without extra reads on a clean send', async () => {
    const io = storage([])
    expect(await storeReportPdf(path, io)).toEqual({ ok: true, path })
    expect(io.latest).not.toHaveBeenCalled()
  })

  it('keeps the abandoned upload and version, and returns the new path for the sent stamp', async () => {
    const io = storage()
    const retry = 'job/report-v1.retry-first.pdf'
    expect(await storeReportPdf(path, io)).toEqual({ ok: true, path: retry })
    expect(io.latest).toHaveBeenCalledWith('report-v1.')
    expect(io.checkBeforeRetry).toHaveBeenCalledWith(old.created_at)
    expect([...io.paths]).toEqual([path, retry])
    io.latest.mockResolvedValue({ ...old, id: 'second' })
    expect(await storeReportPdf(path, io)).toEqual({ ok: true, path: 'job/report-v1.retry-second.pdf' })
  })

  it('permits only one simultaneous retry to continue to email', async () => {
    const io = storage()
    const results = await Promise.all([storeReportPdf(path, io), storeReportPdf(path, io)])
    expect(results.filter(r => r.ok)).toHaveLength(1)
    expect(results.find(r => !r.ok)).toMatchObject({ status: 409 })
  })

  it.each([[new Date().toISOString(), 409], ['unknown', 500]] as const)('holds a recent or undated attempt (%s)', async (created_at, status) => {
    const io = storage()
    io.latest.mockResolvedValue({ ...old, created_at })
    expect(await storeReportPdf(path, io)).toMatchObject({ ok: false, status })
    expect(io.upload).toHaveBeenCalledTimes(1)
  })

  it('stops when the email is already recorded or the version changed', async () => {
    const io = storage()
    io.checkBeforeRetry.mockResolvedValue('Check sent copies')
    expect(await storeReportPdf(path, io)).toEqual({ ok: false, status: 409, error: 'Check sent copies' })
    expect(io.upload).toHaveBeenCalledTimes(1)
  })

  it('surfaces other storage errors without trying more filenames', async () => {
    const io = storage()
    io.upload.mockResolvedValueOnce({ message: 'bucket unavailable' })
    expect(await storeReportPdf(path, io)).toMatchObject({ ok: false, status: 500, error: 'Could not store the PDF: bucket unavailable' })
    expect(io.latest).not.toHaveBeenCalled()
    io.upload.mockResolvedValueOnce(conflict).mockResolvedValueOnce({ message: 'quota exceeded' })
    expect(await storeReportPdf(path, io)).toMatchObject({ ok: false, status: 500, error: 'Could not store the PDF: quota exceeded' })
  })
})
