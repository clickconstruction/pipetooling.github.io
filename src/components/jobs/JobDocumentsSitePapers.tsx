import { useMemo, type CSSProperties } from 'react'
import { canSendProof } from '../../lib/addresses/siteProofSend'
import { useAuth } from '../../hooks/useAuth'
import { useSitePapers } from '../../hooks/useSitePapers'
import { siteProof } from '../../lib/addresses/siteProof'
import { SITE_PAPERS_WORDS, jobSiteScope, sitePaperLines, type SiteJob } from '../../lib/addresses/sitePapers'
import { canOpenSignedRecord, canReadPartyPapers } from '../../lib/contracts/partyPapers'
import { todayYmdInAppTz } from '../../utils/dateUtils'
import OfflineRetryPanel from '../OfflineRetryPanel'
import { SiteProof } from '../developments/SiteProof'
import { SitePapersList } from './SitePapersList'

/**
 * A job's Documents tab: **Papers for this site** (punch list #439, piece 3). A paper sent to an outside company for
 * the place this job is at shows here, whichever job or screen it was sent from: the company, the paper, where it
 * stands and its day. A signed paper's name opens its signed record, for a reader who opens one. A paper is sent
 * again or copied from its line on Agreements.
 *
 * The section is drawn only when the site has a paper, or a read failed. Most jobs are at no site with papers, and an
 * empty heading on every job would be noise. It reads for the roles a company's papers are listed for.
 *
 * A lone job's site is its address, and this tab is that site's only page. So under the lines sits **The proof** for
 * the site's client (piece 5, `SiteProof.tsx`), from the same rows: the count of the companies that signed and **Make
 * the packet**. A job in a development has its packet on the development's page, which counts every job there.
 */

const heading: CSSProperties = { margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-strong)' }

export function JobDocumentsSitePapers({
  job,
  clientName,
  clientId = null,
  onOverlayOpenChange,
}: {
  job: SiteJob
  /** The client the proof is for, when the tab knows one: the job's GC, else its customer. */
  clientName?: string | null
  /** That client's record, for **Send to the client…**: its people on file are who the packet can go to. */
  clientId?: string | null
  /** Told while the packet or a signed record is open, so the job's window leaves Escape to it. */
  onOverlayOpenChange?: (open: boolean) => void
}) {
  const { role, readOnly } = useAuth()
  const read = useSitePapers(job, canReadPartyPapers(role))
  const today = todayYmdInAppTz()
  const lines = useMemo(() => sitePaperLines(read.rows ?? [], job, read.answers, today, read.subs), [read.rows, read.answers, read.subs, job, today])
  // A lone job's site is its address: the packet is made here. A development's is made on its own page.
  const address = job.development_id ? '' : (job.job_address ?? '').trim()
  const proof = useMemo(() => (address ? siteProof(read.rows ?? [], jobSiteScope(job, read.answers), read.subs) : null), [address, read.rows, read.answers, read.subs, job])
  const site = useMemo(() => ({ address }), [address])
  if (!read.failure && lines.length === 0) return null
  return (
    <section aria-labelledby="job-documents-site-papers" data-testid="job-site-papers" style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      <h3 id="job-documents-site-papers" style={heading}>
        {SITE_PAPERS_WORDS.heading}
      </h3>
      {read.failure ? <OfflineRetryPanel failure={read.failure} onRetry={read.retry} surface="job-site-papers" idempotent busy={read.reading} /> : null}
      <SitePapersList lines={lines} lead={SITE_PAPERS_WORDS.lead} testId="job-site-papers" opensRecords={canOpenSignedRecord(role, readOnly)} {...(onOverlayOpenChange ? { onOverlayOpenChange } : {})} />
      {proof ? (
        <SiteProof proof={proof} clientName={clientName} siteName={address} site={site} todayYmd={today} {...(onOverlayOpenChange ? { onOpenChange: onOverlayOpenChange } : {})} {...(canSendProof(role) && !readOnly ? { client: { customerId: clientId } } : {})} />
      ) : null}
    </section>
  )
}

export default JobDocumentsSitePapers
