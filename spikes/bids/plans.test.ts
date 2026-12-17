import { describe, expect, it, vi, afterEach } from 'vitest'
import {
  planSource,
  findSheets,
  readPlans,
  readDrawing,
  fetchBidDrawing,
} from './planSources'
import { columns } from './worksheet'
import { views } from './tabs'
const source = (url: string) =>
  planSource({ label: 'Main plan set', url, detail: '' })
describe('Plans', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('uses the original Plans cell and the same switcher', () => {
    expect(columns[0]).toEqual({ label: 'Plans', tool: 'Plans', index: 0 })
    expect(views.filter((v) => v === 'Plans')).toHaveLength(1)
  })
  it('keeps HTTPS originals for optional external access', () => {
    expect(source('https://drive.google.com/drive/folders/abc')?.folder).toBe(
      true,
    )
    expect(source('https://example.org/drive/folders/abc')?.folder).toBe(false)
    expect(source('https://user:pass@example.org')).toBeNull()
    expect(source('javascript:void(0)')).toBeNull()
    expect(source('http://example.org')).toBeNull()
    expect(source('bad link')).toBeNull()
  })
  it('searches by sheet number, title, and PDF page', () => {
    const pages = [
      { page: 1, sheet: null, title: 'Notes' },
      { page: 4, sheet: 'P2.1', title: 'Plumbing floor plan' },
    ]
    expect(findSheets(pages, 'floor p2')).toEqual([pages[1]])
    expect(findSheets(pages, '4')).toEqual([pages[1]])
    expect(findSheets(pages, '')).toHaveLength(2)
  })
  it('looks up only the requested bid and rejects expired keys', async () => {
    const mock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ links: [], pages: [] })),
      )
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
    vi.stubGlobal('fetch', mock)
    const signal = new AbortController().signal
    await readPlans('sample-a', signal)
    expect(mock).toHaveBeenCalledWith(
      '/bid-plans',
      expect.objectContaining({
        signal,
        method: 'POST',
        cache: 'no-store',
        headers: expect.objectContaining({ 'X-Plan-Key': 'sample-a' }),
      }),
    )
    await expect(readPlans('old-key', signal)).rejects.toThrow()
  })

  it('asks the app for the selected bid only and rejects failed responses', async () => {
    const pdf = new Blob(['%PDF-1.7'])
    const invoke = vi
      .fn()
      .mockResolvedValueOnce({ data: pdf, error: null })
      .mockResolvedValueOnce({ data: pdf, error: {} })
    const client = { functions: { invoke } }
    expect(await fetchBidDrawing(client, 'fixture')).toBe(pdf)
    expect(invoke).toHaveBeenCalledWith('plan-fetch', {
      body: { bid: 'fixture' },
    })
    await expect(fetchBidDrawing(client, 'unavailable')).rejects.toThrow()
  })

  it('requests PDF bytes with the temporary key, rejecting non-PDF responses', async () => {
    const mock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response('%PDF-1.7', {
          headers: { 'Content-Type': 'application/pdf' },
        }),
      )
      .mockResolvedValueOnce(new Response('<html>Sign in</html>'))
    vi.stubGlobal('fetch', mock)
    const signal = new AbortController().signal
    expect((await readDrawing('example', signal)).byteLength).toBe(8)
    expect(mock).toHaveBeenCalledWith(
      '/bid-pdf',
      expect.objectContaining({
        method: 'POST',
        signal,
        credentials: 'omit',
        cache: 'no-store',
        headers: { 'X-Bids-Preview': '1', 'X-Plan-Key': 'example' },
      }),
    )
    await expect(readDrawing('old-key', signal)).rejects.toThrow()
  })
})
