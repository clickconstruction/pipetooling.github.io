import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import { crop, type Area, type Drawing } from '../../lib/bids/questionFocus'
import { getPdfLoadingTask } from '../../lib/pdfjsDocument'
import './QuestionEvidence.css'

type Props = {
  drawing: Drawing
  bytes: ArrayBuffer
  doc?: PDFDocumentProxy
  onArea?: (index: number) => void
}
export function QuestionEvidence({ drawing, bytes, doc, onArea }: Props) {
  const [index, setIndex] = useState(0)
  function choose(next: number) {
    setIndex(next)
    onArea?.(next)
  }
  const [hide, toggle] = useState(false)
  const [wrong, flag] = useState(false)
  const [loaded, setDoc] = useState<PDFDocumentProxy>()
  const [failed, fail] = useState(false)
  const { areas, page, sheet } = drawing
  const current = areas[index]
  const note = areas.find((a) => a.note)
  useEffect(() => {
    if (doc) return
    let gone = false
    const loading = getPdfLoadingTask(bytes)
    void loading
      .then((task) => task.promise)
      .then((pdf) => {
        if (!gone) setDoc(pdf)
      })
      .catch(() => {
        if (!gone) fail(true)
      })
    return () => {
      gone = true
      void loading.then((task) => task.destroy()).catch(() => {})
    }
  }, [bytes, doc])
  const pdf = doc ?? loaded
  return (
    <div className="rq-evidence">
      <div className="rq-tools">
        <strong>
          {sheet} · PDF {page}
        </strong>
        {areas.map((a, i) => (
          <button
            type="button"
            key={i}
            aria-pressed={index === i}
            onClick={() => {
              choose(i)
              toggle(false)
              flag(false)
            }}
          >
            {a.phrase}
            {a.boxes.length > 1 ? ' (' + a.boxes.length + ')' : ''}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={!current}
          onClick={() => choose(-1)}
        >
          Full sheet
        </button>
      </div>
      {failed ? (
        <small role="alert">
          Preview unavailable. Open the sheet in Count Tooling.
        </small>
      ) : !pdf ? (
        <small role="status">Preparing the close-up…</small>
      ) : (
        <>
          <Region
            key={index}
            doc={pdf}
            page={page}
            area={current}
            hide={hide || wrong}
          />
          {current && (
            <div className="rq-tools">
              <small>
                {current.suggested
                  ? 'Astra’s suggested location. Check against the drawing.'
                  : 'Matching text only. Check the callouts against the drawing.'}
              </small>
              <button type="button" onClick={() => toggle(!hide)}>
                {hide ? 'Show marks' : 'Hide marks'}
              </button>
              <button
                type="button"
                onClick={() => {
                  flag(true)
                  choose(-1)
                }}
              >
                Wrong spot?
              </button>
            </div>
          )}
          {wrong && (
            <small role="status">
              Marks hidden. Check the full sheet and include the correct
              location in your answer.
            </small>
          )}
          {note && current && !current.note && (
            <div className="rq-inset">
              <strong>{note.phrase}</strong>
              <Region doc={pdf} page={page} area={note} hide={hide} />
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Region({
  doc,
  page,
  area,
  hide,
}: {
  doc: PDFDocumentProxy
  page: number
  area?: Area
  hide: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [status, set] = useState<'busy' | 'ready' | 'failed'>('busy')
  useEffect(() => {
    let cancelled = false
    let task: RenderTask | undefined
    async function render() {
      const sheet = await doc.getPage(page)
      const canvas = ref.current
      if (!canvas || cancelled) return
      const { width, height } = sheet.getViewport({ scale: 1 })
      const view = crop(area?.boxes ?? [], width / height, !!area?.note)
      const scale = Math.min(
        1800 / (width * view.w),
        1100 / (height * view.h),
        9,
      )
      canvas.width = Math.ceil(width * view.w * scale)
      canvas.height = Math.ceil(height * view.h * scale)
      const context = canvas.getContext('2d')
      if (!context) throw new Error('canvas')
      task = sheet.render({
        canvas,
        canvasContext: context,
        viewport: sheet.getViewport({
          scale,
          offsetX: -view.x * width * scale,
          offsetY: -view.y * height * scale,
        }),
      })
      await task.promise
      if (cancelled) return
      if (area && !hide) {
        context.save()
        context.strokeStyle = area.note ? '#bb6404' : '#e50019'
        context.lineWidth = Math.max(3, canvas.width / 320)
        for (const b of area.boxes) {
          const x = (b.x - view.x) * width * scale,
            y = (b.y - view.y) * height * scale
          const w = b.w * width * scale,
            h = b.h * height * scale
          const pad = Math.max(7, canvas.width * 0.01)
          context.beginPath()
          if (area.note)
            context.rect(x - pad, y - pad, w + 2 * pad, h + 2 * pad)
          else
            context.ellipse(
              x + w / 2,
              y + h / 2,
              w * 0.65 + pad,
              h * 0.65 + pad,
              0,
              0,
              Math.PI * 2,
            )
          context.stroke()
        }
        context.restore()
      }
      set('ready')
    }
    void render().catch(() => {
      if (!cancelled) set('failed')
    })
    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [doc, page, area, hide])
  return (
    <>
      {status !== 'ready' && (
        <small role="status">
          {status === 'failed'
            ? 'Couldn’t render this area. Check the original sheet.'
            : 'Drawing the plan…'}
        </small>
      )}
      <canvas
        hidden={status !== 'ready'}
        ref={ref}
        role="img"
        aria-label={area?.phrase ?? 'Full sheet'}
      />
    </>
  )
}
