// @vitest-environment jsdom
/**
 * The sign page after signing (finding 516, the NDA road's walk). It said *Thank you* and offered **Sign in**, or a
 * press to `/dashboard` on a device that was signed in. An outside signer has no login and no dashboard, so for a
 * vendor or a customer the page now says they are done and offers no press into the app. A person on a roster, and a
 * paper signed on the office's device, keep the press they had. Every name here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'

/** Whether this device is signed in to the app. */
const device = vi.hoisted(() => ({ signedIn: false }))
vi.mock('../lib/supabase', async () => ({ supabase: (await import('../test/renderSmokeMocks')).makeSupabaseStub() }))
vi.mock('../hooks/useAuth', async () => {
  const m = await import('../test/renderSmokeMocks')
  const out = m.useAuthModuleMock({ user: null, role: null })
  const inn = m.useAuthModuleMock()
  return { ...out, useAuth: () => (device.signedIn ? inn.useAuth() : out.useAuth()), useOptionalAuth: () => (device.signedIn ? inn.useAuth() : out.useAuth()) }
})

import { ToastProvider } from '../contexts/ToastContext'
import ContractAccept from './ContractAccept'
import { keepNextPerson } from '../lib/contracts/codeNextPerson'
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
let loaded: Record<string, unknown> = PAPER

beforeEach(() => {
  window.sessionStorage.clear()
  device.signedIn = false
  loaded = PAPER
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).includes('get-contract-for-signer')) return new Response(JSON.stringify(loaded), { status: 200 })
      return new Response(JSON.stringify({ ok: true, documentId: 'pcd-9' }), { status: 200 })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** Open the link, sign, and wait for the thank-you. */
async function signAt(address = '/contract/accept?t=tok-9') {
  installDomShims()
  render(<ContractAccept />, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ToastProvider>
        <MemoryRouter initialEntries={[address]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          {children}
        </MemoryRouter>
      </ToastProvider>
    ),
  })
  await screen.findByText('Keep what we send you secret.')
  fireEvent.change(screen.getByPlaceholderText(/full legal name/), { target: { value: 'Lena Park' } })
  for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box)
  fireEvent.click(screen.getByRole('button', { name: 'Submit signature' }))
  await screen.findByText('Thank you')
}
const DONE = 'Nothing more is needed from you. You can close this page.'
const appLinks = () => screen.queryAllByRole('link').filter((a) => ['/dashboard', '/sign-in'].includes(a.getAttribute('href') ?? ''))

describe('the sign page says a signed copy was emailed only when it was (finding 516)', () => {
  const COPY = 'We emailed you a signed copy.'
  const answering = (signedCopy?: string) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('get-contract-for-signer')) return new Response(JSON.stringify(loaded), { status: 200 })
        return new Response(JSON.stringify({ ok: true, documentId: 'pcd-9', ...(signedCopy ? { signedCopy } : {}) }), { status: 200 })
      }),
    )

  it('the function says the copy went: the page says so', async () => {
    answering('sent')
    await signAt()
    expect(screen.getByText(COPY)).toBeTruthy()
  })

  it('no copy goes, the send is not known yet, or the function is an older one: the page says nothing of a copy', async () => {
    for (const answer of ['not_sent', 'pending', undefined]) {
      answering(answer)
      await signAt()
      expect(screen.queryByText(COPY), String(answer)).toBeNull()
      expect(screen.getByText(DONE)).toBeTruthy()
      cleanup()
    }
  })
})

describe('a device handed over off a signing code (finding 726)', () => {
  const CODE = 'a'.repeat(64)

  it('offers the next person the code’s page again, over the way back into the app', async () => {
    device.signedIn = true
    keepNextPerson('/contract/accept?t=tok-9&inperson=1', CODE)
    await signAt('/contract/accept?t=tok-9&inperson=1')
    const next = screen.getByRole('link', { name: 'Next person' })
    expect(next.getAttribute('href')).toBe(`/contract/code?c=${CODE}&inperson=1`)
    expect(Number.parseFloat(next.style.minHeight)).toBeGreaterThanOrEqual(44)
    expect(screen.getByTestId('contract-thank-you-next-person').textContent).toContain('Press it for someone else at the table. The page opens with its boxes empty.')
    // The office's own way back is still there, under it.
    await waitFor(() => expect(screen.getByRole('link', { name: 'Return to ClickTooling' })).toBeTruthy())
  })

  it('offers nothing of the kind for a paper signed by its own link, in person or not', async () => {
    keepNextPerson('/contract/accept?t=another&inperson=1', CODE)
    await signAt('/contract/accept?t=tok-9&inperson=1')
    expect(screen.queryByTestId('contract-thank-you-next-person')).toBeNull()
    cleanup()
    // The signer's own phone never shows it, even with the pair kept for this link.
    keepNextPerson('/contract/accept?t=tok-9', CODE)
    await signAt('/contract/accept?t=tok-9')
    expect(screen.queryByTestId('contract-thank-you-next-person')).toBeNull()
  })
})

describe('the sign page after signing (finding 516)', () => {
  it('an outside signer is told they are done, and is offered no Sign in', async () => {
    await signAt()
    await waitFor(() => expect(screen.getByTestId('contract-thank-you-done').textContent).toBe(DONE))
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull()
    expect(appLinks()).toEqual([])
  })

  it('a customer is told the same', async () => {
    loaded = { ...PAPER, audience: 'customer' }
    await signAt()
    await waitFor(() => expect(screen.getByTestId('contract-thank-you-done')).toBeTruthy())
    expect(appLinks()).toEqual([])
  })

  it('an outside paper signed on a device that is signed in is not sent to the dashboard', async () => {
    // The walk's own case: the dev's pane, signed in, on an outside signer's link.
    device.signedIn = true
    await signAt()
    await waitFor(() => expect(screen.getByTestId('contract-thank-you-done').textContent).toBe(DONE))
    await new Promise((r) => setTimeout(r, 30))
    expect(appLinks()).toEqual([])
    expect(screen.queryByText('Return to ClickTooling')).toBeNull()
  })

  it('control: a person on a roster keeps Sign in', async () => {
    loaded = { ...PAPER, audience: 'sub' }
    await signAt()
    expect((await screen.findByRole('link', { name: 'Sign in' })).getAttribute('href')).toBe('/sign-in')
    expect(screen.queryByTestId('contract-thank-you-done')).toBeNull()
  })

  it('control: an outside paper signed on the office’s device keeps the office’s way back', async () => {
    device.signedIn = true
    await signAt('/contract/accept?t=tok-9&inperson=1')
    expect((await screen.findByRole('link', { name: 'Return to ClickTooling' })).getAttribute('href')).toBe('/dashboard')
    expect(screen.queryByTestId('contract-thank-you-done')).toBeNull()
  })
})

describe('the sign page says when no signed copy went (finding 722)', () => {
  const NONE = 'No copy was emailed to you. Ask the person who gave you this paper for one.'
  const answering = (signedCopy?: string) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('get-contract-for-signer')) return new Response(JSON.stringify(loaded), { status: 200 })
        return new Response(JSON.stringify({ ok: true, documentId: 'pcd-9', ...(signedCopy ? { signedCopy } : {}) }), { status: 200 })
      }),
    )

  it('the function says none went: the page says so and whom to ask, over the line that they are done', async () => {
    answering('not_sent')
    await signAt()
    expect(screen.getByText(NONE)).toBeTruthy()
    expect(screen.getByText(DONE)).toBeTruthy()
  })

  it('says nothing of a copy when the send is not known yet, or the function is an older one', async () => {
    for (const answer of ['pending', undefined]) {
      answering(answer)
      await signAt()
      expect(screen.queryByText(NONE), String(answer)).toBeNull()
      cleanup()
    }
  })

  it('never says it beside the line that a copy was emailed', async () => {
    answering('sent')
    await signAt()
    expect(screen.queryByText(NONE)).toBeNull()
  })
})

