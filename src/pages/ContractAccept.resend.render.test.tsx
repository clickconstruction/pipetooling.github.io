// @vitest-environment jsdom
/**
 * The sign page when its first send gets no answer (finding 715, the phone walk of 2026-11-30). A signer reads the
 * paper, the phone's connection goes idle, and Safari does not send a POST again: the first Submit signature press
 * answered *No connection*. The page now sends once more by itself. A second refusal shows the words and Try again.
 * And when a send went unanswered and the link then answers 404, the page never says the link is dead: that send may
 * have signed, and a signed paper's link answers 404 (finding 698). Every name here is made up.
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
import { CONTRACT_LINK_GONE_WORDS } from '../lib/contractAcceptLink'
import { CONTRACT_SIGN_UNCONFIRMED_WORDS } from '../lib/contractSignResend'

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

/** What each send of the signature meets, in order: a connection that drops, or an answer. */
let sends: Array<'lost' | { status: number; json: Record<string, unknown> }>
let sent: string[]

beforeEach(() => {
  sends = []
  sent = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: { body?: string }) => {
      if (String(url).includes('get-contract-for-signer')) return new Response(JSON.stringify(PLAIN), { status: 200 })
      sent.push(String(init?.body ?? ''))
      const next = sends.shift() ?? { status: 200, json: { ok: true } }
      // What an engine throws when the connection is gone before any answer (Safari's own words).
      if (next === 'lost') throw new TypeError('Load failed')
      return new Response(JSON.stringify(next.json), { status: next.status })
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

const LONG = { timeout: 4000 }

describe('ContractAccept · a send that gets no answer', () => {
  it('sends the same signature once more by itself, and the signer reads Thank you, never No connection', async () => {
    sends = ['lost', { status: 200, json: { ok: true } }]
    open()
    await screen.findByText('Keep what we send you secret.')
    sign('Lena Park')
    expect(await screen.findByText('Thank you', {}, LONG)).toBeTruthy()
    expect(sent).toHaveLength(2)
    expect(sent[1]).toBe(sent[0])
    expect(document.body.textContent).not.toContain('No connection')
  })

  it('two refusals: then the words and Try again, a fingertip tall, and its press sends the same signature', async () => {
    sends = ['lost', 'lost', { status: 200, json: { ok: true } }]
    open()
    await screen.findByText('Keep what we send you secret.')
    sign('Lena Park')
    expect(await screen.findByText(/No connection\. Nothing was sent/, {}, LONG)).toBeTruthy()
    expect(sent).toHaveLength(2)
    const again = await screen.findByRole('button', { name: 'Try again' })
    expect(again.style.minHeight).toBe('44px')
    fireEvent.click(again)
    expect(await screen.findByText('Thank you', {}, LONG)).toBeTruthy()
    expect(sent).toHaveLength(3)
    expect(sent[2]).toBe(sent[0])
  })

  it('a lost send, then the link answers 404: the signature may be on file, and the link is never called dead', async () => {
    sends = ['lost', { status: 404, json: { error: 'Not found' } }]
    open()
    await screen.findByText('Keep what we send you secret.')
    sign('Lena Park')
    expect(await screen.findByText(CONTRACT_SIGN_UNCONFIRMED_WORDS, {}, LONG)).toBeTruthy()
    expect(screen.queryByText(CONTRACT_LINK_GONE_WORDS)).toBeNull()
  })

  it('a lost send, then a 409 with no code of the page’s own: the first send was still signing, so the same words', async () => {
    sends = ['lost', { status: 409, json: { error: 'Could not update record' } }]
    open()
    await screen.findByText('Keep what we send you secret.')
    sign('Lena Park')
    expect(await screen.findByText(CONTRACT_SIGN_UNCONFIRMED_WORDS, {}, LONG)).toBeTruthy()
    expect(document.body.textContent).not.toContain('record that')
  })

  it('a lost send, then the paper changed: the page still says the paper changed', async () => {
    sends = ['lost', { status: 409, json: { code: 'paper_changed', error: 'changed' } }]
    open()
    await screen.findByText('Keep what we send you secret.')
    sign('Lena Park')
    expect(await screen.findByText(/changed since you opened it/i, {}, LONG)).toBeTruthy()
    expect(screen.queryByText(CONTRACT_SIGN_UNCONFIRMED_WORDS)).toBeNull()
  })

  it('the same when Try again is what meets the 404', async () => {
    sends = ['lost', 'lost', { status: 404, json: { error: 'Not found' } }]
    open()
    await screen.findByText('Keep what we send you secret.')
    sign('Lena Park')
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }, LONG))
    expect(await screen.findByText(CONTRACT_SIGN_UNCONFIRMED_WORDS, {}, LONG)).toBeTruthy()
    expect(screen.queryByText(CONTRACT_LINK_GONE_WORDS)).toBeNull()
  })

  it('an answered send is sent once: a 404 with nothing lost still reads as a replaced link (finding 691)', async () => {
    sends = [{ status: 404, json: { error: 'Not found' } }]
    open()
    await screen.findByText('Keep what we send you secret.')
    sign('Lena Park')
    expect(await screen.findByText(CONTRACT_LINK_GONE_WORDS)).toBeTruthy()
    await waitFor(() => expect(sent).toHaveLength(1))
  })

  it('a server’s no is never sent again', async () => {
    sends = [{ status: 500, json: { error: 'Internal error' } }]
    open()
    await screen.findByText('Keep what we send you secret.')
    sign('Lena Park')
    expect(await screen.findByText(/record that/)).toBeTruthy()
    expect(sent).toHaveLength(1)
  })
})
