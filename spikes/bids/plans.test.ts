import { describe, expect, it, vi, afterEach } from 'vitest'
import { planSource, findSheets, readPlans } from './planSources'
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
  it('embeds only a Drive file, while preserving its resource key and the original link', () => {
    const url =
      'https://drive.google.com/file/d/fixture_7-X/view?usp=sharing&resourcekey=example'
    expect(source(url)).toMatchObject({
      url,
      preview:
        'https://drive.google.com/file/d/fixture_7-X/preview?resourcekey=example',
      folder: false,
    })
    expect(source('https://drive.google.com/drive/folders/abc')).toMatchObject({
      folder: true,
      preview: null,
    })
    expect(
      source('https://drive.google.com.example.org/file/d/abc/view')?.preview,
    ).toBeNull()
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
})
