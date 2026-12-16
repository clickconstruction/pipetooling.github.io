/**
 * **Show where** (punch list #497, PR 1): the screen a finger draws on a photo. No tool to pick. Three presses sit
 * under the photo, **Add a word**, **Undo** and **Skip**, and **Keep it** flattens the drawing onto a copy. The
 * photo as taken is only read: the copy is a second picture, handed to whoever opened the sheet.
 *
 * The drawing lives in `photoMarks.ts` as fractions of the photo, and the layer over the photo is painted by the same
 * painter that makes the copy, so what the person sees is what is kept. A touch on the word drags the word. Any
 * other touch draws.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import ResponsiveModalShell from '../ResponsiveModalShell'
import * as S from '../jobMode/sheetStyles'
import { DEAD_PRESS_FILL, DEAD_PRESS_TEXT } from '../../lib/deadPress'
import {
  MARK_WORD_MAX,
  MARK_WORDS,
  NO_MARKS,
  hasMarks,
  markPointAt,
  markPointOnWord,
  markSizes,
  markUndone,
  markWordFont,
  paintMarks,
  withMarkLine,
  withMarkPoint,
  withMarkWord,
  withMarkWordAt,
  type MarkCanvas,
  type MarkDrawing,
  type MarkPoint,
} from '../../lib/photos/photoMarks'
import { flattenMarkedCopy, photoBlobFromPreview, type MarkedCopy } from '../../lib/photos/photoMarksIo'
import { formatErrorMessage } from '../../utils/errorHandling'

export type PhotoMarkIo = {
  /** The photo behind the picture on the screen. */
  blobOf: (photoUrl: string) => Promise<Blob>
  /** The photo with the drawing over it, as one picture. */
  flatten: (photo: Blob, drawing: MarkDrawing) => Promise<MarkedCopy>
}

const browserIo: PhotoMarkIo = { blobOf: photoBlobFromPreview, flatten: flattenMarkedCopy }

type Props = {
  /** The photo as the screen shows it. */
  photoUrl: string
  /** The job the photo is on, under the title. */
  jobLabel: string
  /** **Keep it**: the marked copy. The sheet stays up until this settles, and shows the reason if it throws. */
  onKeep: (copy: MarkedCopy) => void | Promise<void>
  /** **Skip**, or the sheet closed: nothing is kept. */
  onSkip: () => void
  /** A drawing to start from, for a picture of the screen. */
  initial?: MarkDrawing
  io?: PhotoMarkIo
  zIndex?: number
}

const sub: CSSProperties = { margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }
const frame: CSSProperties = { position: 'relative', display: 'inline-block', maxWidth: '100%', lineHeight: 0, borderRadius: 10, overflow: 'hidden', background: 'var(--bg-subtle)' }
const picture: CSSProperties = { display: 'block', maxWidth: '100%', maxHeight: 'min(58vh, 640px)', width: 'auto', height: 'auto', userSelect: 'none', WebkitUserSelect: 'none' }
// The finger layer: the page must not scroll or zoom under a stroke.
const layer: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', cursor: 'crosshair' }
const row: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.5rem' }
const press: CSSProperties = { ...S.secondaryBtn, width: '100%', padding: '0 0.4rem', fontFamily: 'inherit', lineHeight: 1.15 }
const deadPress: CSSProperties = { ...press, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, border: '1px solid var(--border)', cursor: 'default' }
const keepPress: CSSProperties = { ...S.hereBtn, width: '100%', fontFamily: 'inherit' }
const keepDead: CSSProperties = { ...keepPress, background: DEAD_PRESS_FILL, color: DEAD_PRESS_TEXT, cursor: 'default' }
const wordBox: CSSProperties = { width: '100%', minHeight: 48, fontSize: '1rem', fontFamily: 'inherit', padding: '0.5rem 0.65rem', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--surface)', color: 'var(--text-strong)', boxSizing: 'border-box' }

export function PhotoMarkSheet({ photoUrl, jobLabel, onKeep, onSkip, initial = NO_MARKS, io = browserIo, zIndex = 1300 }: Props) {
  const [drawing, setDrawing] = useState<MarkDrawing>(initial)
  const [typing, setTyping] = useState<string | null>(null)
  const [keeping, setKeeping] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // The stroke under the finger, and a word being dragged with how far the finger landed from its middle.
  const liveRef = useRef<MarkPoint[]>([])
  const dragRef = useRef<{ dx: number; dy: number } | null>(null)
  const drawingRef = useRef(drawing)
  drawingRef.current = drawing

  /** The layer follows the photo's box on the screen, sharp on a phone's dense pixels, and is painted again. */
  const paint = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ratio = typeof window !== 'undefined' && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1
    const wide = Math.max(1, Math.round(canvas.clientWidth * ratio))
    const tall = Math.max(1, Math.round(canvas.clientHeight * ratio))
    if (canvas.width !== wide) canvas.width = wide
    if (canvas.height !== tall) canvas.height = tall
    const ctx = canvas.getContext?.('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, wide, tall)
    paintMarks(ctx as unknown as MarkCanvas, drawingRef.current, wide, tall, liveRef.current)
  }, [])

  useEffect(() => {
    paint()
  }, [drawing, paint])

  // The photo's box changes when it loads, when the phone turns and when a window is dragged.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || typeof ResizeObserver === 'undefined') return
    const watcher = new ResizeObserver(() => paint())
    watcher.observe(canvas)
    return () => watcher.disconnect()
  }, [paint])

  /** How wide the word is on the screen, so a finger lands on it. */
  function wordWidthOnScreen(box: DOMRect): number | undefined {
    const word = drawingRef.current.word
    const ctx = canvasRef.current?.getContext?.('2d')
    if (!word || !ctx) return undefined
    ctx.font = markWordFont(markSizes(box.width, box.height).wordPx)
    return ctx.measureText(word.text).width
  }

  function down(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (keeping || typing !== null) return
    const box = e.currentTarget.getBoundingClientRect()
    const at = markPointAt(e.clientX, e.clientY, box)
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const word = drawingRef.current.word
    if (word && markPointOnWord(at, word, box.width, box.height, wordWidthOnScreen(box))) {
      dragRef.current = { dx: at.x - word.at.x, dy: at.y - word.at.y }
      return
    }
    liveRef.current = [at]
    paint()
  }

  function move(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!dragRef.current && liveRef.current.length === 0) return
    const box = e.currentTarget.getBoundingClientRect()
    if (dragRef.current) {
      const at = markPointAt(e.clientX, e.clientY, box)
      const to = { x: at.x - dragRef.current.dx, y: at.y - dragRef.current.dy }
      setDrawing((d) => withMarkWordAt(d, to))
      return
    }
    // A fast finger moves several times between two frames: every place it was is part of the line.
    const native = e.nativeEvent
    const steps = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : []
    let points = liveRef.current
    for (const s of steps.length ? steps : [native]) points = withMarkPoint(points, markPointAt(s.clientX, s.clientY, box))
    liveRef.current = points
    paint()
  }

  function up(e: ReactPointerEvent<HTMLCanvasElement>) {
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    if (dragRef.current) {
      dragRef.current = null
      return
    }
    const points = liveRef.current
    liveRef.current = []
    if (points.length) setDrawing((d) => withMarkLine(d, points))
    else paint()
  }

  function putWord() {
    if (typing === null) return
    setDrawing((d) => withMarkWord(d, typing))
    setTyping(null)
  }

  async function keep() {
    if (keeping || !hasMarks(drawing)) return
    setKeeping(true)
    setError(null)
    try {
      await onKeep(await io.flatten(await io.blobOf(photoUrl), drawing))
    } catch (e) {
      setError(formatErrorMessage(e, MARK_WORDS.failed))
      setKeeping(false)
    }
  }

  const marked = hasMarks(drawing)
  const busy = keeping || typing !== null

  return (
    <ResponsiveModalShell
      title={MARK_WORDS.title}
      onRequestClose={onSkip}
      maxWidthDesktop={720}
      zIndex={zIndex}
      footer={
        <button type="button" style={marked && !busy ? keepPress : keepDead} disabled={!marked || busy} onClick={() => void keep()} data-mark-keep="">
          {keeping ? MARK_WORDS.keeping : MARK_WORDS.keep}
        </button>
      }
    >
      <div data-photo-mark-sheet={marked ? 'marked' : 'plain'} style={{ display: 'grid', gap: '0.6rem' }}>
        <p style={sub}>{jobLabel}</p>
        <div style={{ display: 'grid', justifyItems: 'center' }}>
          <div style={frame}>
            <img src={photoUrl} alt="The photo" draggable={false} style={picture} onLoad={paint} />
            <canvas ref={canvasRef} style={layer} aria-label="Draw on the photo" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-mark-layer="" />
          </div>
        </div>
        <p style={sub}>{MARK_WORDS.hint}</p>
        {typing === null ? (
          <div style={row}>
            <button type="button" style={keeping ? deadPress : press} disabled={keeping} onClick={() => setTyping(drawing.word?.text ?? '')}>
              {drawing.word ? MARK_WORDS.changeWord : MARK_WORDS.addWord}
            </button>
            <button type="button" style={marked && !keeping ? press : deadPress} disabled={!marked || keeping} onClick={() => setDrawing(markUndone)}>
              {MARK_WORDS.undo}
            </button>
            <button type="button" style={keeping ? deadPress : press} disabled={keeping} onClick={onSkip}>
              {MARK_WORDS.skip}
            </button>
          </div>
        ) : (
          <form
            style={{ display: 'grid', gap: '0.5rem' }}
            onSubmit={(e) => {
              e.preventDefault()
              putWord()
            }}
          >
            <label style={{ display: 'grid', gap: 4 }}>
              <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-strong)' }}>{MARK_WORDS.wordLabel}</span>
              <input type="text" value={typing} maxLength={MARK_WORD_MAX} onChange={(e) => setTyping(e.target.value)} style={wordBox} autoFocus enterKeyHint="done" data-mark-word="" />
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: '0.5rem' }}>
              <button type="submit" style={keepPress}>
                {MARK_WORDS.wordPut}
              </button>
              <button type="button" style={press} onClick={() => setTyping(null)}>
                {MARK_WORDS.wordCancel}
              </button>
            </div>
          </form>
        )}
        {error ? (
          <p role="alert" style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-red-700)' }}>
            {error}
          </p>
        ) : null}
      </div>
    </ResponsiveModalShell>
  )
}

export default PhotoMarkSheet
