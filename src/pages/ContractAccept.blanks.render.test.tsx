// @vitest-environment jsdom
/**
 * The sign page and a paper that shows a blank (punch list #457, step 2). A plain paper may hold a blank, `{code_name}`.
 * Until this page fills blanks, a paper whose words still show one is not offered to sign: the page says it is not
 * ready, shows none of its words and has no press. A paper with no blank, braces round any other word among them, signs
 * as it always did. Every name here is made up and the words are placeholders.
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
const posts: Record<string, unknown>[] = []
let acceptReply: { status: number; json: Record<string, unknown> } = { status: 200, json: { ok: true, documentId: 'pcd-9' } }

beforeEach(() => {
  loaded = PLAIN
  posts.length = 0
  acceptReply = { status: 200, json: { ok: true, documentId: 'pcd-9' } }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('get-contract-for-signer')) return new Response(JSON.stringify(loaded), { status: 200 })
      posts.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>)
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
  fireEvent.change(screen.getByPlaceholderText(/full legal name|nombre legal completo/), { target: { value: name } })
  for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
  fireEvent.click(screen.getByRole('button', { name: 'Submit signature' }))
}

/** Step 2d: the function answers the words filled, with a seal of the values, and the signature hands the seal back. */
describe('the sign page and a paper whose blanks came filled', () => {
  const SEAL = '[["code_name","Sample Site A"],["signer_name","Lena Park"]]'
  const FILLED = { ...PLAIN, signing_body_html: '<p>Placeholder words about Sample Site A. Signed by Lena Park.</p>', blank_seal: SEAL }

  it('offers the filled words, and the signature says which values the page showed', async () => {
    loaded = FILLED
    open()
    expect(await screen.findByText('Placeholder words about Sample Site A. Signed by Lena Park.')).toBeTruthy()
    expect(screen.queryByTestId('paper-shows-blank')).toBeNull()
    sign('Lena Park')
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ token: 'tok-9', printedName: 'Lena Park', blankSeal: SEAL })
  })

  it('says the paper changed when a value changed after the page read it', async () => {
    loaded = FILLED
    acceptReply = { status: 409, json: { code: 'paper_changed', error: 'The paper changed since you opened it.' } }
    open()
    await screen.findByText('Placeholder words about Sample Site A. Signed by Lena Park.')
    sign('Lena Park')
    expect(await screen.findByText('The paper changed since you opened it. Reload to read the new version.')).toBeTruthy()
  })

  it('hands back no seal for a paper with no blank, or from a function older than blanks', async () => {
    loaded = { ...PLAIN, blank_seal: null }
    open()
    await screen.findByText('Placeholder words to keep secret.')
    sign('Lena Park')
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).not.toHaveProperty('blankSeal')
  })
})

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
    // `[sic]` is the paper's own words. A name in square brackets is a blank nobody fills since v2.9281, drawn below.
    loaded = { ...PLAIN, signing_body_html: '<p>Placeholder words with {party} and brackets [sic].</p>' }
    open()
    expect(await screen.findByText(/Placeholder words with \{party\} and brackets \[sic\]\./)).toBeTruthy()
    expect(screen.queryByTestId('paper-shows-blank')).toBeNull()
    expect(screen.getAllByRole('button').length).toBeGreaterThan(0)
  })
})

/** v2.9281: a name in square brackets is a blank nobody fills. The signer reads a line to write on, never the bracket. */
describe('the sign page and a blank nobody filled', () => {
  const LINE = '__________________'
  /** A paragraph by all its words: the line is a piece of its own inside it. */
  const para = (words: string) => (_: string, el: Element | null) => (el?.tagName === 'P' || el?.getAttribute('style')?.includes('pre-wrap') === true) && el.textContent === words

  it('draws each as a ruled line with the words before it kept, and the paper still signs', async () => {
    loaded = { ...PLAIN, signing_body_html: '<p>Company: [Company legal name]</p><p>Project [code name] at [address].</p>' }
    open()
    expect(await screen.findByText(para(`Company: ${LINE}`))).toBeTruthy()
    expect(screen.getByText(para(`Project ${LINE} at ${LINE}.`))).toBeTruthy()
    expect(document.querySelectorAll('[data-ruled-blank]')).toHaveLength(3)
    expect(document.body.textContent).not.toContain('[Company legal name]')
    expect(document.body.textContent).not.toContain('[code name]')
    expect(screen.queryByTestId('paper-shows-blank')).toBeNull()
    sign('Lena Park')
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ token: 'tok-9', printedName: 'Lena Park' })
  })

  it('leaves a bracket that is the paper’s own words as written', async () => {
    loaded = { ...PLAIN, signing_body_html: '<p>Section 4. [Reserved]</p><p>[Signature page follows]</p>' }
    open()
    expect(await screen.findByText('Section 4. [Reserved]')).toBeTruthy()
    expect(screen.getByText('[Signature page follows]')).toBeTruthy()
  })

  it('a plain paper reads the same way', async () => {
    loaded = { ...PLAIN, signing_body_format: 'plain', signing_body_html: 'Vendor: [Vendor legal name]' }
    open()
    expect(await screen.findByText(para(`Vendor: ${LINE}`))).toBeTruthy()
  })
})
