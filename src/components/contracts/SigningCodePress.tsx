import { lazy, Suspense, useState, type CSSProperties } from 'react'
import { useAuth } from '../../hooks/useAuth'
import type { PaperSite } from '../../lib/addresses/paperSite'
import { SHOW_SIGNING_CODE_LABEL, SIGNING_CODE_WINDOW_WORDS as W } from '../../lib/contracts/signingCodeWindow'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { canActOnAgreements } from '../../lib/documents/agreementsLedger'

const SigningCodeWindow = lazy(() => import('./SigningCodeWindow'))

const box: CSSProperties = { display: 'grid', gap: '0.4rem', padding: '0.85rem 1rem', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)' }
const bare: CSSProperties = { display: 'grid', gap: '0.4rem' }
const press: CSSProperties = { justifySelf: 'start', fontFamily: 'inherit', fontWeight: 600, fontSize: '0.875rem', minHeight: 44, padding: '0 0.9rem', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-link)', cursor: 'pointer' }
const pressDead: CSSProperties = { ...press, border: '1px solid var(--border)', background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' }

/**
 * The door to **Show a signing code** (punch list #458, step 6): one press puts a code on the screen for everyone at
 * the table. It is drawn for the four roles that send a paper, and for nobody else. `dead` is the reason the press
 * cannot work here, such as a job with no address: the press then stands dead with the reason under it.
 *
 * The window is loaded when the press is first used, so a page that only shows the door carries none of it.
 */
export function SigningCodePress({
  role,
  site,
  dead = null,
  boxed = true,
  testId = 'signing-code-press',
  zIndex,
  onOpenChange,
  onChanged,
}: {
  role: string | null | undefined
  /** The site every paper off the code names. Null with no `dead` names none. */
  site: PaperSite | null
  /** Why the press cannot work here, or null. */
  dead?: string | null
  /** False where the page's sections carry no box of their own, as a job's Documents tab. */
  boxed?: boolean
  testId?: string
  /** The layer the window stands on, for a page that is itself a window. */
  zIndex?: number
  /** Told when the window opens and closes: a window under it then leaves Escape to this one. */
  onOpenChange?: (open: boolean) => void
  /** Told when a paper off the code was signed or taken back. */
  onChanged?: () => void
}) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  if (!canActOnAgreements(role)) return null
  return (
    <section style={boxed ? box : bare} data-testid={testId} aria-label={W.title}>
      <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-strong)' }}>{W.title}</h3>
      <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{W.pressLead}</p>
      <button
        type="button"
        style={dead ? pressDead : press}
        disabled={!!dead}
        onClick={() => {
          setOpen(true)
          onOpenChange?.(true)
        }}
      >
        {SHOW_SIGNING_CODE_LABEL}
      </button>
      {dead ? (
        <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }} data-testid={`${testId}-dead`}>
          {dead}
        </p>
      ) : null}
      {open && !dead ? (
        <Suspense fallback={null}>
          <SigningCodeWindow
            site={site}
            role={role}
            userId={user?.id ?? null}
            {...(zIndex != null ? { zIndex } : {})}
            {...(onChanged ? { onChanged } : {})}
            onClose={() => {
              setOpen(false)
              onOpenChange?.(false)
            }}
          />
        </Suspense>
      ) : null}
    </section>
  )
}

export default SigningCodePress
