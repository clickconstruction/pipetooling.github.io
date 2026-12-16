// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { heldChangeLines } from '../../lib/jobChanges/changeReceiptLines'
import type { ChangeReceipt } from '../../lib/jobChanges/changeReceipts'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import JobChangeHeldRows from './JobChangeHeldRows'

/** The changes held at the top of What's happening (punch list #494, PR 3). Every name and word is made up. */
const NOW = '2026-12-09T22:00:00Z'
const RECEIPTS: ChangeReceipt[] = [
  { id: 'r1', jobId: 'job-1', changeKind: 'change_order_signed', changeId: 'co-1', userId: 'ann', title: 'ZZ Test Job · the work changed', body: 'Add a floor drain. Signed by the customer.', toldAt: '2026-12-09T20:13:00Z', push: 'sent', seenAt: null },
  { id: 'r2', jobId: 'job-1', changeKind: 'change_order_signed', changeId: 'co-2', userId: 'ann', title: 'ZZ Test Job · the work changed', body: 'Move the cleanout.', toldAt: '2026-12-08T20:13:00Z', push: 'held', seenAt: '2026-12-08T21:00:00Z' },
]

describe('JobChangeHeldRows', () => {
  it('draws a change not yet seen with what happened, the words, when it was told and I saw it', () => {
    const onSawIt = vi.fn()
    renderWithProviders(<JobChangeHeldRows lines={heldChangeLines(RECEIPTS, 'ann', 'job-1', NOW)} savingId={null} onSawIt={onSawIt} />)
    const row = screen.getByTestId('job-change-held-r1')
    expect(row.textContent).toContain('The work changed')
    expect(row.textContent).toContain('Add a floor drain. Signed by the customer.')
    expect(row.textContent).toContain('Told today at 2:13 PM')
    // A change already seen is not held.
    expect(screen.queryByTestId('job-change-held-r2')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'I saw it' }))
    expect(onSawIt).toHaveBeenCalledWith('r1')
  })

  it('says Saving while the press is kept, and takes no second press', () => {
    const onSawIt = vi.fn()
    renderWithProviders(<JobChangeHeldRows lines={heldChangeLines(RECEIPTS, 'ann', 'job-1', NOW)} savingId="r1" onSawIt={onSawIt} />)
    expect(screen.queryByRole('button', { name: 'I saw it' })).toBeNull()
    expect(screen.getByTestId('job-change-held-r1').textContent).not.toContain('I saw it')
    expect(screen.getByTestId('job-change-held-r1').textContent).toContain('Told today at 2:13 PM Saving…')
  })
})
