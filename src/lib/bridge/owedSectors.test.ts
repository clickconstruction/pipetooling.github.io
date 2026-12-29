import { describe, expect, it } from 'vitest'
import { owedSectors } from './owedSectors'

const today = '2026-12-29'
const item = (key: string, amount: number, dateYmd: string | null = null) => ({
  key,
  amount,
  label: 'Maple',
  sublabel: null,
  address: null,
  dateYmd,
})
const empty = { total: 0, supplyTotal: 0, payrollTotal: 0, upcomingTotal: 0, subLaborTotal: 0 }

describe('Bridge balances by sector', () => {
  it('groups signed balances by house id and separates due dates from invoice dates', () => {
    const items = [
      item('supply:a', 50, '2026-10-11'),
      item('supply:b', 25, '2026-10-01'),
      item('supply:c', -5, '2026-01-01'),
      item('supply:d', 30),
      item('supply:e', 10),
    ]
    const bill = (houseId: string, dueDateYmd: string | null) => ({ houseId, dueDateYmd, invoiceNumber: 'A' })
    const result = owedSectors(
      { ...empty, total: 110, supplyTotal: 110, items },
      {
        'supply:a': bill('first', today),
        'supply:b': bill('first', '2026-12-28'),
        'supply:c': bill('first', null),
        'supply:d': bill('second', null),
        'supply:e': bill('first', '2027-01-01'),
      },
      today,
      0,
    )
    expect(result.rows[0]?.groups).toMatchObject([
      { balance: 80, next: today, oldest: '2026-10-01', overdue: 1, missingDue: 0 },
      { balance: 30, oldest: null, next: null, overdue: 0, missingDue: 1 },
    ])
  })

  it('keeps hours separate from dollars, folds estimates in once and leaves individual pay out', () => {
    const items = [item('sublabor:one', 10), item('sublabor:two', 20), { ...item('stub:one', 50), label: 'Private' }]
    const result = owedSectors({ ...empty, total: 100, subLaborTotal: 30, payrollTotal: 50, upcomingTotal: 20, items }, {}, today, 4.25)
    expect(result.rows.map((row) => row.percent)).toEqual([0, 70, 30])
    expect(result).toMatchObject({ pendingHours: 4.25, confirmed: 50, estimated: 20 })
    expect(JSON.stringify(result)).not.toContain('Private')
    expect(result.rows[2]?.groups[0]?.balance).toBe(30)
    expect(result.rows[2]?.groups[0]?.entries).toHaveLength(2)
  })

  it('does not turn credits or empty books into misleading shares', () => {
    for (const ap of [empty, { ...empty, total: 20, supplyTotal: -20, payrollTotal: 40 }]) {
      const result = owedSectors(ap, {}, today, 0)
      expect(result.showShares).toBe(false)
      expect(result.rows.every((row) => row.percent == null)).toBe(true)
      expect(result.rows[0]?.amount).toBe(ap.supplyTotal)
    }
  })
})
