import { useEffect, useState, type CSSProperties } from 'react'
import { normalizeAddressKey } from '../../lib/developments/notInIt'
import type { PaperSite } from '../../lib/addresses/paperSite'
import { SITE_WHY, type SiteCompanySeen } from '../../lib/addresses/siteCompanies'
import { SITE_HOLD_WORDS as W, siteHoldWords } from '../../lib/addresses/siteHold'
import { supabaseSiteHoldIo, type SiteHoldAsk, type SiteHoldIo, type SiteHoldRead } from '../../lib/addresses/siteHoldIo'
import { canTurnSecrecy } from '../../lib/addresses/siteSecrecy'
import { SiteAskWindow } from './SiteAskWindow'

const box: CSSProperties = { display: 'grid', gap: '0.3rem', padding: '0.6rem 0.75rem', border: '1px solid var(--border-amber)', borderRadius: 8, background: 'var(--bg-amber-tint)', fontSize: '0.8125rem', color: 'var(--text-amber-800)' }
const press: CSSProperties = { justifySelf: 'start', fontFamily: 'inherit', fontWeight: 700, fontSize: '0.875rem', minHeight: 44, padding: '0 0.25rem', border: 'none', background: 'transparent', color: 'var(--text-link)', cursor: 'pointer', textDecoration: 'underline' }

/**
 * The hold's first cut (punch list #439): above a send that tells a supply house about a job or a bid, say when the
 * site is secret and a house the send reaches has not signed for it, and offer **Send the NDA…**. It does not block:
 * the person decides. Drawn only when both are true. A read that fails draws nothing, so a warning never stands in the
 * way of a send.
 *
 * The office's four roles get the press, which opens the window that asks, for the houses that have not signed. An
 * estimator sends a price request and no paper, so an estimator is told to ask the office.
 */
export function SiteHoldNotice({ ask, role, io = supabaseSiteHoldIo, zIndex }: { ask: SiteHoldAsk; role: string | null | undefined; io?: SiteHoldIo; zIndex?: number }) {
  const [read, setRead] = useState<SiteHoldRead | null>(null)
  const [look, setLook] = useState(0)
  const [asking, setAsking] = useState(false)
  // What is asked, as one string, so the read runs again only when the send's own picks change.
  const asked = ask.kind === 'bid' ? `bid:${ask.bidId}:${ask.houses.map((h) => h.id).sort().join(',')}` : `job:${ask.site.developmentId ?? ''}:${ask.site.address ?? ''}:${[...ask.contactIds].sort().join(',')}`
  useEffect(() => {
    let live = true
    io.read(ask).then(
      (r) => live && setRead(r),
      () => live && setRead(null),
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `asked` is `ask` as one string
  }, [io, asked, look])

  if (!read || !read.secret || read.unsigned.length === 0) return null
  const site: PaperSite | null = read.site.developmentId
    ? { kind: 'development', developmentId: read.site.developmentId, name: read.siteName ?? 'this development' }
    : normalizeAddressKey(read.site.address ?? '')
      ? { kind: 'address', key: normalizeAddressKey(read.site.address ?? ''), address: (read.site.address ?? '').trim() }
      : null
  const why = ask.kind === 'bid' ? SITE_WHY.priceRequest : SITE_WHY.jobAccount
  const companies: SiteCompanySeen[] = read.unsigned.map((h) => ({ kind: 'supply_house', id: h.id, name: h.name, why, signer: h.signer }))
  // The job's or the bid's own address is the site's too: the warning counts a paper that names it, so the window does.
  const ownAddress = [read.site.address]
  const office = canTurnSecrecy(role)
  return (
    <div role="status" style={box} data-testid="site-hold-notice">
      <b>{W.lead}</b>
      <span>{siteHoldWords(read.unsigned.map((h) => h.name), read.total)}</span>
      <span>{W.still}</span>
      {office && site ? (
        <button type="button" style={press} onClick={() => setAsking(true)}>
          {W.press}
        </button>
      ) : (
        <span>{W.askOffice}</span>
      )}
      {asking && site ? (
        <SiteAskWindow
          site={site}
          siteLabel={site.kind === 'development' ? site.name : site.address}
          addresses={ownAddress}
          only={companies}
          {...(zIndex != null ? { zIndex } : {})}
          onClose={() => {
            setAsking(false)
            setLook((n) => n + 1)
          }}
        />
      ) : null}
    </div>
  )
}

export default SiteHoldNotice
