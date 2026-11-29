import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import PasswordInput from '../components/PasswordInput'
import AuthPublicLandingLayout from '../components/AuthPublicLandingLayout'
import ToolingFamilyStrip from '../components/ToolingFamilyStrip'
import { LandingTagline } from '../components/LandingTagline'
import { takeSignInNotice } from '../lib/signInNotice'
import {
  MAGIC_LINK_RESEND_COOLDOWN_S,
  friendlyOtpError,
  normalizeSignInEmail,
  recordFailedSignIn,
  shouldOfferMagicLink,
} from '../lib/signInMagicLink'
import {
  browserReturnAddressStore,
  magicLinkLandingPath,
  readStoredReturnAddress,
  signInHrefCarrying,
  waitingReturnAddress,
} from '../lib/signInReturnAddress'
import { signInWaitingLine } from '../lib/signInWaitingLine'

/** The address a signed-out visitor asked for, if one is waiting: this page's own `?next=`, else the stored one. */
function waitingAddress(): string | null {
  return waitingReturnAddress({
    search: window.location.search,
    stored: readStoredReturnAddress(browserReturnAddressStore()),
  })
}

import { googleIsOn, googleRedirectTo, googleRefusalWords, withoutGoogleRefusal } from '../lib/signInGoogle'

const SIGNIN_INPUT_CLASS = 'auth-public-landing__signin-input'
const SIGNIN_PASSWORD_INPUT_CLASS = `${SIGNIN_INPUT_CLASS} auth-public-landing__signin-input--password`

/** Google's "G", drawn inline so the press needs no image request. Its four colours are Google's own. */
function GoogleMark() {
  return (
    <svg className="auth-public-landing__signin-google-mark" viewBox="0 0 18 18" width="18" height="18" aria-hidden focusable="false">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.97 10.72a5.41 5.41 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
    </svg>
  )
}

export default function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [sessionMessage, setSessionMessage] = useState<string | null>(null)
  // Magic-link fallback (v2.2524, ported from CountTooling): after two failed
  // password attempts on the SAME email, offer to email a one-time sign-in link.
  const [failCounts, setFailCounts] = useState<Record<string, number>>({})
  const [magicSent, setMagicSent] = useState(false)
  const [magicSending, setMagicSending] = useState(false)
  const [magicError, setMagicError] = useState<string | null>(null)
  const [sentToEmail, setSentToEmail] = useState('')
  const [cooldownLeft, setCooldownLeft] = useState(0)
  // Continue with Google (v2.8670, punch list #447): shown only while the project has Google switched on.
  const [googleOn, setGoogleOn] = useState(false)
  const [googleError, setGoogleError] = useState<string | null>(null)
  /** Read once, as the page opens: the place asked for does not change while the person signs in. */
  const [waitingLine] = useState<string | null>(() => signInWaitingLine(waitingAddress()))
  const [googleLeaving, setGoogleLeaving] = useState(false)

  useEffect(() => {
    // The Auth server publishes which ways in are on. Unreadable means off: the press never shows by mistake.
    const base = import.meta.env.VITE_SUPABASE_URL
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY
    if (!base || !key || typeof fetch !== 'function') return
    let alive = true
    fetch(`${base}/auth/v1/settings`, { headers: { apikey: key } })
      .then((r) => (r.ok ? r.json() : null))
      .then((settings: unknown) => {
        if (alive) setGoogleOn(googleIsOn(settings))
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    // Back from Google with a refusal: say it once, then take it out of the address so a reload is quiet.
    const words = googleRefusalWords(window.location.search, window.location.hash)
    if (!words) return
    setGoogleError(words)
    window.history.replaceState(null, '', `${window.location.pathname}${withoutGoogleRefusal(window.location.search)}`)
  }, [])

  useEffect(() => {
    // GoTrue rate-limits magic-link emails — hold the Resend button until it can succeed.
    if (cooldownLeft <= 0) return
    const timer = setTimeout(() => setCooldownLeft((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldownLeft])

  useEffect(() => {
    // The line a forced sign-out left: a session that expired, or an Exit from View as that
    // could not put the dev's own sign-in back.
    const message = takeSignInNotice()
    if (message) setSessionMessage(message)
  }, [])

  useEffect(() => {
    const savedEmail = localStorage.getItem('signin_email')
    if (savedEmail) setEmail(savedEmail)
    // v2.2450: the password is no longer stored or pre-filled — plaintext credentials in
    // localStorage are readable by any script on the origin. Purge what older builds saved;
    // autoComplete="current-password" hands the job to the browser's password manager.
    localStorage.removeItem('signin_password')
  }, [])

  /**
   * Explicit Enter-to-submit (v2.2448, Wendi: "can't hit enter to login have to press the
   * button"). The form is a proper <form onSubmit> with a type="submit" button, so Enter
   * SHOULD submit implicitly — but implicit submission is browser machinery, and things
   * outside our code (password-manager overlays and autofill dropdowns that swallow the
   * keystroke, PWA webview quirks) can eat it. Handling Enter ourselves removes the
   * dependency: preventDefault stops the implicit path (no double submit), requestSubmit
   * runs the same validation + submit pipeline it would have used.
   */
  function submitOnEnter(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    e.preventDefault()
    const form = e.currentTarget.form
    if (!form) return
    if (typeof form.requestSubmit === 'function') form.requestSubmit()
    else form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    // Read before the sign-in: the moment a session lands the sign-in route sends the person on and spends the address.
    const back = signInHrefCarrying(waitingAddress())
    const { error: err } = await supabase.auth.signInWithPassword({ email, password })
    setLoading(false)
    if (err) {
      setError(err.message)
      setFailCounts((counts) => recordFailedSignIn(counts, email))
      return
    }
    localStorage.setItem('signin_email', email)
    // Hard reload to clear cache (avoids stale data, service worker cache). With an address waiting (v2.7182) the
    // reload is onto this page carrying it, never onto wherever the app has moved to by now: a page that opens a
    // one-shot door from its address has already taken the door off, and a plain reload would lose it.
    const reload = () => {
      if (back) window.location.replace(back)
      else location.reload()
    }
    if (typeof caches !== 'undefined') {
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .then(reload, reload)
    } else {
      reload()
    }
  }

  async function handleGoogle() {
    setGoogleError(null)
    setGoogleLeaving(true)
    const redirectTo = googleRedirectTo(window.location.origin, waitingAddress())
    // The page leaves for Google and loads again on the way back. Clearing the caches first means that load is
    // the current build, as the hard reload after a password sign-in is.
    if (typeof caches !== 'undefined') {
      await caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).catch(() => undefined)
    }
    const { error: err } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, queryParams: { prompt: 'select_account' } } })
    if (err) {
      setGoogleLeaving(false)
      setGoogleError(`Google did not open. ${err.message}`)
    }
  }

  async function sendMagicLink(targetEmail: string): Promise<boolean> {
    setMagicError(null)
    setMagicSending(true)
    // shouldCreateUser: false — accounts are office-provisioned; a typo'd email
    // must never create one. The emailed link lands on /dashboard and is consumed
    // by supabase-js detectSessionInUrl (same path the office's sign-in emails use).
    // With an address waiting (a signed-out visitor asked for a page, v2.7182) it lands
    // on this page carrying that address, and the sign-in route sends the person on:
    // the link may open in a browser that shares no storage with this one.
    const { error: err } = await supabase.auth.signInWithOtp({
      email: normalizeSignInEmail(targetEmail),
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}${magicLinkLandingPath(waitingAddress())}` },
    })
    setMagicSending(false)
    if (err) {
      setMagicError(friendlyOtpError(err.message))
      return false
    }
    return true
  }

  async function handleMagicOfferClick() {
    if (!(await sendMagicLink(email))) return
    setSentToEmail(normalizeSignInEmail(email))
    setMagicSent(true)
    setCooldownLeft(MAGIC_LINK_RESEND_COOLDOWN_S)
  }

  async function handleMagicResend() {
    if (!(await sendMagicLink(sentToEmail))) return
    setCooldownLeft(MAGIC_LINK_RESEND_COOLDOWN_S)
  }

  function handleMagicBack() {
    // The counter already qualified this email — the offer stays visible on the form.
    setMagicSent(false)
    setMagicError(null)
    setPassword('')
  }

  const offerMagicLink = shouldOfferMagicLink(failCounts, email)
  const cooldownLabel = `Resend in ${Math.floor(cooldownLeft / 60)}:${String(cooldownLeft % 60).padStart(2, '0')}`

  if (magicSent) {
    return (
      <AuthPublicLandingLayout
        titleLinkText="ClickPlumbing.com"
        titleLinkAriaLabel="ClickPlumbing.com — visit Click Plumbing (opens in new tab)"
      >
        <div className="auth-public-landing__signin-stack">
          <div className="auth-public-landing__signin-box">
            <div className="auth-public-landing__signin-magic-sent">
              <h2 className="auth-public-landing__signin-magic-sent-title">Check your email</h2>
              <p className="auth-public-landing__signin-magic-sent-text">
                We sent a one-time sign-in link to <strong>{sentToEmail}</strong>.
              </p>
              <p className="auth-public-landing__signin-magic-sent-warning">
                Open the link on <strong>this device</strong> — it signs in whichever browser opens it.
              </p>
              {magicError ? <p className="auth-public-landing__signin-error" role="alert">{magicError}</p> : null}
              <button
                type="button"
                className="auth-public-landing__signin-submit"
                onClick={handleMagicResend}
                disabled={magicSending || cooldownLeft > 0}
              >
                {magicSending ? 'Sending…' : cooldownLeft > 0 ? cooldownLabel : 'Resend link'}
              </button>
              <button
                type="button"
                className="auth-public-landing__signin-magic-back"
                onClick={handleMagicBack}
              >
                Back to password sign-in
              </button>
            </div>
          </div>
          <ToolingFamilyStrip />
        </div>
      </AuthPublicLandingLayout>
    )
  }

  return (
    <AuthPublicLandingLayout
      titleLinkText="ClickPlumbing.com"
      titleLinkAriaLabel="ClickPlumbing.com — visit Click Plumbing (opens in new tab)"
      heroTagline={<LandingTagline />}
    >
      <div className="auth-public-landing__signin-stack">
        <div className="auth-public-landing__signin-box">
          {sessionMessage && (
            <div className="auth-public-landing__signin-session" role="alert">
              <span className="auth-public-landing__signin-session-icon" aria-hidden>
                {'\u26A0\uFE0F'}
              </span>
              <span>{sessionMessage}</span>
            </div>
          )}
          {googleError ? <p className="auth-public-landing__signin-error" role="alert">{googleError}</p> : null}
          {/* Finding 555: a guide's share link lands here signed out, and the page said nothing of the guide. */}
          {waitingLine ? (
            <p role="status" data-testid="sign-in-waiting" style={{ margin: '0 0 0.75rem', fontSize: '0.9375rem', fontWeight: 600 }}>
              {waitingLine}
            </p>
          ) : null}
          <form className="auth-public-landing__signin-form" onSubmit={handleSubmit}>
            <div className="auth-public-landing__signin-field">
              <input
                id="email"
                type="email"
                className={SIGNIN_INPUT_CLASS}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setError(null)
                }}
                onKeyDown={submitOnEnter}
                placeholder="Email"
                aria-label="Email"
                required
                autoComplete="email"
                autoFocus
              />
            </div>
            <div className="auth-public-landing__signin-field">
              <PasswordInput
                id="password"
                placeholder="Password"
                ariaLabel="Password"
                inputClassName={SIGNIN_PASSWORD_INPUT_CLASS}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setError(null)
                }}
                onKeyDown={submitOnEnter}
                required
                autoComplete="current-password"
              />
            </div>
            {error ? <p className="auth-public-landing__signin-error">{error}</p> : null}
            <button type="submit" className="auth-public-landing__signin-submit" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
            {offerMagicLink ? (
              <div className="auth-public-landing__signin-magic-offer">
                <p className="auth-public-landing__signin-magic-offer-text">
                  Trouble signing in? We can email you a one-time sign-in link instead.
                </p>
                {magicError ? <p className="auth-public-landing__signin-error" role="alert">{magicError}</p> : null}
                <button
                  type="button"
                  className="auth-public-landing__signin-magic-button"
                  onClick={handleMagicOfferClick}
                  disabled={magicSending}
                >
                  {magicSending ? 'Sending…' : 'Email me a sign-in link'}
                </button>
              </div>
            ) : null}
            {/* Continue with Google sits under the password press, past an "or" rule (v2.8674): the form most
                people use stays first, and Google reads as the second way in, in Google's own button dress. */}
            {googleOn ? (
              <>
                <div className="auth-public-landing__signin-or" role="separator" aria-label="or">
                  <span aria-hidden>or</span>
                </div>
                <button type="button" className="auth-public-landing__signin-google" onClick={handleGoogle} disabled={googleLeaving}>
                  <GoogleMark />
                  <span>{googleLeaving ? 'Opening Google…' : 'Continue with Google'}</span>
                </button>
              </>
            ) : null}
            {/* Deliberately no "Forgot password?" link (owner decision, 2026-08-26 / v2.2330):
                account recovery goes through the office. /reset-password exists and works for
                office-directed use — do not link it from here without a new product decision.
                The magic-link offer above (v2.2524) is the sanctioned self-service fallback:
                it appears only after two failed password attempts on the same email and never
                exposes a password-reset form. */}
            <p className="auth-public-landing__signin-footnote">
              Issue logging in? Contact the office
            </p>
            {/* Real pages outside the app (public/privacy, public/terms, v2.8672): plain links, so the
                browser loads the document itself. Google's sign-in screen links to the same two. */}
            <p className="auth-public-landing__signin-footnote">
              <a href="/privacy/" style={{ color: 'inherit' }}>
                Privacy
              </a>
              {' · '}
              <a href="/terms/" style={{ color: 'inherit' }}>
                Terms
              </a>
            </p>
          </form>
        </div>
        <ToolingFamilyStrip />
      </div>
    </AuthPublicLandingLayout>
  )
}
