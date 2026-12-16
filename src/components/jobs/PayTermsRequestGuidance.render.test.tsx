// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { installDomShims, renderWithProviders } from '../../test/renderSmokeMocks'
import PayTermsRequestActions from './PayTermsRequestActions'

const { openPayCalendar, lookup } = vi.hoisted(() => ({ openPayCalendar: vi.fn(), lookup: vi.fn() }))
vi.mock('../../contexts/PayCalendarModalContext', () => ({ usePayCalendarModal: () => ({ openPayCalendar }) }))
vi.mock('../../lib/jobs/draftPayTermsIo', () => ({ loadJobAndPayerForBid: lookup }))
installDomShims()

const terms = {
  scope: 'job' as const,
  calendar: { cutoffDay: 25, payDay: 10, monthsAfter: 1, payWhenPaid: false, clause: '', words: '' },
}
const manual = 'Saving leaves this request open. Expand it, enter a note, then choose Add & Close.'
const automatic = 'After you save, Dispatch tries to add a note and close this request.'

describe('Dispatch pay terms guidance', () => {
  it('describes each row by its own visible instructions without changing the button name or taking action', () => {
    const close = vi.fn()
    renderWithProviders(
      <>
        <PayTermsRequestActions requestId="manual" bidId="bid-a" terms={terms} from={null} role="dev" />
        <PayTermsRequestActions requestId="teams" bidId="bid-b" terms={terms} from={null} role="dev" onCloseRequestWithNote={close} />
      </>,
    )

    const buttons = screen.getAllByRole('button', { name: 'Open the pay calendar' })
    expect(buttons).toHaveLength(2)
    for (const [index, text] of [manual, automatic].entries()) {
      const hint = screen.getByText(text)
      expect(hint.id).toBeTruthy()
      expect(buttons[index]!.getAttribute('aria-describedby')).toBe(hint.id)
      expect(screen.getByRole('button', { name: 'Open the pay calendar', description: text })).toBe(buttons[index])
      expect(buttons[index]!.title).not.toContain('Saving it closes')
    }
    const answers = screen.getAllByRole('button', { name: 'Not a calendar payer' })
    expect(answers).toHaveLength(1)
    expect(answers[0]!.title).toBe('Try to add a note and close this request without setting a calendar.')
    expect(lookup).not.toHaveBeenCalled()
    expect(openPayCalendar).not.toHaveBeenCalled()
    expect(close).not.toHaveBeenCalled()
  })

  it.each(['estimator', 'primary', 'superintendent', 'subcontractor', 'helpers'])('shows no instructions to %s', (role) => {
    renderWithProviders(<PayTermsRequestActions requestId="hidden" bidId="bid-c" terms={terms} from={null} role={role} />)
    expect(screen.queryByText(manual)).toBeNull()
    expect(screen.queryByText(automatic)).toBeNull()
    expect(screen.queryByTestId('pay-terms-request-open')).toBeNull()
  })
})
