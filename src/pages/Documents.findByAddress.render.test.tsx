// @vitest-environment jsdom
/**
 * Documents, where **Find by address…** stands (v2.9296). On the Agreements tab the page draws no press of its
 * own: the tab's header holds it, an icon on its bar at a desk and a line under More on a phone, and that press
 * opens the page's own picker. On every other tab the page's press stays where it was, in words.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'

vi.mock('../lib/supabase', async () => ({ supabase: (await import('../test/renderSmokeMocks')).makeSupabaseStub() }))
vi.mock('../hooks/useAuth', async () => {
  const m = await import('../test/renderSmokeMocks')
  return m.useAuthModuleMock({ role: 'assistant', user: { id: 'u1' } })
})
// The tab has its own tests. Here it is a stand-in that says whether it was handed the page's picker, and asks for it.
vi.mock('../components/documents/DocumentsAgreementsTab', () => ({
  DocumentsAgreementsTab: (p: { onFindByAddress?: () => void }) => (
    <div data-testid="agreements-tab" data-handed={p.onFindByAddress ? 'yes' : 'no'}>
      <button type="button" onClick={() => p.onFindByAddress?.()}>
        the tab asks for Find by address
      </button>
    </div>
  ),
}))
vi.mock('../components/documents/DocumentsPhotosTab', () => ({ DocumentsPhotosTab: () => <div data-testid="photos-tab" /> }))
// The window that finds an address has its own tests. Here it says its title and offers a way out.
vi.mock('../components/documents/PaperSitePicker', () => ({
  PaperSitePicker: (p: { title?: string; onClose: () => void }) => (
    <div role="dialog" aria-label={p.title}>
      <button type="button" onClick={p.onClose}>
        Close the picker
      </button>
    </div>
  ),
}))

import { renderWithProviders, settle } from '../test/renderSmokeMocks'
import { stubPhoneWidth } from '../test/phoneWidth'
import Documents from './Documents'

afterEach(() => {
  cleanup()
  stubPhoneWidth(false)
})

describe('Documents · where Find by address… stands', () => {
  it('on the Agreements tab at a desk the page draws no press of its own, and the tab’s press opens the page’s picker', async () => {
    stubPhoneWidth(false)
    renderWithProviders(<Documents />, { route: '/documents?tab=agreements' })
    await settle()
    expect(screen.getByTestId('agreements-tab').getAttribute('data-handed')).toBe('yes')
    expect(screen.queryByTestId('documents-find-by-address')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Find by address…' })).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'the tab asks for Find by address' }))
    expect(screen.getByRole('dialog', { name: 'Find by address' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close the picker' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    // A second ask opens it again.
    fireEvent.click(screen.getByRole('button', { name: 'the tab asks for Find by address' }))
    expect(screen.getByRole('dialog', { name: 'Find by address' })).toBeTruthy()
  })

  it('on a phone’s Agreements tab it is the same: the press stands under the tab’s More, as it did', async () => {
    stubPhoneWidth(true)
    renderWithProviders(<Documents />, { route: '/documents?tab=agreements' })
    await settle()
    expect(screen.getByTestId('agreements-tab').getAttribute('data-handed')).toBe('yes')
    expect(screen.queryByTestId('documents-find-by-address')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'the tab asks for Find by address' }))
    expect(screen.getByRole('dialog', { name: 'Find by address' })).toBeTruthy()
  })

  it('on another tab the page’s own press stays, in words, and opens the same picker', async () => {
    stubPhoneWidth(false)
    renderWithProviders(<Documents />, { route: '/documents?tab=photos' })
    await settle()
    expect(screen.getByTestId('photos-tab')).toBeTruthy()
    expect(screen.queryByTestId('agreements-tab')).toBeNull()
    const press = screen.getByTestId('documents-find-by-address')
    expect(press.textContent).toBe('Find by address…')
    expect(press.className).not.toContain('iconPress')
    fireEvent.click(press)
    expect(screen.getByRole('dialog', { name: 'Find by address' })).toBeTruthy()
  })
})
