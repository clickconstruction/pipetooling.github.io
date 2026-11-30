// @vitest-environment jsdom
/**
 * The sign page and a paper that shows a blank (punch list #457, step 2). A plain paper may hold a blank, `{code_name}`.
 * Until this page fills blanks, a paper whose words still show one is not offered to sign: the page says it is not
 * ready, shows none of its words and has no press. A paper with no blank, braces round any other word among them, signs
 * as it always did. Every name here is made up and the words are placeholders.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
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
import { CONTRACT_PAPER_NOT_READY_WORDS } from '../lib/contractAcceptLink'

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
let loaded: Record<string, unknown> = PLAIN

beforeEach(() => {
  loaded = PLAIN
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(loaded), { status: 200 })),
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

describe('the sign page and a paper that shows a blank', () => {
  it('does not offer a paper whose words still show a blank: it says so, shows no words and has no press', async () => {
    loaded = { ...PLAIN, signing_body_html: '<p>Placeholder words about {code_name}. Call {site_contact_name}.</p>' }
    open()
    const note = await screen.findByTestId('paper-shows-blank')
    expect(note.textContent).toBe(CONTRACT_PAPER_NOT_READY_WORDS)
    expect(document.body.textContent).not.toContain('{code_name}')
    expect(document.body.textContent).not.toContain('Placeholder words about')
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('offers a paper with no blank as it always did, braces round any other word among them', async () => {
    loaded = { ...PLAIN, signing_body_html: '<p>Placeholder words with {party} and [brackets].</p>' }
    open()
    expect(await screen.findByText(/Placeholder words with \{party\} and \[brackets\]\./)).toBeTruthy()
    expect(screen.queryByTestId('paper-shows-blank')).toBeNull()
    expect(screen.getAllByRole('button').length).toBeGreaterThan(0)
  })
})
