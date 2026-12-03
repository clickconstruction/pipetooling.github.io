// @vitest-environment jsdom
/**
 * The sign page and the paper over the whole window (v2.9279). The page draws a paper's words in a box half a screen
 * tall. **Full screen** opens the same words over the whole window, and **Back to signing** or Escape brings the signer
 * back to the form. The page holds nobody to reading to the end before they sign, so a signer who read in the window
 * signs as one who read in the box does. Every name here is made up and the words are placeholders.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'

vi.mock('../lib/supabase', async () => ({ supabase: (await import('../test/renderSmokeMocks')).makeSupabaseStub() }))
vi.mock('../hooks/useAuth', async () => {
  const m = await import('../test/renderSmokeMocks')
  return m.useAuthModuleMock({ user: null, role: null })
})

import { ToastProvider } from '../contexts/ToastContext'
import ContractAccept from './ContractAccept'
import { installDomShims } from '../test/renderSmokeMocks'

const PLAIN = {
  id: 'pcd-9',
  person_name: 'Lena Park',
  signer_name: 'Lena Park',
  signer_title: 'Branch manager',
  signing_for: 'Tallgrass Supply Co.',
  audience: 'outside',
  document_name: 'ZZ Test vendor paper',
  signing_body_html: '<p>Placeholder words to keep secret.</p>',
  signing_body_format: 'html',
  canonical_document_url: null,
  form: null,
  clause_paper: null,
}
const PAPER_EN = {
  paperId: 'doc-msa',
  revision: 3,
  lang: 'en',
  clauses: [{ id: 'msa-1', v: 2, n: 1, text: 'Term: one year from signing.' }],
  exhibit: [],
  exhibitFor: [],
  between: 'ZZ Test Builder and ZZ Test Excavation',
}
const PAPER_ES = { ...PAPER_EN, lang: 'es', clauses: [{ id: 'msa-1', v: 2, n: 1, text: 'Plazo: un año desde la firma.' }] }
const CLAUSES = { ...PLAIN, document_name: 'ZZ Test services agreement', signing_body_html: '<p>The standard terms.</p>', clause_paper: { revision: 3, en: PAPER_EN, es: PAPER_ES } }

let loaded: Record<string, unknown> = PLAIN
const posts: Record<string, unknown>[] = []

beforeEach(() => {
  loaded = PLAIN
  posts.length = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('get-contract-for-signer')) return new Response(JSON.stringify(loaded), { status: 200 })
      posts.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>)
      return new Response(JSON.stringify({ ok: true, documentId: 'pcd-9' }), { status: 200 })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open() {
  installDomShims()
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
  return render(<ContractAccept />, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ToastProvider>
        <MemoryRouter initialEntries={['/contract/accept?t=tok-9']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          {children}
        </MemoryRouter>
      </ToastProvider>
    ),
  })
}

describe('the sign page and the paper over the whole window', () => {
  it('offers Full screen over the paper, and the window is named for the paper', async () => {
    open()
    const words = await screen.findByText('Placeholder words to keep secret.')
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
    const win = screen.getByRole('dialog', { name: 'ZZ Test vendor paper, full screen' })
    // The same words, never a second copy of the paper.
    expect(win.contains(words)).toBe(true)
    expect(screen.getAllByText('Placeholder words to keep secret.')).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'Back to signing' })).toHaveLength(2)
  })

  it('Back to signing brings the signer back to the form, and they sign as before', async () => {
    open()
    await screen.findByText('Placeholder words to keep secret.')
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
    fireEvent.click(screen.getByTestId('contract-accept-paper-back-foot'))
    expect(screen.queryByRole('dialog')).toBeNull()
    // Nothing on the page reads how far the paper was scrolled: a name and the ticks are what it asks.
    fireEvent.change(screen.getByPlaceholderText(/full legal name|nombre legal completo/), { target: { value: 'Lena Park' } })
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
    fireEvent.click(screen.getByRole('button', { name: 'Submit signature' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ token: 'tok-9', printedName: 'Lena Park' })
  })

  it('Escape closes the window too', async () => {
    open()
    await screen.findByText('Placeholder words to keep secret.')
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'Submit signature' })).toBeTruthy()
  })

  it('a paper built from clauses offers it over its full agreement, in the language read', async () => {
    loaded = CLAUSES
    open()
    await screen.findByText('The standard terms.')
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
    expect(screen.getByRole('dialog', { name: 'ZZ Test services agreement, full screen' })).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pantalla completa' }))
    expect(screen.getByRole('dialog', { name: 'ZZ Test services agreement, pantalla completa' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Volver a firmar' })).toHaveLength(2)
  })
})
