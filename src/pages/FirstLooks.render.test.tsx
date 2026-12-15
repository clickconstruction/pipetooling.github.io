// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import type { FirstLookDeskIo } from '../lib/firstLook/deskIo'
import { renderWithProviders } from '../test/renderSmokeMocks'
import FirstLooks from './FirstLooks'

vi.mock('../lib/firstLook/deskIo', () => ({ firstLookDeskIo: {} }))
vi.mock('../hooks/useAuth', async () => {
  const { useAuthModuleMock } = await import('../test/renderSmokeMocks')
  return useAuthModuleMock()
})

afterEach(cleanup)

it('explains both copy choices and where to send before a First looks link is made', async () => {
  const io: FirstLookDeskIo = {
    list: async () => ({ ok: true, value: [] }),
    mint: async () => ({ ok: true, value: { code: 'k7m2p9xq4d', lookId: 'look-1' } }),
    close: vi.fn(),
    looked: vi.fn(),
    remove: vi.fn(),
  }
  renderWithProviders(<FirstLooks io={io} />, { route: '/first-looks' })
  const intro = screen.getByRole('heading', { name: 'First looks' }).nextElementSibling?.textContent
  expect(intro).toContain('“Copy message with link” for the full request')
  expect(intro).toContain('“Copy the link” for the URL alone')
  expect(intro).toContain('This page sends nothing.')
  expect(intro).toContain("send it from the person's thread")
  expect(intro).not.toContain('Copy the ask')

  const form = screen.getByLabelText('What to call this look').parentElement!
  fireEvent.click(within(form).getByRole('button', { name: 'Make a link' }))
  const fresh = within(await screen.findByTestId('first-look-fresh'))
  for (const name of ['Copy message with link', 'Copy the link']) {
    expect(fresh.getByRole('button', { name })).toBeTruthy()
  }
})
