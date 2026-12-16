import { describe, expect, it } from 'vitest'
import { LOW_MARK_MAX, lowMarkChanged, lowMarkCheck, lowMarkDraft, lowMarkFromDraft, lowMarkHint, lowMarkOf, marksByKey } from './lowMark'
import { partPace, runningLowRows } from './runningLow'
import type { SitePartRow } from './siteRollup'

describe('the office’s own low mark on a part (punch list #503)', () => {
  it('reads a stored mark as a whole number in its range, and anything else as none', () => {
    expect(lowMarkOf(10)).toBe(10)
    expect(lowMarkOf('12')).toBe(12)
    expect(lowMarkOf(null)).toBeNull()
    expect(lowMarkOf(undefined)).toBeNull()
    expect(lowMarkOf(0)).toBeNull()
    expect(lowMarkOf(-3)).toBeNull()
    expect(lowMarkOf(2.5)).toBeNull()
    expect(lowMarkOf(LOW_MARK_MAX + 1)).toBeNull()
    expect(lowMarkOf('')).toBeNull()
  })

  it('keeps an empty field as no mark and refuses what is not a count, in words', () => {
    expect(lowMarkCheck('')).toBeNull()
    expect(lowMarkCheck('  ')).toBeNull()
    expect(lowMarkCheck('10')).toBeNull()
    expect(lowMarkCheck('1,200')).toBeNull()
    expect(lowMarkCheck('0')).toBe('Type 1 or more, or leave it empty for no mark.')
    expect(lowMarkCheck('-4')).toBe('Type 1 or more, or leave it empty for no mark.')
    expect(lowMarkCheck('2.5')).toBe('Type a whole number, or leave it empty for no mark.')
    expect(lowMarkCheck('ten')).toBe('Type a whole number, or leave it empty for no mark.')
    expect(lowMarkCheck('100001')).toBe('Type a number up to 100,000.')
  })

  it('turns the field into a mark and a mark into the field', () => {
    expect(lowMarkFromDraft('')).toBeNull()
    expect(lowMarkFromDraft(' 10 ')).toBe(10)
    expect(lowMarkFromDraft('1,200')).toBe(1200)
    expect(lowMarkFromDraft('0')).toBeNull()
    expect(lowMarkDraft(null)).toBe('')
    expect(lowMarkDraft(10)).toBe('10')
  })

  it('says the mark changed only when the field holds another mark that can be kept', () => {
    expect(lowMarkChanged(null, '')).toBe(false)
    expect(lowMarkChanged(10, '10')).toBe(false)
    expect(lowMarkChanged(null, '10')).toBe(true)
    expect(lowMarkChanged(10, '')).toBe(true)
    expect(lowMarkChanged(10, '12')).toBe(true)
    expect(lowMarkChanged(10, 'ten')).toBe(false)
  })

  it('says under the field what the mark will do', () => {
    expect(lowMarkHint('')).toBe('Blank means no mark. The app calls a part low from how fast a site uses it.')
    expect(lowMarkHint('10')).toBe('Low on every site with 10 or fewer on hand, whatever the pace.')
    expect(lowMarkHint('0')).toBe('Type 1 or more, or leave it empty for no mark.')
  })

  it('keys the marks as By part keys a row, through the names a person joined', () => {
    const marks = marksByKey([
      { id: 'a', low_mark: 10 },
      { id: 'b', low_mark: null },
      { id: 'c', low_mark: 0 },
      { id: 'd', low_mark: 4 },
      { id: 'e', low_mark: 25 },
    ], (key) => (key === 'id:e' ? 'id:d' : key))
    expect([...marks.entries()]).toEqual([['id:a', 10], ['id:d', 25]])
  })

  it('feeds the kernel: a marked part is low at or under its mark, whatever the pace', () => {
    const row = (key: string, total: number): SitePartRow => ({ key, name: key, partId: key.slice(3), manufacturer: null, spellings: [], total, boxes: [], cannotFind: 0, short: 0, due: false, countedAt: null, memberKeys: [key] })
    const marks = marksByKey([{ id: 'coupling', low_mark: 10 }, { id: 'elbow', low_mark: 10 }])
    const low = runningLowRows({ rows: [row('id:coupling', 10), row('id:elbow', 11), row('id:tee', 2)], use: new Map(), marks })
    expect(low.map((r) => [r.key, r.lowBy, r.daysLeft, r.askFor])).toEqual([['id:coupling', 'mark', null, null]])
    // With a pace that is not low, the mark still makes it low, and the days are still worked out.
    expect(partPace({ onHand: 10, used: 4, usedRows: 2, mark: 10 })).toMatchObject({ low: true, lowBy: 'mark', daysLeft: 35 })
    // With no mark the same part is not low.
    expect(partPace({ onHand: 10, used: 4, usedRows: 2 })).toMatchObject({ low: false, lowBy: null })
  })
})
