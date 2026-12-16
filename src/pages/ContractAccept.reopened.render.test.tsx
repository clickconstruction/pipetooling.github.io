// @vitest-environment jsdom
/**
 * A signed paper's link opened again. Since v2.9096 that link reads *Thank you* (finding 698), and the page then has
 * no paper to read who signed it from, so it offered **Sign in**, or **Return to ClickTooling** on a signed-in
 * device, to an outside signer who has no login. The function's *already signed* answer now says the signer's kind,
 * and the page draws the thank-you the signature drew. Every name here is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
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
import { installDomShims } from '../test/renderSmokeMocks'

const DONE = 'Nothing more is needed from you. You can close this page.'
const appLinks = () => screen.queryAllByRole('link').filter((a) => ['/dashboard', '/sign-in'].includes(a.getAttribute('href') ?? ''))

/** What the signer's function answers for a signed paper's link, with the audience it says or none. */
function answering(audience?: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ code: 'already_signed', error: 'This contract has already been signed.', ...(audience ? { audience } : {}) }), { status: 409 })),
  )
}

/** Open the signed link again and wait for the thank-you. */
async function openAgain(address = '/contract/accept?t=tok-9') {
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
  await screen.findByText('Thank you')
}

beforeEach(() => {
  device.signedIn = false
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('a signed paper’s link opened again', () => {
  it('an outside signer is told they are done, and is offered no Sign in', async () => {
    answering('outside')
    await openAgain()
    await waitFor(() => expect(screen.getByTestId('contract-thank-you-done').textContent).toBe(DONE))
    expect(appLinks()).toEqual([])
  })

  it('a customer is told the same', async () => {
    answering('customer')
    await openAgain()
    await waitFor(() => expect(screen.getByTestId('contract-thank-you-done')).toBeTruthy())
    expect(appLinks()).toEqual([])
  })

  it('on a device that is signed in, an outside signer’s link is not sent to the dashboard', async () => {
    // The walk's own case: the dev's pane, signed in, on a walk-up's link opened again.
    device.signedIn = true
    answering('outside')
    await openAgain()
    await waitFor(() => expect(screen.getByTestId('contract-thank-you-done').textContent).toBe(DONE))
    await new Promise((r) => setTimeout(r, 30))
    expect(appLinks()).toEqual([])
    expect(screen.queryByText('Return to ClickTooling')).toBeNull()
  })

  it('control: a person on a roster keeps Sign in', async () => {
    answering('sub')
    await openAgain()
    expect((await screen.findByRole('link', { name: 'Sign in' })).getAttribute('href')).toBe('/sign-in')
    expect(screen.queryByTestId('contract-thank-you-done')).toBeNull()
  })

  it('control: an answer from an older function says no audience, and the page is as it was', async () => {
    answering()
    await openAgain()
    expect((await screen.findByRole('link', { name: 'Sign in' })).getAttribute('href')).toBe('/sign-in')
    expect(screen.queryByTestId('contract-thank-you-done')).toBeNull()
  })

  it('control: opened again on the office’s device, the office keeps its way back', async () => {
    device.signedIn = true
    answering('outside')
    await openAgain('/contract/accept?t=tok-9&inperson=1')
    expect((await screen.findByRole('link', { name: 'Return to ClickTooling' })).getAttribute('href')).toBe('/dashboard')
    expect(screen.queryByTestId('contract-thank-you-done')).toBeNull()
  })
})
