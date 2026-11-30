import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useConfirmDialog } from '../../contexts/ConfirmDialogContext'
import { useToastContext } from '../../contexts/ToastContext'
import { readAnswers } from '../../hooks/useAddressLookAlikes'
import type { PlaceAnswer } from '../../lib/addresses/lookAlikes'
import { rowsForSite, type PaperSite } from '../../lib/addresses/paperSite'
import { supabaseSiteAskIo, type SiteAskIo } from '../../lib/addresses/siteAskIo'
import { SITE_SECRECY_WORDS } from '../../lib/addresses/siteSecrecy'
import {
  CONTRACT_LIBRARY_PATH,
  SITE_ASK_WORDS as W,
  gatherSiteCompanies,
  runSiteAsk,
  siteAskButton,
  siteAskConfirm,
  siteAskOutcomeWords,
  siteAskRows,
  siteAskSummary,
  siteAskable,
  siteHeldDoor,
  siteOtherHolders,
  siteOtherPaperIds,
  sitePaperStates,
  type SiteAskOutcome,
  type SiteOtherHolder,
  type SiteCompany,
  type SiteCompanySeen,
} from '../../lib/addresses/siteCompanies'
import type { SiteReach } from '../../lib/addresses/siteCompaniesIo'
import { siteWithItsAddresses } from '../../lib/addresses/sitePapers'
import { secrecyPaperIsFor } from '../../lib/contracts/secrecyTag'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import type { AgreementsSendBook } from '../../lib/documents/agreementsSendIo'
import { sendablePapers } from '../../lib/documents/agreementsSend'
import { recoveryFailureFromError, type OfflineRecoveryLastError } from '../../lib/offlineRecoveryState'
import { EmptyState } from '../EmptyState'
import OfflineRetryPanel from '../OfflineRetryPanel'
import ResponsiveModalShell from '../ResponsiveModalShell'
import { ValueLine, ValueLines, WorkedOutValue } from '../valuesInPlace/ValuesInPlace'

const NO_REACH: SiteReach = { jobs: [], bidIds: [] }
const NO_ADDRESSES: ReadonlyArray<string | null | undefined> = []

type Loaded = { book: AgreementsSendBook; companies: SiteCompany[]; names: Map<string, string[]>; answers: PlaceAnswer[] }
type Read = { kind: 'reading' } | { kind: 'failed'; failure: OfflineRecoveryLastError } | { kind: 'ready'; data: Loaded }

const muted: CSSProperties = { margin: 0, fontSize: '0.8125rem', color: 'var(--text-muted)' }
const rowBox: CSSProperties = { display: 'grid', gap: '0.15rem', padding: '0.6rem 0.75rem', border: '1px solid var(--border)', borderRadius: 8 }
const chipBase: CSSProperties = { display: 'inline-block', padding: '0.1rem 0.5rem', borderRadius: 999, fontSize: '0.75rem', fontWeight: 700, whiteSpace: 'nowrap' }
const bigPress: CSSProperties = { fontFamily: 'inherit', fontWeight: 700, fontSize: '0.9375rem', minHeight: 44, borderRadius: 8, border: '1px solid #2563eb', background: '#2563eb', color: '#fff', padding: '0 1rem', cursor: 'pointer' }
const quietPress: CSSProperties = { fontFamily: 'inherit', fontWeight: 600, fontSize: '0.875rem', minHeight: 44, border: 'none', background: 'transparent', color: 'var(--text-muted)', padding: '0 0.5rem', cursor: 'pointer' }

/**
 * **Ask every outside company on this site** (punch list #439). It lists the companies on the site's jobs and bids,
 * with who signs for each and where each stands on the site's paper, and asks the ticked ones in one press. Each gets
 * its own email with its own link, by the road Send a paper takes for one company.
 *
 * It acts on what is ready and lists what it held with the reason and its door. A company that fails is named with
 * its reason, and the run goes on. Nothing is sent until the press, and the press says its count. The press then
 * opens a confirm that names every company it would email, with who signs and the address, and nothing goes until
 * that confirm's own press (finding 530).
 *
 * A development's papers are read as its own list reads them: a paper that names the development, and a paper that
 * names the address of one of its jobs or bids (`addresses`). **Send a paper** names a site by its address, so a
 * company that signed that way reads as signed here and is not asked a second time.
 */
export function SiteAskWindow({
  site,
  siteLabel,
  addresses = NO_ADDRESSES,
  reach = NO_REACH,
  only,
  onClose,
  io = supabaseSiteAskIo,
  readPlaceAnswers = readAnswers,
  zIndex,
}: {
  site: PaperSite
  siteLabel: string
  /** A development's jobs' and bids' addresses, as written: a paper that names one of them is the site's paper too. */
  addresses?: ReadonlyArray<string | null | undefined>
  /** The site's jobs and bids, whose outside companies are read. Left out when `only` is handed in. */
  reach?: SiteReach
  /** The companies to list, in place of the site's own (punch list #439, the hold's first cut): the ones a send found unsigned. */
  only?: ReadonlyArray<SiteCompanySeen>
  onClose: () => void
  io?: SiteAskIo
  readPlaceAnswers?: () => Promise<PlaceAnswer[]>
  zIndex?: number
}) {
  const { showToast } = useToastContext()
  const confirmDialog = useConfirmDialog()
  const [read, setRead] = useState<Read>({ kind: 'reading' })
  const [attempt, setAttempt] = useState(0)
  const [paper, setPaper] = useState<string | null>(null)
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<SiteAskOutcome | null>(null)

  useEffect(() => {
    let live = true
    setRead({ kind: 'reading' })
    void (async () => {
      try {
        const [book, seen, answers] = await Promise.all([io.readBook(), only ? Promise.resolve([...only]) : io.readCompanies(reach), readPlaceAnswers().catch(() => [] as PlaceAnswer[])])
        const companies = gatherSiteCompanies(seen)
        const names = new Map<string, string[]>(await Promise.all(companies.map(async (c) => [c.key, await io.paperNamesOf(c)] as [string, string[]])))
        if (live) setRead({ kind: 'ready', data: { book, companies, names, answers } })
      } catch (e) {
        if (live) setRead({ kind: 'failed', failure: recoveryFailureFromError(e, 'Couldn’t read who is on this site') })
      }
    })()
    return () => {
      live = false
    }
    // The site's reach is read once a look: the page hands a new one when its jobs change, and the window is closed by then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [io, attempt])

  const data = read.kind === 'ready' ? read.data : null
  // The papers the office ticked Secrecy agreement, that have words to send. A paper built from settings goes from a job.
  const papers = useMemo(() => (data ? sendablePapers(data.book.book.filter((d) => secrecyPaperIsFor(d.tags, 'site-company'))).filter((p) => p.hasWords && !p.built) : []), [data])
  const documentName = paper ?? papers[0]?.paperName ?? null
  // The site with the address keys that are its place, once the answers are read: both the list and the send go by it.
  const here = useMemo(() => siteWithItsAddresses(site, addresses, data?.answers ?? []), [site, addresses, data])
  // The papers that name this site, for the list's states and for whoever else holds one.
  const sitePapers = useMemo(() => (data ? rowsForSite(data.book.personDocuments, here, data.answers) : []), [data, here])
  const rows = useMemo(() => {
    if (!data || !documentName) return []
    return siteAskRows(data.companies, sitePaperStates(data.companies, data.names, sitePapers, documentName))
  }, [data, documentName, sitePapers])
  // Finding 531: a company that holds this site's paper and is on no job or bid here. The window lists it and asks it nothing.
  const otherIds = useMemo(() => {
    if (!data || !documentName) return ''
    const subs = new Set(data.book.roster.filter((p) => p.sub).map((p) => p.name))
    return siteOtherPaperIds(data.names, sitePapers, documentName, subs).join(',')
  }, [data, documentName, sitePapers])
  const [others, setOthers] = useState<{ holders: SiteOtherHolder[]; unread: boolean }>({ holders: [], unread: false })
  useEffect(() => {
    if (!otherIds || !io.otherHolders) {
      setOthers({ holders: [], unread: false })
      return
    }
    let live = true
    io.otherHolders(otherIds.split(',')).then(
      (papers) => live && setOthers({ holders: siteOtherHolders(papers), unread: false }),
      () => live && setOthers({ holders: [], unread: true }),
    )
    return () => {
      live = false
    }
  }, [io, otherIds])
  const ticked = useMemo(() => new Set(siteAskable(rows).filter((k) => !unticked.has(k))), [rows, unticked])
  const button = siteAskButton(ticked.size)
  const summary = siteAskSummary(rows, ticked)

  const run = useCallback(async () => {
    if (busy || !data || !documentName || ticked.size === 0) return
    // Before any email goes, the press says who it is about to write to, each company with who signs and the address
    // (finding 530). Cancel sends nothing.
    const ask = siteAskConfirm(rows, ticked, documentName, siteLabel)
    if (!ask || !(await confirmDialog(ask))) return
    setBusy(true)
    setOutcome(null)
    const out = await runSiteAsk(rows, ticked, (row) => io.ask({ company: row, documentName, site: here, book: data.book, answers: data.answers }))
    const words = siteAskOutcomeWords(out.done.length, out.failed.length)
    showToast(words.line, words.tone)
    setOutcome(out)
    // A company just asked is not asked twice by a second press: its tick comes off, and its row says its paper is out.
    if (out.done.length > 0) setUnticked((prev) => new Set([...prev, ...out.done]))
    setBusy(false)
    // What went is read again, so each company asked shows its paper as out.
    if (out.done.length > 0) setAttempt((n) => n + 1)
  }, [busy, data, documentName, ticked, rows, io, here, showToast, confirmDialog, siteLabel])

  const othersBlock =
    others.holders.length > 0 || others.unread ? (
      <div style={{ display: 'grid', gap: '0.4rem' }} data-testid="site-ask-others">
        <b style={{ fontSize: '0.8125rem', color: 'var(--text-strong)' }}>{W.others}</b>
        <p style={muted}>{others.unread ? W.othersUnread : W.othersLead}</p>
        {others.holders.map((h) => (
          <div key={h.key} style={{ ...rowBox, background: 'var(--bg-subtle)' }} data-site-ask-other={h.signed ? 'signed' : 'out'}>
            <span style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <b style={{ color: 'var(--text-strong)' }}>{h.name}</b>
              <span style={{ ...chipBase, ...(h.signed ? { background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' } : { background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)' }) }}>{h.chip}</span>
            </span>
            {h.who ? <span style={muted}>{h.who}</span> : null}
          </div>
        ))}
      </div>
    ) : null

  let body
  if (read.kind === 'failed') body = <OfflineRetryPanel failure={read.failure} onRetry={() => setAttempt((n) => n + 1)} surface="site-ask" idempotent />
  else if (read.kind === 'reading') body = <p style={muted}>Loading…</p>
  else if (!documentName) body = <EmptyState compact finger main={SITE_SECRECY_WORDS.noPapers} next={{ label: SITE_SECRECY_WORDS.openLibrary, to: CONTRACT_LIBRARY_PATH }} tail={W.noPaperTail} />
  else if (rows.length === 0)
    body = (
      <>
        <EmptyState compact main={W.none} />
        {othersBlock}
      </>
    )
  else {
    const failedHead = outcome && outcome.failed.length > 0 ? siteAskOutcomeWords(outcome.done.length, outcome.failed.length).head : null
    body = (
      <>
        <ValueLines>
          <ValueLine label={W.site}>
            <WorkedOutValue>{siteLabel}</WorkedOutValue>
          </ValueLine>
          <ValueLine label={W.paper}>
            {papers.length > 1 ? (
              <select aria-label={W.paper} value={documentName} disabled={busy} onChange={(e) => setPaper(e.target.value)} style={{ fontFamily: 'inherit', fontSize: '0.875rem', minHeight: 36, borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)' }}>
                {papers.map((p) => (
                  <option key={p.bookDocumentId} value={p.paperName}>
                    {p.paperName}
                  </option>
                ))}
              </select>
            ) : (
              <WorkedOutValue>{documentName}</WorkedOutValue>
            )}
          </ValueLine>
        </ValueLines>
        <p style={muted}>{W.lead}</p>
        <div style={{ display: 'grid', gap: '0.5rem' }} data-testid="site-ask-rows">
          {rows.map((r) => {
            const askable = r.state === 'ready' || r.state === 'out'
            const door = r.state === 'held' && r.held === W.heldNoEmail ? siteHeldDoor(r) : null
            return (
              <div key={r.key} style={{ ...rowBox, background: askable ? 'var(--surface)' : 'var(--bg-subtle)' }} data-site-ask-row={r.state}>
                <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', cursor: askable ? 'pointer' : 'default' }}>
                  <input
                    type="checkbox"
                    aria-label={r.name}
                    checked={ticked.has(r.key)}
                    disabled={!askable || busy}
                    onChange={(e) => {
                      const next = new Set(unticked)
                      if (e.target.checked) next.delete(r.key)
                      else next.add(r.key)
                      setUnticked(next)
                    }}
                  />
                  <b style={{ color: 'var(--text-strong)' }}>{r.name}</b>
                  <span style={muted}>{r.sub}</span>
                  {r.chip ? <span style={{ ...chipBase, ...(r.state === 'signed' ? { background: 'var(--bg-green-tint)', color: 'var(--text-green-700)' } : { background: 'var(--bg-amber-tint)', color: 'var(--text-amber-800)' }) }}>{r.chip}</span> : null}
                </label>
                <span style={{ ...muted, paddingLeft: '1.5rem' }}>{r.who}</span>
                {r.held ? (
                  <span style={{ fontSize: '0.8125rem', color: 'var(--text-amber-800)', fontWeight: 600, paddingLeft: '1.5rem' }}>
                    {r.held}{' '}
                    {door?.href ? (
                      <Link to={door.href} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text-link)' }}>
                        {door.words}
                      </Link>
                    ) : (
                      (door?.words ?? '')
                    )}
                  </span>
                ) : null}
              </div>
            )
          })}
        </div>
        {othersBlock}
        {failedHead ? (
          <div role="alert" data-testid="site-ask-failed" style={{ display: 'grid', gap: '0.25rem', padding: '0.6rem 0.75rem', border: '1px solid var(--border-amber)', borderRadius: 8, background: 'var(--bg-amber-tint)', fontSize: '0.8125rem', color: 'var(--text-amber-800)' }}>
            <b>{failedHead}</b>
            {outcome!.failed.map((f) => (
              <span key={f.key}>
                {f.name}: {f.reason}
              </span>
            ))}
          </div>
        ) : null}
        {summary ? <p style={muted}>{summary}</p> : null}
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" style={button.dead || busy ? { ...bigPress, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, border: '1px solid transparent', cursor: 'not-allowed' } : bigPress} disabled={button.dead || busy} onClick={() => void run()}>
            {busy ? 'Asking…' : button.label}
          </button>
          <button type="button" style={quietPress} disabled={busy} onClick={onClose}>
            {W.notYet}
          </button>
        </div>
      </>
    )
  }

  return (
    <ResponsiveModalShell title={W.title} onRequestClose={() => (busy ? undefined : onClose())} maxWidthDesktop={720} zIndex={zIndex}>
      <div style={{ display: 'grid', gap: '0.75rem', padding: '0.25rem 0 0.75rem' }} data-testid="site-ask-window">
        {body}
      </div>
    </ResponsiveModalShell>
  )
}

export default SiteAskWindow
