import { useState, type CSSProperties } from 'react'
import type { PaperSite } from '../../lib/addresses/paperSite'
import type { SiteAskIo } from '../../lib/addresses/siteAskIo'
import { SITE_ASK_WORDS } from '../../lib/addresses/siteCompanies'
import type { SiteReach } from '../../lib/addresses/siteCompaniesIo'
import { canTurnSecrecy } from '../../lib/addresses/siteSecrecy'
import { SiteAskWindow } from './SiteAskWindow'

const box: CSSProperties = { display: 'grid', gap: '0.4rem', padding: '0.85rem 1rem', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)' }
const press: CSSProperties = { justifySelf: 'start', fontFamily: 'inherit', fontWeight: 600, fontSize: '0.875rem', minHeight: 44, padding: '0 0.9rem', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-link)', cursor: 'pointer' }

/**
 * The door to **Ask every outside company on this site** (punch list #439), on a development's page. The office's
 * four roles press it: they are who sends a paper. An estimator reads the site's papers and sends none, so the door
 * is not drawn for one.
 */
export function SiteAskPress({ role, site, addresses, reach, onAsked, io }: { role: string | null | undefined; site: PaperSite; /** The site's jobs' and bids' addresses: a paper that names one is the site's paper too. */ addresses?: ReadonlyArray<string | null | undefined>; reach: SiteReach; onAsked?: () => void; io?: SiteAskIo }) {
  const [open, setOpen] = useState(false)
  if (!canTurnSecrecy(role)) return null
  return (
    <section style={box} data-testid="site-ask-press" aria-label={SITE_ASK_WORDS.heading}>
      <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-strong)' }}>{SITE_ASK_WORDS.heading}</h3>
      <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{SITE_ASK_WORDS.pressLead}</p>
      <button type="button" style={press} onClick={() => setOpen(true)}>
        {SITE_ASK_WORDS.open}
      </button>
      {open ? (
        <SiteAskWindow
          site={site}
          siteLabel={site.kind === 'development' ? site.name : site.address}
          {...(addresses ? { addresses } : {})}
          reach={reach}
          {...(io ? { io } : {})}
          onClose={() => {
            setOpen(false)
            onAsked?.()
          }}
        />
      ) : null}
    </section>
  )
}

export default SiteAskPress
