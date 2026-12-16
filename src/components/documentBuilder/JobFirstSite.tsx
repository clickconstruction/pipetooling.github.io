/**
 * The site's papers, under a picked job on **Which job?** (punch list #456; card #457). The company's secrecy papers
 * are three fixed papers in the Contract library, so a pick opens the job's site and no levels walk.
 *
 *   - **Our own people** (step 2): secrecy for the site, the block a job's Documents tab and a development's page
 *     draw (`SiteSecrecy`, card #439). A lone job's site is its address, and this is a door to it. A job in a
 *     development reads the development's secrecy here, with the way to the development's page.
 *   - **Outside companies** (step 3): each paper ticked **Secrecy agreement** with a press that opens **Send a paper**
 *     on it (`AgreementsSendPaper`, as it is). The window asks which site the paper is for, so the site's address is
 *     said beside the presses.
 *
 * Nothing here is a rule of its own: the site's are `lib/addresses/siteSecrecy.ts`, and the words are `jobFirst.ts`.
 */
import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { JOB_FIRST_NO_PAPERS, JOB_FIRST_SITE_WORDS as W, jobFirstHead, jobFirstSite, type JobFirstJob } from '../../lib/documentBuilder/jobFirst'
import type { JobFirstPaper } from '../../lib/documentBuilder/jobFirstIo'
import type { SiteSecrecyIo } from '../../lib/addresses/siteSecrecyIo'
import { AgreementsContractLibrary } from '../documents/AgreementsContractLibrary'
import { AgreementsSendPaper } from '../documents/AgreementsSendPaper'
import { SiteSecrecy } from '../jobs/SiteSecrecy'
import { WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

type Props = {
  job: JobFirstJob
  role: string | null | undefined
  /** The papers ticked **Secrecy agreement**. Null while they are read, or when that read failed. */
  papers: JobFirstPaper[] | null
  /** Why the papers did not read, or null. */
  papersFailed: string | null
  /** Secrecy was turned on or off, a paper went, or the library closed: the lines and the papers read again. */
  onChanged: () => void
  /** The site block's own reads and presses. A smoke hands a fake. */
  secrecyIo?: SiteSecrecyIo
}

const CARD: CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px', display: 'grid', gap: 10, minWidth: 0 }
const CARD_TITLE: CSSProperties = { margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-strong)', lineHeight: 1.25 }
const MUTED: CSSProperties = { margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }
const NUMBER: CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, borderRadius: 999, fontSize: '0.78rem', fontWeight: 700, flex: '0 0 auto', background: '#2563eb', color: 'white' }
const DOOR_LINK: CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: 44, color: 'var(--text-link)', fontWeight: 600, fontSize: '0.85rem' }
const SEND_PRESS: CSSProperties = { border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-link)', borderRadius: 9, padding: '7px 12px', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, minHeight: 44, cursor: 'pointer', textAlign: 'left' }

function Head({ n, title }: { n: number; title: string }) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <span style={NUMBER} aria-hidden="true">
        {n}
      </span>
      <h2 style={CARD_TITLE}>{title}</h2>
    </div>
  )
}

export function JobFirstSite({ job, role, papers, papersFailed, onChanged, secrecyIo }: Props) {
  const site = jobFirstSite(job)
  /** The paper whose send was pressed. A new object each press, so the window starts again on the same paper. */
  const [sendStart, setSendStart] = useState<{ documentName: string } | null>(null)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const sendable = (papers ?? []).filter((p) => p.hasWords)

  return (
    <>
      <div style={CARD} data-job-first-site={site.kind}>
        <Head n={2} title={W.ours} />
        <p style={MUTED}>{W.oursSays}</p>
        {site.kind === 'none' ? (
          <>
            <p style={{ ...MUTED, color: 'var(--text-base)' }}>{W.noSite}</p>
            <div>
              <Link to="/jobs" style={DOOR_LINK}>
                {W.openJobs}
              </Link>
            </div>
          </>
        ) : (
          <>
            {site.kind === 'development' ? (
              <>
                <p style={{ ...MUTED, color: 'var(--text-base)' }}>{W.inDevelopment}</p>
                <div>
                  <Link to={site.href} style={DOOR_LINK}>
                    {W.openDevelopment}
                  </Link>
                </div>
              </>
            ) : null}
            {/* The site's own block: off, it offers Turn on for a lone job's address. On, it says since when and who signed. */}
            <SiteSecrecy site={site.site} mode={site.kind === 'development' ? 'reads' : 'door'} role={role} boxed={false} onChanged={onChanged} io={secrecyIo} testId="job-first-site-secrecy" />
          </>
        )}
      </div>

      <div style={CARD} data-job-first-outside="">
        <Head n={3} title={W.outside} />
        <p style={MUTED}>{W.outsideSays}</p>
        {papersFailed ? (
          <p role="status" style={MUTED}>
            {papersFailed}
          </p>
        ) : papers == null ? null : sendable.length === 0 ? (
          <div data-job-first-no-papers="outside" style={{ display: 'grid', gap: 4, justifyItems: 'start' }}>
            <p style={{ ...MUTED, color: 'var(--text-base)' }}>{JOB_FIRST_NO_PAPERS.main}</p>
            <p style={MUTED}>{JOB_FIRST_NO_PAPERS.how}</p>
            <button type="button" style={SEND_PRESS} onClick={() => setLibraryOpen(true)}>
              {JOB_FIRST_NO_PAPERS.press}
            </button>
          </div>
        ) : (
          <>
            <p style={MUTED}>{W.sendLead}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {sendable.map((p) => (
                <button key={p.bookDocumentId} type="button" style={SEND_PRESS} onClick={() => setSendStart({ documentName: p.paperName })}>
                  {W.send(p.paperName)}
                </button>
              ))}
            </div>
            {site.kind !== 'none' ? (
              <p style={MUTED} data-job-first-name-site="">
                {W.nameThisSite} <WorkedOutValue>{jobFirstHead(job)}</WorkedOutValue>.
              </p>
            ) : null}
            {/* The send window as Documents → Agreements mounts it. Its own Send a paper press is the way to any other paper. */}
            <AgreementsSendPaper onSent={onChanged} startOn={sendStart} onOpenLibrary={() => setLibraryOpen(true)} />
          </>
        )}
        {/* The Contract library, in place. The papers read again when it closes, since a tick may have changed. */}
        <AgreementsContractLibrary
          open={libraryOpen}
          onClose={() => {
            setLibraryOpen(false)
            onChanged()
          }}
          onChanged={onChanged}
        />
      </div>
    </>
  )
}

export default JobFirstSite
