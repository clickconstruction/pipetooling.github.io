/**
 * A Document builder link, opened (punch list #404, steps 4 and 8): `/d/:code`, a public page outside the app's
 * frame, with no login. It shows what the link opens to whoever holds it. A sheet's link shows one published sheet: to
 * a sub, or the insurance agent a sub sent it on to, and it prints as the one sheet. A builder's link shows the
 * published builder as a flow to walk, page by page, look only: nothing picked on it is saved or sent. The page is
 * always light.
 *
 * The code is the capability. A wrong code, a link switched off and a link a new one replaced all read the same. What
 * shows is the published copy and never a draft.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import { useParams } from 'react-router-dom'
import { DocumentBuilderFlow } from '../components/documentBuilder/DocumentBuilderFlow'
import { SheetPaperRead } from '../components/documentBuilder/SheetPaper'
import { SAMPLE_BANNER_TEXT, sampleStateFromToken } from '../lib/customerSampleMode'
import { INSURANCE_SHEET_FIXTURE } from '../lib/documentBuilder/insuranceSheet.fixture'
import { DOCUMENT_BUILDER_LINK_WORDS as WORDS } from '../lib/documentBuilder/link'
import { openBuilderLink, type BuilderLinkView } from '../lib/documentBuilder/linkIo'
import { DOCUMENT_BUILDER_LINK_VISITOR_WORDS as VISITOR_WORDS } from '../lib/documentBuilder/linkVisitors'
import { WALKED_LINK_WORDS, walkedLinkPage } from '../lib/documentBuilder/linkPage'
import { layOver, startJobSheet } from '../lib/documentBuilder/sheet'

type Props = {
  /** Opens the link. For a smoke. */
  open?: typeof openBuilderLink
}

const PAGE: CSSProperties = { minHeight: '100vh', background: 'var(--bg-page)', color: 'var(--text-base)', fontFamily: `-apple-system, 'Segoe UI', Roboto, sans-serif`, padding: '1.25rem 1rem 3rem' }
const COLUMN: CSSProperties = { maxWidth: 760, margin: '0 auto', display: 'grid', gap: 12 }
const CARD: CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '14px 16px', fontSize: '0.9rem' }
const PRESS: CSSProperties = { border: 0, background: '#2563eb', color: 'white', borderRadius: 9, padding: '10px 16px', fontFamily: 'inherit', fontSize: '0.9rem', fontWeight: 700, minHeight: 44, cursor: 'pointer', justifySelf: 'start' }
const QUIET_PRESS: CSSProperties = { border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', borderRadius: 9, padding: '8px 14px', fontFamily: 'inherit', fontSize: '0.875rem', fontWeight: 600, minHeight: 44, cursor: 'pointer', justifySelf: 'start' }
const FINE: CSSProperties = { margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }

type View = BuilderLinkView | { kind: 'reading' }

/** What customers see: a made-up sheet on a made-up job. Its amounts are words, not numbers: the app sets no amount. */
const SAMPLE: BuilderLinkView = {
  kind: 'sheet',
  revision: 1,
  job: 'Cedar Park Medical Office',
  sheet: layOver(
    { ...INSURANCE_SHEET_FIXTURE, cover: INSURANCE_SHEET_FIXTURE.cover.map((c) => ({ ...c, limit: 'A made-up amount' })) },
    startJobSheet({ name: 'Cedar Park Medical Office', place: '410 Sample Street, Cedar Park, TX 78613', insured: ['Pecan Ridge Holdings, Ltd.'] }),
  ),
}

export default function BuilderLink({ open = openBuilderLink }: Props) {
  const { code = '' } = useParams()
  // What customers see: the sample token draws a made-up sheet and reads no link, table or function.
  const sample = sampleStateFromToken(code) !== null
  const [view, setView] = useState<View>({ kind: 'reading' })
  const [tries, setTries] = useState(0)

  useEffect(() => {
    let cancelled = false
    if (sample) {
      setView(SAMPLE)
      return
    }
    setView({ kind: 'reading' })
    void open(code).then((got) => {
      if (!cancelled) setView(got)
    })
    return () => {
      cancelled = true
    }
  }, [open, code, tries, sample])

  // A builder's link: the published paper to walk, or null when what the link holds is not one.
  const walked = view.kind === 'builder' ? walkedLinkPage(view) : null

  return (
    <div data-theme="light" data-builder-link={view.kind} style={PAGE}>
      {/* The page is the sheet and little else, so printing it is hiding what is not the sheet. */}
      <style>{`@page { size: letter; margin: 0.5in; } @media print { .builder-link-chrome { display: none !important; } [data-builder-link] { background: none !important; padding: 0 !important; min-height: 0 !important; } [data-sheet-paper] { border: 0 !important; padding: 0 !important; } }`}</style>
      <div style={COLUMN}>
        {sample ? (
          <div role="status" className="builder-link-chrome" style={{ background: 'var(--text-strong)', color: 'var(--surface)', fontSize: 13, padding: '8px 16px', borderRadius: 8 }}>
            {SAMPLE_BANNER_TEXT}
          </div>
        ) : null}
        {view.kind === 'reading' ? <p style={FINE}>Opening the link…</p> : null}
        {view.kind === 'gone' ? (
          <div style={CARD} role="status">
            {view.words}
          </div>
        ) : null}
        {view.kind === 'signal' ? (
          <div style={{ ...CARD, display: 'grid', gap: 10 }} role="alert">
            <span>Could not reach the page. Check your signal, then try again.</span>
            <button type="button" style={QUIET_PRESS} onClick={() => setTries((n) => n + 1)}>
              Try again
            </button>
          </div>
        ) : null}
        {view.kind === 'failed' ? (
          <div style={{ ...CARD, display: 'grid', gap: 10 }} role="alert">
            <span>{view.words}</span>
            <button type="button" style={QUIET_PRESS} onClick={() => setTries((n) => n + 1)}>
              Try again
            </button>
          </div>
        ) : null}
        {view.kind === 'sheet' ? (
          <>
            <SheetPaperRead sheet={view.sheet} stamp={`Revision ${view.revision}${view.job ? ` · ${view.job}` : ''}`} />
            <button type="button" className="builder-link-chrome" style={PRESS} onClick={() => window.print()}>
              Print this sheet
            </button>
            <p className="builder-link-chrome" style={FINE}>
              This page shows what the certificate of insurance must show on this job. It is the published sheet.
            </p>
            {/* The sample reads no link, so nothing is noted there and the line is left off. */}
            {sample ? null : (
              <p className="builder-link-chrome" style={FINE} data-builder-link-noted="">
                {VISITOR_WORDS.noted}
              </p>
            )}
          </>
        ) : null}
        {walked ? (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 10px', alignItems: 'baseline' }}>
              <h1 style={{ margin: 0, fontSize: '1.15rem', lineHeight: 1.25, fontWeight: 800, color: 'var(--text-strong)' }}>{walked.name}</h1>
              <span style={FINE}>{walked.stamp}</span>
            </div>
            {/* The frame ends at the bottom of the screen, so the slider and Next stay in reach on a phone. */}
            <DocumentBuilderFlow def={walked.def} look={{ lastStep: WALKED_LINK_WORDS.lastStep }} style={{ height: 'min(780px, calc(100dvh - 8.5rem))', minHeight: 420 }} />
            <p style={FINE}>{WALKED_LINK_WORDS.lookOnly}</p>
            <p style={FINE} data-builder-link-noted="">
              {VISITOR_WORDS.noted}
            </p>
          </>
        ) : null}
        {view.kind === 'builder' && !walked ? (
          <div style={CARD} role="status">
            {WORDS.nothing}
          </div>
        ) : null}
      </div>
    </div>
  )
}
