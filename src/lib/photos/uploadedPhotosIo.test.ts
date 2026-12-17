import { beforeEach, describe, expect, it, vi } from 'vitest'
import { countPhotosWaiting, loadUploadedPhotos } from './uploadedPhotosIo'

// Exercise the real PostgREST builder without a database or a network request.
const { requests, view } = vi.hoisted(() => ({ requests: [] as { url: URL; method: string }[], view: { migrated: true } }))
vi.mock('../supabase', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return {
    supabase: createClient('https://photos.invalid', 'fixture', {
      global: {
        fetch: async (input, init) => {
          requests.push({ url: new URL(String(input)), method: init?.method ?? 'GET' })
          if (!view.migrated && String(input).includes('taken_at_from')) {
            return new Response(JSON.stringify({ code: '42703', message: 'column uploaded_photos.taken_at_from does not exist' }), { status: 400 })
          }
          return new Response('[]', { headers: { 'Content-Range': '0-0/123' } })
        },
      },
    }),
  }
})

beforeEach(() => {
  requests.length = 0
  view.migrated = true
})

describe('Documents Photos time filter', () => {
  it('asks for upload times on job and report sources before limiting, with the same search on the waiting total', async () => {
    const filters = { source: 'report', where: 'drive', typed: 'Oak', noTime: true } as const
    await loadUploadedPhotos({ ...filters, limit: 200 })
    expect(await countPhotosWaiting(filters)).toBe(123)
    expect(requests.map((r) => r.method)).toEqual(['GET', 'HEAD'])
    for (const { url } of requests) {
      expect(url.searchParams.getAll('source')).toEqual(['in.(job,report)', 'eq.report'])
      expect(url.searchParams.get('taken_at_from')).toBe('eq.upload')
      expect(url.searchParams.get('or')).toContain('caption.ilike.*Oak*')
    }
    const list = requests[0]!.url.searchParams
    expect(list.get('limit')).toBe('200')
    expect(list.get('drive_file_id')).toBe('not.is.null')
    const count = requests[1]!.url.searchParams
    expect(count.has('limit')).toBe(false)
    expect(count.get('drive_file_id')).toBe('is.null')
  })

  it('explains how to get the list back when the view lacks the column', async () => {
    view.migrated = false
    await expect(loadUploadedPhotos({ source: 'all', where: 'everywhere', typed: '', noTime: true, limit: 100 })).rejects.toThrow('Clear filters')
  })

  it('leaves ordinary list and count requests compatible with the original view', async () => {
    view.migrated = false
    const filters = { source: 'all', where: 'everywhere', typed: '' } as const
    await loadUploadedPhotos({ ...filters, limit: 100 })
    await countPhotosWaiting(filters)
    expect(requests).toHaveLength(2)
    for (const { url } of requests) {
      expect(url.href).not.toContain('taken_at_from')
      expect(url.searchParams.get('select')).not.toBe('*')
    }
  })
})
