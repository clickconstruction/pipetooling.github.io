// @vitest-environment jsdom
/**
 * The card at a phone's width (walker finding 1054): the status sheet's foot presses and a row's name
 * press were 16 and 40 px tall beside presses of 44. Every door on the card now sits in a thumb's box.
 * And the window gives the keyboard back to the bars that opened it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { contractChangeOrders, type ContractChangeOrderRow } from '../../lib/changeOrders/contractChangeOrders'
import { ContractChangeOrdersCard } from './ContractChangeOrdersCard'
import { changeOrderDoorThumb } from './changeOrderLooks'

const h = vi.hoisted(() => ({ narrow: true }))
vi.mock('../../hooks/useNarrowViewport640', () => ({ useNarrowViewport640: () => h.narrow }))

afterEach(() => {
  cleanup()
  h.narrow = true
})

const ROW: ContractChangeOrderRow = {
  id: 'a',
  estimate_number: 301,
  title: 'Change order',
  status: 'sent',
  total_cents: 96000,
  created_at: '2026-12-01T16:00:00Z',
  sent_at: '2026-12-01T17:00:00Z',
  acceptor_consented_at: null,
  acceptor_printed_name: null,
  customer_email: 'marla@example.com',
  job_ledger_id: null,
  change_order_fields: { description_of_change: 'Add two hose bibbs' },
  customer_attachment_url: 'https://docs.example.com/final',
}

function renderCard() {
  const list = contractChangeOrders({ bid: { agreed_value: 184500 }, rows: [ROW], now: new Date('2026-12-08T18:00:00Z') })
  renderWithProviders(<ContractChangeOrdersCard title="Change orders on this bid" list={list} onPress={() => {}} onOpen={() => {}} onCopyDoc={() => {}} />)
}

describe('the change orders card at a phone’s width', () => {
  it('the status sheet’s foot presses are a thumb tall', () => {
    renderCard()
    fireEvent.click(screen.getByRole('button', { name: /Status of change order 1/ }))
    const sheet = within(screen.getByRole('dialog'))
    expect(sheet.getByRole('button', { name: 'Open the change order ›' }).style.minHeight).toBe('44px')
    expect(sheet.getByRole('button', { name: 'Copy & open Google Doc' }).style.minHeight).toBe('44px')
    const finalCopy = sheet.getByRole('link', { name: '▤ Final copy ›' })
    expect(finalCopy.style.minHeight).toBe('44px')
    // A link does not centre its own words, so it takes the box too.
    expect(finalCopy.style.display).toBe('inline-flex')
  })

  it('a row’s name press and its final copy door are a thumb tall', () => {
    renderCard()
    expect(screen.getByTitle('Open the change order').style.minHeight).toBe('44px')
    expect(screen.getByRole('link', { name: '▤ Final copy' }).style.minHeight).toBe('44px')
  })

  it('at desk width the doors keep their own height', () => {
    h.narrow = false
    renderCard()
    expect(screen.getByTitle('Open the change order').style.minHeight).toBe('')
    fireEvent.click(screen.getByRole('button', { name: /Status of change order 1/ }))
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Open the change order ›' }).style.minHeight).toBe('')
  })

  it('closing the status window puts the keyboard back on the bars that opened it', () => {
    h.narrow = false
    renderCard()
    const bars = screen.getByRole('button', { name: /Status of change order 1/ })
    fireEvent.click(bars)
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(bars)
  })

  it('the thumb box: nothing at desk width, the height for a button, the box for a link', () => {
    expect(changeOrderDoorThumb(false)).toEqual({})
    expect(changeOrderDoorThumb(false, true)).toEqual({})
    expect(changeOrderDoorThumb(true)).toEqual({ minHeight: 44 })
    expect(changeOrderDoorThumb(true, true)).toEqual({ minHeight: 44, display: 'inline-flex', alignItems: 'center' })
  })
})
