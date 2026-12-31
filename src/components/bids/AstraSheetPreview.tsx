import { useEffect, useRef, useState } from 'react'
import { CitedQuestion } from './CitedQuestion'
import { createPortal } from 'react-dom'
import { Maximize, Minus, Plus, X } from 'lucide-react'
import type { PDFDocumentLoadingTask } from 'pdfjs-dist'
import { planLabels } from '../../lib/bids/planLabels'
import { supabase } from '../../lib/supabase'
import { getPdfLoadingTask } from '../../lib/pdfjsDocument'
import { findSourceLabel, linkedReferences, matchesPlan, sourceReferences, type EvidenceLine, type PageLabel, type SourceTarget } from '../../lib/bids/astraSource'

type Props = {
  bid: string
  line: EvidenceLine
  digest: string
  target: SourceTarget | null
  verifiedPlan?: ArrayBuffer
  question?: string
  citationKind?: 'open' | 'answer'
  close: () => void
}
type Drawing = { width: number; height: number; labels: PageLabel[] }

export function AstraSheetPreview({ bid, line, digest, target, close, verifiedPlan, question, citationKind }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [retry, setRetry] = useState(0)
  const [problem, setProblem] = useState('')
  const [drawing, setDrawing] = useState<Drawing | null>(null)
  const [focus, setFocus] = useState(target)
  const [zoom, setZoom] = useState(1)
  const [fit, setFit] = useState(1)
  const { heading, targets } = sourceReferences(line.source)
  const hit = drawing && focus && findSourceLabel(drawing.labels, focus)
  const page = line.page

  useEffect(() => {
    const modal = dialog.current!
    const previous = document.activeElement
    modal.showModal()
    return () => {
      modal.close()
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let task: PDFDocumentLoadingTask | undefined
    const load = async () => {
      let bytes = verifiedPlan
      if (!bytes) {
        const { data, error, response } = await supabase.functions.invoke('plan-fetch', { body: { bid }, signal })
        if (signal.aborted) return
        if (error || !(data instanceof Blob)) throw new Error('plan')
        const partial = response?.headers?.has('X-Plan-Note') || Number(response?.headers?.get('X-Plan-Parts') ?? 1) !== 1
        bytes = !partial && data.size <= 12 * 1024 * 1024 ? await data.arrayBuffer() : undefined
      }
      if (!bytes || !await matchesPlan(bytes, digest)) {
        if (!signal.aborted) setProblem('The current PDF does not match this draft. Check the plan set before using these counts.')
        return
      }
      if (signal.aborted) return
      const loading = await getPdfLoadingTask(bytes)
      if (signal.aborted) { await loading.destroy(); return }
      task = loading
      const doc = await task.promise
      if (!Number.isInteger(page) || page < 1 || page > doc.numPages) {
        if (!signal.aborted) setProblem('This page is missing from the plan. Check the source before using this count.')
        return
      }
      const sheet = await doc.getPage(page)
      const original = sheet.getViewport({ scale: 1 })
      const scale = Math.min(4, 3900 / Math.max(original.width, original.height))
      const viewport = sheet.getViewport({ scale })
      const el = canvas.current
      if (!el || signal.aborted) return
      const ctx = el.getContext('2d')
      if (!ctx) throw new Error('canvas')
      el.width = Math.ceil(viewport.width)
      el.height = Math.ceil(viewport.height)
      await sheet.render({ canvasContext: ctx, canvas: el, viewport }).promise
      // A scanned page or broken text layer is still a useful drawing.
      const labels = await planLabels(sheet)
      if (signal.aborted) return
      setDrawing({ width: original.width, height: original.height, labels })
    }
    void load().catch(() => {
      if (!signal.aborted) setProblem('Could not open this bid’s PDF. Check plan access and try again.')
    })
    return () => { controller.abort(); void task?.destroy() }
  }, [bid, digest, page, retry, verifiedPlan])

  const left = hit && drawing ? hit.x / drawing.width : 0
  const top = hit && drawing ? hit.y / drawing.height : 0
  const width = hit && drawing ? hit.width / drawing.width : 0
  const height = hit && drawing ? hit.height / drawing.height : 0
  // Zoom a room into view with space above its label for the plan symbols.
  const factor = Math.min(6, Math.max(1, zoom * (hit && question ? 1.9 : hit && focus?.kind === 'room' ? 2.3 : 1)))
  useEffect(() => {
    const box = frame.current
    if (!box || !drawing) return
    const center = () => {
      // Fit both axes. The frame keeps its dimensions as the canvas zooms.
      setFit(Math.min(1, box.clientHeight * drawing.width / (box.clientWidth * drawing.height)))
      box.scrollLeft = hit ? (left + width / 2) * box.scrollWidth - box.clientWidth / 2 : (box.scrollWidth - box.clientWidth) / 2
      box.scrollTop = hit ? top * box.scrollHeight - box.clientHeight * (focus?.kind === 'room' ? 0.72 : 0.22) : 0
    }
    center()
    const resize = new ResizeObserver(center)
    resize.observe(box)
    return () => resize.disconnect()
  }, [drawing, factor, fit, focus, left, top, width, hit])

  const select = (item: SourceTarget | null) => { setFocus(item); setZoom(1) }
  return createPortal(
    <dialog className="astra-preview" ref={dialog} aria-label={'Plan preview · ' + line.name}
      onClick={e => { e.stopPropagation(); if (e.target === e.currentTarget) close() }}
      onKeyDown={e => e.stopPropagation()} onCancel={e => { if (question) e.stopPropagation(); e.preventDefault(); close() }}>
      <div className="ap-layout">
        <div className="ap-title">
          <div><b>{line.count != null && <>{line.count}{line.unit ? ' ' + line.unit : ''} × </>}{line.name}</b>
            <div className="ap-muted">PDF page {page}{line.count != null && heading && ' · ' + heading}</div></div>
          <button type="button" onClick={close} aria-label="Close plan preview"><X size={18} /></button>
        </div>
        {drawing && <div className="ap-controls">
          <button type="button" aria-label="Fit page" title="Fit page" onClick={() => select(null)}><Maximize size={15} /> Fit</button>
          <button type="button" aria-label="Zoom out" disabled={factor <= 1} onClick={() => setZoom(zoom / 1.5)}><Minus size={16} /></button>
          <button type="button" aria-label="Zoom in" disabled={factor >= 6} onClick={() => setZoom(zoom * 1.5)}><Plus size={16} /></button>
          {targets.map(t => <button type="button" key={t.label} aria-pressed={focus?.label === t.label}
            onClick={() => select(t)}>{t.label}</button>)}
        </div>}
        {problem ? <div role="alert" className="ap-status">{problem}
          <button type="button" onClick={() => { setProblem(''); setRetry(r => r + 1) }}>Try again</button>
        </div> : !drawing ? <div role="status" className="ap-status">Opening PDF page {page}…</div> : null}
        {drawing && focus && !hit && <div role="status" className="ap-muted ap-note">Page {page} · No unique label for {focus.label}. Check the sheet.</div>}
        <div ref={frame} className={question ? 'ap-frame rq-context' : 'ap-frame'} hidden={!drawing}
          style={drawing ? { aspectRatio: drawing.width / drawing.height, width: '100%' } : undefined} tabIndex={0} role="region" aria-label="Plan sheet">
          <div style={{ position: 'relative', width: fit * factor * 100 + '%', margin: '0 auto' }}>
            <canvas ref={canvas} aria-label={'PDF page ' + page} />
            {hit && <span className="ap-marker" aria-hidden="true" style={{
              left: left * 100 + '%', top: top * 100 + '%', width: width * 100 + '%', height: height * 100 + '%',
            }} />}
          </div>
        </div>
        {question && <div className="ap-caption">{citationKind ?
          <CitedQuestion bid={bid} question={question} kind={citationKind} bytes={verifiedPlan} /> : question}</div>}
        {line.count != null && <div className="ap-caption">
          {linkedReferences(line.source).map(({ part, target: t }, i) => t ?
            <button type="button" className="ap-reference" key={i} onClick={() => select(t)}>{part}</button> : part)}
        </div>}
      </div>
    </dialog>, document.body)
}
