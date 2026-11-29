/**
 * The bench's one remove (`removeGcBenchCompany`, finding 338): the function's own refusal is passed on as a
 * `BenchRemoveRefused` whose words are the function's sentence alone, and every other failure is left as it was. The
 * client is a stub that answers what each case hands it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const next = vi.hoisted(() => ({
  answer: { data: null as unknown, error: null as unknown, status: 200 },
  calls: [] as { fn: string; args: Record<string, unknown> | undefined }[],
  /** The list’s read, a page at a time: what `gc_bench_holds` answers for each range asked. */
  pages: [] as { company_id: string; hold: string | null }[][],
  ranges: [] as { order: string; from: number; to: number }[],
}))

vi.mock('../supabase', () => ({
  supabase: {
    rpc: (fn: string, args?: Record<string, unknown>) => {
      next.calls.push({ fn, args })
      // The remove is awaited as it stands; the list’s read is ordered and paged first.
      return Object.assign(Promise.resolve(next.answer), {
        order: (column: string) => ({
          range: (from: number, to: number) => {
            next.ranges.push({ order: column, from, to })
            return Promise.resolve(next.answer.error ? next.answer : { data: next.pages[next.ranges.length - 1] ?? [], error: null, status: 200 })
          },
        }),
      })
    },
  },
}))

import { formatErrorMessage } from '../../utils/errorHandling'
import { BENCH_REMOVE_FAILED, BenchRemoveRefused } from './benchRemove'
import { loadGcBenchHolds, removeGcBenchCompany } from './gcIo'

beforeEach(() => {
  next.calls.length = 0
  next.pages = []
  next.ranges.length = 0
  next.answer = { data: null, error: null, status: 200 }
})

describe('removeGcBenchCompany', () => {
  it('asks the function for the one company', async () => {
    await removeGcBenchCompany('zz-walk')
    expect(next.calls).toEqual([{ fn: 'gc_remove_bench_company', args: { p_company_id: 'zz-walk' } }])
  })

  it('passes the function’s refusal on in its own words, with nothing in front of them', async () => {
    next.answer = { data: null, error: { message: 'ZZ Test Walk Co stays on the bench, since we emailed them.', code: 'P0001' }, status: 400 }
    const thrown = await removeGcBenchCompany('zz-walk').catch((e: unknown) => e)
    expect(thrown).toBeInstanceOf(BenchRemoveRefused)
    // What the row draws: the reason alone, where it read *Failed to remove the company from the bench: ZZ Test Walk Co stays…*.
    expect(formatErrorMessage(thrown, BENCH_REMOVE_FAILED)).toBe('ZZ Test Walk Co stays on the bench, since we emailed them.')
  })

  it('leaves a failure that is no refusal as it was: the role’s own answer, and a lost signal', async () => {
    next.answer = { data: null, error: { message: 'Only the office removes a company from the bench.', code: '42501' }, status: 403 }
    const denied = await removeGcBenchCompany('zz-walk').catch((e: unknown) => e)
    expect(denied).not.toBeInstanceOf(BenchRemoveRefused)
    expect(formatErrorMessage(denied, BENCH_REMOVE_FAILED)).toBe("You don't have permission to remove the company from the bench.")
    next.answer = { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 }
    const lost = await removeGcBenchCompany('zz-walk').catch((e: unknown) => e)
    expect(lost).not.toBeInstanceOf(BenchRemoveRefused)
  })
})

describe('loadGcBenchHolds (finding 338, part 3)', () => {
  it('reads the function’s hold for every company on the bench, by company', async () => {
    next.pages = [
      [
        { company_id: 'zz-clean', hold: null },
        { company_id: 'zz-walk', hold: 'we emailed them' },
      ],
    ]
    expect(await loadGcBenchHolds()).toEqual({ 'zz-clean': null, 'zz-walk': 'we emailed them' })
    expect(next.calls).toEqual([{ fn: 'gc_bench_holds', args: undefined }])
    // A stable order, so a second page never repeats or skips a company.
    expect(next.ranges).toEqual([{ order: 'company_id', from: 0, to: 999 }])
  })

  it('reads past the first thousand companies', async () => {
    const full = Array.from({ length: 1000 }, (_, i) => ({ company_id: `c${i}`, hold: null }))
    next.pages = [full, [{ company_id: 'zz-last', hold: 'they were asked to quote' }]]
    const holds = await loadGcBenchHolds()
    expect(Object.keys(holds)).toHaveLength(1001)
    expect(holds['zz-last']).toBe('they were asked to quote')
    expect(next.ranges.map((r) => [r.from, r.to])).toEqual([
      [0, 999],
      [1000, 1999],
    ])
  })

  it('throws on a failed read, so the page keeps the screen’s own count', async () => {
    next.answer = { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 }
    await expect(loadGcBenchHolds()).rejects.toBeTruthy()
  })
})
