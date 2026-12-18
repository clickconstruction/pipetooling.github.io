import { EmptyState } from '../EmptyState'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import { ChevronDown, ChevronLeft, ChevronRight, Minus, Plus, RotateCcw, X } from 'lucide-react'
import { getPdfLoadingTask } from '../../lib/pdfjsDocument'
import { planSetReader, type PlanSetReader } from '../../lib/bids/planSetReader'
import { emptyPlanToolsPlace } from '../../lib/bids/planToolsPlace'
import { sheetsNamed } from '../../lib/bids/planText'
import { useMatchMedia } from '../../hooks/useMatchMedia'
import { usePlanPages } from '../../hooks/usePlanPages'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { BidPlanSetRow } from '../../lib/bids/bidPlanSets'
import { BidPlanTools, PlanSetLine, type PlanToolsBid } from './BidPlanTools'
import './aiPlans.css'

function original(link: string | null | undefined) {
  if (!link) return null
  try {
    const u = new URL(link)
    if (u.protocol === 'https:' && !u.username && !u.password) return u.href
  } catch {
    /* Missing or invalid saved link. */
  }
  return null
}

/** What the page hands AI mode's Plans for one bid: what Human's Plans panel gets, and the way to a bid's plans field. */
export type AiPlansBid = PlanToolsBid & {
  shellBidId: string | null
  addPlans: () => void
}

export function AiBidPlans({
  bid,
  sets,
  shown = true,
  shellBidId,
  addPlans,
  ...tools
}: AiPlansBid & {
  bid: BidWithBuilder
  sets?: BidPlanSetRow[]
  /** False while another tab of the bid is on screen. Plans stays drawn under it. */
  shown?: boolean
}) {
  const url = original(bid.plans_link)
  const [page, go] = useState(1)
  // The sheet list starts open, and what is typed outlives the fold it is typed in.
  const [place, setPlace] = useState({ ...emptyPlanToolsPlace, index: true })
  // A new link is a new set. The drawing and the words of an unread set share one reading of it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reader = useMemo(() => planSetReader(bid.id), [bid.id, url])
  useEffect(() => reader.stop, [reader])
  const { state, substrate, reload } = usePlanPages({
    bidId: bid.id,
    plansLink: url,
    shellBidId,
    enabled: !!url,
    canWrite: tools.canWrite,
    readSet: reader.read,
  })
  const pages = state.kind === 'ready' ? state.pages : []
  const drawn = !!url && new URL(url).hostname === 'drive.google.com'
  // On a phone the drawing gets the screen: the sheets and the links fold behind one button beside the page arrows.
  const folded = useMatchMedia('(max-width: 760px)') && drawn
  const [unfolded, unfold] = useState(false)
  const sheets = useRef<HTMLButtonElement>(null)
  const fold = useRef<HTMLElement>(null)
  const open = folded && unfolded
  const [beside, setBeside] = useState(true)
  const wasOpen = useRef(false)
  useEffect(() => {
    if (open) fold.current?.focus({ preventScroll: true })
    else if (wasOpen.current) sheets.current?.focus({ preventScroll: true })
    wasOpen.current = open
  }, [open])
  const pick = (page: number) => {
    go(page)
    unfold(false)
  }
  const links = new Map<string, string>()
  function add(link: string | null | undefined, label: string) {
    const href = original(link)
    if (href && !links.has(href)) links.set(href, label)
  }
  add(url, 'Open original')
  for (const set of sets ?? []) add(set.link, set.name || 'Plan set')
  add(bid.count_tooling_plans_link, 'CountTooling plans')
  add(bid.count_tooling_link, 'CountTooling project')
  const linkRow = links.size > 0 && (
    <div className="planBar">
      {Array.from(links, ([href, label]) => (
        <a key={href} href={href} target="_blank" rel="noreferrer">
          {label} ↗
        </a>
      ))}
    </div>
  )
  const toolsFor = (visible: boolean) => (
    <>
      <p className="planSetLine">
        <PlanSetLine state={state} substrate={substrate} />
      </p>
      <BidPlanTools
        bid={bid}
        state={state}
        substrate={substrate}
        place={place}
        setPlace={setPlace}
        openSheet={pick}
        shown={shown && visible}
        {...tools}
        sheets={
          <ol>
            {sheetsNamed(pages, place.q).map((p) => (
              <li key={p.page}>
                <button
                  type="button"
                  data-bid-action="AiBoard/sheet"
                  aria-current={page === p.page ? 'page' : undefined}
                  onClick={() => pick(p.page)}
                >
                  <span>
                    <b>{p.sheet_no || 'Sheet ' + p.page}</b>
                    {p.title}
                  </span>
                  <span>p. {p.page}</span>
                </button>
              </li>
            ))}
          </ol>
        }
      />
    </>
  )
  return (
    <>
      {!folded && linkRow}
      <div className="planBody" data-unfolded={open || undefined}>
        {folded
          ? open && (
              <section
                className="planIndex planFold"
                id="ai-plan-fold"
                aria-label="Sheets and links"
                tabIndex={-1}
                ref={fold}
                onKeyDown={(e) => {
                  if (e.key !== 'Escape') return
                  // The open bid listens on the window, and leaves a key that was taken here.
                  e.preventDefault()
                  unfold(false)
                }}
              >
                <div className="planFoldTop">
                  <b>Sheets and links</b>
                  <button
                    type="button"
                    data-bid-action="AiBoard/close-sheets"
                    onClick={() => unfold(false)}
                  >
                    Close <X size={15} />
                  </button>
                </div>
                {linkRow}
                {toolsFor(true)}
              </section>
            )
          : (drawn || pages.length > 0) && (
              <details
                className="planIndex"
                open={beside}
                onToggle={(e) => setBeside(e.currentTarget.open)}
              >
                <summary>Search and sheets</summary>
                {toolsFor(beside)}
              </details>
            )}
        {drawn ? (
          <DrawingPdf
            key={url}
            reader={reader}
            page={page}
            go={go}
            // A set that opens on the second try has words to read too.
            again={() => state.kind === 'none' && reload()}
          >
            {folded && (
              <button
                type="button"
                className="planUnfold"
                data-bid-action="AiBoard/open-sheets"
                aria-label="Sheets and links"
                aria-expanded={open}
                aria-controls="ai-plan-fold"
                ref={sheets}
                onClick={() => unfold(true)}
              >
                Sheets <ChevronDown />
              </button>
            )}
          </DrawingPdf>
        ) : (
          <div className="planNotice">
            {url ? (
              'Open a linked set above. This bid has no primary Drive drawing.'
            ) : (
              <EmptyState
                compact
                finger
                main={
                  links.size
                    ? 'This bid has no primary Drive drawing.'
                    : 'No drawings linked to this bid.'
                }
                next={{ label: 'Add plans', onPress: addPlans }}
                tail={links.size ? 'or open a linked set above.' : undefined}
              />
            )}
          </div>
        )}
      </div>
    </>
  )
}

// Use the same PDF.js opener as BidPlansPanel, with one document per open
// drawing. Keep its page count even when the bid has no saved sheet index.
function DrawingPdf({
  reader,
  page,
  go,
  again,
  children,
}: {
  reader: PlanSetReader
  page: number
  go: (page: number) => void
  /** *Try again* was pressed. */
  again: () => void
  /** Stands before the page arrows, and alone over the drawing while there is none. */
  children?: ReactNode
}) {
  const [doc, setDoc] = useState<PDFDocumentProxy>()
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [width, resize] = useState(0)
  const [rendering, busy] = useState(true)
  const viewport = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let gone = false
    let task: Awaited<ReturnType<typeof getPdfLoadingTask>> | undefined
    async function load() {
      const set = await reader.read(attempt > 0)
      const bytes = await set.arrayBuffer()
      if (gone) return
      task = await getPdfLoadingTask(bytes)
      if (gone) return task.destroy()
      const pdf = await task.promise
      if (!gone) setDoc(pdf)
    }
    load().catch(() => {
      if (!gone) fail(true)
    })
    return () => {
      gone = true
      void task?.destroy()
    }
  }, [reader, attempt])

  useEffect(() => {
    if (!viewport.current) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width)
        resize(Math.floor(entry.contentRect.width))
    })
    observer.observe(viewport.current)
    return () => observer.disconnect()
  }, [doc, failed])

  // Hide the prior sheet before the browser paints a new page label.
  useLayoutEffect(() => {
    const el = canvas.current
    if (!doc || !el || !width || failed) return
    if (page < 1 || page > doc.numPages) {
      go(1)
      return
    }
    let stopped = false
    let task: RenderTask | undefined
    busy(true)
    async function draw(pdf: PDFDocumentProxy, node: HTMLCanvasElement) {
      const sheet = await pdf.getPage(page)
      if (stopped) return
      const natural = sheet.getViewport({ scale: 1 })
      const scale = (zoom * width) / natural.width
      const view = sheet.getViewport({ scale })
      // Limit memory for full-size architectural sheets on high-DPI phones.
      const ratio = Math.min(
        window.devicePixelRatio || 1,
        2,
        Math.sqrt(16_000_000 / (view.width * view.height)),
        8192 / Math.max(view.width, view.height),
      )
      node.width = Math.ceil(view.width * ratio)
      node.height = Math.ceil(view.height * ratio)
      node.style.width = view.width + 'px'
      node.style.height = view.height + 'px'
      task = sheet.render({
        canvas: node,
        viewport: sheet.getViewport({ scale: scale * ratio }),
      })
      await task.promise
      if (!stopped) busy(false)
    }
    draw(doc, el).catch(() => {
      if (!stopped) fail(true)
    })
    return () => {
      stopped = true
      task?.cancel()
    }
  }, [doc, page, zoom, width, failed, go])
  useEffect(() => {
    viewport.current?.scrollTo(0, 0)
  }, [page])
  if (failed || !doc)
    return (
      <div className="pdfViewer">
        {children && <div className="pdfControls">{children}</div>}
        {failed ? (
          <div className="planNotice" role="alert">
            <h3>Couldn’t display this drawing</h3>
            <p>
              Check that Bids has access to the plan set, or open the original.
            </p>
            <button
              type="button"
              onClick={() => {
                busy(true)
                setDoc(undefined)
                fail(false)
                retry((n) => n + 1)
                again()
              }}
            >
              <RotateCcw /> Try again
            </button>
          </div>
        ) : (
          <div className="planNotice" role="status">
            Opening drawings…
          </div>
        )}
      </div>
    )
  return (
    <section className="pdfViewer" aria-label="Drawing preview">
      <div className="pdfControls">
        {children}
        <button
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => go(page - 1)}
        >
          <ChevronLeft />
        </button>
        <span aria-live="polite">
          {page} / {doc.numPages}
        </span>
        <button
          aria-label="Next page"
          disabled={page >= doc.numPages}
          onClick={() => go(page + 1)}
        >
          <ChevronRight />
        </button>
        <button
          aria-label="Zoom out"
          disabled={zoom <= 0.5}
          onClick={() => setZoom((z) => z - 0.25)}
        >
          <Minus />
        </button>
        <button
          title="Fit width"
          aria-label="Fit width"
          onClick={() => setZoom(1)}
        >
          {zoom === 1 ? 'Fit' : Math.round(zoom * 100) + '%'}
        </button>
        <button
          aria-label="Zoom in"
          disabled={zoom >= 4}
          onClick={() => setZoom((z) => z + 0.25)}
        >
          <Plus />
        </button>
      </div>
      {rendering && (
        <div className="pdfProgress" role="status">
          Rendering page {page}…
        </div>
      )}
      <div
        className="pdfViewport"
        tabIndex={0}
        ref={viewport}
        aria-busy={rendering}
      >
        <canvas
          ref={canvas}
          aria-label={'Page ' + page}
          style={{ visibility: rendering ? 'hidden' : 'visible' }}
        />
      </div>
    </section>
  )
}
