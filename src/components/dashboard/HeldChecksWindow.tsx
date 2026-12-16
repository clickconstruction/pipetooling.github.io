import { useEffect, useMemo, type CSSProperties } from 'react'
import type { UserRole } from '../../hooks/useAuth'
import { useHeldCheckFacts } from '../../hooks/useHeldCheckFacts'
import { useIsMobile } from '../../hooks/useIsMobile'
import { useModalStackEntry } from '../../hooks/useModalStackEntry'
import { isOfficeRole } from '../../lib/doorRoles'
import { HELD_CHECK_WORDS, heldChecksView } from '../../lib/jobs/heldCheck'
import DashboardHeldChecks from './DashboardHeldChecks'

/**
 * The Checks card as a window (punch list #437, piece 3): what Needs you's line opens when more than one check has
 * something to say. It is the same card that sits inside Money in, with every check's own presses, read from the
 * same shared read. Once the last check is dealt with it closes by itself, so it never stands empty.
 *
 * The window is the one frame and its heading the one label: the card draws `bare` here, so each check sits straight
 * in the window's body, where a card with its own border and its own *Checks* read as a window inside the window.
 */
export type HeldChecksWindowProps = {
  todayYmd: string
  role: UserRole | string | null
  onClose: () => void
  onOpenCase?: (mercuryTransactionId: string) => void
  onOpenPayoffs?: () => void
}

const closePress: CSSProperties = { padding: '0.2rem 0.6rem', fontSize: '0.875rem', fontFamily: 'inherit', fontWeight: 600, borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-700)', cursor: 'pointer' }

export default function HeldChecksWindow({ todayYmd, role, onClose, onOpenCase, onOpenPayoffs }: HeldChecksWindowProps) {
  const isMobile = useIsMobile()
  const isTopmost = useModalStackEntry(true)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopmost()) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isTopmost, onClose])

  // The card's own read, shared: it tells this window when nothing is left to show.
  const { facts } = useHeldCheckFacts(todayYmd, isOfficeRole(role))
  const left = useMemo(() => {
    if (!facts) return null
    const view = heldChecksView(facts)
    return view.offers.length + view.said.length
  }, [facts])
  useEffect(() => {
    if (left === 0) onClose()
  }, [left, onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={HELD_CHECK_WORDS.cardTitle}
      data-held-checks-window
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 'var(--app-bottom-chrome, 0px)', paddingTop: 'var(--app-top-chrome, 0px)', background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1004 }}
    >
      <div style={{ background: 'var(--bg-page, var(--surface))', borderRadius: 10, width: 'min(760px, calc(100vw - 1.5rem))', maxHeight: 'calc(100dvh - 3rem - var(--app-top-chrome, 0px) - var(--app-bottom-chrome, 0px))', display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr)', overflow: 'hidden', boxShadow: '0 12px 40px rgba(0,0,0,0.25)' }}>
        <div style={{ padding: '0.75rem 1rem 0.65rem', borderBottom: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: '1rem', flex: 1, minWidth: 0 }}>{HELD_CHECK_WORDS.cardTitle}</h2>
          <button type="button" data-held-checks-window-close aria-label="Close" onClick={onClose} style={{ ...closePress, ...(isMobile ? { minHeight: 44, minWidth: 44 } : {}) }}>
            ✕
          </button>
        </div>
        <div style={{ overflow: 'auto', minHeight: 0, padding: '0.75rem 1rem 1rem' }}>
          <DashboardHeldChecks bare todayYmd={todayYmd} role={role} onOpenCase={onOpenCase} onOpenPayoffs={onOpenPayoffs} />
        </div>
      </div>
    </div>
  )
}
