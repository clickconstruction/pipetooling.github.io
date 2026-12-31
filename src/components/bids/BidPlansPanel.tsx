import { plumbingFloorPage } from '../../lib/bids/teamBoard'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import { useMatchMedia } from '../../hooks/useMatchMedia'
import { usePlanPages } from '../../hooks/usePlanPages'
import { sheetLabel, type PlanPageRow } from '../../lib/bids/planText'
import { readPlanSet } from '../../lib/bids/planSetReader'
import { emptyPlanToolsPlace, type PlanToolsPlace } from '../../lib/bids/planToolsPlace'
import { PdfPageCanvas } from '../contracts/formStudio/PdfPageCanvas'
import { BidPlanTools, PlanSetLine } from './BidPlanTools'

/**
 * The Plans button beside the bid's name on every bid tab (Robot rounds PR 6, v2.5736, punch
 * list #142, decision 9). Drawn only when a bid is in hand.
 */
export function BidPlansButton({ bid, onOpen }: { bid: BidWithBuilder | null; onOpen: () => void }) {
  if (!bid) return null
  return (
    <button
      type="button"
      onClick={onOpen}
      title="Search the plans, read the schedules and the notes, and ask the plans a question"
      style={{ font: 'inherit', fontSize: '0.8rem', fontWeight: 600, padding: '0.3rem 0.75rem', borderRadius: 6, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-link)', cursor: 'pointer', whiteSpace: 'nowrap' }}
    >
      Search drawings
    </button>
  )
}

/**
 * The Plans panel: a side panel on desktop and a full-screen sheet on a phone. What it does is
 * `BidPlanTools`, which AI mode's Plans draws too; the panel adds the set line and its own viewer.
 */
export function BidPlansPanel({ bid, shellBidId, canWrite, open, onClose, userId = null, shadowSealed = null, openAtPage = null, fixturesReady = false, preferFloorPlan = false }: { preferFloorPlan?: boolean; bid: BidWithBuilder | null; shellBidId: string | null; canWrite: boolean; open: boolean; onClose: () => void; /** v2.5737: who asks. */ userId?: string | null; /** v2.5737: the bid's shadow is sealed (true), open (false) or there is none (null) — the robot looks only once sealed or none. */ shadowSealed?: boolean | null; /** Robot fixtures (punch list #221, PR 3b): Open sheet from the fixtures window — `{ page, nonce }` so the same page opens twice. */ openAtPage?: { page: number; nonce: number } | null; /** PR 4: the robot's fixtures are ready on this bid — the footer says where. */ fixturesReady?: boolean }) {
  const phone = useMatchMedia('(max-width: 640px)')
  const plansLink = (bid?.plans_link ?? '').trim() || null
  const { state, substrate } = usePlanPages({ bidId: open ? (bid?.id ?? null) : null, plansLink, shellBidId, enabled: open && !!bid, canWrite })
  const [place, setPlace] = useState<PlanToolsPlace>(() => ({ ...emptyPlanToolsPlace, index: preferFloorPlan }))
  const [viewer, setViewer] = useState<{ page: number; scale: number } | null>(null)
  const [bytes, setBytes] = useState<ArrayBuffer | null>(null)
  const [bytesState, setBytesState] = useState<'idle' | 'loading' | 'failed'>('idle')
  const bytesFor = useRef<string | null>(null)
  useEffect(() => {
    // A new bid: a fresh box and no page in the viewer.
    setPlace((was) => ({ ...was, q: '' }))
    setViewer(null)
    if (bytesFor.current !== bid?.id) {
      setBytes(null)
      setBytesState('idle')
      bytesFor.current = bid?.id ?? null
    }
  }, [bid?.id])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const pages = useMemo<PlanPageRow[]>(() => (state.kind === 'ready' ? state.pages : []), [state])

  // Robot fixtures (PR 3b): Open sheet from the fixtures window lands here once the pages are known.
  const requestedPage = openAtPage?.page ?? (preferFloorPlan ? plumbingFloorPage(pages) : undefined)
  const openAtKey = openAtPage ? `${openAtPage.page}:${openAtPage.nonce}` : ''
  useEffect(() => {
    if (!open || requestedPage == null || state.kind !== 'ready') return
    void openSheet(requestedPage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, openAtKey, requestedPage, state.kind])
  async function openSheet(page: number) {
    setViewer({ page, scale: phone ? 0.45 : 0.7 })
    if (bytes || bytesState === 'loading' || !bid) return
    setBytesState('loading')
    try {
      setBytes(await (await readPlanSet(bid.id)).arrayBuffer())
      setBytesState('idle')
    } catch {
      setBytesState('failed')
    }
  }

  if (!open || !bid) return null
  const label = `b${bid.bid_number ?? '?'} · ${bid.project_name ?? 'bid'}`
  const ct = (bid as { count_tooling_plans_link?: string | null }).count_tooling_plans_link ?? null

  const shell: React.CSSProperties = phone
    ? { position: 'fixed', inset: 0, zIndex: 1006, background: 'var(--surface)', overflowY: 'auto', padding: 'calc(0.75rem + var(--app-top-chrome, 0px)) 0.9rem 1.2rem' }
    : { position: 'fixed', top: 'var(--app-top-chrome, 0px)', right: 0, bottom: 0, width: preferFloorPlan ? 'min(850px, 94vw)' : 'min(460px, 92vw)', zIndex: 1006, background: 'var(--surface)', borderLeft: '1px solid var(--border)', boxShadow: '-8px 0 28px rgba(0,0,0,0.12)', overflowY: 'auto', padding: '0.9rem 1rem 1.2rem' }
  const muted: React.CSSProperties = { color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.74rem' }

  return (
    <aside role="dialog" aria-label={`Plans on ${label}`} style={shell} data-testid="bid-plans-panel">
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'baseline' }}>
        <b style={{ fontSize: '0.95rem', color: 'var(--text-strong)' }}>Plans · b{bid.bid_number ?? '?'}</b>
        <span style={{ ...muted }} data-testid="plans-set-line">
          <PlanSetLine state={state} substrate={substrate} />
        </span>
        <button type="button" onClick={onClose} aria-label="Close" style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.1rem', lineHeight: 1, color: 'var(--text-muted)' }}>×</button>
      </div>
      {preferFloorPlan && <p style={muted}>
        {requestedPage != null ? 'Suggested plumbing plan · verify the sheet and revision.' : 'Main set · choose a sheet from the index if available.'}
        {plansLink && <> <a href={plansLink} target="_blank" rel="noreferrer">Open main set</a></>}
      </p>}

      <BidPlanTools
        bid={bid}
        state={state}
        substrate={substrate}
        place={place}
        setPlace={setPlace}
        openSheet={(page) => void openSheet(page)}
        canWrite={canWrite}
        userId={userId}
        shadowSealed={shadowSealed}
        fixturesReady={fixturesReady}
      >
        {viewer ? (
          <div data-testid="plans-viewer" style={{ marginTop: '0.6rem', border: '1px solid var(--border)', borderRadius: 8, padding: '0.4rem', background: 'var(--bg-muted)' }}>
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', fontSize: '0.78rem', marginBottom: '0.3rem' }}>
              <b>{sheetLabel(pages.find((p) => p.page === viewer.page) ?? { page: viewer.page, sheet_no: null })}</b>
              <span style={muted}>page {viewer.page}{pages.length ? ` of ${pages.length}` : ''}</span>
              <button type="button" onClick={() => setViewer((v) => (v ? { ...v, page: Math.max(1, v.page - 1) } : v))} style={{ marginLeft: 'auto' }} aria-label="Previous page">‹</button>
              <button type="button" onClick={() => setViewer((v) => (v ? { ...v, page: v.page + 1 } : v))} aria-label="Next page">›</button>
              <button type="button" onClick={() => setViewer((v) => (v ? { ...v, scale: Math.max(0.2, v.scale - 0.15) } : v))} aria-label="Smaller">−</button>
              <button type="button" onClick={() => setViewer((v) => (v ? { ...v, scale: Math.min(3, v.scale + 0.15) } : v))} aria-label="Larger">+</button>
              {ct ? <a href={ct} target="_blank" rel="noreferrer" style={{ fontSize: '0.74rem', color: 'var(--text-link)' }}>CountTooling ↗</a> : null}
              <button type="button" onClick={() => setViewer(null)} aria-label="Close the sheet">×</button>
            </div>
            <div style={{ overflow: 'auto', maxHeight: '60vh', background: 'var(--surface)' }} data-theme="light">
              {bytes ? <PdfPageCanvas bytes={bytes} page={viewer.page} scale={viewer.scale} /> : bytesState === 'failed' ? <p style={{ margin: 0, padding: '0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>The sheet could not be opened from here.{plansLink ? ' ' : ''}{plansLink ? <a href={plansLink} target="_blank" rel="noreferrer">Open the plans in Drive</a> : null}</p> : <p style={{ margin: 0, padding: '0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>Opening the sheet…</p>}
            </div>
          </div>
        ) : null}
      </BidPlanTools>
    </aside>
  )
}
