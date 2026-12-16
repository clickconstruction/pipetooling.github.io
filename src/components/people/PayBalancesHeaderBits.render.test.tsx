// @vitest-environment jsdom
/**
 * Render smoke for the one line over Payroll → Balances (punch list #470): the day pay is counted from as the
 * door to Offsets, the question mark that opens and shuts the page's description, and the view that draws the
 * line either by itself or into the place the page hands it beside the switch.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { PayBalancesHeaderBits } from './PayBalancesHeaderBits'
import PeoplePayLedgerView from './PeoplePayLedgerView'
import { renderWithProviders, settle } from '../../test/renderSmokeMocks'

vi.mock('../../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../../test/renderSmokeMocks')
  return useAuthModuleMock({ role: 'dev' })
})
vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})

afterEach(cleanup)

const mark = () => screen.getByRole('button', { name: 'What this page shows' })
const box = () => document.querySelector('[data-balances-help]')

describe('PayBalancesHeaderBits', () => {
  it('says the day in four words, and the day is the door to Offsets', () => {
    renderWithProviders(<PayBalancesHeaderBits start="2026-04-01" canChange />)
    expect(document.querySelector('[data-pay-counting-start="2026-04-01"]')?.textContent).toBe('Counting pay from Apr 1, 2026')
    const day = screen.getByRole('link', { name: /Change the day pay is counted from, on Offsets/ })
    expect(day.textContent).toBe('Apr 1, 2026')
    expect(day.getAttribute('href')).toBe('/people?tab=offsets')
  })

  it('reads the day as plain bold, with no door, for someone who cannot change it', () => {
    renderWithProviders(<PayBalancesHeaderBits start="2026-04-01" canChange={false} />)
    expect(screen.queryByRole('link')).toBeNull()
    expect(document.querySelector('[data-value="worked-out"]')?.textContent).toBe('Apr 1, 2026')
  })

  it('says nothing of a day when none is set, and keeps the question mark', () => {
    renderWithProviders(<PayBalancesHeaderBits start={null} canChange />)
    expect(document.querySelector('[data-pay-counting-start]')).toBeNull()
    expect(mark()).toBeTruthy()
  })

  it('keeps the description shut until the question mark is pressed, and a second press shuts it', () => {
    renderWithProviders(<PayBalancesHeaderBits start="2026-04-01" canChange />)
    expect(box()).toBeNull()
    expect(mark().getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(mark())
    expect(mark().getAttribute('aria-expanded')).toBe('true')
    expect(box()?.textContent).toBe(
      'What we owe each person on payroll, and which reports are still waiting. The oldest week is first, with what is paid on each. + means we owe them. − means they owe us. Hours before Apr 1, 2026 are not counted. Press the day to change it on Offsets.',
    )
    expect(mark().getAttribute('aria-controls')).toBe(box()?.id)
    fireEvent.click(mark())
    expect(box()).toBeNull()
  })

  it('shuts the description on Escape, and leaves a key something else took alone', () => {
    renderWithProviders(<PayBalancesHeaderBits start={null} canChange />)
    fireEvent.click(mark())
    expect(box()?.textContent).toBe('What we owe each person on payroll, and which reports are still waiting. The oldest week is first, with what is paid on each. + means we owe them. − means they owe us.')
    const taken = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    taken.preventDefault()
    window.dispatchEvent(taken)
    expect(box()).not.toBeNull()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(box()).toBeNull()
  })
})

const view = (headerSlot?: HTMLElement | null) => (
  <PeoplePayLedgerView
    payStubs={[]}
    payStubPaymentsByStubId={{}}
    payStubDeductionsByStubId={{}}
    payStubAdditionalByStubId={{}}
    onViewStub={() => {}}
    onRecordPayment={() => {}}
    onError={() => {}}
    loadPayStubs={async () => {}}
    {...(headerSlot === undefined ? {} : { headerSlot })}
  />
)

describe('PeoplePayLedgerView, the header', () => {
  it('draws one line of its own, with the title kept for a screen reader and the description behind the question mark', async () => {
    renderWithProviders(view())
    await settle()
    const title = screen.getByRole('heading', { name: 'Balances', level: 2 })
    expect(title.style.position).toBe('absolute')
    expect(title.style.width).toBe('1px')
    expect(screen.queryByText(/What we owe each person on payroll/)).toBeNull()
    fireEvent.click(mark())
    expect(screen.getByText(/What we owe each person on payroll/)).toBeTruthy()
  })

  it('draws its header in the place the page hands it, beside the switch', async () => {
    const slot = document.createElement('div')
    document.body.appendChild(slot)
    try {
      const { container } = renderWithProviders(view(slot))
      await settle()
      expect(slot.querySelector('button[aria-label="What this page shows"]')).not.toBeNull()
      expect(container.querySelector('button[aria-label="What this page shows"]')).toBeNull()
    } finally {
      slot.remove()
    }
  })

  it('draws no header while the page has not drawn the line yet', async () => {
    renderWithProviders(view(null))
    await settle()
    expect(screen.queryByRole('button', { name: 'What this page shows' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Balances', level: 2 })).toBeTruthy()
  })
})
