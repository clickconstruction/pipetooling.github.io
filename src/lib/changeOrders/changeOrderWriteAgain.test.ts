import { describe, expect, it } from 'vitest'
import { blankChangeOrderForm } from '../bidDocuments/changeOrderFormDraft'
import { formFromSavedChangeOrder, scheduleNarrativeFromText } from './changeOrderWriteAgain'

const BLANK = blankChangeOrderForm({ contactPerson: 'Theo Marsh', responseRequestDate: '2026-12-15' })

describe('formFromSavedChangeOrder', () => {
  it('carries the words over and leaves the cost blank', () => {
    const form = formFromSavedChangeOrder(
      { change_order_fields: { description_of_change: 'Upgrade to tankless heaters', reason_for_change: 'Owner request', impact_on_schedule: 'Change in contract time: 3 days removed\nRevised completion date: January 15, 2027\n\nThe heaters ship sooner.', response_requested_by: '2026-11-21' } },
      BLANK,
    )
    expect(form.detailedDescriptionOfChange).toBe('Upgrade to tankless heaters')
    expect(form.reasonForChange).toBe('Owner request')
    expect(form.impactOnSchedule).toBe('The heaters ship sooner.')
    expect(form.scheduleDays).toBe('-3')
    expect(form.impactOnCost).toBe('')
    expect(form.costLines).toEqual([])
    // The response date is a fresh week from today, not the old one.
    expect(form.responseRequestDate).toBe('2026-12-15')
    expect(form.contactPerson).toBe('Theo Marsh')
  })

  it('reads a row with no words as a blank form', () => {
    expect(formFromSavedChangeOrder({ change_order_fields: null }, BLANK)).toEqual({ ...BLANK, scheduleDays: '' })
  })

  it('keeps a narrative that states no fact line', () => {
    expect(scheduleNarrativeFromText('Adds about a week.\nThe slab pour moves.')).toBe('Adds about a week.\nThe slab pour moves.')
  })
})
