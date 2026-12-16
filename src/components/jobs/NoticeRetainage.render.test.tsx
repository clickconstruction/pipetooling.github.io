// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../test/renderSmokeMocks'
import { NoticeRetainage } from './NoticeRetainage'

const { read, save, reload, changed } = vi.hoisted(() => ({
  read: vi.fn(), save: vi.fn(), reload: vi.fn(), changed: vi.fn(),
}))
vi.mock('../../hooks/useJobRetainage', () => ({ useJobRetainage: read }))
vi.mock('../../lib/jobs/lienRetainageFactsIo', () => ({ saveLienContractFacts: save }))

function draw(office = true, held: number | null = 2500) {
  return renderWithProviders(<NoticeRetainage jobId="example" office={office} claim={800}
    held={held} busy={false} onSaved={changed} />)
}

beforeEach(() => {
  vi.clearAllMocks()
  read.mockReturnValue({ retainage: { figure: null }, loading: false, error: null, reload })
})
afterEach(cleanup)

it('edits the entire job amount, even when only part fits in this claim', async () => {
  const { container } = draw()
  expect(container.textContent).toContain('$800')
  fireEvent.click(screen.getByRole('button', { name: /retainage the GC holds/i }))
  const box = screen.getByLabelText('retainage the GC holds') as HTMLInputElement
  expect(box.value).toBe('2500')
  fireEvent.change(box, { target: { value: '2300' } })
  expect(container.querySelector('.vipPreview')?.textContent).toContain('$800')
  fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
  await waitFor(() => expect(changed).toHaveBeenCalledTimes(1))
  expect(save).toHaveBeenCalledWith('example', { lien_retainage_held: 2300 })
  expect(reload).toHaveBeenCalledTimes(1)
})

it('leaves a refused change open without refreshing the desk', async () => {
  save.mockRejectedValueOnce(new Error('Example refusal'))
  draw(true, 0)
  fireEvent.click(screen.getByRole('button', { name: /retainage the GC holds/i }))
  fireEvent.change(screen.getByLabelText('retainage the GC holds'), { target: { value: '90' } })
  fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
  expect(await screen.findByText(/Example refusal/)).toBeTruthy()
  expect(screen.getByLabelText('retainage the GC holds')).toBeTruthy()
  expect(changed).not.toHaveBeenCalled()
})

it('keeps a pay application amount locked', () => {
  read.mockReturnValue({ retainage: { figure: { source: 'pay_application', amount: 1200 } }, loading: false })
  const { container } = draw()
  expect(container.querySelector('[data-value="locked"]')?.textContent).toContain('$1,200')
  expect(screen.queryByRole('button')).toBeNull()
})

it('does not offer edits until the source can be confirmed', () => {
  read.mockReturnValue({ retainage: null, loading: true })
  draw()
  expect(screen.queryByRole('button')).toBeNull()
  cleanup()
  read.mockReturnValue({ retainage: null, error: 'Source unavailable', reload })
  draw()
  expect(screen.queryByRole('button', { name: /retainage the GC holds/i })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(reload).toHaveBeenCalledOnce()
})

it('keeps the existing read-only claim and skips the source read outside the office', () => {
  const { container } = draw(false)
  expect(read).toHaveBeenCalledWith(null)
  expect(container.textContent).toContain('$800')
  expect(container.textContent).not.toContain('$2,500')
  expect(screen.queryByRole('button')).toBeNull()
})
