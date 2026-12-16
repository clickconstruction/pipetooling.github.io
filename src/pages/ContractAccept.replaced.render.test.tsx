// @vitest-environment jsdom
/**
 * The sign page when its link was replaced under it (finding 691, the QR road's walk). Someone scans a code and reads
 * the paper. Meanwhile the office makes a new link for the same paper, which ends the one on their phone. Their press
 * of Submit signature then meets a 404. The page says what a fresh load of that link says, never *We couldn't record
 * that*. Every name here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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
import { CONTRACT_LINK_GONE_WORDS } from '../lib/contractAcceptLink'

const PLAIN = {
  id: 'pcd-9',
  person_name: 'Lena Park',
  signer_name: 'Lena Park',
  signer_title: null,
  signing_for: 'Tallgrass Supply Co.',
  audience: 'outside',
  document_name: 'Vendor NDA',
  signing_body_html: '<p>Keep what we send you secret.</p>',
  signing_body_format: 'html',
  canonical_document_url: null,
  form: null,
  clause_paper: null,
}

let acceptReply: { status: number; json: Record<string, unknown> }

beforeEach(() => {
  acceptReply = { status: 404, json: { error: 'Not found' } }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).includes('get-contract-for-signer')) return new Response(JSON.stringify(PLAIN), { status: 200 })
      return new Response(JSON.stringify(acceptReply.json), { status: acceptReply.status })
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

function sign(name: string) {
  fireEvent.change(screen.getByPlaceholderText(/full legal name/), { target: { value: name } })
  for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
  fireEvent.click(screen.getByRole('button', { name: 'Submit signature' }))
}

describe('ContractAccept · a link replaced under an open page', () => {
  it('says the link no longer works, in the words a fresh load reads, when the signature meets a 404', async () => {
    open()
    await screen.findByText('Keep what we send you secret.')
    sign('Lena Park')
    expect(await screen.findByText(CONTRACT_LINK_GONE_WORDS)).toBeTruthy()
    expect(document.body.textContent).not.toContain('We couldn’t record that')
    expect(document.body.textContent).not.toContain("We couldn't record that")
  })

  it('still reads any other refusal as it did', async () => {
    acceptReply = { status: 500, json: { error: 'Internal error' } }
    open()
    await screen.findByText('Keep what we send you secret.')
    sign('Lena Park')
    await screen.findByRole('button', { name: 'Submit signature' })
    expect(await screen.findByText(/record that/)).toBeTruthy()
    expect(screen.queryByText(CONTRACT_LINK_GONE_WORDS)).toBeNull()
  })
})
