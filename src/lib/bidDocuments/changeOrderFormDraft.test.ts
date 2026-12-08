import { describe, expect, it } from 'vitest'
import {
  blankChangeOrderForm,
  changeOrderFormDraftKey,
  clearChangeOrderFormDraft,
  isUntouchedChangeOrderForm,
  parseChangeOrderFormDraft,
  readChangeOrderFormDraft,
  restoreChangeOrderForm,
  writeChangeOrderFormDraft,
} from './changeOrderFormDraft'

const blank = () => blankChangeOrderForm({ contactPerson: 'Jane', responseRequestDate: '2026-01-08' })

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial))
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  }
}

describe('isUntouchedChangeOrderForm', () => {
  it('the two prefilled fields alone are not work', () => {
    expect(isUntouchedChangeOrderForm(blank())).toBe(true)
    expect(isUntouchedChangeOrderForm({ ...blank(), contactPerson: 'Someone else' })).toBe(true)
  })

  it('a typed field, a cost line or a ticked box is', () => {
    expect(isUntouchedChangeOrderForm({ ...blank(), reasonForChange: 'Owner asked.' })).toBe(false)
    expect(isUntouchedChangeOrderForm({ ...blank(), costLines: [{ id: '1', item: 'Valve', quantity: '', unitPrice: '' }] })).toBe(false)
    expect(isUntouchedChangeOrderForm({ ...blank(), costLines: [{ id: '1', item: '', quantity: '', unitPrice: '' }] })).toBe(true)
    expect(isUntouchedChangeOrderForm({ ...blank(), checklistNetChange: true })).toBe(false)
    expect(isUntouchedChangeOrderForm({ ...blank(), scheduleDays: '0' })).toBe(false)
  })
})

describe('restoreChangeOrderForm', () => {
  it('lays what is stored onto a blank form and gives the cost lines fresh ids', () => {
    const form = restoreChangeOrderForm(
      {
        detailedDescriptionOfChange: 'Bury the tanks.',
        scheduleDays: '14',
        checklistNetChange: true,
        costLines: [
          { id: '7', item: 'Tank', quantity: '2', unitPrice: '100' },
          { id: '7', item: 'Freight', unitPrice: 50 },
          'junk',
        ],
      },
      blank(),
    )
    expect(form.detailedDescriptionOfChange).toBe('Bury the tanks.')
    expect(form.scheduleDays).toBe('14')
    expect(form.checklistNetChange).toBe(true)
    expect(form.contactPerson).toBe('Jane')
    expect(form.costLines).toEqual([
      { id: '1', item: 'Tank', quantity: '2', unitPrice: '100' },
      { id: '2', item: 'Freight', quantity: '', unitPrice: '' },
    ])
  })

  it('a field of the wrong kind keeps the blank value, and junk gives the blank form', () => {
    expect(restoreChangeOrderForm({ reasonForChange: 5, checklistNetChange: 'yes' }, blank())).toEqual(blank())
    expect(restoreChangeOrderForm('nope', blank())).toEqual(blank())
  })

  it('what the bid supplies is never taken from storage', () => {
    expect(restoreChangeOrderForm({ companyName: 'Stored Co', submittedTo: 'Stored GC', bidSubmittedDate: '2020-01-01' }, blank())).toEqual(blank())
  })
})

describe('the stored draft', () => {
  it('round-trips through the device store, keyed by person and bid', () => {
    const storage = memoryStorage()
    const form = { ...blank(), impactOnCost: 'Net $1,200.00' }
    expect(writeChangeOrderFormDraft('user-1', 'bid-1', form, '2026-12-07T21:00:00.000Z', storage)).toBe(true)
    expect([...storage.map.keys()]).toEqual([changeOrderFormDraftKey('user-1', 'bid-1')])
    expect(readChangeOrderFormDraft('user-1', 'bid-1', blank(), storage)).toEqual({ savedAt: '2026-12-07T21:00:00.000Z', form })
    expect(readChangeOrderFormDraft('user-2', 'bid-1', blank(), storage)).toBeNull()
    expect(readChangeOrderFormDraft('user-1', 'bid-2', blank(), storage)).toBeNull()
  })

  it('a form with nothing typed drops its entry instead of storing a blank', () => {
    const storage = memoryStorage()
    writeChangeOrderFormDraft('u', 'b', { ...blank(), reasonForChange: 'x' }, 'now', storage)
    expect(writeChangeOrderFormDraft('u', 'b', blank(), 'later', storage)).toBe(false)
    expect(storage.map.size).toBe(0)
  })

  it('clear removes it', () => {
    const storage = memoryStorage()
    writeChangeOrderFormDraft('u', 'b', { ...blank(), reasonForChange: 'x' }, 'now', storage)
    clearChangeOrderFormDraft('u', 'b', storage)
    expect(readChangeOrderFormDraft('u', 'b', blank(), storage)).toBeNull()
  })

  it('a damaged entry, or a store that throws, reads as no draft and never as an error', () => {
    expect(parseChangeOrderFormDraft('{not json', blank())).toBeNull()
    expect(parseChangeOrderFormDraft('"text"', blank())).toBeNull()
    expect(parseChangeOrderFormDraft(null, blank())).toBeNull()
    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('full')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    }
    expect(readChangeOrderFormDraft('u', 'b', blank(), broken)).toBeNull()
    expect(writeChangeOrderFormDraft('u', 'b', { ...blank(), reasonForChange: 'x' }, 'now', broken)).toBe(false)
    expect(() => clearChangeOrderFormDraft('u', 'b', broken)).not.toThrow()
    expect(readChangeOrderFormDraft('u', 'b', blank(), null)).toBeNull()
  })
})
