import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import PasswordInput from '../components/PasswordInput'

export default function ResetPasswordConfirm() {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [invalidLink, setInvalidLink] = useState(false)
  const [checkingSession, setCheckingSession] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    // Handle password reset from email link
    // Supabase redirects with hash fragments containing the access token
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setCheckingSession(false)
        setInvalidLink(false)
        // Session is available, user can now set new password
      } else if (event === 'SIGNED_IN') {
        // Password was successfully updated, redirect
        navigate('/sign-in', { replace: true, state: { message: 'Password reset successfully. Please sign in with your new password.' } })
      }
    })

    // Also check current session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        setInvalidLink(false)
        setCheckingSession(false)
      } else {
        // Check if we're coming from a password reset link
        // Supabase uses hash fragments for password reset tokens
        const hashParams = new URLSearchParams(window.location.hash.substring(1))
        const accessToken = hashParams.get('access_token')
        const type = hashParams.get('type')
        
        if (accessToken && type === 'recovery') {
          // We have a recovery token, set the session
          supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: hashParams.get('refresh_token') || '',
          }).then(({ data: { session }, error }) => {
            setCheckingSession(false)
            if (error || !session) {
              setInvalidLink(true)
            }
          })
        } else {
          setCheckingSession(false)
          setInvalidLink(true)
        }
      }
    })

    return () => subscription.unsubscribe()
  }, [navigate])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (password !== confirmPassword) {
      setError('Passwords do not match')
      return
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters')
      return
    }

    setLoading(true)

    const { error: err } = await supabase.auth.updateUser({
      password: password,
    })

    setLoading(false)
    if (err) {
      setError(err.message)
      return
    }

    // Success - redirect to sign in
    navigate('/sign-in', { replace: true, state: { message: 'Password reset successfully. Please sign in with your new password.' } })
  }

  if (!checkingSession && invalidLink) {
    return (
      <main style={{ maxWidth: 360, margin: '4rem auto', padding: '0 1rem' }}>
        <h1 style={{ marginBottom: '1rem' }}>This reset link no longer works</h1>
        <p role="alert">Ask the office for a new password reset link. Open the newest email you receive.</p>
        <Link to="/sign-in">Back to sign in</Link>
      </main>
    )
  }

  if (checkingSession) {
    return (
      <div style={{ maxWidth: 360, margin: '4rem auto', padding: '0 1rem', textAlign: 'center' }}>
        <p>Verifying reset link…</p>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 360, margin: '4rem auto', padding: '0 1rem' }}>
      <h1 style={{ marginBottom: '1rem' }}>Set new password</h1>
      <p style={{ marginBottom: '1rem', color: 'var(--text-700)' }}>
        Enter your new password below.
      </p>
      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: '1rem' }}>
          <PasswordInput
            id="password"
            label="New password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              setError(null)
            }}
            required
            autoComplete="new-password"
            minLength={6}
          />
        </div>
        <div style={{ marginBottom: '1rem' }}>
          <PasswordInput
            id="confirm-password"
            label="Confirm new password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value)
              setError(null)
            }}
            required
            autoComplete="new-password"
            minLength={6}
          />
        </div>
        {error && <p style={{ color: 'var(--text-red-700)', marginBottom: '1rem' }}>{error}</p>}
        <button type="submit" disabled={loading} style={{ width: '100%', padding: '0.5rem 1rem' }}>
          {loading ? 'Updating password…' : 'Update password'}
        </button>
      </form>
    </div>
  )
}
