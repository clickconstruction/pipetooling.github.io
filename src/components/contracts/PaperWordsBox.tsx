/**
 * The box a library paper's words are typed in, with each blank coloured where it is typed. The box is the plain
 * text box it always was: the owner's pick keeps it. Behind its words stands a layer that lays the same words out the
 * same way and colours the blanks, blue for one the app fills, grey for one nobody fills, amber for one nothing fills
 * yet, as their chips are under the box (`PaperBlankChips`). The words a person reads and types are the box's own, so
 * the cursor, the selection, undo and a phone's keyboard are untouched.
 *
 * The layer takes its letters' size and the box's padding from the box as the browser drew it, and follows the box as
 * it scrolls, grows by its grip, or gains a bar at its side. Where each blank stands: `tintPieces`.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react'
import { tintPieces, type BlankTint } from '../../lib/contracts/paperBlankChips'

const boxStyle: CSSProperties = {
  position: 'relative',
  display: 'block',
  width: '100%',
  padding: '0.5rem',
  border: '1px solid var(--border-strong)',
  borderRadius: 4,
  resize: 'vertical',
  fontFamily: 'inherit',
  boxSizing: 'border-box',
  // The layer behind is the box's ground, so its colours show through the words.
  background: 'transparent',
}

const layerStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
  overflow: 'hidden',
  boxSizing: 'border-box',
  padding: '0.5rem',
  border: '1px solid transparent',
  borderRadius: 4,
  // The ground a text box stands on, in either theme.
  background: 'Field',
  // The box's own words are the ones read. These only hold the colours in place.
  color: 'transparent',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'break-word',
  pointerEvents: 'none',
  userSelect: 'none',
}

/** A colour behind a blank. None changes how the words are laid out: no padding, no border. */
const TINT: Readonly<Record<BlankTint, CSSProperties>> = {
  app: { background: 'var(--bg-blue-tint)', boxShadow: '0 0 0 1px var(--border-blue)', borderRadius: 3, color: 'transparent' },
  unfilled: { background: 'var(--bg-amber-tint)', boxShadow: '0 0 0 1px var(--text-amber-700)', borderRadius: 3, color: 'transparent' },
  ruled: { background: 'var(--bg-muted)', boxShadow: '0 0 0 1px var(--border-strong)', borderRadius: 3, color: 'transparent' },
}

export function PaperWordsBox({
  id,
  value,
  onChange,
  format,
  rows,
  disabled = false,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  /** How the words are written, so HTML's tags and Markdown's links are never coloured as blanks. */
  format: string
  rows: number
  disabled?: boolean
}) {
  const box = useRef<HTMLTextAreaElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const pieces = useMemo(() => tintPieces(value, format), [value, format])

  /** The layer takes the box's letters and its room for words, and stands where the box has scrolled to. */
  const follow = useCallback(() => {
    const b = box.current
    const l = layer.current
    if (!b || !l) return
    const made = getComputedStyle(b)
    const s = l.style
    s.fontFamily = made.fontFamily
    s.fontSize = made.fontSize
    s.fontWeight = made.fontWeight
    s.fontStyle = made.fontStyle
    s.lineHeight = made.lineHeight
    s.letterSpacing = made.letterSpacing
    s.tabSize = made.tabSize
    s.paddingTop = made.paddingTop
    s.paddingBottom = made.paddingBottom
    s.paddingLeft = made.paddingLeft
    s.borderTopWidth = made.borderTopWidth
    s.borderBottomWidth = made.borderBottomWidth
    s.borderLeftWidth = made.borderLeftWidth
    s.borderRightWidth = made.borderRightWidth
    // A bar at the box's side takes room from its words. The layer gives up as much, so both wrap at the same letter.
    const px = (v: string) => Number.parseFloat(v) || 0
    const bar = Math.max(0, b.offsetWidth - b.clientWidth - px(made.borderLeftWidth) - px(made.borderRightWidth))
    s.paddingRight = `${px(made.paddingRight) + bar}px`
    l.scrollTop = b.scrollTop
    l.scrollLeft = b.scrollLeft
  }, [])

  // After every draw: the words may have changed, and with them where the box has scrolled to.
  useLayoutEffect(follow)

  // The box grows by its grip and narrows with the window, with no draw of this piece.
  useEffect(() => {
    const b = box.current
    if (!b || typeof ResizeObserver === 'undefined') return
    const seen = new ResizeObserver(follow)
    seen.observe(b)
    return () => seen.disconnect()
  }, [follow])

  return (
    <div style={{ position: 'relative' }}>
      <div ref={layer} aria-hidden="true" data-testid={`${id}-tint`} style={layerStyle}>
        {pieces.map((p, i) =>
          p.tint ? (
            <mark key={i} data-tint={p.tint} style={TINT[p.tint]}>
              {p.text}
            </mark>
          ) : (
            <span key={i}>{p.text}</span>
          ),
        )}
        {/* A box keeps a last empty line tall. The layer does too, so the two scroll the same length. */}
        {'\n​'}
      </div>
      <textarea ref={box} id={id} value={value} onChange={(e) => onChange(e.target.value)} onScroll={follow} disabled={disabled} rows={rows} style={boxStyle} />
    </div>
  )
}

export default PaperWordsBox
