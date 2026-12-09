import { describe, expect, it } from 'vitest'
import { loadWhatWaited, type WhatWaitedReads } from './whatWaitedIo'
import type { HeldRow } from './whatWaited'

/**
 * While you were off, for a person who set no Push me hours (punch list #494). One sender holds them, a change on a
 * job, by 6 AM to 8 PM. The line reads them through the same hours, so a change held at night is named in the morning.
 * Chicago (CST, UTC-6) on Tue Dec 8 and Wed Dec 9, 2026. Nothing here is a real row.
 */
const at = (day: number, hhmm: string) => new Date(Date.UTC(2026, 11, day, Number(hhmm.slice(0, 2)) + 6, Number(hhmm.slice(3)))).toISOString()

function reads(held: HeldRow[]): WhatWaitedReads & { asked: string[] } {
  const asked: string[] = []
  return {
    asked,
    hours: async () => null,
    held: async (_userId, sinceIso) => {
      asked.push(sinceIso)
      return held.filter((h) => h.sentAt >= sinceIso)
    },
    lines: async () => [],
    answers: async () => [],
  }
}

describe('loadWhatWaited, for a person with no hours of their own', () => {
  it('names a change held at 9 PM, read the next morning', async () => {
    const r = reads([{ messageId: null, templateType: 'job_change_order_signed', sentAt: at(8, '21:00') }])
    const line = await loadWhatWaited('u-none', at(9, '07:00'), r)
    expect(r.asked).toEqual([at(8, '20:00')])
    expect(line?.count).toBe(1)
    expect(`${line?.title} ${line?.detail}`).toContain('a change on a job')
  })

  it('reads nothing held before the last 8 PM', async () => {
    const r = reads([{ messageId: null, templateType: 'job_change_order_signed', sentAt: at(7, '21:00') }])
    expect(await loadWhatWaited('u-none', at(9, '07:00'), r)).toBeNull()
  })

  it('is null when nothing was held', async () => {
    expect(await loadWhatWaited('u-none', at(9, '07:00'), reads([]))).toBeNull()
  })
})
