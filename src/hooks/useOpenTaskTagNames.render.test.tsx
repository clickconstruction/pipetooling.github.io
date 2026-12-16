// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { waitingOnWords } from '../lib/jobs/noteTags'
import { noteTagsChanged } from '../lib/jobs/noteTagsIo'
import { useOpenTaskTagNames } from './useOpenTaskTagNames'

const read = vi.hoisted(() => vi.fn())
vi.mock('../lib/supabase', () => ({
  supabase: { from: () => ({ select: () => ({ is: () => ({ in: read }) }) }) },
}))

afterEach(() => {
  cleanup()
  read.mockReset()
})

const taskId = (i: number) => String(i).padStart(3, '0')
const ids = Array.from({ length: 151 }, (_, i) => taskId(i))
const tag = (item_id: string, tagged_name: string, created_at = '2026-12-01') => ({ item_id, tagged_name, created_at })
const ok = (...data: ReturnType<typeof tag>[]) => ({ data, error: null })
const denied = { data: null, error: { code: '42501', message: 'denied' } }

// Review reads one task from the map and combines the person's tasks in display order.
function summaries(map: ReadonlyMap<string, string[]>) {
  const names = [...new Set(ids.flatMap((id) => map.get(id) ?? []))]
  return [waitingOnWords(map.get(taskId(0)) ?? [], []), waitingOnWords(names, names)]
}

describe('useOpenTaskTagNames', () => {
  it.each(['query error', 'rejection'])('drops the entire 150 + 1 read on a second chunk %s and recovers', async (failure) => {
    read.mockResolvedValueOnce(ok(tag(taskId(0), 'Ari'))).mockResolvedValueOnce(ok(tag(taskId(150), 'Bell')))
    const { result, rerender } = renderHook(useOpenTaskTagNames, { initialProps: [...ids].reverse().concat(taskId(0)) })
    await act(async () => {})
    expect(read.mock.calls).toEqual([['item_id', ids.slice(0, 150)], ['item_id', ids.slice(150)]])
    expect(summaries(result.current)).toEqual(['waiting on Ari', 'waiting on Ari and Bell'])
    rerender(ids)
    expect(read).toHaveBeenCalledTimes(2)

    read.mockResolvedValueOnce(ok(tag(taskId(0), 'Partial')))
    if (failure === 'query error') read.mockResolvedValueOnce(denied)
    else read.mockRejectedValueOnce(new Error('offline'))
    await act(async () => noteTagsChanged())
    expect(result.current.size).toBe(0)
    expect(summaries(result.current)).toEqual(['', ''])

    read.mockResolvedValueOnce(ok(tag(taskId(0), 'Dev', '2026-12-02'), tag(taskId(0), 'Cam'), tag(taskId(0), 'Cam')))
      .mockResolvedValueOnce(ok(tag(taskId(150), 'Dev')))
    await act(async () => noteTagsChanged())
    expect(result.current.get(taskId(0))).toEqual(['Cam', 'Dev'])
    expect(result.current.get(taskId(150))).toEqual(['Dev'])
    expect(summaries(result.current)).toEqual(['waiting on Cam and Dev', 'waiting on Cam and Dev'])
    expect(read).toHaveBeenCalledTimes(6)
  })

  it.each(['refresh', 'item change'])('ignores late success and failure after a newer %s', async (change) => {
    let succeed!: () => void
    let fail!: () => void
    read.mockImplementationOnce(() => new Promise((resolve) => { succeed = () => resolve(ok(tag('old', 'Past'))) }))
      .mockImplementationOnce(() => new Promise((_, reject) => { fail = () => reject(new Error('offline')) }))
    const { result, rerender } = renderHook(useOpenTaskTagNames, { initialProps: ['old'] })
    act(noteTagsChanged)
    const current = change === 'refresh' ? 'old' : 'new'
    read.mockResolvedValueOnce(ok(tag(current, 'Now')))
    await act(async () => {
      if (change === 'refresh') noteTagsChanged()
      else rerender([current])
    })
    expect(result.current.get(current)).toEqual(['Now'])
    await act(async () => succeed())
    expect(result.current.get(current)).toEqual(['Now'])
    await act(async () => fail())
    expect(result.current.get(current)).toEqual(['Now'])
  })

  it('resets on an empty board and never revives a previous map while reloading the same tasks', async () => {
    read.mockResolvedValueOnce(ok(tag('one', 'Ari')))
    const { result, rerender } = renderHook(useOpenTaskTagNames, { initialProps: ['one'] })
    await act(async () => {})
    expect(result.current.get('one')).toEqual(['Ari'])
    rerender([])
    act(noteTagsChanged)
    expect(result.current.size).toBe(0)
    expect(read).toHaveBeenCalledTimes(1)
    read.mockResolvedValueOnce(ok())
    rerender(['one'])
    expect(result.current.size).toBe(0)
    await act(async () => {})
    expect(result.current.size).toBe(0)
  })
})
