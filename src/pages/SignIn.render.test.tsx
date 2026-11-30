// @vitest-environment jsdom
/**
 * Pins the sign-in Enter contract (v2.2448, Wendi: "can't hit enter to login have to
 * press the button"): pressing Enter in the email or password field submits the form
 * through our own keydown handler — no reliance on the browser's implicit form
 * submission, which environments like password-manager overlays and PWA webviews can
 * swallow. jsdom implements no implicit submission at all, so these tests pass only
 * through the explicit handler — exactly the environment class being defended against.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

import SignIn from './SignIn'
import { supabase } from '../lib/supabase'
import { settle } from '../test/renderSmokeMocks'
import { browserReturnAddressStore, forgetStoredReturnAddress, keepReturnAddress } from '../lib/signInReturnAddress'
import { VIEW_AS_SIGNED_OUT_WORDS } from '../lib/impersonationExit'
import { SIGN_IN_NOTICE_STORAGE_KEY, leaveSignInNotice } from '../lib/signInNotice'

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      // An auth error keeps the component on the page (no cache clear / reload path).
      signInWithPassword: vi.fn(async () => ({
        error: { message: 'Invalid login credentials' },
      })),
      signInWithOtp: vi.fn(async () => ({ error: null })),
      signInWithOAuth: vi.fn(async () => ({ data: {}, error: null })),
    },
  },
}))

const signInMock = vi.mocked(supabase.auth.signInWithPassword)
const otpMock = vi.mocked(supabase.auth.signInWithOtp)

function renderSignIn() {
  return render(
    <MemoryRouter
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <SignIn />
    </MemoryRouter>,
  )
}

function fillFields() {
  fireEvent.change(screen.getByLabelText('Email'), {
    target: { value: 'perla@clickplumbing.example' },
  })
  fireEvent.change(screen.getByLabelText('Password'), {
    target: { value: 'hunter2' },
  })
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  window.localStorage.clear()
  window.sessionStorage.clear()
})

describe('SignIn after a forced sign-out', () => {
  it('says why an Exit from View as signed this browser out, once', async () => {
    leaveSignInNotice(VIEW_AS_SIGNED_OUT_WORDS)
    renderSignIn()
    const line = await screen.findByRole('alert')
    expect(line.textContent).toContain('your own sign-in could not be put back')
    expect(line.textContent).toContain('Sign in again.')
    // Taken once: a reload of the sign-in page shows the bare form.
    expect(window.sessionStorage.getItem(SIGN_IN_NOTICE_STORAGE_KEY)).toBeNull()
  })

  it('shows no line when nobody left one', async () => {
    renderSignIn()
    await settle()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('SignIn with a guide waiting (finding 555)', () => {
  it('says a guide is waiting when the kept way back is a guide’s share address', async () => {
    keepReturnAddress(browserReturnAddressStore(), '/help?g=bill-a-customer-and-get-paid&via=share')
    renderSignIn()
    await settle()
    expect(screen.getByTestId('sign-in-waiting').textContent).toBe('A guide is waiting for you. Sign in and it opens.')
    expect(screen.getByRole('status').textContent).toBe('A guide is waiting for you. Sign in and it opens.')
  })

  it('says nothing for any other place, or for none', async () => {
    keepReturnAddress(browserReturnAddressStore(), '/jobs?tab=stages')
    renderSignIn()
    await settle()
    expect(screen.queryByTestId('sign-in-waiting')).toBeNull()
    cleanup()
    forgetStoredReturnAddress(browserReturnAddressStore())
    renderSignIn()
    await settle()
    expect(screen.queryByTestId('sign-in-waiting')).toBeNull()
  })
})

describe('SignIn Enter-to-submit', () => {
  it('Enter in the password field signs in', async () => {
    renderSignIn()
    fillFields()
    fireEvent.keyDown(screen.getByLabelText('Password'), { key: 'Enter' })
    await waitFor(() =>
      expect(signInMock).toHaveBeenCalledWith({
        email: 'perla@clickplumbing.example',
        password: 'hunter2',
      }),
    )
    expect(await screen.findByText('Invalid login credentials')).toBeTruthy()
  })

  it('Enter in the email field signs in too', async () => {
    renderSignIn()
    fillFields()
    fireEvent.keyDown(screen.getByLabelText('Email'), { key: 'Enter' })
    await waitFor(() => expect(signInMock).toHaveBeenCalledTimes(1))
  })

  it('other keys do not submit', () => {
    renderSignIn()
    fillFields()
    fireEvent.keyDown(screen.getByLabelText('Password'), { key: 'a' })
    fireEvent.keyDown(screen.getByLabelText('Password'), { key: 'Tab' })
    expect(signInMock).not.toHaveBeenCalled()
  })

  it('Enter mid-IME-composition does not submit', () => {
    renderSignIn()
    fillFields()
    fireEvent.keyDown(screen.getByLabelText('Password'), {
      key: 'Enter',
      isComposing: true,
    })
    expect(signInMock).not.toHaveBeenCalled()
  })

  it('the Sign in button still submits', async () => {
    renderSignIn()
    fillFields()
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(signInMock).toHaveBeenCalledTimes(1))
  })
})

// v2.2450: plaintext credentials must never live in localStorage. The email pre-fill is a
// convenience and stays; the password is the browser password manager's job
// (autoComplete="current-password").
describe('SignIn password storage', () => {
  it('purges a legacy stored password on mount and does not pre-fill from it', () => {
    window.localStorage.setItem('signin_password', 'hunter2')
    window.localStorage.setItem('signin_email', 'perla@clickplumbing.example')
    renderSignIn()
    expect(window.localStorage.getItem('signin_password')).toBeNull()
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe(
      '',
    )
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe(
      'perla@clickplumbing.example',
    )
  })

  it('a successful sign-in saves the email but never the password', async () => {
    // The legacy write lived on the SUCCESS branch, so the success path is the one that
    // must be proven clean. Stub the post-login hard reload (jsdom cannot navigate).
    signInMock.mockResolvedValueOnce({ error: null } as never)
    const reload = vi.fn()
    const originalLocation = window.location
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, reload },
    })
    try {
      renderSignIn()
      fillFields()
      fireEvent.keyDown(screen.getByLabelText('Password'), { key: 'Enter' })
      await waitFor(() => expect(reload).toHaveBeenCalled())
      expect(window.localStorage.getItem('signin_email')).toBe(
        'perla@clickplumbing.example',
      )
      expect(window.localStorage.getItem('signin_password')).toBeNull()
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      })
    }
  })
})

// v2.2524: magic-link fallback (ported from CountTooling). After two failed password
// attempts on the SAME email, the page offers to email a one-time sign-in link
// (signInWithOtp, shouldCreateUser: false — accounts are office-provisioned).
describe('SignIn magic-link fallback', () => {
  async function failOnce() {
    fireEvent.keyDown(screen.getByLabelText('Password'), { key: 'Enter' })
    // The button reads "Signing in…" until the failure branch fully settles
    // (error + failure counter set) — waiting on it avoids racing that state.
    await waitFor(() => {
      expect(
        (screen.getByRole('button', { name: 'Sign in' }) as HTMLButtonElement)
          .disabled,
      ).toBe(false)
    })
  }

  it('offers the link only after two failures on the same email', async () => {
    renderSignIn()
    fillFields()
    await failOnce()
    expect(
      screen.queryByRole('button', { name: 'Email me a sign-in link' }),
    ).toBeNull()
    await failOnce()
    expect(
      screen.getByRole('button', { name: 'Email me a sign-in link' }),
    ).toBeTruthy()
  })

  it('changing the email hides the offer until that email qualifies', async () => {
    renderSignIn()
    fillFields()
    await failOnce()
    await failOnce()
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'other@clickplumbing.example' },
    })
    expect(
      screen.queryByRole('button', { name: 'Email me a sign-in link' }),
    ).toBeNull()
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'perla@clickplumbing.example' },
    })
    expect(
      screen.getByRole('button', { name: 'Email me a sign-in link' }),
    ).toBeTruthy()
  })

  it('sends via signInWithOtp (no account creation) and shows the sent state with a held Resend', async () => {
    renderSignIn()
    fillFields()
    await failOnce()
    await failOnce()
    fireEvent.click(
      screen.getByRole('button', { name: 'Email me a sign-in link' }),
    )
    await screen.findByText('Check your email')
    expect(otpMock).toHaveBeenCalledWith({
      email: 'perla@clickplumbing.example',
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/dashboard`,
      },
    })
    const resend = screen.getByRole('button', {
      name: /Resend in/,
    }) as HTMLButtonElement
    expect(resend.disabled).toBe(true)
    expect(screen.getByText('perla@clickplumbing.example')).toBeTruthy()
  })

  it('Back to password returns to the form with the offer still visible', async () => {
    renderSignIn()
    fillFields()
    await failOnce()
    await failOnce()
    fireEvent.click(
      screen.getByRole('button', { name: 'Email me a sign-in link' }),
    )
    await screen.findByText('Check your email')
    fireEvent.click(
      screen.getByRole('button', { name: 'Back to password sign-in' }),
    )
    expect(
      screen.getByRole('button', { name: 'Email me a sign-in link' }),
    ).toBeTruthy()
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe(
      '',
    )
  })

  it('translates the no-account OTP error instead of leaking GoTrue wording', async () => {
    otpMock.mockResolvedValueOnce({
      error: { message: 'Signups not allowed for otp' },
    } as never)
    renderSignIn()
    fillFields()
    await failOnce()
    await failOnce()
    fireEvent.click(
      screen.getByRole('button', { name: 'Email me a sign-in link' }),
    )
    expect(
      await screen.findByText(/No account found for that email/),
    ).toBeTruthy()
    expect(screen.queryByText('Check your email')).toBeNull()
  })
})

describe('SignIn Tooling family strip (v2.3622)', () => {
  it('links to the two sibling apps in a new tab, and nothing else', async () => {
    renderSignIn()
    await settle()
    const nav = screen.getByRole('navigation', { name: 'The Tooling family' })
    const count = screen.getByRole('link', { name: /CountTooling/ })
    const takeoff = screen.getByRole('link', { name: /Takeoff Tooling/ })
    expect(count.getAttribute('href')).toBe('https://counttooling.com/')
    expect(takeoff.getAttribute('href')).toBe('https://takeofftooling.com/')
    for (const a of [count, takeoff]) {
      expect(a.getAttribute('target')).toBe('_blank')
      expect(a.getAttribute('rel')).toContain('noopener')
    }
    expect(nav.querySelectorAll('.tooling-family__row a')).toHaveLength(2)
    expect(nav.textContent).not.toContain('ClickTooling')
  })

  it('lists the rest of the family behind the bar of ten marks, as new-tab links (v2.3624)', async () => {
    renderSignIn()
    await settle()
    const nav = screen.getByRole('navigation', { name: 'The Tooling family' })
    const details = nav.querySelector('details.tooling-family__more')
    expect(details).not.toBeNull()
    // The summary is the ten marks themselves — no words, and never the word "apps".
    const summary = details?.querySelector('summary')
    expect(summary?.querySelectorAll('img')).toHaveLength(10)
    expect(summary?.getAttribute('aria-label')).toBe('More from the Tooling family (10)')
    expect(nav.textContent).not.toMatch(/\bapps\b/i)
    const links = Array.from(details?.querySelectorAll('a') ?? [])
    expect(links.map((a) => a.textContent)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('BidTooling'),
        expect.stringContaining('GovTooling'),
      ]),
    )
    expect(links).toHaveLength(10)
    for (const a of links) {
      expect(a.getAttribute('href')).toMatch(/^https:\/\//)
      expect(a.getAttribute('target')).toBe('_blank')
      expect(a.getAttribute('rel')).toContain('noopener')
    }
    // Live apps only: the two unpublished ones and this app are never listed.
    expect(nav.textContent).not.toMatch(
      /ChecklistTooling|SVGTooling|LoanTooling|ClickTooling/,
    )
  })
})

describe('SignIn tagline (v2.6503, the lockup on glass v2.6575)', () => {
  it('draws the two beats under the title on the plated header, above the trade tiles', async () => {
    renderSignIn()
    await settle()
    const line = document.querySelector('.auth-public-landing__tagline')
    expect(line).not.toBeNull()
    expect(line?.textContent).toBe('Changes are constant. ClickTooling keeps you moving.')
    const header = line?.closest('.letter-header')
    expect(header).not.toBeNull()
    // v2.6575: the sign-in header is the glass plate; a page with no tagline keeps the bare header
    expect(header?.classList.contains('letter-header--plate')).toBe(true)
    expect(line?.querySelector('.auth-public-landing__tagline-rule')).not.toBeNull()
    const tiles = screen.getByRole('list', { name: 'Service highlights' })
    expect(header?.compareDocumentPosition(tiles) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(line?.querySelector('.auth-public-landing__tagline-two')?.textContent).toBe('ClickTooling keeps you moving.')
  })
})

describe('Continue with Google (v2.8670)', () => {
  const oauthMock = vi.mocked(supabase.auth.signInWithOAuth)
  const settings = (google: boolean) => vi.fn(async () => ({ ok: true, json: async () => ({ external: { email: true, google } }) }))

  afterEach(() => {
    vi.unstubAllGlobals()
    oauthMock.mockClear()
    window.history.replaceState(null, '', '/')
  })

  it('is not on the page while the project has Google off', async () => {
    vi.stubGlobal('fetch', settings(false))
    renderSignIn()
    await settle()
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull()
  })

  it('is on the page once the project has Google on, and the password form stays', async () => {
    vi.stubGlobal('fetch', settings(true))
    renderSignIn()
    expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeTruthy()
    expect(screen.getByLabelText('Password')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy()
  })

  it('sends the person to Google and back to this page', async () => {
    vi.stubGlobal('fetch', settings(true))
    renderSignIn()
    fireEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await waitFor(() => expect(oauthMock).toHaveBeenCalledTimes(1))
    expect(oauthMock).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: `${window.location.origin}/sign-in`, queryParams: { prompt: 'select_account' } } })
  })

  it('says there is no account when Google sends the person back refused, and cleans the address', async () => {
    vi.stubGlobal('fetch', settings(true))
    window.history.replaceState(null, '', '/sign-in?error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed+for+this+instance')
    renderSignIn()
    expect(await screen.findByText('No account uses that Google address. Sign in with the address the office has for you, or ask the office.')).toBeTruthy()
    expect(window.location.search).toBe('')
  })
})

describe('a sign-in keeps what the device holds (v2.8990, punch list #455)', () => {
  // The caches hold the app's built files alone. Deleting them at a sign-in left the service worker in charge of
  // an empty cache, so the phone held nothing for a day with no signal. Neither road touches them now.
  const oauthMock = vi.mocked(supabase.auth.signInWithOAuth)
  const keys = vi.fn(async () => ['workbox-precache-v2-https://app.example/'])
  const del = vi.fn(async () => true)

  afterEach(() => {
    vi.unstubAllGlobals()
    keys.mockClear()
    del.mockClear()
    oauthMock.mockClear()
    window.localStorage.clear()
  })

  it('a password sign-in reloads and deletes no cache', async () => {
    vi.stubGlobal('caches', { keys, delete: del })
    signInMock.mockResolvedValueOnce({ error: null } as never)
    const reload = vi.fn()
    const originalLocation = window.location
    Object.defineProperty(window, 'location', { configurable: true, value: { ...originalLocation, reload } })
    try {
      renderSignIn()
      fillFields()
      fireEvent.keyDown(screen.getByLabelText('Password'), { key: 'Enter' })
      await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
      await settle()
      expect(keys).not.toHaveBeenCalled()
      expect(del).not.toHaveBeenCalled()
    } finally {
      Object.defineProperty(window, 'location', { configurable: true, value: originalLocation })
    }
  })

  it('Continue with Google leaves for Google and deletes no cache', async () => {
    vi.stubGlobal('caches', { keys, delete: del })
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ external: { email: true, google: true } }) })))
    renderSignIn()
    fireEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    await waitFor(() => expect(oauthMock).toHaveBeenCalledTimes(1))
    await settle()
    expect(keys).not.toHaveBeenCalled()
    expect(del).not.toHaveBeenCalled()
  })
})
