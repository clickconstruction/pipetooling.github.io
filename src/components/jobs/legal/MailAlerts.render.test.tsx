// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { deskRequest } from '../../../lib/legal/mailMonitor'
import { MailAlerts } from './MailMonitor'

vi.mock('../../../lib/legal/mailMonitor', () => ({ deskRequest: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

it('counts the current page of private mail and keeps the list open while paging', async () => {
  const item = { matter_id: 'a', payer_name: 'Example', enabled: 1, saved: 8, waiting: 2, alerts: 1, case_count: 41 }
  vi.mocked(deskRequest)
    .mockResolvedValueOnce({ cases: [item] })
    .mockResolvedValueOnce({ cases: [{ ...item, payer_name: 'Other', waiting: 0, alerts: 0 }] })
  render(<MailAlerts />)
  const toggle = await screen.findByRole('button', { name: /Private mail.*3 to review/ })
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByText('Example')).toBeNull()
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  expect(document.getElementById(toggle.getAttribute('aria-controls')!)?.contains(screen.getByText('Example'))).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  await screen.findByText('Other')
  expect(deskRequest).toHaveBeenLastCalledWith('', 'get_matter_watchlist', { offset: 40 })
  expect(screen.getByRole('button', { name: 'Private mail' })).toBe(toggle)
  fireEvent.click(toggle)
  expect(screen.queryByText('Mailbox coverage')).toBeNull()
})

it('distinguishes unavailable coverage from zero items to review', async () => {
  vi.mocked(deskRequest).mockRejectedValueOnce(new Error('Unavailable'))
  render(<MailAlerts />)
  fireEvent.click(await screen.findByRole('button', { name: /Private mail.*Check access/ }))
  expect(screen.getByRole('status').textContent).toContain('Could not check recent mail')
})
