import { lazy, Suspense, useState, type CSSProperties } from 'react'
import { useAuth } from '../../hooks/useAuth'
import type { PaperSite } from '../../lib/addresses/paperSite'
import { CODE_SITE_PICK_WORDS, SHOW_SIGNING_CODE_LABEL, SIGNING_CODE_WINDOW_WORDS as W } from '../../lib/contracts/signingCodeWindow'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { canActOnAgreements } from '../../lib/documents/agreementsLedger'
import { PaperSitePicker } from '../documents/PaperSitePicker'
import { IconPress, type IconPressSize } from '../IconPress'
import { SigningCodeIcon } from '../icons/AgreementsHeaderIcons'

const SigningCodeWindow = lazy(() => import('./SigningCodeWindow'))

const box: CSSProperties = { display: 'grid', gap: '0.4rem', padding: '0.85rem 1rem', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)' }
const bareSection: CSSProperties = { display: 'grid', gap: '0.4rem' }
/** The press's short words on a phone's header. */
const AGREEMENTS_CODE_SHORT = 'Code'
const press: CSSProperties = { justifySelf: 'start', fontFamily: 'inherit', fontWeight: 600, fontSize: '0.875rem', minHeight: 44, padding: '0 0.9rem', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-link)', cursor: 'pointer' }
const pressDead: CSSProperties = { ...press, border: '1px solid var(--border)', background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' }

/**
 * The door to **Show a signing code** (punch list #458, step 6): one press puts a code on the screen for everyone at
 * the table. It is drawn for the four roles that send a paper, and for nobody else. `dead` is the reason the press
 * cannot work here, such as a job with no address: the press then stands dead with the reason under it.
 *
 * On a page that holds no site, as Documents → Agreements, the press asks which site first (`askSite`), with the
 * window that finds a site for any paper: an address on file, or no site at all. Then the code shows.
 *
 * The window is loaded when the press is first used, so a page that only shows the door carries none of it.
 */
export function SigningCodePress({
  role,
  site,
  dead = null,
  askSite = false,
  bare = false,
  short = false,
  iconPress,
  buttonStyle,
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
  /** The page holds no site: the press asks which site the code is for before it shows one. */
  askSite?: boolean
  /** Only the press, with no heading and no lead: for a bar of presses, as on Agreements. */
  bare?: boolean
  /** The press reads *Code* beside a small mark, with its full name kept for a screen reader: a phone's header. */
  short?: boolean
  /**
   * The press is the shared icon press at this size, with its name on hover and on keyboard focus (v2.9296):
   * the Agreements bar at a desk. Dead, the reason stands under the name.
   */
  iconPress?: IconPressSize
  /** The press's own look on a bar, in the bar's style. */
  buttonStyle?: CSSProperties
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
  /** Closed, asking which site, or showing the code. */
  const [stage, setStage] = useState<'closed' | 'site' | 'window'>('closed')
  /** The site picked on a page that holds none. */
  const [picked, setPicked] = useState<PaperSite | null>(null)
  if (!canActOnAgreements(role)) return null
  const close = () => {
    setStage('closed')
    onOpenChange?.(false)
  }
  const open = () => {
    setStage(askSite ? 'site' : 'window')
    onOpenChange?.(true)
  }
  const button = iconPress ? (
    <IconPress icon={<SigningCodeIcon />} label={SHOW_SIGNING_CODE_LABEL} hint={dead ?? undefined} size={iconPress} disabled={!!dead} data-testid={bare ? testId : undefined} onClick={open} />
  ) : (
    <button
      type="button"
      style={dead ? pressDead : (buttonStyle ?? press)}
      disabled={!!dead}
      data-testid={bare ? testId : undefined}
      aria-label={short ? SHOW_SIGNING_CODE_LABEL : undefined}
      onClick={open}
    >
      {short ? (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16">
            <path fill="currentColor" d="M1 1h6v6H1V1Zm2 2v2h2V3H3Zm6-2h6v6H9V1Zm2 2v2h2V3h-2ZM1 9h6v6H1V9Zm2 2v2h2v-2H3Zm6-2h2v2H9V9Zm4 0h2v2h-2V9Zm-2 2h2v2h-2v-2Zm-2 2h2v2H9v-2Zm4 0h2v2h-2v-2Z" />
          </svg>
          {AGREEMENTS_CODE_SHORT}
        </span>
      ) : (
        SHOW_SIGNING_CODE_LABEL
      )}
    </button>
  )
  const windows = (
    <>
      {stage === 'site' ? (
        <PaperSitePicker
          busy={false}
          closesOnEscape
          title={CODE_SITE_PICK_WORDS.title}
          lead={CODE_SITE_PICK_WORDS.lead}
          none={{ label: CODE_SITE_PICK_WORDS.none, hint: CODE_SITE_PICK_WORDS.noneHint }}
          onPick={(next) => {
            setPicked(next)
            setStage('window')
          }}
          onClose={close}
        />
      ) : null}
      {stage === 'window' && !dead ? (
        <Suspense fallback={null}>
          <SigningCodeWindow
            site={askSite ? picked : site}
            role={role}
            userId={user?.id ?? null}
            {...(zIndex != null ? { zIndex } : {})}
            {...(onChanged ? { onChanged } : {})}
            onClose={close}
          />
        </Suspense>
      ) : null}
    </>
  )
  if (bare) {
    return (
      <>
        {button}
        {windows}
      </>
    )
  }
  return (
    <section style={boxed ? box : bareSection} data-testid={testId} aria-label={W.title}>
      <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-strong)' }}>{W.title}</h3>
      <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{W.pressLead}</p>
      {button}
      {dead ? (
        <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }} data-testid={`${testId}-dead`}>
          {dead}
        </p>
      ) : null}
      {windows}
    </section>
  )
}

export default SigningCodePress
