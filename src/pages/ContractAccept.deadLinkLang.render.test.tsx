// @vitest-environment jsdom
/**
 * The signer's page with no paper to show reads in Spanish too (finding 829, its second half; the owner's answer of
 * 2026-12-02 was Yes). A dead link's page was English only, while the signing code's page beside it had **Español**.
 * This holds the wiring: the press at the top right turns the heading, the sentence, **Call the office** and
 * **Try again**, the box and the document say which language they read in, the press keeps the cursor, and
 * **English** turns it all back. Leaving the page puts the document's language back. Every name and number is made up.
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
import { contractDeadLinkWords } from '../lib/contractAcceptLink'

const PAPER = {
  id: 'pcd-9',
  person_name: 'Lena Park',
  signer_name: 'Lena Park',
  signer_title: null,
  signing_for: null,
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
  document.documentElement.lang = 'en'
  answer = async () => new Response(JSON.stringify({ error: 'Not found', phone: '(555) 010-0199' }), { status: 404 })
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

function open(address = '/contract/accept?t=tok-9') {
  installDomShims()
  return render(<ContractAccept />, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ToastProvider>
        <MemoryRouter initialEntries={[address]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          {children}
        </MemoryRouter>
      </ToastProvider>
    ),
  })
}

const GONE_EN = 'This link no longer works. A newer link may have replaced it. Ask the office for a new link.'
const GONE_ES = 'Este enlace ya no funciona. Puede que un enlace más nuevo lo haya reemplazado. Pida un enlace nuevo a la oficina.'

describe('the signer’s page with no paper to show has Español (finding 829)', () => {
  it('turns a dead link’s page to Spanish and back, the document’s language with it, and the press keeps the cursor', async () => {
    const { unmount } = open()
    await screen.findByText(GONE_EN)
    const page = screen.getByTestId('contract-no-paper-page')
    expect(page.getAttribute('lang')).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(screen.getByRole('heading', { name: 'Contract' })).toBeTruthy()

    const press = screen.getByRole('button', { name: 'Español' })
    // The press names the language it turns to in that language, and is a fingertip tall and wide.
    expect(press.getAttribute('lang')).toBe('es')
    expect(press.style.minHeight).toBe('44px')
    expect(press.style.minWidth).toBe('44px')
    press.focus()
    fireEvent.click(press)

    expect(screen.getByText(GONE_ES)).toBeTruthy()
    expect(screen.queryByText(GONE_EN)).toBeNull()
    expect(screen.getByRole('heading', { name: 'Contrato' })).toBeTruthy()
    const call = screen.getByRole('link', { name: 'Llamar a la oficina' })
    expect(call.getAttribute('href')).toContain('5550100199')
    expect(screen.queryByRole('link', { name: 'Call the office' })).toBeNull()
    expect(page.getAttribute('lang')).toBe('es')
    expect(document.documentElement.lang).toBe('es')
    // The same press, now named English, with the cursor still on it.
    const back = screen.getByRole('button', { name: 'English' })
    expect(back).toBe(press)
    expect(document.activeElement).toBe(press)
    expect(back.getAttribute('lang')).toBe('en')

    fireEvent.click(back)
    expect(screen.getByText(GONE_EN)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Contract' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Call the office' })).toBeTruthy()
    expect(page.getAttribute('lang')).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(document.activeElement).toBe(press)

    // Leaving in Spanish puts back what the document said before.
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    expect(document.documentElement.lang).toBe('es')
    unmount()
    expect(document.documentElement.lang).toBe('en')
  })

  it('reads an expired link and a paper that is not ready in Spanish', async () => {
    answer = async () => new Response(JSON.stringify({ error: 'Link expired', code: 'expired', phone: '(555) 010-0199' }), { status: 410 })
    open()
    await screen.findByText('This link has expired. Ask the office for a new link.')
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    expect(screen.getByText('Este enlace ya venció. Pida un enlace nuevo a la oficina.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Llamar a la oficina' })).toBeTruthy()
    cleanup()

    answer = async () => new Response(JSON.stringify({ code: 'paper_not_ready', phone: '(555) 010-0199' }), { status: 409 })
    open()
    await screen.findByText('This paper is not ready to sign yet. Ask the office that sent it.')
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    expect(screen.getByText(contractDeadLinkWords('paper_not_ready', 'es'))).toBeTruthy()
    // A paper that is not ready gets no number in either language.
    expect(screen.queryByRole('link', { name: 'Llamar a la oficina' })).toBeNull()
  })

  it('reads an address with no token in Spanish', async () => {
    open('/contract/accept')
    await screen.findByText('This link is missing required information. Ask the office for a new link.')
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    expect(screen.getByText('A este enlace le falta información necesaria. Pida un enlace nuevo a la oficina.')).toBeTruthy()
    expect(document.documentElement.lang).toBe('es')
  })

  it('reads a load that failed in Spanish, with Try again, and keeps the language across the next try', async () => {
    answer = async () => new Response(JSON.stringify({ error: 'Internal error' }), { status: 500 })
    open()
    await screen.findByText(/We couldn't open this page/)
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    expect(screen.getByText('No pudimos abrir esta página. Intente de nuevo más tarde.')).toBeTruthy()
    expect(document.body.textContent).not.toContain("We couldn't open this page")
    fireEvent.click(screen.getByRole('button', { name: 'Intentar de nuevo' }))
    // The second read fails the same way, and the page is still in Spanish.
    expect(await screen.findByText('No pudimos abrir esta página. Intente de nuevo más tarde.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'English' })).toBeTruthy()
    expect(document.documentElement.lang).toBe('es')
  })

  it('leaves the open paper alone: no press of this page, and the document’s language as it was', async () => {
    document.documentElement.lang = 'en'
    answer = async () => new Response(JSON.stringify(PAPER), { status: 200 })
    open()
    await screen.findByText('Keep what we send you secret.')
    expect(screen.queryByTestId('contract-no-paper-lang')).toBeNull()
    expect(screen.queryByTestId('contract-no-paper-page')).toBeNull()
    expect(document.documentElement.lang).toBe('en')
  })
})
