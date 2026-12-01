// @vitest-environment jsdom
/**
 * The signing page wears the thin band on a phone (finding 685). The company's name and three trade tiles took the
 * top 215 points of a 667-point phone, so the paper's name started a third of the way down, and a tap made a tile
 * rise as if it were a press. The page now asks the layout for its compact band in every state, as the code's own
 * page does: on a phone the title is small and the tiles are gone, and a desk is as it was. The stylesheet does the
 * drawing, so this holds only that every state asks for it. Every name is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'

vi.mock('../lib/supabase', async () => ({ supabase: (await import('../test/renderSmokeMocks')).makeSupabaseStub() }))
vi.mock('../hooks/useAuth', async () => {
  const m = await import('../test/renderSmokeMocks')
  const out = m.useAuthModuleMock({ user: null, role: null })
  return { ...out, useOptionalAuth: () => out.useAuth() }
})

import { ToastProvider } from '../contexts/ToastContext'
import ContractAccept from './ContractAccept'
import { installDomShims } from '../test/renderSmokeMocks'

const PAPER = {
  id: 'pcd-9',
  person_name: 'Lena Park',
  signer_name: 'Lena Park',
  signer_title: 'Branch manager',
  signing_for: 'Tallgrass Supply Co.',
  audience: 'outside',
  document_name: 'Vendor NDA',
  signing_body_html: '<p>Keep what we send you secret.</p>',
  signing_body_format: 'html',
  canonical_document_url: null,
  form: null,
  clause_paper: null,
}

/** How the signer's function answers the page's first read. */
let answer: () => Promise<Response>

beforeEach(() => {
  window.sessionStorage.clear()
  answer = async () => new Response(JSON.stringify(PAPER), { status: 200 })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).includes('get-contract-for-signer')) return answer()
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
/** True when the page's layout asked for the thin band. */
const compact = (container: HTMLElement) => container.querySelector('.auth-public-landing')?.classList.contains('auth-public-landing--compact') ?? false

describe('the signing page wears the thin band on a phone (finding 685)', () => {
  it('while it loads', () => {
    answer = () => new Promise<Response>(() => {})
    const { container } = open()
    expect(screen.getByText('Loading…')).toBeTruthy()
    expect(compact(container)).toBe(true)
  })

  it('with the paper to read, and on the thank-you after signing', async () => {
    const { container } = open()
    await screen.findByText('Keep what we send you secret.')
    expect(compact(container)).toBe(true)
    fireEvent.change(screen.getByPlaceholderText(/full legal name/), { target: { value: 'Lena Park' } })
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
    fireEvent.click(screen.getByRole('button', { name: 'Submit signature' }))
    await screen.findByText('Thank you')
    expect(compact(container)).toBe(true)
  })

  it('on a link that no longer works', async () => {
    answer = async () => new Response(JSON.stringify({ error: 'This signing link is no longer valid.' }), { status: 404 })
    const { container } = open()
    await screen.findByRole('heading', { name: 'Contract' })
    expect(compact(container)).toBe(true)
  })
})
