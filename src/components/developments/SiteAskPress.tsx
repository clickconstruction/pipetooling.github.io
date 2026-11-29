import { useMemo, useState, type CSSProperties } from 'react'
import type { PaperSite } from '../../lib/addresses/paperSite'
import { supabaseSiteAskIo, type SiteAskIo } from '../../lib/addresses/siteAskIo'
import { SITE_ASK_WORDS } from '../../lib/addresses/siteCompanies'
import type { SiteReach } from '../../lib/addresses/siteCompaniesIo'
import { canTurnSecrecy } from '../../lib/addresses/siteSecrecy'
import { SiteAskWindow } from './SiteAskWindow'

const box: CSSProperties = { display: 'grid', gap: '0.4rem', padding: '0.85rem 1rem', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)' }
const bare: CSSProperties = { display: 'grid', gap: '0.4rem' }
const press: CSSProperties = { justifySelf: 'start', fontFamily: 'inherit', fontWeight: 600, fontSize: '0.875rem', minHeight: 44, padding: '0 0.9rem', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-link)', cursor: 'pointer' }

const NO_REACH: SiteReach = { jobs: [], bidIds: [] }

/**
 * The door to **Ask every outside company on this site** (punch list #439), on a development's page and on a lone
 * job's Documents tab. The office's four roles press it: they are who sends a paper. An estimator reads the site's
 * papers and sends none, so the door is not drawn for one.
 *
 * A development's page holds its jobs and bids and hands them in as `reach`. A lone job's tab holds one job, and its
 * site is every job and bid at its address, so it hands in `readReach`: asked once the window opens, never before.
 * A read that fails is the window's own failure, with its Retry.
 */
export function SiteAskPress({
  role,
  site,
  addresses,
  reach,
  readReach,
  onAsked,
  io,
  boxed = true,
  testId = 'site-ask-press',
  onOpenChange,
}: {
  role: string | null | undefined
  site: PaperSite
  /** The site's jobs' and bids' addresses: a paper that names one is the site's paper too. */
  addresses?: ReadonlyArray<string | null | undefined>
  /** The site's jobs and bids, when the page already holds them. */
  reach?: SiteReach
  /** The site's jobs and bids, read when the window opens: for a page that holds only one of them. It wins over `reach`. */
  readReach?: () => Promise<SiteReach>
  onAsked?: () => void
  io?: SiteAskIo
  /** False where the page's sections carry no box of their own, as a job's Documents tab. */
  boxed?: boolean
  testId?: string
  /** Told when the window opens and closes: a window under it, as a job's, then leaves Escape to this one. */
  onOpenChange?: (open: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  // With a reach to read, the window's own read of the companies asks for it first, so one failure and one Retry cover both.
  const askIo = useMemo<SiteAskIo | undefined>(() => {
    if (!readReach) return io
    const base = io ?? supabaseSiteAskIo
    return { ...base, readCompanies: async () => base.readCompanies(await readReach()) }
  }, [io, readReach])
  if (!canTurnSecrecy(role)) return null
  return (
    <section style={boxed ? box : bare} data-testid={testId} aria-label={SITE_ASK_WORDS.heading}>
      <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-strong)' }}>{SITE_ASK_WORDS.heading}</h3>
      <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{SITE_ASK_WORDS.pressLead}</p>
      <button
        type="button"
        style={press}
        onClick={() => {
          setOpen(true)
          onOpenChange?.(true)
        }}
      >
        {SITE_ASK_WORDS.open}
      </button>
      {open ? (
        <SiteAskWindow
          site={site}
          siteLabel={site.kind === 'development' ? site.name : site.address}
          {...(addresses ? { addresses } : {})}
          reach={reach ?? NO_REACH}
          {...(askIo ? { io: askIo } : {})}
          onClose={() => {
            setOpen(false)
            onOpenChange?.(false)
            onAsked?.()
          }}
        />
      ) : null}
    </section>
  )
}

export default SiteAskPress
