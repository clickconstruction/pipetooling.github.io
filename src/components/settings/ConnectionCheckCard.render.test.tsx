// @vitest-environment jsdom
/**
 * Settings → Advanced → Fix app: **Check my connection** (v2.9273). The press runs the check, the lines and the
 * verdict draw, and **Copy the report** puts plain lines with no person in them on the clipboard.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import type { CheckLine } from '../../lib/connectionCheck'
import type { ConnectionCheckArgs } from '../../lib/connectionCheckIo'

const { run } = vi.hoisted(() => ({ run: vi.fn() }))

vi.mock('../../lib/supabase', async () => {
  const { makeSupabaseStub } = await import('../../test/renderSmokeMocks')
  return { supabase: makeSupabaseStub() }
})
vi.mock('../../lib/connectionCheckIo', () => ({
  runConnectionCheck: (args: ConnectionCheckArgs) => run(args),
  checkFactsNow: (role: string | null) => ({ browser: 'Sample Browser', build: 'v2.9273', connection: null, when: 'Thu, Dec 3, 9:14 AM CST', role }),
}))

import ConnectionCheckCard from './ConnectionCheckCard'
import { renderWithProviders } from '../../test/renderSmokeMocks'

const FAST: CheckLine[] = [
  { key: 'site', tries: [300, 250, 400] },
  { key: 'api', tries: [200, 220, 300] },
  { key: 'smallRead', tries: [400, 380, 600] },
]
const SLOW_BOARD: CheckLine = { key: 'bidBoard', tries: [4200, 3900, 5100] }

describe('ConnectionCheckCard', () => {
  afterEach(() => {
    cleanup()
    run.mockReset()
  })

  it('times the four lines for a role that opens Bids, and names the app when the board is slow', async () => {
    run.mockImplementation(async (args: ConnectionCheckArgs) => {
      args.onStart?.('site', ['site', 'api', 'smallRead', 'bidBoard'])
      return [...FAST, SLOW_BOARD]
    })
    renderWithProviders(<ConnectionCheckCard userId="u-1" role="estimator" />)
    fireEvent.click(screen.getByRole('button', { name: 'Check my connection' }))
    await waitFor(() => expect(screen.getByText("Your connection is fine. The app's own reads are slow. Send this report to the office.")).toBeTruthy())
    expect(run.mock.calls[0]![0]).toMatchObject({ userId: 'u-1', withBidBoard: true })
    expect(screen.getByText("The Bid Board's read")).toBeTruthy()
    expect(screen.getByText('4.2 s')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy()
  })

  it('copies plain lines with no person in them', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    run.mockResolvedValue(FAST)
    renderWithProviders(<ConnectionCheckCard userId="u-1" role={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Check my connection' }))
    await waitFor(() => expect(screen.getByText('Everything answered fast from here.')).toBeTruthy())
    expect(run.mock.calls[0]![0]).toMatchObject({ withBidBoard: false })
    expect(screen.queryByText("The Bid Board's read")).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Copy the report' }))
    await waitFor(() => expect(screen.getByText('Copied. Paste it in a message to the office.')).toBeTruthy())
    const text = writeText.mock.calls[0]![0] as string
    expect(text.split('\n')[0]).toBe('PipeTooling connection check')
    expect(text).toContain('The site: 0.3 s · fast · slowest try 0.4 s')
    expect(text).toContain('Build: v2.9273')
    expect(text).not.toContain('u-1')
  })

  it('shows the lines to copy by hand where the clipboard is refused', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('refused')) }, configurable: true })
    run.mockResolvedValue(FAST)
    renderWithProviders(<ConnectionCheckCard userId="u-1" role="estimator" />)
    fireEvent.click(screen.getByRole('button', { name: 'Check my connection' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copy the report' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Copy the report' }))
    await waitFor(() => expect(screen.getByText('Could not copy. Select the lines below and copy them by hand.')).toBeTruthy())
    expect((screen.getByLabelText('The report') as HTMLTextAreaElement).value).toContain('Everything answered fast from here.')
  })

  it('is a dead press until the person is known', () => {
    renderWithProviders(<ConnectionCheckCard userId={null} role={null} />)
    expect((screen.getByRole('button', { name: 'Check my connection' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
