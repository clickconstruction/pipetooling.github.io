import { EmptyState } from '../EmptyState'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import { ChevronDown, ChevronLeft, ChevronRight, Minus, Plus, RotateCcw, X } from 'lucide-react'
import { getPdfLoadingTask } from '../../lib/pdfjsDocument'
import { supabase } from '../../lib/supabase'
import { useMatchMedia } from '../../hooks/useMatchMedia'
import { usePlanPages } from '../../hooks/usePlanPages'
import type { BidWithBuilder } from '../../types/bidWithBuilder'
import type { BidPlanSetRow } from '../../lib/bids/bidPlanSets'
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

export function AiBidPlans({
  bid,
  sets,
}: {
  bid: BidWithBuilder
  sets?: BidPlanSetRow[]
}) {
  const url = original(bid.plans_link)
  const [page, go] = useState(1)
  const [search, filter] = useState('')
  const { state } = usePlanPages({
    bidId: bid.id,
    plansLink: url,
    shellBidId: null,
    enabled: !!url,
    canWrite: false,
  })
  const pages = state.kind === 'ready' ? state.pages : []
  const terms = search.trim().toLowerCase().split(/\s+/)
  const shown = pages.filter((p) =>
    terms.every((term) =>
      [p.page, p.sheet_no, p.title].join(' ').toLowerCase().includes(term),
    ),
  )
  const drawn = !!url && new URL(url).hostname === 'drive.google.com'
  // On a phone the drawing gets the screen: the sheets and the links fold behind one button beside the page arrows.
  const folded = useMatchMedia('(max-width: 760px)') && drawn
  const [unfolded, unfold] = useState(false)
  const sheets = useRef<HTMLButtonElement>(null)
  const fold = useRef<HTMLElement>(null)
  const open = folded && unfolded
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
  const find = (
    <>
      <label>
        <input
          type="search"
          aria-label="Find a sheet or title"
          placeholder="Find a sheet or title"
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
      </label>
      {!shown.length && (
        <EmptyState
          compact
          main="No matching sheets."
          next={{ label: 'Clear search', onPress: () => filter('') }}
        />
      )}
      <ol>
        {shown.map((p) => (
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
                {pages.length > 0 && find}
              </section>
            )
          : !!pages.length && (
              <details className="planIndex" open>
                <summary>Sheet index · {pages.length}</summary>
                {find}
              </details>
            )}
        {drawn ? (
          <DrawingPdf key={url} bidId={bid.id} page={page} go={go}>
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
            {links.size ? (
              'Open a linked set above. This bid has no primary Drive drawing.'
            ) : (
              <EmptyState
                compact
                main="No drawings linked to this bid."
                tail="Choose Back to board, then Edit bid to add the plan link."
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
  bidId,
  page,
  go,
  children,
}: {
  bidId: string
  page: number
  go: (page: number) => void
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
    const abort = new AbortController()
    let task: Awaited<ReturnType<typeof getPdfLoadingTask>> | undefined
    async function load() {
      const { data, error } = await supabase.functions.invoke('plan-fetch', {
        body: { bid: bidId },
        signal: abort.signal,
      })
      if (error || !(data instanceof Blob) || !data.size)
        throw new Error('No drawing')
      const bytes = await data.arrayBuffer()
      if (abort.signal.aborted) return
      task = await getPdfLoadingTask(bytes)
      if (abort.signal.aborted) return task.destroy()
      const pdf = await task.promise
      if (!abort.signal.aborted) setDoc(pdf)
    }
    load().catch(() => {
      if (!abort.signal.aborted) fail(true)
    })
    return () => {
      abort.abort()
      void task?.destroy()
    }
  }, [bidId, attempt])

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
