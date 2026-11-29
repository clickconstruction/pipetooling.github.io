// @vitest-environment jsdom
/**
 * The names of the developments a list's papers name (punch list #439): read once for a set of ids, again only when
 * the set changes, and never in the way when the read fails. Every name is made up.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { useDevelopmentNames } from './useDevelopmentNames'

afterEach(() => cleanup())

describe('useDevelopmentNames', () => {
  it('reads the names for the ids it is handed, each id once, and answers them', async () => {
    const read = vi.fn(async (ids: ReadonlyArray<string>) => new Map(ids.map((id) => [id, id === 'd1' ? 'Larkspur Row' : 'Old Quarry Ranch'])))
    const view = renderHook(({ ids }) => useDevelopmentNames(ids, read), { initialProps: { ids: ['d2', 'd1', 'd2'] } })
    await waitFor(() => expect(view.result.current.get('d1')).toBe('Larkspur Row'))
    expect(read).toHaveBeenCalledTimes(1)
    expect(read).toHaveBeenCalledWith(['d1', 'd2'])
    // The same ids in a new array and another order read nothing again.
    view.rerender({ ids: ['d1', 'd2'] })
    expect(read).toHaveBeenCalledTimes(1)
    view.rerender({ ids: ['d1', 'd3'] })
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2))
  })

  it('asks nothing with no id, and a read that fails answers no names', async () => {
    const read = vi.fn(async () => Promise.reject(new Error('permission denied for table developments')))
    const view = renderHook(({ ids }: { ids: string[] }) => useDevelopmentNames(ids, read), { initialProps: { ids: [] as string[] } })
    expect(read).not.toHaveBeenCalled()
    expect(view.result.current.size).toBe(0)
    view.rerender({ ids: ['d1'] })
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1))
    expect(view.result.current.size).toBe(0)
  })
})
