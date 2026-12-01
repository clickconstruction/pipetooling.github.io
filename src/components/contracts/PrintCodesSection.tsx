import { lazy, Suspense, useMemo, useState, type CSSProperties } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { usePrintCodes } from '../../hooks/usePrintCodes'
import type { PaperSite } from '../../lib/addresses/paperSite'
import { PRINT_CODE_WORDS as W, printCodeLines } from '../../lib/contracts/printCode'
import { CODE_SITE_PICK_WORDS } from '../../lib/contracts/signingCodeWindow'
import { endPrintCode, type PrintCodesRead } from '../../lib/contracts/printCodeIo'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import { canActOnAgreements } from '../../lib/documents/agreementsLedger'
import { PaperSitePicker } from '../documents/PaperSitePicker'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { PrintCodesList } from './PrintCodesList'
import type { PrintCodeWindowIo } from './PrintCodeWindow'

const PrintCodeWindow = lazy(() => import('./PrintCodeWindow'))

const box: CSSProperties = { display: 'grid', gap: '0.4rem', padding: '0.85rem 1rem', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)' }
const bareSection: CSSProperties = { display: 'grid', gap: '0.4rem' }
const press: CSSProperties = { justifySelf: 'start', fontFamily: 'inherit', fontWeight: 600, fontSize: '0.875rem', minHeight: 44, padding: '0 0.9rem', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-link)', cursor: 'pointer' }
const pressDead: CSSProperties = { ...press, border: '1px solid var(--border)', background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' }
const muted: CSSProperties = { margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }

/** What the section calls, so a test can stand in for the function and the tables. */
export interface PrintCodesSectionIo {
  read?: (nowMs: number) => Promise<PrintCodesRead>
  end?: (codeId: string) => Promise<void>
  window?: PrintCodeWindowIo
}

/**
 * **Printed signing codes** on a site (punch list #458, step 8): a job's Documents tab and a development's page,
 * under **Signing code**. It lists the printed codes that still work for this site, each with **End**, and holds the
 * press **Make a code to print**. It is drawn for the four roles that send a paper, and for nobody else.
 *
 * `dead` is the reason no code can be made here, such as a job with no address: the press then stands dead with the
 * reason under it, and no list is read, since a job with no address is no site.
 *
 * On a page that holds no site, as Documents → Agreements, the press asks which site first (`askSite`), with the
 * picker the window code's press uses, and the list is of every site's codes (`everySite`), each line naming its site.
 * A sheet hung at a site can then be ended from the office with no job open.
 *
 * The window is loaded when the press is first used, so a page that only shows the section carries none of it.
 */
export function PrintCodesSection({
  role,
  site,
  dead = null,
  askSite = false,
  everySite = false,
  boxed = true,
  buttonStyle,
  testId = 'print-codes',
  zIndex,
  onOpenChange,
  io,
}: {
  role: string | null | undefined
  /** The site the codes are for. */
  site: PaperSite | null
  /** Why no code can be made here, or null. */
  dead?: string | null
  /** Ask which site before the window opens, on a page that holds none. */
  askSite?: boolean
  /** List every site's codes, each line naming its site. */
  everySite?: boolean
  /** False where the page's sections carry no box of their own, as a job's Documents tab. */
  boxed?: boolean
  /** The press's own look, where the page's presses share one, as the bar of Documents → Agreements. */
  buttonStyle?: CSSProperties
  testId?: string
  /** The layer the window stands on, for a page that is itself a window. */
  zIndex?: number
  /** Told when the window opens and closes: a window under it then leaves Escape to this one. */
  onOpenChange?: (open: boolean) => void
  io?: PrintCodesSectionIo
}) {
  const { user, profileName } = useAuth()
  const allowed = canActOnAgreements(role)
  const codes = usePrintCodes(allowed && !dead, io?.read)
  /** Closed, asking which site, or showing the window. */
  const [stage, setStage] = useState<'closed' | 'site' | 'window'>('closed')
  /** The site picked on a page that holds none. */
  const [picked, setPicked] = useState<PaperSite | null>(null)
  // A page hands in a new object for the same site on every draw, so the list is worked out again by what the site is.
  const siteKey = !site ? '' : site.kind === 'address' ? `address:${site.key}` : `development:${site.developmentId}`
  const lines = useMemo(
    () => (codes.read && !dead ? printCodeLines(codes.read.rows, { nowMs: codes.atMs, userId: user?.id, papers: codes.read.papers, people: codes.read.people, developments: codes.read.developments, ...(everySite ? {} : { site }) }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [codes.read, codes.atMs, dead, user?.id, siteKey, everySite],
  )
  // How many codes the window's own site already has: on a page of every site, only the picked site's count.
  const windowSite = askSite ? picked : site
  const already = useMemo(
    () => (!everySite ? lines.length : codes.read && stage === 'window' ? printCodeLines(codes.read.rows, { nowMs: codes.atMs, userId: user?.id, papers: codes.read.papers, people: codes.read.people, developments: codes.read.developments, site: windowSite }).length : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [everySite, lines, codes.read, codes.atMs, stage, picked, user?.id],
  )
  if (!allowed) return null
  const close = () => {
    setStage('closed')
    onOpenChange?.(false)
  }
  return (
    <section style={boxed ? box : bareSection} data-testid={testId} aria-label={W.section}>
      <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-strong)' }}>{W.section}</h3>
      <p style={muted}>{W.lead}</p>
      {codes.failure ? <OfflineRetryPanel failure={codes.failure} onRetry={codes.retry} surface="print-codes" idempotent busy={codes.reading} /> : null}
      <PrintCodesList lines={lines} showSite={everySite} end={io?.end ?? endPrintCode} onEnded={codes.retry} testId={`${testId}-list`} />
      <button
        type="button"
        style={dead ? pressDead : buttonStyle ? { justifySelf: 'start', ...buttonStyle } : press}
        disabled={!!dead}
        data-testid={`${testId}-make`}
        onClick={() => {
          setStage(askSite ? 'site' : 'window')
          onOpenChange?.(true)
        }}
      >
        {W.make}
      </button>
      {dead ? (
        <p style={muted} data-testid={`${testId}-dead`}>
          {dead}
        </p>
      ) : null}
      {stage === 'site' && !dead ? (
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
          <PrintCodeWindow site={windowSite} userId={user?.id ?? null} userName={profileName} already={already} {...(zIndex != null ? { zIndex } : {})} {...(io?.window ? { io: io.window } : {})} onMade={codes.retry} onClose={close} />
        </Suspense>
      ) : null}
    </section>
  )
}

export default PrintCodesSection
