import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import { ChevronLeft, ChevronRight, Minus, Plus, RotateCcw } from 'lucide-react'
import { getPdfLoadingTask } from '../../src/lib/pdfjsDocument'
import { readDrawing } from './planSources'

// Use the same PDF.js opener as BidPlansPanel, with one document per open
// drawing. Keep its page count even when the bid has no saved sheet index.
export function DrawingPdf({
  planKey,
  page,
  go,
}: {
  planKey: string
  page: number
  go: (page: number) => void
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
      const bytes = await readDrawing(planKey, abort.signal)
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
  }, [planKey, attempt])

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
  if (failed)
    return (
      <div className="planNotice" role="alert">
        <h3>Couldn’t display this drawing</h3>
        <p>Check that Bids has access to the plan set, or open the original.</p>
        <button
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
    )
  if (!doc)
    return (
      <div className="planNotice" role="status">
        Opening drawings…
      </div>
    )
  return (
    <section className="pdfViewer" aria-label="Drawing preview">
      <div className="pdfControls">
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
